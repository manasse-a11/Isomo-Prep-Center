import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, ExternalLink, PlayCircle, Target } from 'lucide-react';
import './SATMaths.css';

type Question = { prompt:string; choices:string[]; answer:number; explanation:string };
type Skill = { id:string; domain:string; title:string; level:string; lesson:string[]; example:string; question:Question; video:string };
const skills:Skill[] = [
 {id:'linear',domain:'Algebra',title:'Linear equations in one variable',level:'Intermediate',lesson:['SAT algebra problems often hide the equation inside a context or require several operations before the variable is isolated. Translate the relationship first, then preserve equality at every step.','Distribute before combining like terms when useful. If variables appear on both sides, collect variable terms on one side and constants on the other. Check the final value in the original equation.'],example:'A repair service charges a fixed call-out fee of $38 plus $24 per hour. A customer receives a bill of $182 before tax. The equation 38 + 24h = 182 models the bill. Subtract 38: 24h = 144. Divide by 24: h = 6 hours.',question:{prompt:'For what value of x is 3(2x − 5) + 4 = 5x + 13?',choices:['18','22','24','28'],answer:2,explanation:'Distribute: 6x − 15 + 4 = 5x + 13, so 6x − 11 = 5x + 13. Subtract 5x and add 11: x = 24.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+linear+equations+short+lesson'},
 {id:'systems',domain:'Algebra',title:'Systems of linear equations',level:'Advanced',lesson:['A system models two constraints that must hold at the same time. Its solution is the intersection of the two relationships. SAT questions may ask for a variable, an intersection, or the condition for no or infinitely many solutions.','Use substitution when one equation isolates a variable. Use elimination when coefficients can be made opposites. For parameter questions, compare slopes and intercepts: equal slopes with different intercepts means no solution; identical equations mean infinitely many.'],example:'A school sells 140 tickets. Adult tickets cost $12 and student tickets cost $7, producing $1,330. Let a and s be the ticket counts: a + s = 140 and 12a + 7s = 1,330. Substituting s = 140 − a gives 5a = 350, so a = 70 and s = 70.',question:{prompt:'The system 3x + 2y = 19 and x − y = 1 has solution (x,y). What is the value of x?',choices:['3','16/5','21/5','5'],answer:2,explanation:'From x − y = 1, x = y + 1. Substitute: 3(y + 1) + 2y = 19, so 5y = 16 and y = 16/5. Thus x = 21/5.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+systems+of+equations+lesson'},
 {id:'functions',domain:'Advanced Math',title:'Functions and function notation',level:'Intermediate',lesson:['A function assigns exactly one output to each permitted input. SAT questions test evaluation, equivalent representations, domain restrictions, and the meaning of parameters in a model.','When a function is defined by a formula, substitute the entire input using parentheses. When it is defined by a table or context, track the input and output variables and their units.'],example:'A water tank contains 180 liters and drains at 7.5 liters per minute. The remaining volume is V(t) = 180 − 7.5t. After 12 minutes, V(12) = 180 − 90 = 90 liters. The physically meaningful domain is 0 ≤ t ≤ 24.',question:{prompt:'A function is defined by f(x) = x² − 6x + 11. What is the minimum value of f(x) for real x?',choices:['−2','−1','2','11'],answer:2,explanation:'Complete the square: x² − 6x + 11 = (x − 3)² + 2. Since a square is at least zero, the minimum value is 2.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+functions+function+notation'},
 {id:'quadratics',domain:'Advanced Math',title:'Quadratic equations',level:'Advanced',lesson:['Quadratic equations can be solved by factoring, completing the square, or using the quadratic formula. Choose a method based on the coefficients and what the question asks.','For ax² + bx + c = 0, the discriminant b² − 4ac determines the number of real solutions. A discriminant of zero means exactly one real solution; a positive value means two; a negative value means none.'],example:'A ball’s height is modeled by h(t) = −5t² + 20t + 1. The maximum occurs at t = −b/(2a) = −20/(−10) = 2 seconds. Its maximum height is h(2) = −20 + 40 + 1 = 21 meters.',question:{prompt:'For what value of k does the equation 3x² − 12x + k = 0 have exactly one real solution?',choices:['−12','9','12','16'],answer:2,explanation:'Exactly one real solution requires a zero discriminant: (−12)² − 4(3)(k) = 0. Thus 144 − 12k = 0 and k = 12.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+quadratic+equations+lesson'},
 {id:'ratios',domain:'Problem Solving & Data Analysis',title:'Ratios, rates and proportions',level:'Intermediate',lesson:['Translate ratios into multiplicative relationships and keep units attached to each quantity. A proportion is valid only when corresponding quantities are placed in matching positions.','For combined work or flow rates, add rates rather than times. Convert a rate to “one unit per” form before combining, then invert the combined rate to find total time.'],example:'Pump A fills 3/8 of a tank in 12 minutes, so its rate is 1/32 tank per minute. Pump B fills 1/4 of the tank in 10 minutes, so its rate is 1/40 tank per minute. Together they fill 9/160 tank per minute, requiring 160/9 minutes (about 17.8 minutes) for one tank.',question:{prompt:'A machine produces 84 parts in 7 minutes at a constant rate. At this rate, how many minutes are required to produce 270 parts?',choices:['18','20','22.5','24'],answer:2,explanation:'The rate is 84 ÷ 7 = 12 parts per minute. The time is 270 ÷ 12 = 22.5 minutes.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+ratios+rates+proportions'},
 {id:'percent',domain:'Problem Solving & Data Analysis',title:'Percentages and percent change',level:'Advanced',lesson:['A percent increase or decrease is multiplicative. Convert each change into a growth factor: an increase of r% uses 1 + r/100, and a decrease uses 1 − r/100.','For successive percentage changes, multiply the factors; do not add the percentages. The base for the second change is the value after the first change.'],example:'A $240 item is discounted by 15% and then the discounted price is increased by 20%. The final price is 240 × 0.85 × 1.20 = $244.80. The net change is $4.80, or a 2% increase from the original price.',question:{prompt:'A town’s population increases by 10% one year and decreases by 10% the next year. If the original population was 50,000, what is the population after the two changes?',choices:['49,000','49,500','50,000','50,500'],answer:1,explanation:'Apply both factors: 50,000 × 1.10 × 0.90 = 49,500. The net change is a 1% decrease, not zero.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+percent+change+lesson'},
 {id:'geometry',domain:'Geometry & Trigonometry',title:'Area, volume and geometric relationships',level:'Intermediate',lesson:['SAT geometry often combines formulas with algebra, similarity, or coordinate information. Identify the requested quantity and write the relevant formula before substituting.','A scale factor k multiplies lengths by k, areas by k², and volumes by k³. For circles, distinguish radius from diameter and use the equation or diagram to identify the correct measure.'],example:'Two similar cylinders have radii in the ratio 2:3 and heights in the ratio 2:3. Their volumes are in the ratio 2³:3³ = 8:27 because all corresponding linear dimensions share the same scale factor.',question:{prompt:'A circle has equation (x − 3)² + (y + 2)² = 49. A line segment joins the center of the circle to a point on the circle. What is the length of the segment?',choices:['3','7','14','49'],answer:1,explanation:'The standard circle equation is (x − h)² + (y − k)² = r². Here r² = 49, so the radius and segment length are 7.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+geometry+area+volume'},
 {id:'trig',domain:'Geometry & Trigonometry',title:'Right-triangle trigonometry',level:'Advanced',lesson:['For an acute angle θ in a right triangle, sin θ = opposite/hypotenuse, cos θ = adjacent/hypotenuse, and tan θ = opposite/adjacent. Label sides relative to the marked angle, not relative to the page.','Use the Pythagorean theorem to find a missing side before applying a ratio. Similar right triangles have the same trigonometric ratios, regardless of their size.'],example:'A 13-meter ladder rests against a vertical wall. Its base is 5 meters from the wall. The height reached is √(13² − 5²) = √144 = 12 meters. If θ is the angle between the ladder and ground, then tan θ = 12/5.',question:{prompt:'In a right triangle, sin θ = 5/13 for an acute angle θ. What is tan θ?',choices:['5/13','5/12','12/13','12/5'],answer:1,explanation:'Opposite/hypotenuse = 5/13. By the Pythagorean theorem the adjacent side is 12, giving tan θ = opposite/adjacent = 5/12.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+right+triangle+trigonometry'}
];
type FocusTrack = { id:string; name:string; style:string; videoId:string; description:string };
const skillVideoIds:Record<string,string> = {
 linear:'BR3gSb8jNpo', systems:'BR3gSb8jNpo', functions:'QHtajcZRDU0',
 quadratics:'NeLsDUFgN4A', ratios:'BR3gSb8jNpo', percent:'l26eRhExPOw',
 geometry:'ghAZGssI1HI', trig:'-pGNBb8M3LQ'
};
const focusTracks:FocusTrack[] = [
 {id:'lofi',name:'Soft Lo-fi Study Beats',style:'Lo-fi · mellow beats',videoId:'pe0UjxjNfLY',description:'Gentle instrumental beats for steady study.'},
 {id:'handpan',name:'Handpan & Flute',style:'Handpan · ambient',videoId:'p4mYhEGC7Z4',description:'Slow handpan and flute textures.'},
 {id:'piano',name:'Felt Piano & Cello',style:'Piano · strings',videoId:'65J3eJH_yMY',description:'Quiet, lyric-free piano and cello.'},
 {id:'ambient',name:'Rainy Deep Focus',style:'Ambient · rain',videoId:'xJmw-kzd9uo',description:'Soft rain ambience for calm reading.'},
 {id:'chill',name:'Chill Instrumental',style:'Lo-fi · instrumental',videoId:'PSvcVB8uV0g',description:'Slow instrumental background music.'},
];
export default function SATMaths({userId,onBack}:{userId:string;onBack:()=>void}) {
 const storagePrefix='isomo_sat_maths_'+userId+'_';
 const [active,setActive]=useState<string|null>(null);
 const [videoQualified,setVideoQualified]=useState(false);
 useEffect(()=>{setVideoQualified(false);},[active]);
 const [lessonDone,setLessonDone]=useState<Record<string,boolean>>(()=>{try{return JSON.parse(localStorage.getItem(storagePrefix+'lessons')||'{}');}catch{return {};}});
 const [answers,setAnswers]=useState<Record<string,number>>(()=>{try{return JSON.parse(localStorage.getItem(storagePrefix+'answers')||'{}');}catch{return {};}});
 const [submitted,setSubmitted]=useState<Record<string,boolean>>(()=>{try{return JSON.parse(localStorage.getItem(storagePrefix+'submitted')||'{}');}catch{return {};}});
 useEffect(()=>{try{localStorage.setItem(storagePrefix+'lessons',JSON.stringify(lessonDone));}catch{/* Storage may be unavailable; lessons still work for this session. */}},[lessonDone]);
 useEffect(()=>{try{localStorage.setItem(storagePrefix+'answers',JSON.stringify(answers));}catch{/* Storage may be unavailable; answers still work for this session. */}},[answers]);
 useEffect(()=>{try{localStorage.setItem(storagePrefix+'submitted',JSON.stringify(submitted));}catch{/* Storage may be unavailable; results still work for this session. */}},[submitted]);
 const current=skills.find(s=>s.id===active);
 const completed=useMemo(()=>Object.values(submitted).filter(Boolean).length,[submitted]);
 const submit=(id:string)=>setSubmitted(p=>({...p,[id]:true}));
 return <main className="page sat-maths-page">
  <div className="sat-maths-top"><button className="btn outline" onClick={active?()=>setActive(null):onBack}><ArrowLeft size={16}/> {active?'All SAT Maths skills':'Back to SAT World'}</button><span className="sat-maths-kicker"><CalculatorIcon/> ISOMO ACADEMY · SAT MATHS</span></div>
  {!current ? <>
   <header className="sat-maths-hero"><div><span className="sat-maths-eyebrow">COLLEGE READINESS · MATHS</span><h1>Master SAT Maths.</h1><p>Learn the concept first, watch a focused video, then test your understanding with a skill-specific quiz.</p><div className="sat-maths-stats"><span><strong>{skills.length}</strong> skill lessons</span><span><strong>{completed}</strong> quizzes submitted</span><span><strong>4</strong> content domains</span></div></div><div className="sat-maths-hero-icon">∑</div></header>
   {['Algebra','Advanced Math','Problem Solving & Data Analysis','Geometry & Trigonometry'].map(domain=><section className="sat-maths-domain" key={domain}><div className="sat-maths-domain-heading"><h2>{domain}</h2><span>{skills.filter(s=>s.domain===domain).length} skills</span></div><div className="sat-maths-skill-grid">{skills.filter(s=>s.domain===domain).map(skill=><button className="sat-maths-skill" key={skill.id} onClick={()=>setActive(skill.id)}><span className="sat-maths-skill-top"><BookOpen size={17}/>{skill.level}</span><strong>{skill.title}</strong><small>{lessonDone[skill.id]?'Lesson completed · quiz unlocked':'Lesson → worked example → quiz'}</small><em>Open lesson <span>→</span></em></button>)}</div></section>)}
  </>: <section className="sat-maths-lesson"><div className="sat-maths-lesson-heading"><span className="sat-maths-eyebrow">{current.domain} · {current.level}</span><h1>{current.title}</h1><p>Work through the lesson and example before unlocking the quiz.</p></div><article className="sat-maths-lesson-card"><h2><BookOpen size={19}/> Lesson</h2>{current.lesson.map((p,i)=><p key={i}>{p}</p>)}<div className="sat-maths-example"><strong>SAT-level worked example · original practice</strong><p>{current.example}</p><a className="sat-maths-question-bank" href="https://satsuite.collegeboard.org/practice/student-question-bank/math" target="_blank" rel="noreferrer">Practise genuine released SAT Math questions in the College Board Question Bank ↗</a></div><div className="sat-maths-video-block"><div className="sat-maths-video"><div><PlayCircle size={21}/><span><strong>Watch this skill lesson</strong><small>Play the lesson here without leaving ISOMO.</small></span></div><a href={'https://www.youtube.com/watch?v='+skillVideoIds[current.id]} target="_blank" rel="noreferrer">Open on YouTube <ExternalLink size={14}/></a></div><SATLessonVideo key={current.id} videoId={skillVideoIds[current.id]} onThreeMinutes={()=>setVideoQualified(true)}/></div><button className="sat-maths-complete" disabled={!videoQualified&&!lessonDone[current.id]} onClick={()=>setLessonDone(p=>({...p,[current.id]:true}))}><CheckCircle2 size={17}/>{lessonDone[current.id]?'Lesson completed · quiz unlocked':videoQualified?'Finish lesson and unlock quiz':'Watch at least 3 minutes to unlock completion'}</button></article>
    <article className={`sat-maths-quiz ${lessonDone[current.id]?'unlocked':'locked'}`}><h2><Target size={19}/> Skill quiz</h2>{!lessonDone[current.id]?<p>Complete the lesson above to unlock this quiz.</p>:<><p>{current.question.prompt}</p><div className="sat-maths-options">{current.question.choices.map((choice,i)=><button key={choice} className={answers[current.id]===i?'selected':''} onClick={()=>{setAnswers(p=>({...p,[current.id]:i}));setSubmitted(p=>({...p,[current.id]:false}));}}>{String.fromCharCode(65+i)}. {choice}</button>)}</div><button className="sat-maths-submit" disabled={answers[current.id]===undefined} onClick={()=>submit(current.id)}>Check answer</button>{submitted[current.id]&&<div className={`sat-maths-feedback ${answers[current.id]===current.question.answer?'correct':'incorrect'}`}><strong>{answers[current.id]===current.question.answer?'Correct!':'Not quite — review the explanation.'}</strong><p>{current.question.explanation}</p></div>}</>}</article>
   </section>}
 </main>;
}
function CalculatorIcon(){return <span className="sat-maths-calculator">∑</span>}

declare global { interface Window { YT?: any; onYouTubeIframeAPIReady?: () => void } }
function SATLessonVideo({videoId,onThreeMinutes}:{videoId:string;onThreeMinutes:()=>void}){
 const [watched,setWatched]=useState(0);
 const player=useRef<any>(null);
 const notified=useRef(false);
 useEffect(()=>{
  let disposed=false;
  let poll:any=null;
  const stop=()=>{if(poll){clearInterval(poll);poll=null;}};
  const mount=()=>{
   if(disposed||!window.YT?.Player)return;
   player.current=new window.YT.Player('sat-maths-yt-player',{
    videoId,playerVars:{playsinline:1,rel:0,origin:window.location.origin},
    events:{
     onStateChange:(event:any)=>{
      if(event.data===1){
       stop();
       let previous=player.current?.getCurrentTime?.()||0;
       poll=setInterval(()=>{
        const now=player.current?.getCurrentTime?.()||0;
        const delta=now-previous;
        if(delta>0&&delta<=2.5)setWatched(value=>Math.min(180,value+delta));
        previous=now;
       },1000);
      }else stop();
     }
    }
   });
  };
  if(window.YT?.Player)mount();
  else{
   let script=document.querySelector('script[src="https://www.youtube.com/iframe_api"]') as HTMLScriptElement|null;
   if(!script){script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';document.head.appendChild(script);}
   const previous=window.onYouTubeIframeAPIReady;
   window.onYouTubeIframeAPIReady=()=>{previous?.();mount();};
  }
  return ()=>{disposed=true;stop();try{player.current?.destroy?.();}catch{}player.current=null;};
 },[videoId]);
 useEffect(()=>{if(watched>=180&&!notified.current){notified.current=true;onThreeMinutes();}},[watched,onThreeMinutes]);
 const seconds=Math.floor(watched);
 return <div className="sat-maths-video-progress"><div className="sat-maths-inline-player"><div id="sat-maths-yt-player"/></div><div className="sat-maths-watch-status"><span>{seconds>=180?'3:00 watched · lesson complete':Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' / 3:00 watched'}</span><div className="sat-maths-watch-track"><span style={{width:Math.min(100,watched/180*100)+'%'}}/></div><small>Completion counts playback time, not time spent with the page open. Pausing or seeking does not count as watched time.</small></div></div>;
}
