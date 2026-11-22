import {useMemo,useState} from 'react';
import {BookOpen,Volume2,Search,MessageCircle,ChevronDown,ChevronUp,Sparkles} from 'lucide-react';
import './FluencyStudio.css';
const words=[
['Academic','analyse','examine something carefully to understand it','The researcher analysed the survey responses before drawing a conclusion.','analyse data'],
['Academic','assess','judge the quality, importance or value of something','Teachers assess progress through assignments, discussion and practical work.','assess performance'],
['Academic','coherent','clear, logical and well organised','A coherent argument connects each claim to relevant evidence.','coherent argument'],
['Academic','comprehensive','including all or nearly all important details','The report provides a comprehensive overview of the problem.','comprehensive review'],
['Academic','demonstrate','show clearly through evidence or an example','The experiment demonstrates how temperature affects the reaction rate.','demonstrate ability'],
['Academic','evaluate','consider evidence to make a reasoned judgement','Students should evaluate sources before citing them in an essay.','evaluate evidence'],
['Academic','hypothesis','a proposed explanation that can be tested','The team developed a hypothesis and designed an experiment to test it.','test a hypothesis'],
['Academic','interpret','explain the meaning of information','Readers must interpret the graph rather than simply repeat its figures.','interpret results'],
['Academic','significant','important, meaningful or large enough to matter','The intervention produced a significant improvement in attendance.','significant impact'],
['Academic','synthesise','combine ideas or evidence into a new understanding','A strong literature review synthesises findings from several studies.','synthesise research'],
['Academic','valid','well founded, logical or supported by evidence','The conclusion is valid only if the measurements are reliable.','valid conclusion'],
['Academic','reliable','consistently accurate or dependable','Reliable data allows researchers to compare results with confidence.','reliable evidence'],
['Science','variable','a factor that can change in an experiment or situation','The researchers changed one variable while keeping the others constant.','independent variable'],
['Science','observation','information gathered by carefully watching or measuring','One observation was that the solution changed colour.','make an observation'],
['Science','mechanism','the process through which something happens','The study explains the mechanism by which plants absorb nutrients.','underlying mechanism'],
['Science','evidence','information that supports or challenges a claim','The available evidence does not support that explanation.','supporting evidence'],
['Science','molecule','a group of atoms bonded together','A water molecule contains two hydrogen atoms and one oxygen atom.','water molecule'],
['Science','ecosystem','living organisms and their physical environment interacting','Pollution can disrupt the balance of an entire ecosystem.','fragile ecosystem'],
['Science','gravity','the force that attracts objects towards one another','Gravity keeps planets in orbit around the Sun.','force of gravity'],
['Science','circuit','a complete path through which electric current can flow','The bulb lights up when the circuit is closed.','electrical circuit'],
['People & Society','perspective','a particular way of thinking about or viewing something','Listening to another perspective can change how we understand a conflict.','different perspective'],
['People & Society','empathy','the ability to understand another person’s feelings','Empathy helps community workers respond respectfully to people’s needs.','show empathy'],
['People & Society','behaviour','the way a person or group acts','Researchers observed how the environment influenced consumer behaviour.','human behaviour'],
['People & Society','incentive','something that encourages a person to act','A small financial incentive may encourage households to recycle.','financial incentive'],
['People & Society','inequality','an unfair difference in opportunity, status or resources','The programme aims to reduce inequality in access to education.','reduce inequality'],
['People & Society','wellbeing','the state of being comfortable, healthy and content','Regular exercise can support physical and emotional wellbeing.','mental wellbeing'],
['People & Society','community','people living in or connected to a particular area or interest','The community worked together to improve access to clean water.','local community'],
['People & Society','sustainable','able to continue without exhausting resources or causing lasting harm','The school introduced a sustainable approach to managing waste.','sustainable development'],
['Argument & Discussion','assert','state an idea or belief confidently','The author asserts that public transport should receive greater investment.','assert a claim'],
['Argument & Discussion','challenge','question whether an idea or assumption is correct','New findings challenge the assumption that the method works in every setting.','challenge an assumption'],
['Argument & Discussion','consequently','as a result of something','The roads were flooded; consequently, several schools closed temporarily.','consequently, the result'],
['Argument & Discussion','contradict','say the opposite of, or conflict with, a statement','The second witness appeared to contradict the earlier account.','contradict a claim'],
['Argument & Discussion','justify','give a good reason for a decision or action','The project leader must justify the use of the available budget.','justify a decision'],
['Argument & Discussion','nevertheless','despite what has just been said','The task was difficult; nevertheless, the group completed it on time.','nevertheless, continue'],
['Argument & Discussion','whereas','while showing a contrast between two things','Some learners prefer reading, whereas others learn more effectively through discussion.','whereas, in contrast'],
['Argument & Discussion','plausible','seeming reasonable or likely to be true','The explanation is plausible, but further testing is required.','plausible explanation'],
['Argument & Discussion','nuance','a small but important difference in meaning or feeling','The discussion revealed important nuances in the participants’ experiences.','subtle nuance'],
['Work & Projects','allocate','distribute resources or responsibilities for a purpose','The team allocated tasks according to each member’s strengths.','allocate resources'],
['Work & Projects','collaborate','work together towards a shared goal','Students collaborated to design a low-cost water filter.','collaborate effectively'],
['Work & Projects','feasible','possible and practical in the circumstances','The group selected a feasible design that could be built with local materials.','feasible solution'],
['Work & Projects','implement','put a plan or decision into action','The school will implement the new reading programme next term.','implement a strategy'],
['Work & Projects','milestone','an important stage or event in a longer project','Completing the prototype was a major milestone for the team.','reach a milestone'],
['Work & Projects','prioritise','decide which tasks are most important','We must prioritise safety before beginning the construction work.','prioritise tasks'],
['Work & Projects','prototype','an early model used to test an idea','The students built a prototype before producing the final device.','build a prototype'],
['Work & Projects','refine','improve something by making small changes','The team refined its presentation after receiving feedback.','refine an argument'],
['Work & Projects','resourceful','good at finding practical ways to solve problems','A resourceful team can adapt when materials are limited.','resourceful approach'],
['Work & Projects','outcome','the result of an action or process','The final outcome depended on planning, teamwork and careful testing.','measurable outcome'],
['Precision & Description','abundant','existing in large quantities','The region has abundant sunlight for solar energy projects.','abundant resources'],
['Precision & Description','ambiguous','unclear because it can have more than one meaning','The instructions were ambiguous, so the students asked for clarification.','ambiguous wording'],
['Precision & Description','meticulous','very careful and attentive to detail','The laboratory assistant kept meticulous records of every measurement.','meticulous attention'],
['Precision & Description','resilient','able to recover after difficulty','A resilient community can organise support after a natural disaster.','resilient community'],
['Precision & Description','versatile','able to be used for many different purposes','A versatile tool can support several stages of the project.','versatile skill'],
['Precision & Description','predominantly','mainly or mostly','The survey participants were predominantly young adults.','predominantly rural'],
['Precision & Description','inevitable','certain to happen and impossible to avoid','Some uncertainty is inevitable when a project involves new technology.','inevitable change']
] as const;
const sentences=[
['Giving an opinion','From my perspective, the most effective way to address this issue is to combine practical action with long-term planning.'],
['Giving an opinion','I would argue that the benefits outweigh the disadvantages, provided that the programme is implemented carefully.'],
['Explaining a reason','One important reason for this is that access to reliable information enables people to make informed decisions.'],
['Explaining a reason','This matters because a solution that appears affordable at first may create additional costs over time.'],
['Adding an example','For instance, a school could establish a small demonstration garden where learners test different irrigation methods.'],
['Adding an example','A useful example can be seen in community recycling initiatives, where residents cooperate to reduce household waste.'],
['Comparing ideas','Whereas individual work encourages independence, group projects allow learners to exchange knowledge and challenge assumptions.'],
['Comparing ideas','Both approaches have value; however, the most appropriate choice depends on the project’s purpose and available resources.'],
['Cause and effect','Because the team collected consistent measurements, it was able to identify a pattern that had previously gone unnoticed.'],
['Cause and effect','Limited access to clean water can affect public health, school attendance and local economic activity.'],
['Qualifying a claim','Although this approach may be effective in urban areas, it should be adapted to the needs of rural communities.'],
['Qualifying a claim','The findings are promising; nevertheless, a larger sample would be needed before making a general conclusion.'],
['Developing an argument','This evidence supports the proposal because it demonstrates a clear connection between the intervention and the observed improvement.'],
['Developing an argument','A further consideration is whether the solution can be maintained after the initial funding has ended.'],
['Describing a process','First, the group identifies the problem; next, it gathers evidence, tests possible solutions and evaluates the results.'],
['Describing a process','Once the prototype has been assembled, the students can test its performance under realistic conditions.'],
['Reflecting on learning','The most valuable lesson I learned was that careful preparation makes it easier to respond when unexpected difficulties arise.'],
['Reflecting on learning','If I were to repeat the project, I would collect baseline data earlier and involve community members in the planning stage.'],
['Concluding clearly','Overall, the proposal offers a practical response, but its success will depend on consistent monitoring and community participation.'],
['Concluding clearly','For these reasons, I believe the initiative is worth pursuing, especially if its results are reviewed transparently.'],
['Complex sentence practice','Even though the original design was inexpensive, the team modified it because the first test revealed a safety concern.'],
['Complex sentence practice','Students who explain a concept in their own words often discover which parts they understand and which require further study.'],
['Complex sentence practice','The project succeeded not simply because the members worked hard, but because they communicated regularly and shared responsibility.'],
['Academic description','The chart illustrates a gradual increase in participation, followed by a period of relative stability.'],
['Academic description','The results suggest a possible relationship between regular practice and improved confidence, although they do not establish causation.'],
['Academic description','The photograph depicts several volunteers working together to restore a section of land near a residential area.'],
['Problem solving','Rather than treating the symptoms alone, the team investigated the underlying causes before proposing an intervention.'],
['Problem solving','A realistic solution should be affordable, accessible to the intended users and suitable for the local environment.'],
['Fluent transitions','Having considered the main advantages, it is also necessary to acknowledge the limitations of this approach.'],
['Fluent transitions','In addition to improving efficiency, the redesigned process could make the service more accessible to people with limited mobility.']
] as const;
function speak(t:string){if(!('speechSynthesis'in window))return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='en-US';window.speechSynthesis.speak(u);}
export default function FluencyStudio(){const [mode,setMode]=useState<'words'|'sentences'>('words');const [category,setCategory]=useState('All');const [query,setQuery]=useState('');const [opened,setOpened]=useState<string[]>([]);
 const categories=['All',...Array.from(new Set(words.map(w=>w[0])))];
 const filtered=useMemo(()=>words.filter(w=>(category==='All'||w[0]===category)&&w.slice(1).join(' ').toLowerCase().includes(query.toLowerCase())),[category,query]);
 const toggle=(w:string)=>setOpened(v=>v.includes(w)?v.filter(x=>x!==w):[...v,w]);
 return <section className="fluency-studio"><div className="fluency-head"><div><span className="fluency-kicker">ISOMO FLUENCY STUDIO</span><h2>Move from knowing words to expressing ideas.</h2><p>Study vocabulary in context, learn natural word partnerships and practise complete sentences that help you explain, compare, argue and reflect.</p></div><div className="fluency-mark"><Sparkles size={25}/><b>{words.length} words</b><small>{sentences.length} model sentences</small></div></div>
 <div className="fluency-tabs"><button className={mode==='words'?'active':''} onClick={()=>setMode('words')}><BookOpen size={15}/> Vocabulary bank</button><button className={mode==='sentences'?'active':''} onClick={()=>setMode('sentences')}><MessageCircle size={15}/> Sentence builder</button></div>
 {mode==='words'?<><div className="fluency-tools"><div className="fluency-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search words, meanings or examples…"/></div><div className="fluency-categories">{categories.map(c=><button key={c} className={category===c?'active':''} onClick={()=>setCategory(c)}>{c}</button>)}</div></div><div className="fluency-word-grid">{filtered.map(w=><article className="fluency-word-card" key={w[1]}><div className="fluency-word-top"><span>{w[0]}</span><button onClick={()=>speak(w[1])} aria-label={'Hear '+w[1]}><Volume2 size={16}/></button></div><h3>{w[1]}</h3><p>{opened.includes(w[1])?w[2]:'Tap “meaning” to reveal the definition.'}</p><blockquote>{w[3]}</blockquote><div className="fluency-word-bottom"><small>Common phrase: <b>{w[4]}</b></small><button onClick={()=>toggle(w[1])}>{opened.includes(w[1])?'Hide meaning':'Meaning'} {opened.includes(w[1])?<ChevronUp size={13}/>:<ChevronDown size={13}/>}</button></div></article>)}</div></>:<div className="fluency-sentence-grid">{sentences.map((s,i)=><article key={i} className="fluency-sentence-card"><span>{s[0]}</span><p>{s[1]}</p><div><button onClick={()=>speak(s[1])}><Volume2 size={14}/> Listen</button><button onClick={()=>navigator.clipboard?.writeText(s[1])}>Copy model</button></div></article>)}</div>}
 <div className="fluency-practice-note"><Sparkles size={17}/><div><b>Make every sentence your own.</b><p>Read the model aloud, replace its topic with one from your life, then expand it with a reason, an example and a consequence. Record yourself if possible. Aim to communicate a complete thought rather than inserting advanced words without a clear purpose.</p></div></div>
 </section>;
}
