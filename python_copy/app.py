import os, random
from datetime import date, datetime
import streamlit as st
from core import score_answers, make_vocab_options, fluency_level_words
try:
 from supabase import create_client
except ImportError: create_client=None
try: import requests
except ImportError: requests=None
st.set_page_config(page_title="ISOMO Prep Center | Python",page_icon="📘",layout="wide")
def cfg(k,d=""):
 try:return st.secrets.get(k,os.getenv(k,d))
 except:return os.getenv(k,d)
URL,KEY,GEMINI=cfg("SUPABASE_URL"),cfg("SUPABASE_ANON_KEY"),cfg("GEMINI_API_KEY")
db=None
if create_client and URL and KEY:
 try:db=create_client(URL,KEY)
 except:pass
st.markdown("""<style>.block-container{max-width:1450px;padding-top:1rem}.hero{padding:1.5rem;border-radius:18px;background:linear-gradient(110deg,#12345d,#2375a8);color:white}.hero h1,.hero p{color:white!important;margin:0}.hero p{margin-top:.5rem}[data-testid=stMetric]{border:1px solid #dce4ed;border-radius:12px;padding:10px}</style>""",unsafe_allow_html=True)
def read(t,n=100,**f):
 if not db:return []
 try:
  q=db.table(t).select("*").limit(n)
  for k,v in f.items():q=q.eq(k,v)
  return q.execute().data or []
 except:return []
def write(t,row):
 if not db:return False
 try:db.table(t).insert(row).execute();return True
 except:return False
def persist():
 if db and user["id"]!="demo":
  try:db.table("python_progress").upsert({"user_id":user["id"],"progress":st.session_state.p,"cohort":user.get("cohort",""),"updated_at":datetime.now().isoformat()}).execute()
  except:st.warning("Progress not synced. Confirm Python tables and RLS.")
def log(area,score=None,details=""):
 st.session_state.activity.append({"area":area,"score":score,"details":details,"date":datetime.now().isoformat()})
 if db and user["id"]!="demo":write("python_activity",{"user_id":user["id"],"activity":area,"score":score,"detail":details,"cohort":user.get("cohort","")})
if "user" not in st.session_state:st.session_state.user=None
if "p" not in st.session_state:st.session_state.p={"det":[],"sat_rw":[],"sat_math":[],"quest":[],"mastered":[],"fluency":{}}
if "activity" not in st.session_state:st.session_state.activity=[]
if "posts" not in st.session_state:st.session_state.posts=[]
if "documents" not in st.session_state:st.session_state.documents=[]
if "tasks" not in st.session_state:st.session_state.tasks=[]
if not st.session_state.user:
 st.markdown('<div class="hero"><h1>ISOMO Prep Center</h1><p>CURIOUS · KIND · ENGAGED</p></div>',unsafe_allow_html=True)
 if not db:
  st.warning("Preview mode: role picker is not secure login.")
  with st.form("preview"):
   email=st.text_input("Email");role=st.selectbox("Preview role",["student","teacher","admin"]);cohort=st.selectbox("Cohort",["Unassigned","I","II","III","IV","V","VI","VII","Isomo Circles","IRIS"]);go=st.form_submit_button("Enter preview")
  if go and email:st.session_state.user={"id":"demo","email":email,"role":role,"cohort":cohort};st.rerun()
 else:
  with st.form("login"):
   email=st.text_input("Email");pw=st.text_input("Password",type="password");go=st.form_submit_button("Sign in")
  if go:
   try:
    u=db.auth.sign_in_with_password({"email":email,"password":pw}).user;meta=u.app_metadata or {}
    st.session_state.user={"id":u.id,"email":u.email,"role":meta.get("role","student"),"cohort":meta.get("cohort","")}
    saved=read("python_progress",1,user_id=u.id)
    if saved:st.session_state.p=saved[0].get("progress") or st.session_state.p
    st.rerun()
   except:st.error("Sign-in failed or account not approved.")
 st.stop()
