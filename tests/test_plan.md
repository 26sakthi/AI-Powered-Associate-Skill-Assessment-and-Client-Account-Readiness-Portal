# QA Test Plan – Use Case 2 (Prep & Deploy Portal)

Owner: **Member 5 (Testing & QA)**

| ID | Feature | Test Case | Expected Result | Status |
|---|---|---|---|---|
| TC-01 | Account Config | Create account with name, skills, pass mark | Saved in SQLite & returned by `GET /accounts` | [ ] |
| TC-02 | Associate Profile | Register associate with current skills & account | Saved in SQLite & returned by `GET /associates` | [ ] |
| TC-03 | Skill Gap | Request `GET /gap/{associate_id}/{account_id}` | Returns exact `matched_skills`, `missing_skills`, and resources | [ ] |
| TC-04 | Assessment | Submit all correct MCQs | Score = 100%, no weak topics | [ ] |
| TC-05 | Assessment | Submit partial/incorrect MCQs | Topics `< 60%` flagged as weak with revision links | [ ] |
| TC-06 | Mock Interview | Save Q&A, trainer score, feedback | Persisted and returned by `GET /mock-interview/...` | [ ] |
| TC-07 | Readiness Report | Weighted score >= pass mark & no core topic `< 50%` | Status = `Ready` | [ ] |
| TC-08 | Readiness Report | Weighted score < pass mark OR core topic `< 50%` | Status = `Needs Improvement` | [ ] |
| TC-09 | Docker Persistence | Restart containers (`docker compose down && up`) | SQLite records remain intact in `data/portal.db` | [ ] |
