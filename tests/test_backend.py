import json
import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient
from groq import APIConnectionError

import database
from main import app
from scoring import readiness


class PortalTests(unittest.TestCase):
    def setUp(self):
        temp = self.enterContext(TemporaryDirectory())
        self.path = Path(temp) / "portal.db"
        self.enterContext(patch.dict(os.environ, {"PORTAL_DB_PATH": str(self.path), "GROQ_API_KEY": ""}))
        self.client = self.enterContext(TestClient(app))
        response = self.client.post("/associates", json={
            "name": "Demo Associate",
            "current_skills": ["Java", "JAVA", "REST   API", "sql"],
            "selected_account_id": 1,
        })
        self.assertEqual(response.status_code, 201, response.text)
        self.associate = response.json()["id"]
        self.target = f"{self.associate}/1"

    def submit(self, answers, request_id=None):
        return self.client.post("/assessment/submit", json={
            "request_id": request_id or str(uuid4()), "associate_id": self.associate, "account_id": 1,
            "answers": answers,
        })

    def all_correct(self):
        questions = self.client.get("/questions/1").json()
        self.assertEqual(len(questions), 25)
        self.assertTrue(all(set(question) == {"id", "skill", "question_text", "options"} for question in questions))
        with database.connection(self.path) as db:
            keys = dict(db.execute("SELECT id, correct_option FROM questions").fetchall())
        return [{"question_id": question["id"], "selected_option": keys[question["id"]]} for question in questions]

    def test_ready_workflow_and_persistence(self):
        gap = self.client.get(f"/gap/{self.target}").json()
        self.assertEqual(gap["matched_skills"], ["Java", "REST API", "SQL"])
        self.assertEqual(gap["missing_skills"], ["Spring Boot", "Microservices"])
        missing = self.client.get(f"/readiness/{self.target}").json()
        self.assertIsNone(missing["final_score"])
        self.assertEqual(missing["missing_evidence"], ["assessment", "mock_interview"])

        interview = {
            "request_id": str(uuid4()), "associate_id": self.associate, "account_id": 1, "trainer_score": 75,
            "qa_log": [{"question": "What is dependency injection?", "answer": "Dependencies are supplied externally."}],
            "feedback": "Practice constructor injection.",
        }
        first = self.client.post("/mock-interview", json=interview)
        self.assertEqual(first.status_code, 201, first.text)
        self.assertEqual(self.client.post("/mock-interview", json=interview).status_code, 200)
        self.assertEqual(self.client.post("/mock-interview", json={**interview, "trainer_score": 76}).status_code, 409)
        self.assertEqual(self.submit(self.all_correct()).status_code, 201)
        report = self.client.get(f"/readiness/{self.target}").json()
        self.assertEqual((report["status"], report["final_score"]), ("Ready", 90))
        self.assertEqual(report["weak_topics"], ["Spring Boot", "Microservices"])
        ready_id = report["assessment_id"]

        failed = self.submit(self.all_correct()[5:])
        self.assertEqual(failed.status_code, 201, failed.text)
        self.assertGreater(failed.json()["id"], ready_id)
        with TestClient(app) as restarted:
            self.assertEqual(restarted.get(f"/mock-interview/{self.target}").json(), first.json())
            report = restarted.get(f"/readiness/{self.target}").json()
        self.assertEqual((report["status"], report["final_score"]), ("Needs Improvement", 78))
        self.assertEqual(report["core_topics_below_minimum"], ["Java"])

    def test_assessment_retries_and_validation(self):
        answers = self.all_correct()
        request_id = str(uuid4())
        with ThreadPoolExecutor(max_workers=2) as pool:
            first, second = pool.map(lambda order: self.submit(order, request_id), [answers, answers[::-1]])
        self.assertEqual(sorted((first.status_code, second.status_code)), [200, 201])
        self.assertEqual(first.json(), second.json())
        self.assertEqual(self.submit(answers[:-1], request_id).status_code, 409)
        self.assertEqual(self.submit([answers[0]] * 2).status_code, 422)
        self.assertEqual(self.submit([{**answers[0], "selected_option": 99}]).status_code, 422)
        self.assertEqual(self.submit([{"question_id": 999, "selected_option": 0}]).status_code, 422)
        self.assertEqual(self.client.get(f"/gap/{self.associate}/2").status_code, 409)
        self.assertEqual(self.submit([]).json()["score"], 0)

    def test_custom_account_and_question_coverage(self):
        duplicate = {"account_name": "Demo", "required_skills": ["SQL", " sql "]}
        self.assertEqual(self.client.post("/accounts", json=duplicate).status_code, 422)
        response = self.client.post("/accounts", json={"account_name": "Demo", "required_skills": ["Other Skill"]})
        self.assertEqual(response.status_code, 201, response.text)
        account = response.json()
        self.assertEqual(self.client.get("/accounts?limit=1&after_id=2").json(), [account])
        detail = self.client.get(f"/questions/{account['id']}").json()["detail"]
        self.assertEqual(detail, {"code": "question_coverage_missing", "uncovered_topics": ["Other Skill"]})
        self.assertEqual(len(self.client.get("/questions/2").json()), 25)

    def test_revision_fallback_privacy_and_valid_response(self):
        url = f"/readiness/{self.target}/revision-tips"
        self.assertEqual(self.client.post(url).json()["source"], "curated")
        provider = Mock()
        create = provider.chat.completions.create
        app.state.groq = provider
        self.addCleanup(setattr, app.state, "groq", None)
        create.side_effect = APIConnectionError(request=httpx.Request("POST", "https://api.groq.com"))
        self.assertEqual(self.client.post(url).json()["source"], "curated")
        self.assertEqual(json.loads(create.call_args.kwargs["messages"][1]["content"]), ["spring boot", "microservices"])
        create.side_effect = None
        choice = SimpleNamespace(finish_reason="stop", message=SimpleNamespace(content="{}"))
        create.return_value = SimpleNamespace(choices=[choice])
        self.assertEqual(self.client.post(url).json()["source"], "curated")
        choice.message.content = json.dumps({"tips": [
            {"skill": "spring boot", "suggestion": "Implement a GET endpoint."},
            {"skill": "microservices", "suggestion": "Trace one request between two services."},
        ]})
        self.assertEqual(self.client.post(url).json()["source"], "groq")

    def test_readiness_uses_exact_score_and_topic_thresholds(self):
        topics = {"A": (82, 90), "B": (1, 2), "C": (3, 5)}
        assessment = {"id": 1, "correct_count": 86, "question_count": 97, "topic_counts": topics}
        report = readiness(list(topics), list(topics), 70, assessment, {"id": 1, "trainer_score": 42})
        self.assertEqual(report["final_score"], 70)
        self.assertTrue(report["below_pass_mark"])
        self.assertEqual(report["weak_topics"], ["B"])
        self.assertEqual(report["core_topics_below_minimum"], [])