user=st.session_state.user;role=user["role"]
if db and user["id"]!="demo":
 try:
  db.table("python_progress").upsert({"user_id":user["id"],"progress":st.session_state.p,"cohort":user.get("cohort",""),"updated_at":datetime.now().isoformat()}).execute()
  db.table("python_activity").update({"cohort":user.get("cohort","")}).eq("user_id",user["id"]).execute()
 except:pass
with st.sidebar:
 st.markdown("## 📘 ISOMO");st.caption(user["email"]);st.caption(role.title())
 nav=["Dashboard","DET Prep","SAT World","Game Zone","Library","Fluency Studio","Study Coach","Groups","Progress","System Check"]
 if role in ["teacher","admin"]:nav+=["Teacher Portal","Teacher DMS"]
 if role=="admin":nav+=["Admin"]
 page=st.radio("Menu",nav)
 if st.button("Sign out"):
  if db:
   try:db.auth.sign_out()
   except:pass
  st.session_state.user=None;st.rerun()
VOC=[
 ("METICULOUS","Very careful and precise"),("RESILIENT","Able to recover from difficulty"),("ABUNDANT","Existing in large quantities"),("AMBIGUOUS","Having multiple meanings"),("PERSUASIVE","Able to convince"),("INEVITABLE","Certain to happen"),("SUBSTANTIAL","Large or important"),("DILIGENT","Careful and persistent"),("MITIGATE","Make less severe"),("CONCISE","Brief and clear"),("INFER","Conclude from evidence"),("ADAPT","Adjust to change"),
 ("ANALYZE","Examine closely to understand"),("ASSESS","Evaluate or judge"),("COHERENT","Logical and consistent"),("CONTRAST","Show differences"),("CREDIBLE","Believable and trustworthy"),("DEDUCE","Reach a conclusion logically"),("EMPHASIZE","Give special importance"),("EVIDENT","Clear or easily seen"),("FLUCTUATE","Change irregularly"),("IMPLY","Suggest without stating directly"),("JUSTIFY","Give reasons or evidence"),("NOVEL","New or original"),("PRECISE","Exact and accurate"),("RELEVANT","Closely connected to the topic"),("SIGNIFICANT","Important or meaningful"),("SUSTAIN","Continue over time"),("VALID","Well-founded or acceptable"),("WITHSTAND","Resist or endure"),("COMPREHEND","Understand fully"),("POTENTIAL","Possible capacity for development"),("CONSEQUENCE","Result of an action"),("ELABORATE","Explain in greater detail"),("FUNDAMENTAL","Essential or basic"),("PREDICT","Say what may happen"),("PRIORITIZE","Arrange by importance"),("RESTRICT","Limit or control"),("TRANSFORM","Change greatly"),("UNIQUE","Unlike anything else"),("ACCURATE","Correct and free from errors"),("COLLABORATE","Work together"),("DEVELOP","Grow or improve"),("ESTIMATE","Approximate a value"),("EFFICIENT","Achieve results with little waste"),("INTERPRET","Explain the meaning"),("MAINTAIN","Keep in a condition"),("OBTAIN","Get or acquire"),("REQUIRE","Need or demand"),("STRATEGY","Plan to reach a goal")
]
LIB=[("Abundant","adj","Existing in large quantities","The region has abundant rainfall."),("Concise","adj","Brief but clear","Write a concise summary."),("Diligent","adj","Careful and persistent","A diligent learner practises daily."),("Inevitable","adj","Certain to happen","Change is inevitable."),("Resilient","adj","Able to recover","Resilient people learn from setbacks."),("Substantial","adj","Large or important","There was substantial improvement."),("Mitigate","verb","Make less severe","Trees mitigate heat."),("Persuasive","adj","Convincing","Her argument was persuasive."),("Ambiguous","adj","More than one meaning","The instruction was ambiguous."),("Meticulous","adj","Extremely careful","He kept meticulous notes."),("Infer","verb","Conclude from evidence","We infer the writer's view."),("Adapt","verb","Adjust to change","Learners adapt to new routines.")]
DET=[
 ("Choose the correct sentence.",["The results shows improvement.","The results show improvement.","The result showing improvement."],1,"Plural subject takes show."),
 ("Concise means:",["Brief and clear","Uncertain","Angry"],0,"Concise means brief but clear."),
 ("If she had left earlier, she ___ the bus.",["would catch","would have caught","will caught"],1,"Third conditional uses would have + past participle."),
 ("The method was costly. ___, it was effective.",["Nevertheless","For example","Likewise"],0,"Nevertheless signals contrast."),
 ("The evidence was ___, so the claim was convincing.",["irrelevant","compelling","ordinary"],1,"Compelling means persuasive."),
 ("Mitigate means:",["Make less severe","Make visible","Repeat"],0,"Mitigate means reduce severity."),
 ("Which word is closest to reliable?",["Trustworthy","Temporary","Doubtful"],0,"Reliable means dependable."),
 ("The author ___ that the policy needs revision.",["argue","argues","arguing"],1,"Singular author takes argues."),
 ("Choose the best transition: She studied hard; ___, she passed.",["therefore","although","instead"],0,"Therefore shows result."),
 ("A credible source is generally:",["Trustworthy and supported","Anonymous with no evidence","Always entertaining"],0,"Credible sources can be trusted."),
 ("The opposite of expand is:",["Increase","Contract","Develop"],1,"Contract means become smaller."),
 ("The phrase in contrast signals:",["Similarity","Difference","Conclusion only"],1,"It introduces a difference."),
 ("Choose correct punctuation.",["After the meeting we left.","After the meeting, we left.","After, the meeting we left."],1,"Use a comma after an introductory phrase."),
 ("A conclusion based on evidence is an:",["Inference","Decoration","Interruption"],0,"An inference is a reasoned conclusion."),
 ("Inevitable means:",["Unlikely","Certain to happen","Already forgotten"],1,"Inevitable means certain."),
 ("Which is grammatically correct?",["There are less books.","There are fewer books.","There is fewer books."],1,"Use fewer with countable plural nouns."),
 ("Significant most nearly means:",["Important","Invisible","Unrelated"],0,"Significant means important."),
 ("Which sentence is clearest?",["Due to the fact that it rained, we stayed.","Because it rained, we stayed.","Rain being, stayed."],1,"Prefer direct concise phrasing."),
 ("A paragraph main idea is its:",["Central point","Minor detail","Citation"],0,"The main idea is the central point."),
 ("Despite is used to show:",["Contrast","Cause","Sequence"],0,"Despite introduces contrast.")
]
SATRW=[
 ("The data primarily:",["Support the central claim","Introduce an unrelated idea","Reject evidence"],0,"Identify the claim the evidence supports."),
 ("Which is correct?",["Each student have a book.","Each student has a book.","Each students has books."],1,"Each is singular."),
 ("Undermine most nearly means:",["Weaken","Build","Celebrate"],0,"Undermine means weaken."),
 ("Which transition best shows cause and effect?",["Consequently","Meanwhile","Nevertheless"],0,"Consequently signals a result."),
 ("Choose correctly punctuated sentence.",["The study, however was limited.","The study, however, was limited.","The study however, was limited."],1,"Set however off with commas parenthetically."),
 ("Best combination: The road was icy. The driver slowed.",["The road was icy, so the driver slowed.","The road icy driver slowed.","The driver slowed road icy."],0,"So links cause and result."),
 ("Sustain most nearly means:",["Maintain","Remove","Question"],0,"Sustain means maintain."),
 ("Which choice is most precise?",["Some things changed.","The temperature rose by 4 degrees.","It got different."],1,"Specific measurable wording is precise."),
 ("An analytical tone is usually:",["Evidence-focused","Angry without evidence","Celebratory"],0,"Analytical writing weighs evidence."),
 ("Which sentence has correct agreement?",["The list of items are long.","The list of items is long.","The lists is long."],1,"The subject list is singular."),
 ("Evidence generally strengthens a claim's:",["Credibility","Ambiguity","Randomness"],0,"Evidence strengthens credibility."),
 ("Although introduces:",["Concession or contrast","A definition","A list"],0,"Although introduces concession.")
]
SATM=[
 ("Solve 4x−7=21.",["5","7","8"],1,"Add 7 then divide by 4."),
 ("A $60 item is discounted 25%. Price?",["$15","$45","$50"],1,"60×.75=45."),
 ("If y=3x+2 and x=4, y=?",["10","12","14"],2,"3×4+2=14."),
 ("Area of a rectangle 8 by 5?",["13","40","26"],1,"Multiply length by width."),
 ("If 2x+5=17, x=?",["6","11","12"],0,"Subtract 5 then divide by 2."),
 ("Ratio 3:5 totals 40. Smaller part?",["15","20","25"],0,"Eight parts; three parts equal 15."),
 ("What is 15% of 80?",["8","12","15"],1,"0.15×80=12."),
 ("Slope between (1,2) and (3,6)?",["2","3","4"],0,"Slope=(6−2)/(3−1)=2."),
 ("Solve x²=49 for positive x.",["6","7","8"],1,"Positive square root of 49 is 7."),
 ("Mean of 4,6,8,10?",["6","7","8"],1,"28 divided by 4."),
 ("Circle radius 3. Area?",["6π","9π","12π"],1,"Area is πr²."),
 ("If f(x)=2x−1, f(5)?",["8","9","10"],1,"2(5)−1=9.")
]
def quiz(label,qs,key):
 progress_key="det" if key.startswith("det_") else key
 fullkey="quiz_bank_"+key
 setkey="quiz_set_"+key
 if fullkey not in st.session_state:st.session_state[fullkey]=list(qs)
 if setkey not in st.session_state:st.session_state[setkey]=random.sample(st.session_state[fullkey],min(10,len(st.session_state[fullkey])))
 if st.button("New randomized questions",key="reset_"+key):
  st.session_state[setkey]=random.sample(st.session_state[fullkey],min(10,len(st.session_state[fullkey])))
  st.rerun()
 qs=st.session_state[setkey]
 with st.form("quiz_"+key):
  answers=[]
  for i,q in enumerate(qs):
   st.markdown(f"**{i+1}. {q[0]}**");answers.append(st.radio("Choose",q[1],key=key+str(i),label_visibility="collapsed"))
  submit=st.form_submit_button("Submit practice",type="primary")
 if submit:
  score=score_answers(answers,qs);st.metric("Practice score",f"{score}/{len(qs)}")
  for i,q in enumerate(qs):st.success(f"{i+1}: Correct") if answers[i]==q[1][q[2]] else st.error(f"{i+1}: "+q[3])
  st.session_state.p[progress_key].append({"score":score,"total":len(qs),"date":datetime.now().isoformat()});persist();log(label,score);st.info("Practice score only; not an official assessment.")
