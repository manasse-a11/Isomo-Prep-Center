"""Original adaptive DET-style practice mock; not an official DET or score converter."""
from datetime import datetime, timedelta, timezone
import random

MOCK_MINUTES=45
MIN_ITEMS=20
MAX_ITEMS=30
QUESTION_BANK=[
{"id":"r1","skill":"reading","level":1,"prompt":"Choose the correct sentence.","choices":["The results shows progress.","The results show progress.","The results showing progress."],"answer":1,"explanation":"A plural subject takes 'show'."},
{"id":"r2","skill":"reading","level":2,"prompt":"A library's visits rose after evening hours began. What is best supported?","choices":["Evening hours may have improved access.","Everyone prefers evenings.","Morning hours are unnecessary."],"answer":0,"explanation":"This is the cautious conclusion supported by the evidence."},
{"id":"r3","skill":"reading","level":3,"prompt":"A claim is plausible but insufficiently evidenced. What does this mean?","choices":["It is impossible.","It is reasonable but not yet proven.","It is fully confirmed."],"answer":1,"explanation":"Plausible means reasonable; evidence is still insufficient."},
{"id":"r4","skill":"reading","level":1,"prompt":"'Concise' means:","choices":["Brief and clear","Uncertain","Angry"],"answer":0,"explanation":"Concise means brief but clear."},
{"id":"r5","skill":"reading","level":2,"prompt":"The sample was small; ___, interpret its findings cautiously.","choices":["therefore","similarly","meanwhile"],"answer":0,"explanation":"Therefore signals a consequence."},
{"id":"r6","skill":"reading","level":3,"prompt":"A counterclaim presents:","choices":["An opposing position","The introduction again","Unrelated facts"],"answer":0,"explanation":"A counterclaim acknowledges an opposing view."},
{"id":"w1","skill":"language_use","level":1,"prompt":"Choose the correct sentence.","choices":["Each learner have a notebook.","Each learner has a notebook.","Each learners has a notebook."],"answer":1,"explanation":"'Each learner' is singular."},
{"id":"w2","skill":"language_use","level":2,"prompt":"Choose the correct punctuation.","choices":["The report, however was incomplete.","The report, however, was incomplete.","The report however, was incomplete."],"answer":1,"explanation":"A parenthetical however takes commas."},
{"id":"w3","skill":"language_use","level":3,"prompt":"Choose the clearest revision.","choices":["The results were kind of better.","The results improved by 12 percent.","Things got more good."],"answer":1,"explanation":"Specific measurable wording is precise."},
{"id":"w4","skill":"language_use","level":1,"prompt":"If she had studied, she ___ the test.","choices":["would pass","would have passed","will passed"],"answer":1,"explanation":"Third conditional: would have + past participle."},
{"id":"w5","skill":"language_use","level":2,"prompt":"The committee ___ its recommendation tomorrow.","choices":["announce","announces","announcing"],"answer":1,"explanation":"Committee is singular in this sentence."},
{"id":"w6","skill":"language_use","level":3,"prompt":"Which uses a semicolon correctly?","choices":["The data were limited; the conclusion remained tentative.","The data; were limited the conclusion.","The data were; limited."],"answer":0,"explanation":"A semicolon joins related independent clauses."},
{"id":"v1","skill":"vocabulary","level":1,"prompt":"'Resilient' means:","choices":["Able to recover","Easily confused","Expensive"],"answer":0,"explanation":"Resilient means able to recover."},
{"id":"v2","skill":"vocabulary","level":2,"prompt":"'Mitigate' means:","choices":["Make less severe","Make visible","Repeat"],"answer":0,"explanation":"Mitigate means reduce severity."},
{"id":"v3","skill":"vocabulary","level":3,"prompt":"'Ambivalent' describes someone who:","choices":["Has mixed feelings","Has no information","Is certain"],"answer":0,"explanation":"Ambivalent means having conflicting feelings."},
{"id":"v4","skill":"vocabulary","level":1,"prompt":"'Abundant' means:","choices":["Plentiful","Hard to find","Finished"],"answer":0,"explanation":"Abundant means existing in large quantities."},
{"id":"v5","skill":"vocabulary","level":2,"prompt":"'Substantiate' a claim means to:","choices":["Support it with evidence","Hide it","Change its topic"],"answer":0,"explanation":"Substantiate means provide supporting evidence."},
{"id":"v6","skill":"vocabulary","level":3,"prompt":"'Ubiquitous' means:","choices":["Present almost everywhere","Rarely discussed","Newly invented"],"answer":0,"explanation":"Ubiquitous means found almost everywhere."},
{"id":"l1","skill":"listening_comprehension","level":1,"prompt":"Audio-style prompt: 'The meeting moved from Tuesday to Thursday.' When is it now?","choices":["Tuesday","Thursday","Friday"],"answer":1,"explanation":"The new day is Thursday."},
{"id":"l2","skill":"listening_comprehension","level":2,"prompt":"A journey expected to take an hour took 30 minutes longer. Total time?","choices":["30 minutes","60 minutes","90 minutes"],"answer":2,"explanation":"60 plus 30 is 90 minutes."},
{"id":"l3","skill":"listening_comprehension","level":3,"prompt":"A later sample did not reproduce an initially promising trend. What follows?","choices":["The early result needs verification.","The trend is certain.","No sample was collected."],"answer":0,"explanation":"The initial finding is less conclusive."},
{"id":"l4","skill":"listening_comprehension","level":1,"prompt":"'Submit the form before noon.' What is the deadline?","choices":["After lunch","Before 12 p.m.","End of week"],"answer":1,"explanation":"Noon is 12 p.m."},
{"id":"l5","skill":"listening_comprehension","level":2,"prompt":"'The workshop is free, but registration is required.' What must you do?","choices":["Pay at the door","Register","Bring an instructor"],"answer":1,"explanation":"Registration is required."},
{"id":"l6","skill":"listening_comprehension","level":3,"prompt":"'We cannot attribute the improvement to the new schedule alone.' Meaning?","choices":["Other factors may have contributed.","The schedule had no effect.","There was no improvement."],"answer":0,"explanation":"The speaker cautions that other causes may exist."}
]

