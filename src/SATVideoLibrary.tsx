import { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Calculator, Clock3, ExternalLink, Play, PlayCircle, Search, Video } from 'lucide-react';
import './SATVideoLibrary.css';

type VideoItem = { id:string; title:string; creator:string; length:string; kind:'short'|'full'; note:string };
type SkillGroup = { title:string; description:string; videos:VideoItem[] };
const tutorPlaylist='PLtNg4R5LO-MIodlJ9nTJs25LsVdDwc5su';
const featuredTutor:VideoItem={id:'-qK1rXOFFVI',title:'Featured lesson from your recommended tutor',creator:'Tutor-recommended',length:'Video',kind:'full',note:'The video link supplied by ISOMO.'};
const english:SkillGroup[]=[
 {title:'Information and Ideas',description:'Central ideas, details, inferences, and textual or quantitative evidence.',videos:[
  {id:'PWgMcZLDpkE',title:'SAT Inference Question Strategies',creator:'Strategic Test Prep',length:'20 min',kind:'short',note:'A focused strategy lesson with worked difficult inference questions.'},
  {id:'VKreBSzWpt0',title:'Digital SAT: Inferences (Full Guide)',creator:'SAT Mastermind',length:'8 min',kind:'full',note:'A complete method with easy, medium, and hard inference examples.'}
 ]},
 {title:'Craft and Structure',description:'Words in context, text purpose, structure, and cross-text connections.',videos:[
  {id:'a0B4TYCjciA',title:'The Fanciest Word Is the Trap — Words in Context',creator:'SAT Climb',length:'3 min',kind:'short',note:'A focused lesson on context clues, prediction, and common traps.'},
  {id:'0jBKALpJSuA',title:'Master SAT Words in Context',creator:'Veena Sree',length:'Under 20 min',kind:'full',note:'A focused lesson on context clues, eliminating distractors, and common traps.'}
 ]},
 {title:'Expression of Ideas',description:'Transitions, rhetorical synthesis, and logical relationships.',videos:[
  {id:'8cxBQnzCyUM',title:'Fast grammar and structure review',creator:'Pratik Vangal',length:'18 min',kind:'short',note:'Review sentence relationships and common conventions.'},
  {id:'lgG_-3G3ITk',title:'Top Transitions Strategies to Score 1500+',creator:'Strategic Test Prep',length:'18 min',kind:'full',note:'Full framework with real SAT transition examples and timed strategies.'}
 ]},
 {title:'Standard English Conventions',description:'Boundaries, punctuation, form, structure, and usage.',videos:[
  {id:'8cxBQnzCyUM',title:'Every SAT Grammar Rule You Need',creator:'Pratik Vangal',length:'18 min',kind:'short',note:'Covers commas, semicolons, agreement, modifiers, and more.'},
  {id:'WL61t23IOyE',title:'The Last SAT Punctuation Guide You’ll Need',creator:'James Lu SAT',length:'1 hr 26 min',kind:'full',note:'Extended punctuation strategy and worked examples.'}
 ]}
];
const maths:SkillGroup[]=[
 {title:'Algebra',description:'Linear equations, systems, inequalities, and linear models.',videos:[
  {id:'QHtajcZRDU0',title:'All of SAT Math Explained',creator:'juanteachesmath',length:'10 min',kind:'short',note:'Fast overview of all four maths domains.'},
  {id:'BR3gSb8jNpo',title:'SAT Math: Algebra — topic-by-topic walkthrough',creator:'Scalar Learning',length:'43 min',kind:'full',note:'Practice across the full Algebra domain.'}
 ]},
 {title:'Advanced Math',description:'Quadratics, nonlinear equations, functions, and exponential models.',videos:[
  {id:'QHtajcZRDU0',title:'SAT Math: advanced topics quick overview',creator:'juanteachesmath',length:'10 min',kind:'short',note:'Use the Advanced Math chapter, then solve questions.'},
  {id:'NeLsDUFgN4A',title:'SAT Quadratic Solution Sets: from zero to 800',creator:'SAT Prep Askerra',length:'37 min',kind:'full',note:'Deep practice with discriminants, Desmos, and difficult quadratic variations.'}
 ]},
 {title:'Problem Solving and Data Analysis',description:'Ratios, rates, percentages, statistics, probability, and data claims.',videos:[
  {id:'QHtajcZRDU0',title:'SAT Math domains in 10 minutes',creator:'juanteachesmath',length:'10 min',kind:'short',note:'Quick orientation to data analysis and modelling.'},
  {id:'l26eRhExPOw',title:'SAT Math Percentages Made Easy',creator:'Your Friendly Math Tutor',length:'Lesson',kind:'full',note:'Percent increase, decrease, change, and word-problem walkthroughs.'}
 ]},
 {title:'Geometry and Trigonometry',description:'Area, volume, triangles, circles, and trigonometric relationships.',videos:[
  {id:'ghAZGssI1HI',title:'How Good Is Desmos at SAT Geometry?',creator:'Scott Robinson',length:'22 min',kind:'short',note:'Worked geometry examples and when Desmos helps.'},
  {id:'-pGNBb8M3LQ',title:'A Beginner’s Guide to Desmos on the SAT Math',creator:'LearnSATMath',length:'Full lesson',kind:'full',note:'Comprehensive calculator guide with worked SAT-style examples.'}
 ]}
];
function Player({video}:{video:VideoItem}){
 const [playing,setPlaying]=useState(false);
 const src='https://www.youtube-nocookie.com/embed/'+video.id+'?rel=0&playsinline=1';
 return <div className="satvl-player-wrap">
  <div className="satvl-player">{playing?<iframe src={src} title={video.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />:<button className="satvl-player-start" onClick={()=>setPlaying(true)}><PlayCircle size={38}/><strong>Play lesson inside ISOMO</strong><small>{video.title}</small></button>}</div>
  <div className="satvl-player-foot"><span>{video.creator} · {video.length}</span><a href={'https://www.youtube.com/watch?v='+video.id} target="_blank" rel="noreferrer">Open on YouTube <ExternalLink size={13}/></a></div>
 </div>;
}
function PlaylistPlayer(){
 const [opened,setOpened]=useState(false);
 return <div className="satvl-player">{opened?<iframe src={'https://www.youtube-nocookie.com/embed/videoseries?list='+tutorPlaylist+'&rel=0&playsinline=1'} title="ISOMO recommended SAT tutor playlist" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>:<button className="satvl-player-start" onClick={()=>setOpened(true)}><PlayCircle size={38}/><strong>Open tutor playlist inside ISOMO</strong><small>Choose any lesson from the playlist after it loads.</small></button>}</div>;
}
export default function SATVideoLibrary({onBack}:{onBack:()=>void}){
 const [subject,setSubject]=useState<'english'|'maths'>('english');
 const [kind,setKind]=useState<'short'|'full'>('short');
 const [active,setActive]=useState<string>('featured');
 const [query,setQuery]=useState('');
 const groups=subject==='english'?english:maths;
 const current=useMemo(()=>active==='featured'?featuredTutor:groups.flatMap(g=>g.videos).find(v=>v.id===active)||featuredTutor,[active,groups]);
 const visible=groups.map(group=>({...group,videos:group.videos.filter(v=>v.kind===kind && (!query || (group.title+' '+group.description+' '+v.title+' '+v.creator).toLowerCase().includes(query.toLowerCase())))})).filter(g=>g.videos.length);
 return <main className="page satvl-page">
  <div className="satvl-top"><button className="btn outline" onClick={onBack}><ArrowLeft size={16}/> Back to SAT World</button><span><Video size={16}/> ISOMO · SAT VIDEO LIBRARY</span></div>
  <header className="satvl-hero"><div><small>WATCH · APPLY · IMPROVE</small><h1>Learn each SAT skill with a plan.</h1><p>Choose a skill, watch the lesson inside ISOMO, then immediately practise questions on that skill. Videos are embedded here; YouTube is optional.</p></div><div className="satvl-hero-icon"><PlayCircle size={40}/></div></header>
  <div className="satvl-subjects">
   <button className={subject==='english'?'active':''} onClick={()=>{setSubject('english');setActive('featured')}}><BookOpen size={17}/> SAT English <small>Reading & Writing</small></button>
   <button className={subject==='maths'?'active':''} onClick={()=>{setSubject('maths');setActive('featured')}}><Calculator size={17}/> SAT Maths <small>Math domains</small></button>
  </div>
  <section className="satvl-featured">
   <div className="satvl-section-title"><div><small>FROM YOUR RECOMMENDED TUTOR</small><h2>Featured tutor lesson</h2></div><span>Embedded player</span></div>
   <Player video={featuredTutor}/>
   <p className="satvl-note">This is the individual tutor video link you supplied. The complete tutor playlist is available below.</p>
  </section>
  <section className="satvl-playlist">
   <div><small>COMPLETE TUTOR PLAYLIST</small><h2>More lessons from the tutor</h2><p>Browse the playlist without leaving ISOMO. Use the playlist controls to choose another lesson.</p></div>
   <PlaylistPlayer />
   <a href={'https://www.youtube.com/playlist?list='+tutorPlaylist} target="_blank" rel="noreferrer">Open full playlist on YouTube <ExternalLink size={13}/></a>
  </section>
  <div className="satvl-controls">
   <div className="satvl-kind"><button className={kind==='short'?'active':''} onClick={()=>setKind('short')}><Clock3 size={15}/> Short lessons</button><button className={kind==='full'?'active':''} onClick={()=>setKind('full')}><BookOpen size={15}/> Full lessons</button></div>
   <label className="satvl-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a skill or topic"/></label>
  </div>
  <p className="satvl-kind-note">{kind==='short'?'Quick reviews and focused walkthroughs for rapid revision.':'Long-form lessons for building a topic from the foundations.'} Watch actively: pause before each solution, attempt the question, and write down the mistake.</p>
  {visible.map(group=><section className="satvl-skill" key={group.title}>
   <div className="satvl-skill-head"><div><small>{subject==='english'?'SAT ENGLISH':'SAT MATHS'} · SKILL VIDEOS</small><h2>{group.title}</h2><p>{group.description}</p></div><span>{group.videos.length} lessons</span></div>
   <div className="satvl-video-grid">{group.videos.map(video=><button key={video.id} className={'satvl-video-card '+(active===video.id?'selected':'')} onClick={()=>setActive(video.id)}><span className="satvl-video-icon"><Play size={17}/></span><span className="satvl-video-copy"><strong>{video.title}</strong><small>{video.creator} · {video.length}</small><em>{video.note}</em></span></button>)}</div>
   {group.videos.some(v=>v.id===active)&&<Player video={current}/>}
  </section>)}
  {!visible.length&&<p className="satvl-empty">No lessons match that search. Try a broader skill name.</p>}
  <footer className="satvl-footer">Videos remain hosted by their creators and play through YouTube’s embedded player. ISOMO does not download or rehost their content. A separate YouTube button is available whenever you want to visit the original page.</footer>
 </main>;
}