if page=="Dashboard":
 st.markdown('<div class="hero"><h1>Welcome to Prep Center</h1><p>Build skills, track progress and stay curious.</p></div>',unsafe_allow_html=True)
 p=st.session_state.p;c=st.columns(4);c[0].metric("Activities",len(st.session_state.activity));c[1].metric("Words mastered",len(set(p["mastered"])));c[2].metric("DET practices",len(p["det"]));c[3].metric("SAT practice",len(p["sat_rw"])+len(p["sat_math"]))
 for title,desc in [("DET Prep","Reading, writing, listening and speaking"),("SAT World","Academic reading and maths"),("Game Zone","Vocabulary challenge games"),("Library","Words and examples"),("Fluency Studio","Contextual word practice"),("Study Coach","AI tutoring")]:
  with st.container(border=True):st.markdown("### "+title);st.write(desc)
elif page=="DET Prep":
 st.title("DET Skills")
 tabs=st.tabs(["Reading practice","Writing","Listen & type","Speaking","Mixed checkpoint","Adaptive 45-minute mock"])
 with tabs[0]:quiz("DET reading",DET,"det_read")
 with tabs[1]:
  writing_prompt="Describe a skill you learned and how you developed it."
  st.write("Prompt: "+writing_prompt)
  draft=st.text_area("Your writing",height=220,key="det_writing_draft")
  if st.button("Submit writing for teacher review",key="det_writing_submit"):
   if len(draft.strip())<20:st.warning("Write at least 20 characters before submitting.")
   else:
    submission={"type":"writing","prompt":writing_prompt,"response":draft.strip(),"word_count":len(draft.split()),"submitted_at":datetime.now().isoformat(),"review_status":"Awaiting teacher review","teacher_feedback":""}
    st.session_state.p.setdefault("det_submissions",[]).append(submission);persist();log("DET writing submission",None,str(submission["word_count"])+" words");st.success("Writing saved to your progress and made available to your cohort teacher. It is not automatically scored.")
 with tabs[2]:
  sentence="Learning consistently is more effective than studying only before an examination."
  if st.button("Play sample"):st.components.v1.html(f'<button onclick="let u=new SpeechSynthesisUtterance({sentence!r});u.lang="en-US";speechSynthesis.speak(u)">Play audio</button>',height=45)
  typed=st.text_input("Type what you hear")
  if st.button("Compare"):st.write("Target:",sentence);st.write("Your transcription:",typed);log("DET listening")
 with tabs[3]:
  speaking_prompt="Discuss whether technology improves education."
  st.write("Prompt: "+speaking_prompt)
  st.caption("Record yourself separately, then paste a transcript or speaking notes below. This prototype does not capture or score audio.")
  transcript=st.text_area("Speaking transcript / notes",height=160,key="det_speaking_transcript")
  if st.button("Save speaking evidence for teacher review",key="det_speaking_submit"):
   if len(transcript.strip())<20:st.warning("Add at least 20 characters of transcript or speaking notes.")
   else:
    submission={"type":"speaking","prompt":speaking_prompt,"response":transcript.strip(),"word_count":len(transcript.split()),"submitted_at":datetime.now().isoformat(),"review_status":"Awaiting teacher review","teacher_feedback":""}
    st.session_state.p.setdefault("det_submissions",[]).append(submission);persist();log("DET speaking evidence",None,str(submission["word_count"])+" words");st.success("Speaking evidence saved to your progress for teacher review. It is not automatically scored.")
 with tabs[4]:quiz("DET mixed checkpoint",DET,"det_mixed")
 with tabs[5]:
  from det_engine import QUESTION_BANK, start_assessment, next_question, record_answer, finish_assessment, is_expired
  st.write("45-minute original adaptive practice assessment · up to 30 items")
  st.warning("Practice indicator only—not an official DET test or score conversion. This multiple-choice prototype does not automatically assess speaking or extended writing.")
  if "det_mock" not in st.session_state:st.session_state.det_mock=None
  mock=st.session_state.det_mock
  if mock and mock.get("status")=="in_progress":
   @st.fragment(run_every="1s")
   def _det_mock_clock():
    left=max(0,int((datetime.fromisoformat(mock["deadline"])-datetime.now().astimezone()).total_seconds()))
    st.metric("Time remaining",f"{left//60:02d}:{left%60:02d}")
    if left<=0 and mock.get("status")=="in_progress":
     finish_assessment(mock);st.session_state.det_mock=mock
     st.session_state.p.setdefault("det_assessments",[]).append(mock);persist();log("DET adaptive mock",mock["result"]["percentage"],"Timed completion");st.rerun()
   _det_mock_clock()
   remaining=max(0,int((datetime.fromisoformat(mock["deadline"])-datetime.now().astimezone()).total_seconds()))
   st.progress(min(1.0,len(mock["answers"])/20))
   if is_expired(mock):
    finish_assessment(mock);st.session_state.det_mock=mock
    st.session_state.p.setdefault("det_assessments",[]).append(mock);persist();log("DET adaptive mock",mock["result"]["percentage"],"Timed completion");st.rerun()
   q=next(q for q in QUESTION_BANK if q["id"]==mock["question_ids"][-1])
   st.caption(f"Question {len(mock['answers'])+1} · {q['skill'].replace('_',' ').title()} · Difficulty {q['level']}/3")
   st.subheader(q["prompt"])
   choice=st.radio("Select one answer",q["choices"],key="detmock_choice_"+q["id"])
   if st.button("Submit answer and continue",type="primary",key="detmock_submit_"+q["id"]):
    record_answer(mock,q,q["choices"].index(choice))
    nxt=next_question(mock)
    if nxt:mock["question_ids"].append(nxt["id"])
    if len(mock["answers"])>=20 or nxt is None:
     finish_assessment(mock);st.session_state.p.setdefault("det_assessments",[]).append(mock);persist();log("DET adaptive mock",mock["result"]["percentage"],"Completed")
    st.session_state.det_mock=mock;st.rerun()
   st.caption("Results stay hidden until completion. The deadline is enforced on the next interaction.")
  elif mock and mock.get("status")=="completed":
   result=mock["result"];st.success("Assessment completed")
   st.metric("Practice accuracy",f"{result['percentage']}%")
   st.write(f"Correct: {result['correct']} / {result['answered']}")
   st.dataframe([{"Skill":k.replace("_"," ").title(),"Correct":v["correct"],"Answered":v["answered"],"Accuracy":f"{v['percentage']}%"} for k,v in result["skill_breakdown"].items()],use_container_width=True,hide_index=True)
   st.info(result["interpretation"])
   if st.button("Start a new mock"):st.session_state.det_mock=None;st.rerun()
  else:
   st.write("Complete at least 20 items to submit early. Otherwise, the assessment closes at 45 minutes.")
   if st.button("Start 45-minute assessment",type="primary"):
    st.session_state.det_mock=start_assessment();st.rerun()

