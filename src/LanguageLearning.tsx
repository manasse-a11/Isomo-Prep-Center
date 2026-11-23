import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from './lib';
import { Award, BookOpen, Check, CheckCircle2, ChevronRight, Download, Flame, Languages, RotateCcw, Volume2, PenLine, MessageCircle, AlertCircle } from 'lucide-react';
import './LanguageLearning.css';

type Lang = 'rw' | 'sw' | 'fr' | 'es' | 'zh-Hans';
type Entry = { slug:string; english:string; pos:string; category:string; translation:string; romanization:string; machine:boolean };
type Level = { number:number; title:string; focus:string; words:Entry[] };
type Attempt = { score:number; correct:number; total:number; date:string };
type Attempts = Record<string, Attempt[]>;
const DATA_REV='fe427837f392a90f8d68a3e69c7c9f3c1f716bb9';
const DATA_BASE='https://cdn.jsdelivr.net/gh/MethodoxTech/Multilingualism@'+DATA_REV+'/data/';
const languages = [
 {code:'rw' as const,name:'Kinyarwanda',native:'Ikinyarwanda',flag:'🇷🇼',countries:'Rwanda'},
 {code:'sw' as const,name:'Swahili',native:'Kiswahili',flag:'🌍',countries:'Tanzania, Kenya and East Africa'},
 {code:'fr' as const,name:'French',native:'Français',flag:'🇫🇷',countries:'France, Rwanda and the Democratic Republic of the Congo'},
 {code:'es' as const,name:'Spanish',native:'Español',flag:'🇪🇸',countries:'Spain and Latin America'},
 {code:'zh-Hans' as const,name:'Chinese (Mandarin)',native:'普通话',flag:'🇨🇳',countries:'Mainland China and Chinese-speaking communities'},
];
const categoryOrder=['phrases','people','food','numbers','time','places','movement','activities','actions','body','feelings','communication','things','money','nature','animals','materials','qualities','describing','adverbs','mind','society','grammar'];
const categoryNames:Record<string,string>={phrases:'Greetings and useful expressions',people:'People and relationships',food:'Food and ordering',numbers:'Numbers and amounts',time:'Time and schedules',places:'Places and directions',movement:'Transport and travel',activities:'Daily activities',actions:'Everyday actions',body:'Health and the body',feelings:'Feelings and wellbeing',communication:'Communication',things:'Objects and services',money:'Money and shopping',nature:'Weather and environment',animals:'Animals and rural life',materials:'Materials and work',qualities:'Descriptions and qualities',describing:'Precise descriptions',adverbs:'Fluent expression',mind:'Thinking and learning',society:'Community and public life',grammar:'Grammar and complex expression'};
const levelFocus=['First conversations','Daily routines','At home and with family','Food, cafés and markets','Numbers, dates and payments','Getting around town','Transport and accommodation','Health and emergencies','School and learning','Work and appointments','Public services and community','Explaining needs and problems','Making plans and arrangements','Shopping and comparing options','Describing people and places','Sharing opinions and reasons','Handling unexpected situations','Longer conversations','Formal and professional communication','Nuance, fluency and independence'];
const contexts:Record<Lang,string>={rw:'Use these expressions in Rwanda, including greetings, community settings, transport and public services.',sw:'Practise regional Swahili for travel, markets, transport and everyday conversation across East Africa.',fr:'Practise French for administration, education, healthcare, work and daily life in Francophone communities.',es:'Practise Spanish for travel, housing, shopping, healthcare and everyday life in Spanish-speaking countries.', 'zh-Hans':'Practise Mandarin for travel, food, transport, shopping, study and daily life in Chinese-speaking settings.'};
const sentenceLessons:Record<Lang,{title:string;pattern:string;explanation:string;examples:string[];task:string}[]> = {
 rw:[
  {title:'Introduce yourself',pattern:'Ndi + noun / identity',explanation:'Use “Ndi” to say who you are. Add a noun or role after it.',examples:['Ndi umunyeshuri. — I am a student.','Ndi umwarimu. — I am a teacher.'],task:'Introduce yourself and say what you do.'},
  {title:'Say what you need',pattern:'Ndashaka + noun',explanation:'Use “Ndashaka” before the thing you want or need. Add “nyamuneka” for politeness.',examples:['Ndashaka amazi. — I would like water.','Ndashaka ubufasha, nyamuneka. — I need help, please.'],task:'Ask politely for food, water or help.'},
  {title:'Ask where something is',pattern:'[Place] iri he? / [Person] ari he?',explanation:'Use “he?” to ask where. The verb form changes with the noun class and whether you refer to a person or thing.',examples:['Isoko riri he? — Where is the market?','Umusarani uri he? — Where is the toilet?'],task:'Ask for the location of a station, clinic and market.'},
  {title:'Talk about routine',pattern:'N + verb (present)',explanation:'Kinyarwanda verb prefixes mark the subject. Learn the whole useful verb phrase in context, not as an isolated English-style ending.',examples:['Niga Ikinyarwanda. — I study Kinyarwanda.','Nkora hano. — I work here.'],task:'Describe three things you do every day.'}
 ],
 sw:[
  {title:'Introduce yourself',pattern:'Mimi ni + noun',explanation:'Use “Mimi ni” to identify yourself. In natural conversation the pronoun can often be omitted.',examples:['Mimi ni mwanafunzi. — I am a student.','Jina langu ni Amina. — My name is Amina.'],task:'Say your name, nationality and occupation.'},
  {title:'Ask for something',pattern:'Ningependa + noun / Naomba + noun',explanation:'“Ningependa” is a polite way to say “I would like”; “Naomba” is commonly used to request something.',examples:['Ningependa maji, tafadhali. — I would like water, please.','Naomba msaada. — Please help me.'],task:'Order a drink and ask for assistance.'},
  {title:'Talk about actions',pattern:'subject prefix + tense marker + verb',explanation:'Swahili verbs use prefixes to show the subject and tense. For example, ni-na-enda means I am going.',examples:['Ninaenda sokoni. — I am going to the market.','Tunajifunza Kiswahili. — We are learning Swahili.'],task:'Describe where you are going and what you are doing.'},
  {title:'Ask directions',pattern:'[Place] iko wapi? / Nawezaje kwenda...?',explanation:'Use “wapi?” to ask where. “Nawezaje kwenda...?” asks how to get somewhere.',examples:['Kituo cha basi kiko wapi? — Where is the bus station?','Nawezaje kwenda hospitalini? — How do I get to the hospital?'],task:'Ask how to reach a hospital and a bus station.'}
 ],
 fr:[
  {title:'Introduce yourself',pattern:'Je suis + noun / Je m’appelle + name',explanation:'Use “Je suis” for identity and “Je m’appelle” to give your name. Many professions and adjectives agree with gender.',examples:['Je suis étudiant(e). — I am a student.','Je m’appelle Aline. — My name is Aline.'],task:'Introduce yourself and explain what you do.'},
  {title:'Make a polite request',pattern:'Je voudrais + noun / infinitive',explanation:'“Je voudrais” is a polite conditional form meaning “I would like”. Add “s’il vous plaît” to soften a request.',examples:['Je voudrais de l’eau, s’il vous plaît. — I would like some water, please.','Je voudrais prendre rendez-vous. — I would like to make an appointment.'],task:'Order a meal and request an appointment.'},
  {title:'Ask a question',pattern:'Est-ce que + statement?',explanation:'This is a clear, widely useful way to form yes/no questions. Question words such as où, quand, combien and pourquoi can come first.',examples:['Est-ce que vous parlez anglais ? — Do you speak English?','Où se trouve la gare ? — Where is the station?'],task:'Ask three questions at a reception desk.'},
  {title:'Describe the past',pattern:'subject + avoir/être + past participle',explanation:'The passé composé uses avoir or être with a past participle. Learn which auxiliary each common verb takes.',examples:['J’ai visité le marché. — I visited the market.','Nous sommes arrivés hier. — We arrived yesterday.'],task:'Describe what you did yesterday.'}
 ],
 es:[
  {title:'Introduce yourself',pattern:'Soy + identity / Me llamo + name',explanation:'Use “Soy” for identity and “Me llamo” to give your name. Adjectives often agree in gender and number.',examples:['Soy estudiante. — I am a student.','Me llamo Aline. — My name is Aline.'],task:'Introduce yourself and describe your work or studies.'},
  {title:'Make a polite request',pattern:'Quisiera + noun / infinitive',explanation:'“Quisiera” is a polite way to say “I would like”. “Por favor” adds politeness.',examples:['Quisiera agua, por favor. — I would like water, please.','Quisiera reservar una habitación. — I would like to book a room.'],task:'Order food and ask for a hotel room.'},
  {title:'Ask a question',pattern:'question word + verb + subject',explanation:'Spanish questions use opening and closing question marks. Learn dónde, cuándo, cuánto, cómo and por qué.',examples:['¿Dónde está la estación? — Where is the station?','¿Cuánto cuesta? — How much does it cost?'],task:'Ask for directions and the price of an item.'},
  {title:'Talk about the past',pattern:'pretérito: verb ending changes',explanation:'Use the preterite for completed past actions. Regular -ar verbs commonly use -é, -aste, -ó, -amos, -aron.',examples:['Ayer visité el mercado. — Yesterday I visited the market.','Compramos los billetes. — We bought the tickets.'],task:'Describe a completed trip or visit.'}
 ],
 'zh-Hans':[
  {title:'Introduce yourself',pattern:'Wǒ jiào… [我叫…] / Wǒ shì… [我是…]',explanation:'Put the subject first. “Wǒ jiào” gives your name; “Wǒ shì” identifies who you are. Pinyin is shown first, with characters in brackets.',examples:['Wǒ jiào Aline. [我叫 Aline] — My name is Aline.','Wǒ shì xuéshēng. [我是学生] — I am a student.'],task:'Say your name and occupation aloud using Pinyin.'},
  {title:'Make a polite request',pattern:'Qǐng + verb… [请 + 动词…] / Wǒ yào… [我要…]',explanation:'“Qǐng” makes a request polite. “Wǒ yào” expresses what you want; tone and context affect how direct it sounds.',examples:['Qǐng gěi wǒ shuǐ. [请给我水] — Please give me water.','Wǒ yào yì bēi chá. [我要一杯茶] — I want a cup of tea.'],task:'Request water and order a drink.'},
  {title:'Ask a question',pattern:'… zài nǎlǐ? […在哪里？] / duōshǎo qián? [多少钱？]',explanation:'Mandarin often keeps statement word order and adds a question word. “Nǎlǐ” means where; “duōshǎo qián” asks how much.',examples:['Cèsuǒ zài nǎlǐ? [厕所在哪里？] — Where is the toilet?','Zhège duōshǎo qián? [这个多少钱？] — How much is this?'],task:'Ask where the station is and how much an item costs.'},
  {title:'Talk about the past',pattern:'subject + time + verb + le [了]',explanation:'Mandarin does not conjugate verbs for past tense. Time expressions and the particle “le” can mark a completed event, depending on context.',examples:['Wǒ zuótiān qùle yīyuàn. [我昨天去了医院] — I went to the hospital yesterday.','Tā chīle fàn. [他吃了饭] — He ate.'],task:'Describe two things you did yesterday using Pinyin.'}
 ]
};
const writingLessons=[
 {title:'Stroke order foundations',body:'Write top to bottom, left to right, horizontal before vertical when they cross, and outside before inside when enclosing a component. Finish enclosing strokes last in many characters.',examples:['一 yī — one: one horizontal stroke','十 shí — ten: horizontal before vertical','人 rén — person: left-falling before right-falling']},
 {title:'Basic components and radicals',body:'Radicals help organise characters and often hint at meaning. Learn a component in several characters rather than memorising isolated shapes.',examples:['亻 rén — person component: 你 nǐ, 他 tā','氵 shuǐ — water component: 河 hé, 海 hǎi','口 kǒu — mouth: 吃 chī, 叫 jiào']},
 {title:'Build and practise characters',body:'Look at the Pinyin, meaning and character together. Trace the character, cover the model, write it from memory, then use it in a short phrase.',examples:['你 nǐ — you','好 hǎo — good','你好 nǐ hǎo — hello']}
];
type PracticeItem={word:string;contrast:string;clue:string;meaning:string;difference:string;example:string;contrastExample:string;sentencePrompt:string;choices:string[]};
const extraPractice:PracticeItem[]=[
 {word:'borrow',contrast:'lend',clue:'To take something from someone temporarily, promising to return it.',meaning:'Receive something temporarily and return it to its owner.',difference:'Borrow describes the receiver’s action; lend describes the owner’s action. “I borrow from you”; “you lend to me”.',example:'May I borrow your dictionary for a moment?',contrastExample:'I can lend you my dictionary.',sentencePrompt:'Ask someone politely if you can use an item and promise to return it.',choices:['borrow','lend','donate']},
 {word:'say',contrast:'tell',clue:'To express words or information; the focus is on the words themselves.',meaning:'Speak words or express something.',difference:'Say usually focuses on the words: “say something”. Tell usually needs a listener: “tell someone something”.',example:'She said that the bus was late.',contrastExample:'She told me that the bus was late.',sentencePrompt:'Write one sentence reporting words someone spoke.',choices:['say','tell','speak']},
 {word:'job',contrast:'career',clue:'A paid position or role that a person does for an employer.',meaning:'A particular position of paid work.',difference:'A job is a specific role. A career is the longer journey of work and professional development across time.',example:'He found a job at a local hospital.',contrastExample:'She is building a career in medicine.',sentencePrompt:'Describe a job someone could do and the wider career it might lead to.',choices:['job','career','task']},
 {word:'look',contrast:'see',clue:'To direct your eyes towards something intentionally.',meaning:'Direct your eyes at something.',difference:'Look is an intentional action; see is noticing something with your eyes, often without trying.',example:'Look at the sign above the door.',contrastExample:'I can see the sign from here.',sentencePrompt:'Write one instruction asking someone to direct their eyes towards something.',choices:['look','see','watch']},
 {word:'hear',contrast:'listen',clue:'To receive a sound with your ears, whether or not you pay attention.',meaning:'Perceive sound through your ears.',difference:'Hear is often passive; listen is active and means paying attention to sound.',example:'I can hear music from the next room.',contrastExample:'Please listen carefully to the announcement.',sentencePrompt:'Write a sentence asking someone to pay attention to spoken information.',choices:['hear','listen','sound']},
 {word:'bring',contrast:'take',clue:'To carry something towards the speaker or a chosen destination.',meaning:'Carry something to a place or person, often towards the speaker.',difference:'Bring usually moves something towards the speaker or destination; take usually moves it away from the speaker or to another place.',example:'Please bring your notebook to class tomorrow.',contrastExample:'Please take these papers to the office.',sentencePrompt:'Ask someone to carry an item to a place where you will be.',choices:['bring','take','fetch']},
 {word:'house',contrast:'home',clue:'A building where people live.',meaning:'A building used as a place to live.',difference:'House usually refers to the physical building; home emphasises the place where someone belongs or lives.',example:'Their house has three bedrooms.',contrastExample:'After travelling for months, she was happy to be home.',sentencePrompt:'Describe the building where someone lives, then explain what makes a place feel like home.',choices:['house','home','shelter']},
 {word:'trip',contrast:'journey',clue:'An occasion when someone travels to a place and usually returns.',meaning:'A particular act of travelling somewhere.',difference:'Trip often describes the whole visit or excursion; journey focuses more on travelling from one place to another.',example:'We took a school trip to the museum.',contrastExample:'The journey by train lasted four hours.',sentencePrompt:'Describe a short visit you plan to make.',choices:['trip','journey','destination']},
 {word:'teach',contrast:'learn',clue:'To help another person gain knowledge or a skill.',meaning:'Help someone understand or practise something.',difference:'Teach is what the instructor does; learn is what the student does.',example:'Our teacher teaches us French.',contrastExample:'We learn French through daily practice.',sentencePrompt:'Write one sentence about a person who helps you gain a skill.',choices:['teach','learn','study']},
 {word:'economic',contrast:'economical',clue:'Related to the economy, trade, money and the production of goods and services.',meaning:'Connected with a country or society’s economy.',difference:'Economic describes the economy. Economical means using money, time or resources carefully and avoiding waste.',example:'The country announced a new economic policy.',contrastExample:'This small car is economical to run.',sentencePrompt:'Write a sentence about a government decision or a national economy.',choices:['economic','economical','financially']},
 {word:'historic',contrast:'historical',clue:'Important or famous because it changed or shaped history.',meaning:'Significant in history; likely to be remembered.',difference:'Historic means important in history. Historical means connected with the past or the study of history.',example:'The two countries signed a historic agreement.',contrastExample:'The museum displays historical documents.',sentencePrompt:'Describe an event that changed a community or country.',choices:['historic','historical','ancient']},
 {word:'assure',contrast:'ensure',clue:'To tell someone confidently that something is true or will happen.',meaning:'Give a person confidence by telling them something.',difference:'Assure is directed at a person; ensure means make certain that something happens; insure usually relates to financial protection.',example:'I assure you that your application was received.',contrastExample:'Please ensure that every form is signed.',sentencePrompt:'Write a sentence reassuring someone about a concern.',choices:['assure','ensure','insure']},
 {word:'discover',contrast:'invent',clue:'To find something that already existed but was not known.',meaning:'Find or become aware of something that already exists.',difference:'Discover means find what already exists; invent means create something new.',example:'Scientists discovered a new species of frog.',contrastExample:'The engineer invented a low-cost water filter.',sentencePrompt:'Write about something a researcher might find that already exists.',choices:['discover','invent','design']},
 {word:'adapt',contrast:'adopt',clue:'To change something so it works better in a new situation.',meaning:'Adjust to new conditions or make something suitable for them.',difference:'Adapt means adjust or modify. Adopt means take up an idea, method or child as one’s own.',example:'The school adapted its timetable for evening classes.',contrastExample:'The school adopted a new teaching method.',sentencePrompt:'Explain how a person or organisation can change to meet a new need.',choices:['adapt','adopt','adjustment']},
 {word:'especially',contrast:'specially',clue:'Used to single out one person or thing as more than others.',meaning:'Particularly; more than others in a group.',difference:'Especially means particularly. Specially means for a particular purpose or in a particular way.',example:'The course is especially useful for new learners.',contrastExample:'The room was specially designed for quiet study.',sentencePrompt:'Write a sentence highlighting one subject as particularly important.',choices:['especially','specially','special']},
 {word:'effective',contrast:'efficient',clue:'Successful in producing the result that was intended.',meaning:'Producing the intended result.',difference:'Effective means it works and achieves the goal. Efficient means it achieves the goal with little wasted time, effort or resources.',example:'The new reading strategy is effective.',contrastExample:'The new system is efficient and saves time.',sentencePrompt:'Describe a strategy that achieves a useful result.',choices:['effective','efficient','effectively']}
];
function readStore<T>(key:string,fallback:T):T{try{const value=localStorage.getItem(key);return value?JSON.parse(value) as T:fallback;}catch{return fallback;}}
function mergeAttempts(local:Attempts, cloud:Attempts):Attempts {
 const merged:Attempts={};
 for(const key of new Set([...Object.keys(local||{}),...Object.keys(cloud||{})])){
  const rows=[...(Array.isArray(local?.[key])?local[key]:[]),...(Array.isArray(cloud?.[key])?cloud[key]:[])];
  const unique=new Map<string,Attempt>();
  for(const row of rows){
   if(!row||!Number.isFinite(Number(row.score))||!Number.isFinite(Number(row.correct))||!row.date)continue;
   const item={score:Math.max(0,Math.min(100,Math.round(Number(row.score)))),correct:Math.max(0,Math.min(20,Math.round(Number(row.correct)))),total:20,date:String(row.date)};
   unique.set(item.date+'|'+item.score+'|'+item.correct,item);
  }
  if(unique.size)merged[key]=Array.from(unique.values()).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
 }
 return merged;
}
function speak(text:string,code:Lang|'en'){if(!('speechSynthesis'in window))return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=code==='en'?'en-US':code==='rw'?'rw-RW':code==='sw'?'sw-KE':code==='fr'?'fr-FR':code==='es'?'es-ES':'zh-CN';window.speechSynthesis.speak(u);}
function shown(entry:Entry,code:Lang){return code==='zh-Hans'?(entry.romanization||'Pinyin unavailable')+' ['+entry.translation+']':entry.translation;}
function makeLevels(index:any,language:any,code:Lang):Level[]{
 const translations=new Map<string,{translation:string;romanization:string;machine:boolean}>();
 for(const row of language.rows||[])if(row[0]&&row[1])translations.set(row[0],{translation:String(row[1]),romanization:String(row[2]||''),machine:Boolean(row[3])});
 const rank=new Map(categoryOrder.map((v,i)=>[v,i]));
 const entries:Entry[]=(index.rows||[]).map((row:any):Entry|null=>{const t=translations.get(row[0]);return t?{slug:String(row[0]),english:String(row[1]),pos:String(row[2]||''),category:String(row[3]||'grammar'),...t}:null;}).filter((x:Entry|null):x is Entry=>Boolean(x));
 entries.sort((a:Entry,b:Entry)=>(rank.get(a.category)??999)-(rank.get(b.category)??999));
 const seenTranslations=new Set<string>();
 const uniqueEntries=entries.filter(entry=>{const key=entry.translation.trim().toLocaleLowerCase();if(!key||seenTranslations.has(key))return false;seenTranslations.add(key);return true;});
 const levels:Level[]=[];
 for(let i=0;i<100;i++){
  const words=uniqueEntries.slice(i*20,(i+1)*20);
  if(words.length!==20)break;
  const categories=Array.from(new Set(words.map(w=>w.category)));
  const category=categories[0]||'grammar';
  const phase=i<20?'Foundation':i<40?'Everyday independence':i<60?'Confident communication':i<80?'Advanced situations':'Fluency and nuance';
  const title='Level '+(i+1)+' · '+(categoryNames[category]||'Practical language');
  levels.push({number:i+1,title,focus:phase+' · '+(levelFocus[i%levelFocus.length]),words});
 }
 return levels;
}
export default function LanguageLearning({userId}:{userId:string}){
 const prefix='isomo_language_v2_'+userId+'_';
 const [language,setLanguage]=useState<Lang>(()=>{const v=localStorage.getItem(prefix+'language');return (['rw','sw','fr','es','zh-Hans'].includes(v||'')?v:'rw') as Lang;});
 const [levels,setLevels]=useState<Level[]>([]);
 const [loading,setLoading]=useState(true);
 const [loadError,setLoadError]=useState('');
 const [attempts,setAttempts]=useState<Attempts>(()=>readStore(prefix+'attempts',{}));
 const [cloudReady,setCloudReady]=useState(false);
 const [syncStatus,setSyncStatus]=useState<'syncing'|'saved'|'offline'>('syncing');
 const syncQueue=useRef<Promise<void>>(Promise.resolve());
 const [activeLevel,setActiveLevel]=useState<number|null>(null);
 const [mode,setMode]=useState<'course'|'sentences'|'writing'>('course');
 const [question,setQuestion]=useState(0);
 const [selected,setSelected]=useState<string|null>(null);
 const [feedback,setFeedback]=useState<'correct'|'wrong'|null>(null);
 const [correctCount,setCorrectCount]=useState(0);
 const [finished,setFinished]=useState(false);
 const [written,setWritten]=useState('');
 const [practiceIndex,setPracticeIndex]=useState(0);
 const [practiceChoice,setPracticeChoice]=useState<string|null>(null);
 const [practiceSentence,setPracticeSentence]=useState('');
 const [sentenceChecked,setSentenceChecked]=useState(false);
 const practice=extraPractice[practiceIndex%extraPractice.length];
 const practiceCorrect=practiceChoice===practice.word;
 const sentenceHasWord=practiceSentence.toLocaleLowerCase().includes(practice.word);
 const nextPractice=()=>{setPracticeIndex(v=>(v+1)%extraPractice.length);setPracticeChoice(null);setPracticeSentence('');setSentenceChecked(false);};
 const lang=languages.find(x=>x.code===language)!;
 const level=activeLevel===null?null:levels[activeLevel-1];
 const current=level?.words[question];
 const levelKey=(n:number)=>language+':'+n;
 useEffect(()=>{let cancelled=false;setLoading(true);setLoadError('');setLevels([]);Promise.all([fetch(DATA_BASE+'index.json').then(r=>{if(!r.ok)throw new Error('Could not load the vocabulary index.');return r.json();}),fetch(DATA_BASE+'langs/'+language+'.json').then(r=>{if(!r.ok)throw new Error('Could not load this language dictionary.');return r.json();})]).then(([index,dictionary])=>{if(cancelled)return;const next=makeLevels(index,dictionary,language);if(next.length!==100)throw new Error('The dictionary returned '+next.length+' complete levels. The full 100-level course needs 2,000 distinct translated entries.');setLevels(next);}).catch(e=>{if(!cancelled)setLoadError(e?.message||'The course could not be loaded. Please try again.');}).finally(()=>{if(!cancelled)setLoading(false);});return()=>{cancelled=true;};},[language]);
 useEffect(()=>{
  let cancelled=false;
  setCloudReady(false);setSyncStatus('syncing');
  api.get('/api/language-progress').then(({data})=>{
   if(cancelled)return;
   const merged=mergeAttempts(readStore<Attempts>(prefix+'attempts',{}),data?.progress||{});
   setAttempts(merged);setCloudReady(true);
  }).catch(()=>{if(!cancelled)setSyncStatus('offline');});
  return()=>{cancelled=true;};
 },[prefix]);
 useEffect(()=>{
  localStorage.setItem(prefix+'attempts',JSON.stringify(attempts));
  if(!cloudReady)return;
  setSyncStatus('syncing');
  syncQueue.current=syncQueue.current.catch(()=>{}).then(async()=>{
   await api.post('/api/language-progress',{progress:attempts});
   setSyncStatus('saved');
  }).catch(()=>setSyncStatus('offline'));
 },[attempts,prefix,cloudReady]);
 const retryCloudSync=async()=>{
  setSyncStatus('syncing');
  try{
   const {data}=await api.get('/api/language-progress');
   const merged=mergeAttempts(attempts,data?.progress||{});
   setAttempts(merged);
   localStorage.setItem(prefix+'attempts',JSON.stringify(merged));
   await api.post('/api/language-progress',{progress:merged});
   setCloudReady(true);setSyncStatus('saved');
  }catch{setSyncStatus('offline');}
 };
 const completedCount=levels.filter(l=>(attempts[levelKey(l.number)]||[]).length>0).length;
 const totalAttempts=Object.entries(attempts).filter(([k])=>k.startsWith(language+':')).reduce((n,[,v])=>n+v.length,0);
 const average=levels.reduce((n,l)=>{const a=attempts[levelKey(l.number)]||[];return n+(a.length?a[a.length-1].score:0);},0)/Math.max(1,completedCount);
 const choices=useMemo(()=>{if(!level||!current)return[];const correct=shown(current,language);const pool=levels.flatMap(l=>l.words).filter(w=>w.slug!==current.slug).map(w=>shown(w,language)).filter(x=>x!==correct);const unique=Array.from(new Set(pool));for(let i=unique.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[unique[i],unique[j]]=[unique[j],unique[i]];}return [...unique.slice(0,3),correct].sort(()=>Math.random()-.5);},[level,current,language,levels]);
 const start=(n:number)=>{setActiveLevel(n);setQuestion(0);setSelected(null);setFeedback(null);setCorrectCount(0);setFinished(false);};
 const answer=(choice:string)=>{if(selected||!current)return;setSelected(choice);const right=choice===shown(current,language);setFeedback(right?'correct':'wrong');if(right)setCorrectCount(v=>v+1);};
 const next=()=>{if(!level)return;if(question<19){setQuestion(v=>v+1);setSelected(null);setFeedback(null);return;}const total=correctCount+(feedback==='correct'?0:0);const score=Math.round((total/20)*100);const key=levelKey(level.number);setAttempts(prev=>({...prev,[key]:[...(prev[key]||[]),{score,correct:total,total:20,date:new Date().toISOString()}]}));setFinished(true);};
 const leave=()=>{setActiveLevel(null);setFinished(false);setSelected(null);setFeedback(null);};
 const latest=(n:number)=>{const a=attempts[levelKey(n)]||[];return a[a.length-1];};
 const best=(n:number)=>Math.max(0,...(attempts[levelKey(n)]||[]).map(x=>x.score));
 const downloadLevel=(n:number)=>{const l=levels[n-1];if(!l)return;const rows=language==='zh-Hans'?[['English','Pinyin','Chinese characters'],...l.words.map(w=>[w.english,w.romanization,w.translation])]:[['English',lang.name],...l.words.map(w=>[w.english,w.translation])];const csv=rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='ISOMO-'+language+'-level-'+n+'-vocabulary.csv';a.click();URL.revokeObjectURL(url);};
 const grammar=sentenceLessons[language];
 const chineseWords=language==='zh-Hans'&&level?level.words.filter(w=>w.translation):[];
 return <div className="page language-learning-page">
  <div className="language-game-top"><div><span className="language-eyebrow">ISOMO LANGUAGE COURSES</span><h1>Learn a language for real life.</h1><p>Build useful vocabulary, form natural sentences and prepare for everyday situations in the places where the language is used.</p></div><div className="language-game-stats"><div><Languages/><strong>{completedCount}/100</strong><small>levels attempted</small></div><div><Award/><strong>{Math.round(average)}%</strong><small>latest average</small></div><div><Flame/><strong>{totalAttempts}</strong><small>total attempts</small></div></div></div>
  <div className="language-course-bar"><div className="language-cloud-status" role="status"><span className={'language-cloud-dot '+syncStatus}></span>{syncStatus==='saved'?'Progress synced':syncStatus==='syncing'?'Syncing progress…':'Offline · saved on this device'}{syncStatus==='offline'&&<button type="button" onClick={retryCloudSync}>Retry sync</button>}</div><label><span>CHOOSE YOUR LANGUAGE</span><select value={language} onChange={e=>{const v=e.target.value as Lang;setLanguage(v);localStorage.setItem(prefix+'language',v);setActiveLevel(null);setMode('course');}}>{languages.map(l=><option key={l.code} value={l.code}>{l.flag} {l.name} · {l.native}</option>)}</select></label><div className="language-course-progress"><div><span>Learning pathway</span><b>{completedCount} / 100 levels</b></div><div className="language-progress-track"><i style={{width:completedCount+'%'}}/></div></div><button className="language-pack-btn" onClick={()=>setMode('sentences')}><MessageCircle size={16}/> Sentence lessons</button></div>
  <div className="language-mode-tabs"><button className={mode==='course'?'active':''} onClick={()=>{setMode('course');leave();}}><BookOpen size={15}/> 100-level course</button><button className={mode==='sentences'?'active':''} onClick={()=>{setMode('sentences');leave();}}><MessageCircle size={15}/> Build sentences</button>{language==='zh-Hans'&&<button className={mode==='writing'?'active':''} onClick={()=>{setMode('writing');leave();}}><PenLine size={15}/> Chinese writing</button>}</div>
  {mode==='course'&&<>{activeLevel===null?<><div className="language-path-heading"><div><span className="language-eyebrow">100-LEVEL LEARNING PATH</span><h2>{lang.flag} {lang.name}</h2><p>{contexts[language]} Each level contains 20 new words.</p></div><div className="language-record"><b>{completedCount}/100</b><small>levels with a score</small></div></div>{loading?<div className="language-loading">Preparing your 2,000-word pathway…</div>:loadError?<div className="language-error"><AlertCircle/><div><b>Course data could not be prepared</b><p>{loadError}</p><button onClick={()=>setLanguage(v=>v)}>Try again</button></div></div>:<><div className="language-level-grid">{levels.map(l=>{const a=attempts[levelKey(l.number)]||[];const result=a[a.length-1];const locked=l.number>1&&!attempts[levelKey(l.number-1)]?.length;return <article key={l.number} className={'language-level-card '+(result?'scored':'')+(locked?' locked':'')}><div className="language-level-top"><span>LEVEL {String(l.number).padStart(2,'0')}</span>{result?<b className="language-score">{result.score}%</b>:<small>20 words</small>}</div><h3>{l.title.split(' · ')[1]}</h3><p>{l.focus}</p><div className="language-level-meta"><span>{l.words.length} unique words</span>{result&&<span>Best: {best(l.number)}%</span>}</div><div className="language-level-actions"><button disabled={locked} onClick={()=>start(l.number)}>{result?'Redo level':'Start level'} <ChevronRight size={14}/></button>{result&&<button className="language-level-download" onClick={()=>downloadLevel(l.number)} aria-label="Download vocabulary"><Download size={14}/></button>}</div>{a.length>0&&<><small className="language-attempt-count">{a.length} {a.length===1?'attempt':'attempts'} · latest {result?.correct}/20</small><details className="language-attempt-history"><summary>View marks history</summary><ol>{a.map((attempt,i)=><li key={attempt.date+'-'+i}><b>{attempt.score}%</b><span>{attempt.correct}/20</span><time>{new Date(attempt.date).toLocaleDateString()}</time></li>)}</ol></details></>}</article>;})}</div><div className="language-quest-footer"><CheckCircle2/><span><b>Score records:</b> your attempts are saved to your ISOMO account and synchronised across devices. Redo a level whenever you want; the latest score updates your course record and earlier attempts remain in the history. If you go offline, this device keeps a local copy and you can sync again when connected.</span></div></>}</>:<div className="language-lesson-screen"><div className="language-lesson-toolbar"><button onClick={leave}>← All levels</button><div className="language-lesson-progress"><div><i style={{width:(finished?100:question/20*100)+'%'}}/></div><span>{finished?'Scored':(question+1)+' / 20'}</span></div></div>{finished?<div className="language-completion"><div className="language-completion-medal"><Award size={48}/></div><span className="language-eyebrow">LEVEL {activeLevel} COMPLETE</span><h2>{Math.round((correctCount/20)*100)}% · {correctCount}/20</h2><p>Your result has been saved. You can redo this level to improve your latest score.</p><div className="language-earned-xp">Best score: {best(activeLevel!)}% · Attempts: {(attempts[levelKey(activeLevel!)]||[]).length}</div><button onClick={()=>start(activeLevel!)}><RotateCcw size={15}/> Redo this level</button><button className="language-secondary-action" onClick={leave}>Return to levels <ChevronRight size={16}/></button></div>:current&&<div className="language-question-card"><span className="language-eyebrow">LEVEL {activeLevel} · WORD {question+1} OF 20</span><h2>Choose the correct {lang.name} translation.</h2><p className="language-source-note">{current.machine?'Machine-assisted translation · check local usage':'Dictionary translation'} · {lang.countries}</p><div className="language-prompt-word"><span>{current.english}</span><button onClick={()=>speak(current.english,'en')} aria-label="Hear English word"><Volume2 size={18}/></button></div><div className="language-answer-grid">{choices.map((choice,i)=><button key={choice+'-'+i} disabled={!!feedback} className={feedback&&choice===shown(current,language)?'correct':feedback==='wrong'&&choice===selected?'incorrect':''} onClick={()=>answer(choice)}>{choice}</button>)}</div>{feedback&&<div className={'language-answer-feedback '+feedback}><div><b>{feedback==='correct'?'Correct':'Review this word'}</b><span>{feedback==='correct'?'Good work.': 'Correct answer: '+shown(current,language)}{current.machine?' · Machine-assisted translation; check regional usage.':''}</span></div><button onClick={next}>{question===19?'Finish and score':'Next word'} <ChevronRight size={17}/></button></div>}</div>}</div>}</>}
  {mode==='sentences'&&<section className="language-sentence-section"><div className="language-path-heading"><div><span className="language-eyebrow">GRAMMAR AND COMMUNICATION</span><h2>Make useful sentences in {lang.name}</h2><p>Learn patterns you can adapt in real conversations. Context: {lang.countries}.</p></div></div><div className="language-sentence-grid">{grammar.map((g,i)=><article key={g.title} className="language-sentence-card"><span>LESSON {i+1}</span><h3>{g.title}</h3><code>{g.pattern}</code><p>{g.explanation}</p>{g.examples.map(x=><div className="language-example" key={x}>{x}<button onClick={()=>speak(x.split(' — ')[0].replace(/\[[^\]]+\]/g,''),language)} aria-label="Listen"><Volume2 size={14}/></button></div>)}<div className="language-task"><b>Try it:</b> {g.task}</div></article>)}</div></section>}
  {mode==='writing'&&language==='zh-Hans'&&<section className="language-sentence-section"><div className="language-path-heading"><div><span className="language-eyebrow">MANDARIN CHARACTER LAB</span><h2>Chinese writing, one stroke at a time</h2><p>Learn Pinyin first, then connect sounds to characters. Pinyin stays in normal Roman letters; characters appear in brackets as a visual reference.</p></div></div><div className="language-writing-grid">{writingLessons.map((w,i)=><article key={w.title}><span>WRITING LESSON {i+1}</span><h3>{w.title}</h3><p>{w.body}</p>{w.examples.map(x=><div key={x} className="language-writing-example">{x}</div>)}</article>)}</div><div className="language-writing-practice"><h3>Character practice pad</h3><p>Copy a character or short phrase here. Write slowly, follow stroke order, then cover the model and try from memory.</p><textarea value={written} onChange={e=>setWritten(e.target.value)} placeholder="Type or paste characters / Pinyin to practise…" rows={3}/><div className="language-writing-suggestions">Try: 你 nǐ · 好 hǎo · 我 wǒ · 人 rén · 水 shuǐ</div></div></section>}
  <section className="language-tools-section language-extra-practice"><div><span className="language-eyebrow">EXTRA PRACTICE · WORDS IN CONTEXT</span><h2>Guess it. Understand it. Use it.</h2><p>Choose the word that matches the clue, hear how it sounds, compare it with a closely related word, then write your own sentence.</p></div>
   <article className="language-extra-card">
    <div className="language-extra-top"><span>WORD CHALLENGE {String(practiceIndex+1).padStart(2,'0')} / {extraPractice.length}</span><span>Meaning and usage</span></div>
    <h3>{practice.clue}</h3>
    <p className="language-extra-instruction">Which word best matches this meaning?</p>
    <div className="language-extra-choices">{practice.choices.map(word=><button type="button" key={word} disabled={!!practiceChoice} className={practiceChoice?(word===practice.word?'right':word===practiceChoice?'wrong':''):''} onClick={()=>setPracticeChoice(word)}>{word}</button>)}</div>
    {practiceChoice&&<div className={'language-extra-feedback '+(practiceCorrect?'correct':'review')}><b>{practiceCorrect?'That’s right.':'Not quite — review the distinction.'}</b><p><strong>{practice.word}</strong>: {practice.meaning}</p><p>{practice.difference}</p><div className="language-extra-example"><span>Example</span><p>{practice.example}</p><button type="button" onClick={()=>speak(practice.word,'en')}><Volume2 size={16}/> Listen to “{practice.word}”</button></div><div className="language-extra-example"><span>Compare it with: {practice.contrast}</span><p>{practice.contrastExample}</p><button type="button" onClick={()=>speak(practice.contrast,'en')}><Volume2 size={16}/> Listen to “{practice.contrast}”</button></div>
      <div className="language-sentence-builder"><label htmlFor="extra-practice-sentence">Now make your own sentence using “{practice.word}”</label><p>{practice.sentencePrompt}</p><textarea id="extra-practice-sentence" rows={3} value={practiceSentence} onChange={e=>{setPracticeSentence(e.target.value);setSentenceChecked(false);}} placeholder={'Write a sentence with '+practice.word+'…'}/><button type="button" disabled={!practiceSentence.trim()} onClick={()=>setSentenceChecked(true)}>Check my sentence</button>{sentenceChecked&&<div className="language-sentence-feedback">{sentenceHasWord?<><b>Good — you used the target word.</b><span>{/[.!?]$/.test(practiceSentence.trim())?'Your sentence has ending punctuation.':'Add a full stop, question mark or exclamation mark to complete it.'} Read it aloud and check that the meaning matches the lesson.</span></>:<><b>Try again with the target word.</b><span>Include “{practice.word}” in a complete sentence, then check that the sentence expresses the meaning above.</span></>}</div>}</div>
      <button type="button" className="language-extra-next" onClick={nextPractice}>Next word challenge <ChevronRight size={16}/></button>
     </div>}
   </article>
   <p className="language-extra-note">These challenges focus on English vocabulary distinctions. Pronunciation uses your device’s built-in speech voice; available accents depend on your browser and device. Sentence checks confirm word use and punctuation, not full grammatical accuracy.</p>
   <p className="language-data-attribution">Vocabulary dataset: Multilingualism by MethodoxTech, based on Wiktionary translations and labelled machine-assisted entries. Licensed CC BY-SA 4.0. Translation quality and regional usage vary; confirm important expressions with fluent speakers.</p>
  </section>
 </div>;
}