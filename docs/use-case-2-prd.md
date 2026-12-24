# Product requirements for the Prep & Deploy Portal

## Goal

Help a service organization prepare associates for individual client accounts. Each account has its own stack and pass mark. An associate should leave the workflow knowing which topics to revise, how they scored, and whether the evidence meets that account's readiness criteria.

The source is `Problem_Statement.docx`, sections 2 and 3, Use Case 2. The [repository README](../README.md) supplies prototype scoring rules and API names. The [system design](use-case-2-system-design.md) specifies behaviors the source leaves open.

## Users and requirements

| User | Requirement | Acceptance criteria |
| --- | --- | --- |
| Account admin | Configure a client account with a name, required technologies, and a pass mark. | The saved account is selectable. At least one distinct skill is required. The pass mark defaults to 70 and supports integers from 0 to 100. |
| Associate | Create a profile and select a target account. | The saved profile includes name, current skills, and selected account. Email is a repository addition and remains optional. |
| Associate | Understand skill gaps and find revision material. | Show matched and missing required skills and group curated notes or links by topic. After an assessment, include topics scoring below 60%. Indicate topics with no curated material. |
| Associate | Take a sample assessment. | The prototype uses MCQs to cover every required skill. The backend grades answers, records the attempt, and shows the overall score and per-topic results. |
| Associate and trainer | Complete an AI-led mock interview and review it. | The associate answers five questions in chat. Groq selects the next vetted question from the account skills and recent answers. Redis saves the active conversation. The trainer saves a score from 0 to 100 and feedback with the completed transcript. |
| Associate and trainer | Review readiness and the next steps. | The report shows available scores, weak topics, revision material, and the two source verdicts. Missing assessment or interview evidence is explicitly listed. |
| Associate | Request optional AI revision guidance. | Groq supplies short study suggestions for weak topics on demand. Curated material and readiness remain available when the key is blank, the provider fails, or no weak topics exist. |

## Readiness policy

- A weak topic is a required skill missing from the profile or a tested topic with a score strictly below 60%.
- The final score weights the assessment at 60% and the trainer's mock interview at 40%.
- **Ready** requires both results, full required-topic assessment coverage, a final score at or above the account pass mark, and every required topic scoring at least 50%. Treating all required topics as core is a prototype decision.
- **Needs Improvement** applies otherwise. Missing evidence is shown separately and leaves the final score empty. A self-reported gap still appears in the improvement report if the measured results meet the readiness criteria.
- Use the latest saved assessment and latest saved interview for the selected account. Keep earlier records and return the two evidence IDs used by the report.

## Prototype scope and demo

Use the problem statement's MCQ option. The three-day demo covers account creation and profile registration, skill gaps, curated revision, assessment, trainer interview, and the readiness report. Coding execution, external deployment decisions, and real client or employee data are outside this prototype. The local demo uses synthetic data and role-based screens. Shared deployment with real data requires identity and server-side authorization.

Demonstrate the Java account with the five named technologies, then show two associates with opposite verdicts. Include a high overall score with one core topic below 50% to demonstrate the topic gate. Turn off Groq and repeat the core workflow. Restart the containers and verify that the scores and interview evidence persist.
