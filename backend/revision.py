import json
import logging
from itertools import islice
from time import monotonic

from groq import APIError
from pydantic import ValidationError

from schemas import Tips, skill_key

log = logging.getLogger(__name__)
# Groq validates the structure. Pydantic and the catalog enforce the local bounds.
TIP_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["tips"],
    "properties": {
        "tips": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["skill", "suggestion"],
                "properties": {"skill": {"type": "string"}, "suggestion": {"type": "string"}},
            },
        },
    },
}


def revision_tips(client, model, resources):
    eligible = dict(islice(
        ((skill_key(skill), skill) for skill, entries in resources.items() if entries), 3
    ))
    if client and eligible:
        started = monotonic()
        try:
            result = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": (
                        "For each supplied technology, give one concrete study exercise in plain text. "
                        "Use the exact technology key as the skill. Each exercise must be at most 300 characters."
                    )},
                    {"role": "user", "content": json.dumps(list(eligible))},
                ],
                max_completion_tokens=500,
                response_format={
                    "type": "json_schema",
                    "json_schema": {"name": "revision_tips", "strict": True, "schema": TIP_SCHEMA},
                },
            )
            if result.choices and result.choices[0].finish_reason == "stop":
                tips = Tips.model_validate_json(result.choices[0].message.content or "").tips
                if len(tips) == len(eligible) and {tip.skill for tip in tips} == eligible.keys():
                    log.info("Groq revision tips succeeded in %.2fs", monotonic() - started)
                    by_skill = {tip.skill: tip.suggestion for tip in tips}
                    return {
                        "source": "groq",
                        "tips": [
                            {"skill": label, "suggestion": by_skill[key]} for key, label in eligible.items()
                        ],
                        "recommended_resources": resources,
                    }
            log.info("Groq returned unusable revision tips in %.2fs", monotonic() - started)
        except (APIError, ValidationError) as error:
            log.info("Groq revision tips failed in %.2fs (%s)", monotonic() - started, type(error).__name__)

    tips = [
        {"skill": skill, "suggestion": f"Review {entries[0]['title']} and explain one example in your own words."}
        for skill, entries in islice(((skill, entries) for skill, entries in resources.items() if entries), 3)
    ]
    return {"source": "curated", "tips": tips, "recommended_resources": resources}
