import ast
from pathlib import Path
from python_copy.core import score_answers, merge_progress, make_vocab_options, fluency_level_words

ROOT = Path(__file__).resolve().parents[1]

def test_app_and_core_parse():
    for file in (ROOT / "app.py", ROOT / "core.py"):
        ast.parse(file.read_text(encoding="utf-8"))

def test_original_question_banks_have_minimum_coverage():
    tree=ast.parse((ROOT/"app.py").read_text(encoding="utf-8"))
    sizes={}
    for node in tree.body:
        if isinstance(node,ast.Assign) and len(node.targets)==1 and isinstance(node.targets[0],ast.Name) and node.targets[0].id in {"DET","SATRW","SATM","VOC"}:
            sizes[node.targets[0].id]=len(node.value.elts)
    assert sizes["DET"]>=20
    assert sizes["SATRW"]>=10
    assert sizes["SATM"]>=10
    assert sizes["VOC"]>=40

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

def test_fluency_level_has_no_internal_duplicates_with_sufficient_bank():
    bank=[(str(i),str(i)) for i in range(50)]
    for level in (1,2):
        selected=fluency_level_words(bank,level,20)
        assert len(selected)==20 and len(set(selected))==20

def test_schema_has_rls_and_role_gate():
    sql=(ROOT/"schema.sql").read_text(encoding="utf-8").lower()
    assert "enable row level security" in sql
    assert "auth.uid()" in sql
    assert "teacher" in sql and "admin" in sql\n    assert "cohort" in sql and "teacher cohort read" in sql
