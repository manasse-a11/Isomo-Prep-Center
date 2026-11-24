"""Small pure helpers for the ISOMO Python edition; easy to unit test."""
from __future__ import annotations
from typing import Sequence, Any

def score_answers(answers: Sequence[Any], questions: Sequence[tuple]) -> int:
    if len(answers) != len(questions):
        raise ValueError("Answer count must match question count")
    return sum(answer == question[1][question[2]] for answer, question in zip(answers, questions))

def merge_progress(existing: dict, patch: dict) -> dict:
    """Merge top-level progress buckets; append activity records, replace scalar/bucket values."""
    result = dict(existing or {})
    for key, value in (patch or {}).items():
        if isinstance(value, list) and isinstance(result.get(key), list):
            result[key] = result[key] + value
        elif isinstance(value, dict) and isinstance(result.get(key), dict):
            nested = dict(result[key])
            nested.update(value)
            result[key] = nested
        else:
            result[key] = value
    return result

def make_vocab_options(correct: str, pool: Sequence[str], seed: int = 0, count: int = 4) -> list[str]:
    import random
    candidates = list(dict.fromkeys(x for x in pool if x != correct))
    if len(candidates) < count - 1:
        candidates = candidates * (count // max(len(candidates), 1) + 1)
    choices = [correct] + random.Random(seed).sample(candidates, count - 1)
    random.Random(seed + 101).shuffle(choices)
    return choices

def fluency_level_words(words: Sequence[tuple], level: int, per_level: int = 20) -> list[tuple]:
    """Select deterministic contiguous bank entries. Repetition occurs if the bank is too small."""
    if level < 1:
        raise ValueError("Level must be at least 1")
    start = (level - 1) * per_level
    return [words[i % len(words)] for i in range(start, start + per_level)] if words else []