elif page=="SAT World":
 st.title("SAT World")
 a,b,c,d=st.tabs(["Reading & Writing","Maths","SAT Quest","Vocabulary"])
 with a:quiz("SAT R&W",SATRW,"sat_rw")
 with b:quiz("SAT Maths",SATM,"sat_math")
 with c:
  stages=["Foundation","Skill Builder","Challenge","Mastery"];idx=len(st.session_state.p["quest"]);stage=min(idx,3);q=(SATRW+SATM)[idx%len(SATRW+SATM)]
  st.progress((stage+1)/4);st.subheader(stages[stage]);st.write(q[0]);ans=st.radio("Answer",q[1],key="quest"+str(idx))
  if st.button("Complete stage"):
   if ans==q[1][q[2]]:st.success("Stage passed");st.session_state.p["quest"].append({"stage":stages[stage],"date":datetime.now().isoformat()});persist();log("SAT Quest",1,stages[stage]);st.rerun()
   else:st.error(q[3])
  st.caption("Quest is practice progress, separate from official scores.")
 with d:
  word=st.selectbox("Word",[x[0] for x in VOC]);st.write(dict(VOC)[word])
  if st.button("Mark mastered"):st.session_state.p["mastered"].append(word);persist();st.success("Saved")
elif page=="Game Zone":
 st.title("Vocabulary Game")
 if "game" not in st.session_state:st.session_state.game=0
 word,meaning=VOC[st.session_state.game%len(VOC)];opts=make_vocab_options(meaning,[v for w,v in VOC],st.session_state.game,4)
 st.header(word);choice=st.radio("Meaning",opts,key="gameans"+str(st.session_state.game))
 if st.button("Check"):
  if choice==meaning:st.success("Correct!");st.session_state.p["mastered"].append(word);st.session_state.game+=1;persist();log("Vocabulary game",1,word);st.rerun()
  else:st.error("Try again.")
 st.metric("Mastered",len(set(st.session_state.p["mastered"])))
