from schemas import skill_key


def skill_gap(required, current):
    current_keys = set(map(skill_key, current))
    matched, missing = [], []
    for skill in required:
        (matched if skill_key(skill) in current_keys else missing).append(skill)
    return matched, missing


def grade(sample, answers):
    counts = {}
    for question in sample:
        correct, total = counts.get(question["skill"], (0, 0))
        correct += answers.get(question["id"]) == question["correct_option"]
        counts[question["skill"]] = (correct, total + 1)
    return sum(correct for correct, _ in counts.values()), counts


def topic_scores(counts):
    return {skill: round(100 * correct / total, 2) for skill, (correct, total) in counts.items() if total}


def weak_topics(required, missing, counts):
    weak = set(missing)
    weak.update(skill for skill, (correct, total) in counts.items() if 100 * correct < 60 * total)
    return [skill for skill in required if skill in weak]


def readiness(required, current, pass_mark, assessment, interview):
    matched, missing = skill_gap(required, current)
    counts = assessment["topic_counts"] if assessment else {}
    missing_evidence = [
        name for name, evidence in (("assessment", assessment), ("mock_interview", interview)) if evidence is None
    ]
    uncovered = [skill for skill in required if not counts.get(skill, (0, 0))[1]]
    below_core = [
        skill for skill in required
        if skill in counts and 100 * counts[skill][0] < 50 * counts[skill][1]
    ]
    trainer_score = interview["trainer_score"] if interview else None
    assessment_score = final_score = below_pass_mark = None
    if assessment:
        correct, total = assessment["correct_count"], assessment["question_count"]
        assessment_score = round(100 * correct / total, 2)
        if trainer_score is not None:
            weighted = 6000 * correct + 40 * trainer_score * total
            final_score = round(weighted / (100 * total), 2)
            below_pass_mark = weighted < 100 * total * pass_mark
    return {
        "status": "Ready" if not (missing_evidence or uncovered or below_core or below_pass_mark) else "Needs Improvement",
        "assessment_id": assessment["id"] if assessment else None,
        "mock_interview_id": interview["id"] if interview else None,
        "assessment_score": assessment_score,
        "trainer_score": trainer_score,
        "final_score": final_score,
        "pass_mark": pass_mark,
        "topic_scores": topic_scores(counts),
        "matched_skills": matched,
        "weak_topics": weak_topics(required, missing, counts),
        "missing_evidence": missing_evidence,
        "uncovered_topics": uncovered,
        "core_topics_below_minimum": below_core,
        "below_pass_mark": below_pass_mark,
    }
