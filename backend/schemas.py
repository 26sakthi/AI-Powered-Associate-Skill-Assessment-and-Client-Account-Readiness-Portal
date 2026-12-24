from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator


def skill_key(label: str) -> str:
    return " ".join(label.split()).casefold()


Id = Annotated[int, Field(gt=0, le=2**63 - 1)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
Score = Annotated[int, Field(strict=True, ge=0, le=100)]


class AccountInput(BaseModel):
    account_name: Name
    required_skills: list[Name] = Field(min_length=1, max_length=20)
    pass_mark: Score = 70

    @field_validator("required_skills")
    @classmethod
    def unique_skills(cls, skills):
        if len({skill_key(skill) for skill in skills}) != len(skills):
            raise ValueError("Required skills must be distinct")
        return skills


class Account(AccountInput):
    id: Id


class AssociateInput(BaseModel):
    name: Name
    email: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=254)] | None = None
    current_skills: list[Name] = Field(default_factory=list, max_length=100)
    selected_account_id: Id

    @field_validator("current_skills")
    @classmethod
    def unique_skills(cls, skills):
        by_key = {}
        for skill in skills:
            by_key.setdefault(skill_key(skill), skill)
        return list(by_key.values())

    @field_validator("email")
    @classmethod
    def valid_email(cls, value):
        if value is not None:
            local, at, domain = value.partition("@")
            if not (local and at and domain) or "@" in domain or any(ch.isspace() for ch in value):
                raise ValueError("Enter an email address with a local part and domain")
        return value


class Associate(AssociateInput):
    id: Id


class Resource(BaseModel):
    title: Name
    type: Literal["note", "link"]
    content_or_url: Text


class Gap(BaseModel):
    matched_skills: list[str]
    missing_skills: list[str]
    recommended_resources: dict[str, list[Resource]]


class Question(BaseModel):
    id: Id
    skill: Name
    question_text: Text
    options: list[Name] = Field(min_length=2, max_length=8)


class Submission(BaseModel):
    request_id: UUID
    associate_id: Id
    account_id: Id


class Answer(BaseModel):
    question_id: Id
    selected_option: Annotated[int, Field(strict=True, ge=0)]


class AssessmentInput(Submission):
    answers: list[Answer] = Field(max_length=100)

    @field_validator("answers")
    @classmethod
    def unique_answers(cls, answers):
        if len({answer.question_id for answer in answers}) != len(answers):
            raise ValueError("Each question can be answered once")
        return answers


class Assessment(BaseModel):
    id: Id
    score: float
    topic_scores: dict[str, float]
    weak_topics: list[str]
    recommended_resources: dict[str, list[Resource]]


class InterviewAnswer(BaseModel):
    question: Text
    answer: Text


class InterviewInput(Submission):
    qa_log: list[InterviewAnswer] = Field(min_length=1, max_length=30)
    trainer_score: Score
    feedback: Text


class Interview(InterviewInput):
    id: Id
    created_at: str


INTERVIEW_ROUNDS = 5


class ChatAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    turn: Annotated[int, Field(strict=True, ge=1, le=INTERVIEW_ROUNDS)]
    answer: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1200)]


class ChatReview(BaseModel):
    model_config = ConfigDict(extra="forbid")
    trainer_score: Score
    feedback: Text


class ChatTurn(BaseModel):
    question: str
    answer: str | None = None
    source: Literal["groq", "curated"]


class InterviewChat(BaseModel):
    turns: list[ChatTurn]
    complete: bool


class Readiness(BaseModel):
    status: Literal["Ready", "Needs Improvement"]
    assessment_id: Id | None
    mock_interview_id: Id | None
    assessment_score: float | None
    trainer_score: Score | None
    final_score: float | None
    pass_mark: Score
    topic_scores: dict[str, float]
    matched_skills: list[str]
    weak_topics: list[str]
    recommended_resources: dict[str, list[Resource]]
    missing_evidence: list[Literal["assessment", "mock_interview"]]
    uncovered_topics: list[str]
    core_topics_below_minimum: list[str]
    below_pass_mark: bool | None


class Tip(BaseModel):
    skill: Name
    suggestion: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]


class Tips(BaseModel):
    tips: list[Tip] = Field(max_length=3)


class RevisionTips(Tips):
    source: Literal["groq", "curated"]
    recommended_resources: dict[str, list[Resource]]