elif page=="Library":
 st.title("Vocabulary Library");search=st.text_input("Search")
 for w,k,d,e in LIB:
  if search.lower() in (w+d+e).lower():
   with st.expander(w+" · "+k):st.write(d);st.caption(e)
   if st.button("Master word",key="word"+w):st.session_state.p["mastered"].append(w);persist()
elif page=="Fluency Studio":
 st.title("ISOMO Fluency Studio");level=st.slider("Level",1,100,1);words=fluency_level_words(VOC,level,20)
 for w,m in words:
  with st.expander(w):st.write(m);st.text_input("Write a sentence",key=f"sent{level}{w}")
 if st.button("Complete level"):st.session_state.p["fluency"][str(level)]={"done":True,"date":datetime.now().isoformat()};persist();log("Fluency level",level);st.success("Level saved. Full non-repeating 2,000-word curriculum remains to be added.")
elif page=="Study Coach":
 st.title("AI Study Coach");prompt=st.text_area("Question")
 if st.button("Ask Coach",disabled=not prompt.strip()):
  if not GEMINI or not requests:st.warning("Configure Gemini key and requests package.")
  else:
   try:
    r=requests.post("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",params={"key":GEMINI},json={"contents":[{"parts":[{"text":"Tutor learners clearly with an example and a follow-up practice question. "+prompt}]}]},timeout=30);r.raise_for_status();st.markdown(r.json()["candidates"][0]["content"]["parts"][0]["text"]);log("AI Coach")
   except:st.error("Coach temporarily unavailable.")
