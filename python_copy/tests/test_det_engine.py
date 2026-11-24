from datetime import datetime,timedelta,timezone
import pytest
from python_copy.det_engine import QUESTION_BANK,MIN_ITEMS,start_assessment,next_question,record_answer,finish_assessment,is_expired

def test_bank_structure_and_coverage():
    assert len(QUESTION_BANK)>=24
    assert {q["skill"] for q in QUESTION_BANK}=={"reading","language_use","vocabulary","listening_comprehension"}
    assert {q["level"] for q in QUESTION_BANK}=={1,2,3}
    assert all(len(q["choices"])>=3 and 0<=q["answer"]<len(q["choices"]) for q in QUESTION_BANK)

def test_timer_and_expiry():
    now=datetime(2026,1,1,tzinfo=timezone.utc); s=start_assessment(now=now,seed=1)
    assert datetime.fromisoformat(s["deadline"])-now==timedelta(minutes=45)
    assert not is_expired(s,now) and is_expired(s,now+timedelta(minutes=46))

def test_no_result_until_minimum_and_adaptive_completion():
    now=datetime(2026,1,1,tzinfo=timezone.utc); s=start_assessment(now=now,seed=3)
    bank={q["id"]:q for q in QUESTION_BANK}; q=bank[s["question_ids"][0]]
    with pytest.raises(ValueError): finish_assessment(s,now=now)
    record_answer(s,q,q["answer"]); assert s["ability"]>2
    while len(s["answers"])<MIN_ITEMS:
        q=next_question(s); assert q and q["id"] not in s["question_ids"]
        s["question_ids"].append(q["id"]); record_answer(s,q,q["answer"])
    result=finish_assessment(s,now=now)
    assert result["status"]=="completed" and result["result"]["answered"]==MIN_ITEMS
    assert "Not an official DET score" in result["result"]["interpretation"]
    with pytest.raises(ValueError): record_answer(result,q,q["answer"])

def test_time_expiry_allows_partial_completion():
    now=datetime(2026,1,1,tzinfo=timezone.utc); s=start_assessment(now=now)
    finish_assessment(s,now=now+timedelta(minutes=46))
    assert s["result"]["answered"]==0
