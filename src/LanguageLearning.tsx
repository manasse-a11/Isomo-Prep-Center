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
 {code:'zh-Hans' as const,name:'Chinese (Mandarin)',native:'Pinyin',flag:'🇨🇳',countries:'Mainland China and Chinese-speaking communities'},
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
type PracticeItem={group:string;word:string;clue:string;meaning:string;example:string;sentencePrompt:string;choices:string[]};
const practiceGroupLabels:Record<Lang,Record<string,string>>={
 rw:{'Everyday questions':'Ibibazo bya buri munsi','Greetings and introductions':'Indamukanyo no kwiyerekana','Parts of the day':'Ibihe by’umunsi','Calendar and time':'Kalendari n’igihe','People and relationships':'Abantu n’imibanire','Places around town':'Ahantu mu mujyi','Food and drink':'Ibiribwa n’ibinyobwa','Weather and nature':'Ikirere na kamere'},
 sw:{'Everyday questions':'Maswali ya kila siku','Greetings and introductions':'Salamu na kujitambulisha','Parts of the day':'Sehemu za siku','Calendar and time':'Kalenda na wakati','People and relationships':'Watu na mahusiano','Places around town':'Maeneo ya mjini','Food and drink':'Chakula na vinywaji','Weather and nature':'Hali ya hewa na mazingira'},
 fr:{'Everyday questions':'Questions quotidiennes','Greetings and introductions':'Salutations et présentations','Parts of the day':'Moments de la journée','Calendar and time':'Calendrier et heure','People and relationships':'Personnes et relations','Places around town':'Lieux en ville','Food and drink':'Nourriture et boissons','Weather and nature':'Météo et nature'},
 es:{'Everyday questions':'Preguntas cotidianas','Greetings and introductions':'Saludos y presentaciones','Parts of the day':'Momentos del día','Calendar and time':'Calendario y hora','People and relationships':'Personas y relaciones','Places around town':'Lugares de la ciudad','Food and drink':'Comida y bebidas','Weather and nature':'Tiempo y naturaleza'},
 'zh-Hans':{'Everyday questions':'日常问题','Greetings and introductions':'问候与自我介绍','Parts of the day':'一天中的时段','Calendar and time':'日历与时间','People and relationships':'人物与关系','Places around town':'城市地点','Food and drink':'食物与饮料','Weather and nature':'天气与自然'}
};
const practiceUI:Record<Lang,{title:string;subtitle:string;instruction:string;example:string;sentence:string;check:string;next:string;note:string}>={
 rw:{title:'Amagambo mu mimerere',subtitle:'Amagambo afitanye isano mu buzima busanzwe. Ibisubizo biba mu itsinda rimwe.',instruction:'Hitamo ijambo rikwiye mu Kinyarwanda.',example:'Urugero mu mimerere',sentence:'Andika interuro yawe ukoresheje',check:'Reba interuro',next:'Ijambo rikurikira',note:'Amatsinda ahuza amagambo yo mu buzima busanzwe. Gerageza kwibuka ijambo mbere yo kureba ibisubizo; umva uko rivugwa, hanyuma ukoreshe mu nteruro.'},
 sw:{title:'Maneno katika muktadha',subtitle:'Maneno yanayohusiana katika hali halisi. Chaguo zote ni za mada moja.',instruction:'Chagua neno sahihi kwa Kiswahili.',example:'Mfano katika muktadha',sentence:'Tunga sentensi yako ukitumia',check:'Kagua sentensi',next:'Neno linalofuata',note:'Vikundi vinahusisha maneno ya maisha halisi. Jaribu kukumbuka kabla ya kuona chaguo, sikiliza matamshi, kisha litumie katika sentensi.'},
 fr:{title:'Les mots en contexte',subtitle:'Des mots liés à une situation réelle. Les choix appartiennent au même thème.',instruction:'Choisissez le mot correct en français.',example:'Exemple en contexte',sentence:'Écrivez votre propre phrase avec',check:'Vérifier ma phrase',next:'Mot suivant',note:'Les groupes réunissent des mots utiles dans la vie réelle. Essayez de vous rappeler le mot avant de voir les choix, écoutez sa prononciation, puis utilisez-le dans une phrase.'},
 es:{title:'Palabras en contexto',subtitle:'Palabras relacionadas con situaciones reales. Las opciones pertenecen al mismo tema.',instruction:'Elige la palabra correcta en español.',example:'Ejemplo en contexto',sentence:'Escribe tu propia frase usando',check:'Revisar mi frase',next:'Palabra siguiente',note:'Los grupos reúnen vocabulario útil para la vida real. Intenta recordar antes de ver las opciones, escucha la pronunciación y úsalo en una frase.'},
 'zh-Hans':{title:'语境中的词语',subtitle:'学习真实生活中相关的词语。选项来自同一主题。',instruction:'选择正确的中文词语（拼音）。',example:'语境例句',sentence:'用这个词写自己的句子',check:'检查句子',next:'下一个词',note:'词组按真实生活主题分组。先尝试回忆，再看选项，听发音，最后用目标词造句。中文显示拼音，汉字作为参考。'}
};
const neutralPracticeText=(value:string)=>value.replace(/[.,!?;:…'"“”‘’]/g,' ').replace(/\s+/g,' ').trim();
const shufflePractice=<T,>(items:T[]):T[]=>{const shuffled=[...items];for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}return shuffled;};
const extraPractice:PracticeItem[]=[
 {group:'Everyday questions',word:'how',clue:'Ask about the way something happens or someone feels.',meaning:'Use this question word to ask about manner, condition or wellbeing.',example:'How are you today?',sentencePrompt:'Ask someone how they are feeling.',choices:['how','who','where','why']},
 {group:'Everyday questions',word:'who',clue:'Ask which person you mean.',meaning:'Use this question word when asking about a person or people.',example:'Who is your teacher?',sentencePrompt:'Ask who someone is or who is responsible.',choices:['how','who','where','when']},
 {group:'Everyday questions',word:'where',clue:'Ask about a place or location.',meaning:'Use this question word to find out the place something or someone is in.',example:'Where are you going?',sentencePrompt:'Ask someone where they are going.',choices:['what','who','where','why']},
 {group:'Everyday questions',word:'when',clue:'Ask about a time, date or occasion.',meaning:'Use this question word to find out the time something happens.',example:'When does the lesson begin?',sentencePrompt:'Ask when an event or lesson begins.',choices:['when','where','how','who']},
 {group:'Everyday questions',word:'what',clue:'Ask for information about a thing, action or idea.',meaning:'Use this question word to identify something or ask for details.',example:'What is your name?',sentencePrompt:'Ask someone for their name or for information about an object.',choices:['why','what','who','when']},
 {group:'Everyday questions',word:'why',clue:'Ask for a reason or explanation.',meaning:'Use this question word to find out the reason something happens.',example:'Why are you learning this language?',sentencePrompt:'Ask someone to explain a reason.',choices:['where','why','how','what']},
 {group:'Greetings and introductions',word:'hello',clue:'A common greeting when you meet someone.',meaning:'A friendly word used to greet someone.',example:'Hello! How are you?',sentencePrompt:'Greet someone and ask how they are.',choices:['hello','goodbye','please','sorry']},
 {group:'Greetings and introductions',word:'goodbye',clue:'Say this when you are leaving or ending a conversation.',meaning:'A farewell expression used when parting.',example:'Goodbye. See you tomorrow!',sentencePrompt:'Say goodbye and tell someone when you will meet again.',choices:['hello','goodbye','welcome','thanks']},
 {group:'Greetings and introductions',word:'please',clue:'Add this word to make a request more polite.',meaning:'A polite expression used when asking for something.',example:'Please show me the way.',sentencePrompt:'Make a polite request for help.',choices:['please','sorry','hello','never']},
 {group:'Greetings and introductions',word:'thanks',clue:'Say this when someone helps you or gives you something.',meaning:'An expression of gratitude.',example:'Thanks for your help.',sentencePrompt:'Thank someone for doing something helpful.',choices:['welcome','thanks','goodbye','excuse']},
 {group:'Parts of the day',word:'morning',clue:'The early part of the day, from waking up until around midday.',meaning:'The first part of the day.',example:'Good morning! The bus leaves at eight.',sentencePrompt:'Greet someone and describe something you do early in the day.',choices:['morning','afternoon','evening','night']},
 {group:'Parts of the day',word:'afternoon',clue:'The part of the day after midday and before evening.',meaning:'The middle-to-later part of the day.',example:'I have a class this afternoon.',sentencePrompt:'Tell someone what you plan to do after midday.',choices:['morning','afternoon','evening','night']},
 {group:'Parts of the day',word:'evening',clue:'The later part of the day, around sunset and before night.',meaning:'The part of the day between afternoon and night.',example:'Good evening. Welcome to our home.',sentencePrompt:'Greet someone you meet after the day’s work.',choices:['morning','afternoon','evening','night']},
 {group:'Parts of the day',word:'night',clue:'The dark part of each 24-hour day, when most people sleep.',meaning:'The period of darkness between evening and morning.',example:'It is quiet at night.',sentencePrompt:'Describe something people usually do at night.',choices:['morning','afternoon','evening','night']},
 {group:'Calendar and time',word:'day',clue:'A period of 24 hours, or the time when it is light.',meaning:'A 24-hour period or the light part between morning and night.',example:'Have a good day!',sentencePrompt:'Wish someone a good day and explain what you will do.',choices:['day','week','month','year']},
 {group:'Calendar and time',word:'week',clue:'A period of seven days.',meaning:'Seven consecutive days, usually Monday through Sunday.',example:'I study English three times a week.',sentencePrompt:'Describe something you do every week.',choices:['hour','week','month','year']},
 {group:'Calendar and time',word:'month',clue:'One of the twelve named divisions of a year.',meaning:'A calendar period such as January or February.',example:'My birthday is next month.',sentencePrompt:'Say which month an event will happen.',choices:['day','week','month','year']},
 {group:'Calendar and time',word:'year',clue:'A period of twelve months.',meaning:'The time Earth takes to orbit the Sun, used as a calendar unit.',example:'I moved here last year.',sentencePrompt:'Describe something you hope to do this year.',choices:['hour','week','month','year']},
 {group:'People and relationships',word:'mother',clue:'A female parent.',meaning:'A woman who is a parent to a child.',example:'My mother lives in Kigali.',sentencePrompt:'Introduce your mother or describe something about her.',choices:['mother','father','sister','brother']},
 {group:'People and relationships',word:'father',clue:'A male parent.',meaning:'A man who is a parent to a child.',example:'My father works at a school.',sentencePrompt:'Introduce your father or describe his work.',choices:['mother','father','sister','brother']},
 {group:'People and relationships',word:'sister',clue:'A girl or woman who has the same parent or parents as you.',meaning:'A female sibling.',example:'My sister is older than me.',sentencePrompt:'Describe your sister or another female sibling.',choices:['mother','father','sister','brother']},
 {group:'People and relationships',word:'brother',clue:'A boy or man who has the same parent or parents as you.',meaning:'A male sibling.',example:'My brother is learning French.',sentencePrompt:'Describe your brother or another male sibling.',choices:['mother','father','sister','brother']},
 {group:'Places around town',word:'school',clue:'A place where students go to learn.',meaning:'An institution or building for education.',example:'The children walk to school.',sentencePrompt:'Say where you study and what you learn there.',choices:['school','hospital','market','station']},
 {group:'Places around town',word:'hospital',clue:'A place where doctors and nurses treat sick or injured people.',meaning:'A medical institution that provides treatment and care.',example:'She went to the hospital for treatment.',sentencePrompt:'Explain why someone might need to go to this place.',choices:['school','hospital','market','station']},
 {group:'Places around town',word:'market',clue:'A place where people buy and sell food and other goods.',meaning:'A place or event where goods are bought and sold.',example:'We buy fresh fruit at the market.',sentencePrompt:'Say what you want to buy and where you will buy it.',choices:['school','hospital','market','station']},
 {group:'Places around town',word:'station',clue:'A place where buses or trains arrive and depart.',meaning:'A transport facility where passengers get on or off.',example:'The bus is waiting at the station.',sentencePrompt:'Ask someone how to get to the bus or train station.',choices:['school','hospital','market','station']},
 {group:'Food and drink',word:'water',clue:'The clear liquid people drink to stay alive.',meaning:'A liquid essential for life and commonly served as a drink.',example:'Could I have a glass of water, please?',sentencePrompt:'Ask politely for a drink of water.',choices:['water','milk','bread','rice']},
 {group:'Food and drink',word:'milk',clue:'A white drink produced by mammals and commonly used in tea or cereal.',meaning:'A nutrient-rich white liquid, commonly from cows or goats.',example:'She drinks milk with breakfast.',sentencePrompt:'Say what you like to drink in the morning.',choices:['water','milk','bread','rice']},
 {group:'Food and drink',word:'bread',clue:'A baked food usually made from flour and water.',meaning:'A common baked food made from dough.',example:'I would like bread and eggs.',sentencePrompt:'Order bread politely at a shop or café.',choices:['water','milk','bread','rice']},
 {group:'Food and drink',word:'rice',clue:'Small grains cooked and eaten as a staple food.',meaning:'A cereal grain commonly boiled or steamed for meals.',example:'We eat rice with vegetables.',sentencePrompt:'Describe a meal that includes rice.',choices:['water','milk','bread','rice']},
 {group:'Weather and nature',word:'sunny',clue:'Weather with plenty of sunshine and little or no cloud.',meaning:'Bright with sunlight.',example:'It is sunny today, so let us walk.',sentencePrompt:'Describe the weather today.',choices:['sunny','rainy','windy','cloudy']},
 {group:'Weather and nature',word:'rainy',clue:'Weather in which rain is falling or expected.',meaning:'Characterised by frequent or significant rain.',example:'Take an umbrella; it is rainy.',sentencePrompt:'Advise someone what to take when it is raining.',choices:['sunny','rainy','windy','cloudy']},
 {group:'Weather and nature',word:'windy',clue:'Weather with a lot of moving air.',meaning:'Having strong or noticeable wind.',example:'It is too windy to use the umbrella.',sentencePrompt:'Describe how the wind affects an outdoor activity.',choices:['sunny','rainy','windy','cloudy']},
 {group:'Weather and nature',word:'cloudy',clue:'Weather when the sky is covered with clouds.',meaning:'Full of or covered by clouds.',example:'The sky is cloudy this afternoon.',sentencePrompt:'Describe what the sky looks like.',choices:['sunny','rainy','windy','cloudy']}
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
function shown(entry:Entry,code:Lang){return code==='zh-Hans'?(entry.romanization||'Pinyin unavailable'):entry.translation;}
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
 const [practiceOrder,setPracticeOrder]=useState<number[]>(()=>shufflePractice(extraPractice.map((_,i)=>i)));
 const [practiceIndex,setPracticeIndex]=useState(0);
 const [practiceChoice,setPracticeChoice]=useState<string|null>(null);
 const [practiceSentence,setPracticeSentence]=useState('');
 const [sentenceChecked,setSentenceChecked]=useState(false);
 const practice=extraPractice[practiceOrder[practiceIndex]??0];
 const [practiceOptions,setPracticeOptions]=useState<string[]>(()=>shufflePractice(practice.choices));
 useEffect(()=>{setPracticeOptions(shufflePractice(practice.choices));},[practice.word]);
 const practiceEntry=(word:string)=>levels.flatMap(l=>l.words).find(e=>e.english.toLocaleLowerCase()===word.toLocaleLowerCase());
 const practiceTranslation=(word:string)=>{const e=practiceEntry(word);return e?shown(e,language):word;};
 const practiceAnswer=practiceTranslation(practice.word);
 const practiceCorrect=practiceChoice===practice.word;
 const sentenceHasWord=practiceSentence.toLocaleLowerCase().includes(practiceAnswer.toLocaleLowerCase());
 const nextPractice=()=>{setPracticeChoice(null);setPracticeSentence('');setSentenceChecked(false);if(practiceIndex>=practiceOrder.length-1){setPracticeOrder(shufflePractice(extraPractice.map((_,i)=>i)));setPracticeIndex(0);}else setPracticeIndex(v=>v+1);};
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
 const downloadLevel=(n:number)=>{const l=levels[n-1];if(!l)return;const rows=language==='zh-Hans'?[['English','Pinyin'],...l.words.map(w=>[w.english,w.romanization])]:[['English',lang.name],...l.words.map(w=>[w.english,w.translation])];const csv=rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='ISOMO-'+language+'-level-'+n+'-vocabulary.csv';a.click();URL.revokeObjectURL(url);};
 const grammar=sentenceLessons[language];
 const chineseWords=language==='zh-Hans'&&level?level.words.filter(w=>w.translation):[];
 return <div className="page language-learning-page">
  <div className="language-game-top"><div><span className="language-eyebrow">ISOMO LANGUAGE COURSES</span><h1>Learn a language for real life.</h1><p>Build useful vocabulary, form natural sentences and prepare for everyday situations in the places where the language is used.</p></div><div className="language-game-stats"><div><Languages/><strong>{completedCount}/100</strong><small>levels attempted</small></div><div><Award/><strong>{Math.round(average)}%</strong><small>latest average</small></div><div><Flame/><strong>{totalAttempts}</strong><small>total attempts</small></div></div></div>
  <div className="language-course-bar"><div className="language-cloud-status" role="status"><span className={'language-cloud-dot '+syncStatus}></span>{syncStatus==='saved'?'Progress synced':syncStatus==='syncing'?'Syncing progress…':'Offline · saved on this device'}{syncStatus==='offline'&&<button type="button" onClick={retryCloudSync}>Retry sync</button>}</div><label><span>CHOOSE YOUR LANGUAGE</span><select value={language} onChange={e=>{const v=e.target.value as Lang;setLanguage(v);localStorage.setItem(prefix+'language',v);setActiveLevel(null);setMode('course');}}>{languages.map(l=><option key={l.code} value={l.code}>{l.flag} {l.name} · {l.native}</option>)}</select></label><div className="language-course-progress"><div><span>Learning pathway</span><b>{completedCount} / 100 levels</b></div><div className="language-progress-track"><i style={{width:completedCount+'%'}}/></div></div><button className="language-pack-btn" onClick={()=>setMode('sentences')}><MessageCircle size={16}/> Sentence lessons</button></div>
  <div className="language-mode-tabs"><button className={mode==='course'?'active':''} onClick={()=>{setMode('course');leave();}}><BookOpen size={15}/> 100-level course</button><button className={mode==='sentences'?'active':''} onClick={()=>{setMode('sentences');leave();}}><MessageCircle size={15}/> Build sentences</button>{language==='zh-Hans'&&<button className={mode==='writing'?'active':''} onClick={()=>{setMode('writing');leave();}}><PenLine size={15}/> Pinyin practice</button>}</div>
  {mode==='course'&&<>{activeLevel===null?<><div className="language-path-heading"><div><span className="language-eyebrow">100-LEVEL LEARNING PATH</span><h2>{lang.flag} {lang.name}</h2><p>{contexts[language]} Each level contains 20 new words.</p></div><div className="language-record"><b>{completedCount}/100</b><small>levels with a score</small></div></div>{loading?<div className="language-loading">Preparing your 2,000-word pathway…</div>:loadError?<div className="language-error"><AlertCircle/><div><b>Course data could not be prepared</b><p>{loadError}</p><button onClick={()=>setLanguage(v=>v)}>Try again</button></div></div>:<><div className="language-level-grid">{levels.map(l=>{const a=attempts[levelKey(l.number)]||[];const result=a[a.length-1];const locked=l.number>1&&!attempts[levelKey(l.number-1)]?.length;return <article key={l.number} className={'language-level-card '+(result?'scored':'')+(locked?' locked':'')}><div className="language-level-top"><span>LEVEL {String(l.number).padStart(2,'0')}</span>{result?<b className="language-score">{result.score}%</b>:<small>20 words</small>}</div><h3>{l.title.split(' · ')[1]}</h3><p>{l.focus}</p><div className="language-level-meta"><span>{l.words.length} unique words</span>{result&&<span>Best: {best(l.number)}%</span>}</div><div className="language-level-actions"><button disabled={locked} onClick={()=>start(l.number)}>{result?'Redo level':'Start level'} <ChevronRight size={14}/></button>{result&&<button className="language-level-download" onClick={()=>downloadLevel(l.number)} aria-label="Download vocabulary"><Download size={14}/></button>}</div>{a.length>0&&<><small className="language-attempt-count">{a.length} {a.length===1?'attempt':'attempts'} · latest {result?.correct}/20</small><details className="language-attempt-history"><summary>View marks history</summary><ol>{a.map((attempt,i)=><li key={attempt.date+'-'+i}><b>{attempt.score}%</b><span>{attempt.correct}/20</span><time>{new Date(attempt.date).toLocaleDateString()}</time></li>)}</ol></details></>}</article>;})}</div><div className="language-quest-footer"><CheckCircle2/><span><b>Score records:</b> your attempts are saved to your ISOMO account and synchronised across devices. Redo a level whenever you want; the latest score updates your course record and earlier attempts remain in the history. If you go offline, this device keeps a local copy and you can sync again when connected.</span></div></>}</>:<div className="language-lesson-screen"><div className="language-lesson-toolbar"><button onClick={leave}>← All levels</button><div className="language-lesson-progress"><div><i style={{width:(finished?100:question/20*100)+'%'}}/></div><span>{finished?'Scored':(question+1)+' / 20'}</span></div></div>{finished?<div className="language-completion"><div className="language-completion-medal"><Award size={48}/></div><span className="language-eyebrow">LEVEL {activeLevel} COMPLETE</span><h2>{Math.round((correctCount/20)*100)}% · {correctCount}/20</h2><p>Your result has been saved. You can redo this level to improve your latest score.</p><div className="language-earned-xp">Best score: {best(activeLevel!)}% · Attempts: {(attempts[levelKey(activeLevel!)]||[]).length}</div><button onClick={()=>start(activeLevel!)}><RotateCcw size={15}/> Redo this level</button><button className="language-secondary-action" onClick={leave}>Return to levels <ChevronRight size={16}/></button></div>:current&&<div className="language-question-card"><span className="language-eyebrow">LEVEL {activeLevel} · WORD {question+1} OF 20</span><h2>Choose the correct {lang.name} translation.</h2><p className="language-source-note">{current.machine?'Machine-assisted translation · check local usage':'Dictionary translation'} · {lang.countries}</p><div className="language-prompt-word"><span>{current.english}</span><button onClick={()=>speak(current.english,'en')} aria-label="Hear English word"><Volume2 size={18}/></button></div><div className="language-answer-grid">{choices.map((choice,i)=><button key={choice+'-'+i} disabled={!!feedback} className={feedback&&choice===shown(current,language)?'correct':feedback==='wrong'&&choice===selected?'incorrect':''} onClick={()=>answer(choice)}>{choice}</button>)}</div>{feedback&&<div className={'language-answer-feedback '+feedback}><div><b>{feedback==='correct'?'Correct':'Review this word'}</b><span>{feedback==='correct'?'Good work.': 'Correct answer: '+shown(current,language)}{current.machine?' · Machine-assisted translation; check regional usage.':''}</span></div><button onClick={next}>{question===19?'Finish and score':'Next word'} <ChevronRight size={17}/></button></div>}</div>}</div>}</>}
  {mode==='sentences'&&<section className="language-sentence-section"><div className="language-path-heading"><div><span className="language-eyebrow">GRAMMAR AND COMMUNICATION</span><h2>Make useful sentences in {lang.name}</h2><p>Learn patterns you can adapt in real conversations. Context: {lang.countries}.</p></div></div><div className="language-sentence-grid">{grammar.map((g,i)=><article key={g.title} className="language-sentence-card"><span>LESSON {i+1}</span><h3>{g.title}</h3><code>{g.pattern}</code><p>{g.explanation}</p>{g.examples.map(x=><div className="language-example" key={x}>{x}<button onClick={()=>speak(x.split(' — ')[0].replace(/\[[^\]]+\]/g,''),language)} aria-label="Listen"><Volume2 size={14}/></button></div>)}<div className="language-task"><b>Try it:</b> {g.task}</div></article>)}</div></section>}
  {mode==='writing'&&language==='zh-Hans'&&<section className="language-sentence-section"><div className="language-path-heading"><div><span className="language-eyebrow">MANDARIN · PINYIN</span><h2>Build pronunciation and tone confidence.</h2><p>Learn Mandarin through Pinyin in the Latin alphabet. Practise initials, finals, tone marks and useful spoken phrases without Chinese characters.</p></div></div><div className="language-writing-grid"><article><span>01 · INITIALS</span><h3>Start with the sound</h3><p>Practise consonant sounds such as b, p, m, f, d, t, n and l. Notice that p, t and k are aspirated more strongly than their unaspirated partners.</p><div className="language-writing-example">b · p · m · f · d · t · n · l</div></article><article><span>02 · TONES</span><h3>Hear the difference</h3><p>Mandarin uses four main tones and a neutral tone. Tone marks change meaning, so read them carefully and practise aloud.</p><div className="language-writing-example">mā · má · mǎ · mà · ma</div></article><article><span>03 · PHRASES</span><h3>Speak in useful patterns</h3><p>Combine familiar Pinyin words into short introductions, polite requests and everyday questions. Focus on clear tones and natural rhythm.</p><div className="language-writing-example">Nǐ hǎo · Wǒ jiào… · Xièxie</div></article></div><div className="language-writing-practice"><h3>Pinyin practice pad</h3><p>Type a phrase using the Latin alphabet and tone marks, then listen to a Mandarin pronunciation model.</p><textarea value={written} onChange={e=>setWritten(e.target.value)} placeholder="Type Pinyin, for example: Nǐ hǎo. Wǒ jiào…" rows={3}/><button className="language-pack-btn" type="button" onClick={()=>written.trim()&&speak(written,'zh-Hans')}><Volume2 size={15}/> Listen to Pinyin</button><div className="language-writing-suggestions">Try: Nǐ hǎo · Wǒ jiào… · Qǐng wèn · Xièxie</div></div></section>}
  <section className="language-tools-section language-extra-practice"><div><span className="language-eyebrow">EXTRA PRACTICE · WORDS IN CONTEXT</span><h2>{practiceUI[language].title}</h2><p>{practiceUI[language].subtitle} {practiceUI[language].note}</p></div>
   <article className="language-extra-card">
    <div className="language-extra-top"><span>{(practiceGroupLabels[language][practice.group]||practice.group).toUpperCase()}</span><span>CHALLENGE {String(practiceIndex+1).padStart(2,'0')} / {extraPractice.length}</span></div>
    <h3>{neutralPracticeText(practice.clue)}</h3><p className="language-extra-instruction">{practiceUI[language].instruction}</p>
    <div className="language-extra-choices">{practiceOptions.map(word=><button type="button" key={word} disabled={!!practiceChoice} className={practiceChoice?(word===practice.word?'right':word===practiceChoice?'wrong':''):''} onClick={()=>setPracticeChoice(word)} >{neutralPracticeText(practiceTranslation(word))}</button>)}</div>
    {practiceChoice&&<div className={'language-extra-feedback '+(practiceCorrect?'correct':'review')}><b>{practiceCorrect?'Correct!':'Not quite. Here is the right word:'}</b><p><strong>{practice.word} — {practiceAnswer}</strong></p><p>{practice.meaning}</p><div className="language-extra-example"><span>{practiceUI[language].example}</span><p>{practice.example}</p><button type="button" onClick={()=>speak(practiceAnswer,language)}><Volume2 size={16}/> Listen to pronunciation</button></div>
      <div className="language-sentence-builder"><label htmlFor="extra-practice-sentence">{practiceUI[language].sentence} “{practiceAnswer}”</label><p>{practice.sentencePrompt}</p><textarea id="extra-practice-sentence" rows={3} value={practiceSentence} onChange={e=>{setPracticeSentence(e.target.value);setSentenceChecked(false);}} placeholder={'Write a sentence using '+practiceAnswer+'…'}/><button type="button" disabled={!practiceSentence.trim()} onClick={()=>setSentenceChecked(true)}>{practiceUI[language].check}</button>{sentenceChecked&&<div className="language-sentence-feedback">{sentenceHasWord?<><b>Good — you used the target word.</b><span>{/[.!?]$/.test(practiceSentence.trim())?'Your sentence has ending punctuation.':'Add suitable ending punctuation.'} Compare your sentence with the example and check that it makes sense.</span></>:<><b>Try again with the target word.</b><span>Include “{practiceAnswer}” in a complete sentence.</span></>}</div>}</div>
      <button type="button" className="language-extra-next" onClick={nextPractice}>{practiceUI[language].next} <ChevronRight size={16}/></button>
     </div>}
   </article>
   <p className="language-extra-note">Practice is contextual: review meaning, listen, then produce a sentence yourself. The sentence checker only checks for the target word—not full grammar.</p>
   <p className="language-data-attribution">Vocabulary dataset: Multilingualism by MethodoxTech, based on Wiktionary translations and labelled machine-assisted entries. Licensed CC BY-SA 4.0. Translation quality and regional usage vary; confirm important expressions with fluent speakers.</p>
  </section>
 </div>;
}