elif page=="Groups":
 st.title("Groups & Community")
 with st.form("post"):topic=st.text_input("Topic");message=st.text_area("Message");send=st.form_submit_button("Publish")
 if send and topic and message:
  post={"topic":topic,"message":message,"author":user["email"]};st.session_state.posts.insert(0,post)
  if user["id"]!="demo":write("python_community_posts",{"user_id":user["id"],"topic":topic,"message":message})
 stored_posts=read("python_community_posts",100) if user["id"]!="demo" else []
 shown_posts=st.session_state.posts+stored_posts
 for post in shown_posts:
  with st.container(border=True):st.markdown("**"+post.get("topic","") +"**");st.write(post.get("message",""));st.caption(post.get("author",post.get("user_id","Member")))
elif page=="Progress":
 st.title("Progress report");p=st.session_state.p;cols=st.columns(5);cols[0].metric("DET",len(p["det"]));cols[1].metric("SAT R&W",len(p["sat_rw"]));cols[2].metric("SAT Maths",len(p["sat_math"]));cols[3].metric("Quest",len(p["quest"]));cols[4].metric("Words",len(set(p["mastered"])))
 rows=[]
 for key in ["det","sat_rw","sat_math","quest"]:
  rows += [{"Area":key,"Score":x.get("score",x.get("stage","complete")),"Date":x.get("date","")} for x in p[key]]
 if rows:
  st.dataframe(rows,use_container_width=True,hide_index=True)
  import pandas as pd
  st.download_button("Download progress CSV",pd.DataFrame(rows).to_csv(index=False),"isomo-practice-progress.csv","text/csv")
 st.caption("Practice records are separate from official assessment results.")
