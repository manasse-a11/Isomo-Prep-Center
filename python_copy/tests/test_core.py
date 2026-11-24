import ast
from pathlib import Path
from python_copy.core import score_answers, merge_progress, make_vocab_options, fluency_level_words

ROOT = Path(__file__).resolve().parents[1]

def test_app_and_core_parse():
    for file in (ROOT / "app.py", ROOT / "core.py"):
        ast.parse(file.read_text(encoding="utf-8"))

def test_quiz_scoring_and_mismatch():
    questions=[("Q",["a","b"],1,"feedback")]
    assert score_answers(["b"],questions)==1
    assert score_answers(["a"],questions)==0
    try: score_answers([],questions)
    except ValueError: pass
    else: assert False, "must reject mismatched answer counts"

def test_progress_merge_preserves_buckets():
    old={"det":[{"score":2}],"fluency":{"1":True},"mastered":["A"]}
    new=merge_progress(old,{"det":[{"score":3}],"fluency":{"2":True},"mastered":["B"]})
    assert new["det"]==[{"score":2},{"score":3}]
    assert new["fluency"]=={"1":True,"2":True}
    assert new["mastered"]==["A","B"]
    assert old["det"]==[{"score":2}]

def test_options_include_answer_and_unique_choices():
    choices=make_vocab_options("right",["right","wrong","other","third"],42)
    assert len(choices)==4 and len(set(choices))==4 and "right" in choices

def test_level_words_are_deterministic_and_offset():
    bank=[("A","a"),("B","b"),("C","c"),("D","d")]
    assert fluency_level_words(bank,1,2)==[("A","a"),("B","b")]
    assert fluency_level_words(bank,2,2)==[("C","c"),("D","d")]
    assert fluency_level_words(bank,3,2)==[("A","a"),("B","b")]

def test_schema_has_rls_and_role_gate():
    sql=(ROOT/"schema.sql").read_text(encoding="utf-8").lower()
    assert "enable row level security" in sql
    assert "auth.uid()" in sql
    assert "teacher" in sql and "admin" in sql