def _now(now=None):
    return now or datetime.now(timezone.utc)

def start_assessment(now=None,duration_minutes=MOCK_MINUTES,seed=None,bank=None):
    bank=list(bank or QUESTION_BANK)
    if not bank: raise ValueError("Question bank cannot be empty")
    current=_now(now)
    first_pool=[q for q in bank if q.get("level")==2] or bank
    first=random.Random(seed).choice(first_pool)
    return {"status":"in_progress","started_at":current.isoformat(),"deadline":(current+timedelta(minutes=duration_minutes)).isoformat(),"duration_minutes":duration_minutes,"question_ids":[first["id"]],"answers":{},"ability":2.0,"skill_stats":{},"seed":seed}

def is_expired(session,now=None):
    return _now(now)>=datetime.fromisoformat(session["deadline"])

def next_question(session,bank=None):
    bank=list(bank or QUESTION_BANK); seen=set(session["question_ids"])
    if len(seen)>=min(MAX_ITEMS,len(bank)): return None
    skills=list(dict.fromkeys(q["skill"] for q in bank))
    stats=session.get("skill_stats",{})
    skill=min(skills,key=lambda s:(stats.get(s,{}).get("seen",0),s))
    level=max(1,min(3,round(session.get("ability",2.0))))
    pool=[q for q in bank if q["id"] not in seen and q["skill"]==skill and q["level"]==level]
    if not pool: pool=[q for q in bank if q["id"] not in seen and q["skill"]==skill]
    if not pool: pool=[q for q in bank if q["id"] not in seen]
    return sorted(pool,key=lambda q:q["id"])[0] if pool else None

def record_answer(session,question,answer_index):
    if session.get("status")!="in_progress": raise ValueError("Assessment is not in progress")
    if question["id"] in session["answers"]: raise ValueError("Question already answered")
    if not isinstance(answer_index,int) or not 0<=answer_index<len(question["choices"]): raise ValueError("Invalid answer")
    correct=answer_index==question["answer"]
    stats=session.setdefault("skill_stats",{}).setdefault(question["skill"],{"seen":0,"correct":0})
    stats["seen"]+=1; stats["correct"]+=int(correct)
    session["answers"][question["id"]]={"choice":answer_index,"correct":correct}
    session["ability"]=max(1.0,min(3.0,session.get("ability",2.0)+(0.18 if correct else -0.18)))
    return session

def finish_assessment(session,now=None,force=False,bank=None):
    if session.get("status")!="in_progress": raise ValueError("Assessment is not in progress")
    if not force and not is_expired(session,now) and len(session["answers"])<MIN_ITEMS:
        raise ValueError(f"Complete at least {MIN_ITEMS} items or wait for the time limit")
    source={q["id"]:q for q in (bank or QUESTION_BANK)}
    correct=sum(1 for qid,a in session["answers"].items() if qid in source and a["choice"]==source[qid]["answer"])
    total=len(session["answers"])
    session["status"]="completed"; session["completed_at"]=_now(now).isoformat()
    session["result"]={"correct":correct,"answered":total,"percentage":round(100*correct/total,1) if total else 0.0,"skill_breakdown":{s:{"correct":v["correct"],"answered":v["seen"],"percentage":round(100*v["correct"]/v["seen"],1)} for s,v in session.get("skill_stats",{}).items()},"interpretation":"Practice indicator only. Not an official DET score or validated score conversion."}
    return session