elif page=="Teacher Portal":
 if role not in ["teacher","admin"]:st.error("Teacher access required.");st.stop()
 st.title("Teacher progress overview");records=read("python_progress",300);activity=read("python_activity",500);st.metric("Learner progress rows",len(records))
 overview=[];submissions=[]
 for row in records:
  pr=row.get("progress") or {}
  overview.append({"Learner ID":str(row.get("user_id",""))[:8],"Cohort":row.get("cohort",""),"DET practices":len(pr.get("det",[])),"DET mocks":len(pr.get("det_assessments",[])),"DET writing/speaking":len(pr.get("det_submissions",[])),"SAT R&W":len(pr.get("sat_rw",[])),"SAT Maths":len(pr.get("sat_math",[])),"Quest stages":len(pr.get("quest",[])),"Words mastered":len(set(pr.get("mastered",[])))})
  for item in pr.get("det_submissions",[]):
   submissions.append({"Learner ID":str(row.get("user_id",""))[:8],"Cohort":row.get("cohort",""),**item})
 if overview:st.dataframe(overview,use_container_width=True,hide_index=True)
 if submissions:
  st.subheader("DET writing & speaking evidence")
  st.caption("Read-only teacher view in this release. Feedback entry and review-status updates are not yet enabled.")
  st.dataframe(submissions,use_container_width=True,hide_index=True)
 if activity:st.dataframe(activity,use_container_width=True,hide_index=True)
 st.caption("Database RLS scopes teachers to their cohort. Names are not exposed in this Python edition yet.")
elif page=="Teacher DMS":
 if role not in ["teacher","admin"]:st.error("Teacher access required.");st.stop()
 st.title("Document Management")
 tab1,tab2=st.tabs(["Register","Tasks"])
 with tab1:
  with st.form("doc"):
   title=st.text_input("Title");kind=st.selectbox("Category",["Teaching","Assessment","Policy","Admin","Other"]);owner=st.text_input("Owner");link=st.text_input("File link");review=st.date_input("Review date");notes=st.text_area("Notes");save=st.form_submit_button("Save")
  if save and title:
   rec={"title":title,"category":kind,"owner":owner,"link":link,"review":review.isoformat(),"notes":notes};st.session_state.documents.append(rec)
   if user["id"]!="demo":write("python_documents",{"created_by":user["id"],"title":title,"category":kind,"owner":owner,"link":link,"review":review.isoformat(),"notes":notes})
  stored=read("python_documents",200) if user["id"]!="demo" else []
  shown=st.session_state.documents+stored
  if shown:st.dataframe(shown,use_container_width=True,hide_index=True)
 with tab2:
  with st.form("task"):
   task=st.text_input("Action");assigned=st.text_input("Assignee");due=st.date_input("Due date");priority=st.selectbox("Priority",["Low","Medium","High"]);add=st.form_submit_button("Add")
  if add and task:
   rec={"task":task,"assignee":assigned,"due":due.isoformat(),"priority":priority,"status":"Not started"};st.session_state.tasks.append(rec)
   if user["id"]!="demo":write("python_document_tasks",{"created_by":user["id"],**rec})
  stored_tasks=read("python_document_tasks",200) if user["id"]!="demo" else []
  task_rows=st.session_state.tasks+stored_tasks
  if task_rows:st.dataframe(task_rows,use_container_width=True,hide_index=True)
elif page=="System Check":
 st.title("Python Edition System Check")
 st.caption("Diagnostics show whether configuration and the Python-specific database tables are available to your current signed-in account.")
 checks=[]
 checks.append({"Service":"Supabase client","Status":"Connected" if db else "Not configured","Details":"Client initialized" if db else "Set SUPABASE_URL and SUPABASE_ANON_KEY"})
 checks.append({"Service":"Gemini Study Coach","Status":"Configured" if GEMINI and requests else "Unavailable","Details":"Key and requests package detected" if GEMINI and requests else "Set GEMINI_API_KEY and install requests"})
 checks.append({"Service":"User session","Status":"Authenticated" if user["id"]!="demo" else "Demo only","Details":"Supabase-authenticated" if user["id"]!="demo" else "Preview session is local and is not secure"})
 if db and user["id"]!="demo":
  for table in ["python_progress","python_activity","python_community_posts","python_documents","python_document_tasks"]:
   try:db.table(table).select("*").limit(1).execute();checks.append({"Service":table,"Status":"Accessible","Details":"Query permitted under current RLS"})
   except Exception as exc:checks.append({"Service":table,"Status":"Unavailable","Details":str(exc)[:180]})
 else:
  for table in ["python_progress","python_activity","python_community_posts","python_documents","python_document_tasks"]:
   checks.append({"Service":table,"Status":"Not tested","Details":"Sign in through Supabase to check table access"})
 st.dataframe(checks,use_container_width=True,hide_index=True)
 st.info("A successful table query does not verify every RLS permission or the complete application workflow. Run the dedicated tests and a real learner/teacher account test before public use.")
elif page=="Admin":
 if role!="admin":st.error("Admin access only.");st.stop()
 st.title("Admin preview");st.info("User approval, archive/restore and purge must be handled by secure backend admin controls; this Python version does not implement privileged actions.")
st.divider();st.caption("Python edition · separate from React production.")
