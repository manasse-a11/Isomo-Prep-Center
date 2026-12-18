import { Fragment, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { api, auth, supabase } from './lib';
import { recordCheckpointSkillAttempt, resetCheckpointSkillPhase } from './detCheckpointProgress';
import { interactiveSpeakingPrompt, interactiveSpeakingFollowUp, buildInteractiveSpeakingSummary } from './interactiveSpeaking.js';
import { buildAdaptiveMockBank } from './detMockBank.js';
import { interactiveWritingFollowUp } from './interactiveWriting.js';
import IsomoPhotoGallery from './IsomoPhotoGallery';
import ListenSpeakPractice from './ListenSpeakPractice';
const loadTeacherDashboard = () => import('./TeacherDashboard');
const TeacherDashboard = lazy(loadTeacherDashboard);
const loadStudentGrowthDashboard = () => import('./StudentGrowthDashboard');
const StudentGrowthDashboard = lazy(loadStudentGrowthDashboard);
const loadLearningToolkit = () => import('./LearningToolkit');
const LearningToolkit = lazy(loadLearningToolkit);
const loadAIStudyCoach = () => import('./AIStudyCoach');
const AIStudyCoach = lazy(loadAIStudyCoach);
const loadMotivationHub = () => import('./MotivationHub');
const MotivationHub = lazy(loadMotivationHub);
const loadGameZone = () => import('./WordArcade');
const GameZone = lazy(loadGameZone);
const loadSATCenter = () => import('./SATCenter');
const SATCenter = lazy(loadSATCenter);
const loadSkillCheckpoint = () => import('./SkillCheckpoint');
const SkillCheckpoint = lazy(loadSkillCheckpoint);
const loadStudySubmission = () => import('./StudySubmission');
const StudySubmission = lazy(loadStudySubmission);
const loadCohortChat = () => import('./CohortChat');
const CohortChat = lazy(loadCohortChat);
const loadFloatingFocusMusic = () => import('./FloatingFocusMusic');
const FloatingFocusMusic = lazy(loadFloatingFocusMusic);
const loadAppSettings = () => import('./AppSettings');
const AppSettings = lazy(loadAppSettings);
const loadLanguageLearning = () => import('./LanguageLearning');
const LanguageLearning = lazy(loadLanguageLearning);
const loadFluencyStudio = () => import('./FluencyStudio');
const FluencyStudio = lazy(loadFluencyStudio);
const loadProjectsHub = () => import('./ProjectsHub');
const ProjectsHub = lazy(loadProjectsHub);

const sectionPrefetchers: Record<string, () => Promise<unknown>> = {
  'Teacher dashboard': loadTeacherDashboard,
  'My dashboard': loadStudentGrowthDashboard,
  'Study toolkit': loadLearningToolkit,
  'Learning library': loadLearningToolkit,
  'Study Coach': loadAIStudyCoach,
  'Game Zone': loadGameZone,
  'SAT World': loadSATCenter,
  'Skill practice': loadSkillCheckpoint,
  'Cohort chat': loadCohortChat,
  'Language Learning': loadLanguageLearning,
  'Fluency Studio': loadFluencyStudio,
  Projects: loadProjectsHub,
  'Study submission': loadStudySubmission,
};
const prefetchSection = (name: string) => {
  const load = sectionPrefetchers[name];
  if (load) void load().catch(() => {});
};

import {
  ArrowLeft,
  ArrowRight,
  Award,
  Gamepad2,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Headphones,
  Library,
  Home,
  Menu,
  Mic,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  PenLine,
  X,
  GraduationCap,
  ExternalLink,
  LogOut,
  Pause,
  BarChart3,
  MessageCircle,
  Info,
  Users,
  Settings,
  Languages,
  FolderKanban,
} from 'lucide-react';

const GeminiMark = ({size=17,strokeWidth=1.8}:{size?:number;strokeWidth?:number}) => <svg width={size} height={size} viewBox="0 0 24 24" aria-label="Gemini" role="img" style={{display:'block',flexShrink:0}}><defs><linearGradient id="isomo-gemini-gradient" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop stopColor="#4285F4"/><stop offset=".48" stopColor="#9B72CB"/><stop offset="1" stopColor="#D96570"/></linearGradient></defs><path d="M12 1.8c1.25 5.2 4.0 7.95 9.2 9.2-5.2 1.25-7.95 4-9.2 9.2-1.25-5.2-4-7.95-9.2-9.2 5.2-1.25 7.95-4 9.2-9.2Z" fill="url(#isomo-gemini-gradient)"/><path d="M19.4 16.2c.45 1.85 1.45 2.85 3.3 3.3-1.85.45-2.85 1.45-3.3 3.3-.45-1.85-1.45-2.85-3.3-3.3 1.85-.45 2.85-1.45 3.3-3.3Z" fill="url(#isomo-gemini-gradient)"/></svg>;

type Skill = {
  id: string;
  title: string;
  area: string;
  icon: any;
  desc: string;
  time: string;
  task: string;
  prompt: string;
  imageUrl?: string;
  imageAlt?: string;
  sample?: string;
  audioPrompt?: string;
  expected?: string;
  blankAnswers?: string[];
  options?: string[];
  answer?: number;
  listeningQuestions?: { prompt: string; options: string[]; answer: number; audioPrompt?: string }[];
  listeningCompleteQuestions?: { prompt: string; answer: string }[];
  readingPassage?: string;
  readingQuestions?: { kind: string; prompt: string; options: string[]; answer: number }[];
  followUpPrompt?: string;
};
type Result = {
  score: number;
  feedback: string;
  strengths?: string[];
  improvements?: string[];
  criteria?: Record<string, number>;
  transcript?: string;
  followUpQuestion?: string;
};
const skills: Skill[] = [
  {
    id: 'read-select',
    title: 'Read and Select',
    area: 'Reading',
    icon: BookOpen,
    desc: 'Recognise real English words quickly and accurately.',
    time: '5 sec / item',
    task: 'Decide whether each displayed word is a real English word.',
    prompt: 'Is this a real English word?',
    options: [
      'abundant',
      'frandic',
      'resilient',
      'lumerate',
      'coherent',
      'plindorous',
    ],
    answer: 0,
  },
  {
    id: 'fill-blanks',
    title: 'Fill in the Blanks',
    area: 'Reading',
    icon: BookOpen,
    desc: 'Use grammar, vocabulary and context to complete sentences.',
    time: '20 sec / item',
    task: 'Complete the unfinished word by typing only the missing letters.',
    prompt:
      'The proposal was initia___ accepted after the committee reviewed the evidence.',
    expected: 'lly',
    sample: 'Type only the missing letters to complete the unfinished word. Read the whole sentence for context.',
  },
  {
    id: 'read-complete',
    title: 'Read and Complete',
    area: 'Reading',
    icon: BookOpen,
    desc: 'Restore missing letters using syntax and meaning.',
    time: '3 min / passage',
    task: 'Type only the missing letters in each unfinished word.',
    prompt:
      'Urban gardens can improve food security while strengthening neighb___ connections. They also provide spaces where residents can exch___ knowledge and cultivate a shared sense of responsib___.',
    expected: 'neighbourhood exchange responsibility',
    blankAnswers: ['ourhood', 'ange', 'ility'],
    sample: 'Type only the missing letters in each unfinished word. Use the surrounding sentence to check meaning, grammar and spelling.',
  },
  {
    id: 'interactive-reading',
    title: 'Interactive Reading',
    area: 'Reading',
    icon: BookOpen,
    desc: 'Understand passages, locate evidence and infer the main idea.',
    time: '7–8 min / set',
    task: 'Read, interpret and select the best answer.',
    prompt: 'Read the passage and complete all six questions. Each question tests a different reading-comprehension skill.',
    readingPassage: 'Community libraries are changing their role. In addition to lending books, many now provide internet access, language classes and quiet study spaces. These services are especially valuable in areas where households have limited access to digital tools. Some libraries also host workshops that help residents develop practical digital skills. By adapting to local needs, libraries remain relevant while supporting lifelong learning. Their continued value depends on understanding the communities they serve and responding to changing educational needs.',
    readingQuestions: [
      { kind: 'Complete the Sentences', prompt: 'Many modern libraries provide services that go beyond', options: ['selling digital devices', 'lending books', 'replacing schools', 'charging for internet access'], answer: 1 },
      { kind: 'Complete the Sentences', prompt: 'Internet access and quiet study spaces are especially valuable for households that', options: ['already own several computers', 'have limited access to digital tools', 'prefer not to study', 'live near universities'], answer: 1 },
      { kind: 'Complete the Passage', prompt: 'The workshops mentioned in the passage help residents', options: ['develop practical digital skills', 'avoid using technology', 'replace library staff', 'publish academic journals'], answer: 0 },
      { kind: 'Highlight the Answer', prompt: 'Select the sentence that explains how libraries remain relevant.', options: ['Community libraries are changing their role.', 'In addition to lending books, many now provide internet access, language classes and quiet study spaces.', 'These services are especially valuable in areas where households have limited access to digital tools.', 'Some libraries also host workshops that help residents develop practical digital skills.', 'By adapting to local needs, libraries remain relevant while supporting lifelong learning.', 'Their continued value depends on understanding the communities they serve and responding to changing educational needs.'], answer: 4 },
      { kind: 'Identify the Idea', prompt: 'What is the main idea of the passage?', options: ['Libraries are no longer useful in a digital society.', 'Libraries are adapting their services to meet changing community needs.', 'Libraries should focus only on lending books.', 'Digital workshops are more important than all other services.'], answer: 1 },
      { kind: 'Title the Passage', prompt: 'Choose the best title for the passage.', options: ['Why Libraries Are Disappearing', 'The Changing Role of Community Libraries', 'How to Build a Computer', 'The History of Printed Books'], answer: 1 },
    ],
  },
  {
    id: 'listen-type',
    title: 'Listen and Type',
    area: 'Listening',
    icon: Headphones,
    desc: 'Transcribe short passages of generated spoken English, including small grammatical words.',
    time: '1 min / item',
    task: 'Listen to the generated voice, then type exactly what you hear.',
    prompt: 'Listen to the complete sentence. Type every word you hear in the same order. The transcript is hidden until you submit.',
    audioPrompt: 'The research findings were presented at an international conference last week.',
    expected: 'The research findings were presented at an international conference last week.',
  },
  {
    id: 'interactive-listening',
    title: 'Interactive Listening',
    area: 'Listening',
    icon: Headphones,
    desc: 'Follow a spoken academic conversation, complete missing details, choose natural replies and summarise.',
    time: '7–8 min / set',
    task: 'Listen to a short scenario and answer the comprehension question.',
    prompt: 'Listen to the short conversation, then choose the response that best captures the lecturer’s advice.',
    audioPrompt: 'Student: I am planning a research project comparing education systems in several countries over the past twenty years. Lecturer: That is an ambitious question, but it may be too broad for one project. Could you focus on one country and a shorter period? Student: That would make the evidence easier to analyse. Lecturer: Exactly. A narrower question will help you make a more precise argument.',
    listeningCompleteQuestions: [
      { prompt: 'The lecturer suggests focusing on ___ country.', answer: 'one' },
      { prompt: 'The lecturer also recommends studying a ___ period.', answer: 'shorter' },
      { prompt: 'A narrower question can support a more ___ argument.', answer: 'precise' },
    ],
    listeningQuestions: [
      { prompt: 'Choose the best response to the question you hear.', audioPrompt: 'Lecturer: What would be the most useful first change to the student’s research plan?', options: ['Compare more countries', 'Focus on one country and a shorter period', 'Remove the evidence section', 'Change to an unrelated subject'], answer: 1 },
      { prompt: 'Choose the best response to the question you hear.', audioPrompt: 'Student: Why is a narrower research question helpful?', options: ['It makes the evidence easier to analyse', 'It guarantees a higher grade', 'It removes the need for research', 'It makes the project longer'], answer: 0 },
      { prompt: 'Choose the best response to the question you hear.', audioPrompt: 'Lecturer: Which statement best describes the student’s reaction?', options: ['The student rejects the suggestion', 'The student recognises that a narrower topic is easier to analyse', 'The student wants to add more countries', 'The student asks the lecturer to write the report'], answer: 1 },
      { prompt: 'Choose the best response to the question you hear.', audioPrompt: 'Student: What should the student do next?', options: ['Choose a focused research question and define the time period', 'Collect every available source without a plan', 'Expand the topic to include more countries', 'Avoid comparing evidence'], answer: 0 },
      { prompt: 'Choose the best response to the question you hear.', audioPrompt: 'Lecturer: What is the likely benefit of this change?', options: ['A more precise and manageable argument', 'A longer report with fewer sources', 'A project that requires no analysis', 'A conclusion chosen before research'], answer: 0 },
    ],
  },
  {
    id: 'write-photo',
    title: 'Write About the Photo',
    area: 'Writing',
    icon: PenLine,
    desc: 'Describe visible details precisely and develop a coherent response.',
    time: '1 min',
    task: 'Write a detailed description based only on the scene.',
    prompt: 'Write a description of the photograph below in one minute. Describe only details you can actually see.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ac/Students_planting_trees.jpg/960px-Students_planting_trees.jpg',
    imageAlt: 'Students and their teacher planting a young tree together on school grounds.',
  },
  {
    id: 'interactive-writing',
    title: 'Interactive Writing',
    area: 'Writing',
    icon: PenLine,
    desc: 'Develop a clear position, support it and extend your argument.',
    time: '5 min + 3 min',
    task: 'Write a developed response to the prompt.',
    prompt:
      'Some people believe universities should prioritise practical skills, while others argue that theoretical knowledge is equally important. Which view do you support? Explain your reasoning with examples.',
    followUpPrompt: 'Develop your first response further. Give one specific example, address a possible opposing view, and explain whether it changes your position.',
  },
  {
    id: 'speak-photo',
    title: 'Speak About the Photo',
    area: 'Speaking',
    icon: Mic,
    desc: 'Speak fluently and organise a vivid, accurate description.',
    time: '90 sec',
    task: 'Record or type a spoken response.',
    prompt: 'Describe the people, setting and actions you can see. Explain how the activity may benefit the school or community.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ac/Students_planting_trees.jpg/960px-Students_planting_trees.jpg',
    imageAlt: 'Students and their teacher in Ghana planting a young tree together on school grounds.'
  },
  {
    id: 'read-speak',
    title: 'Read, Then Speak',
    area: 'Speaking',
    icon: Mic,
    desc: 'Build a spontaneous, extended response with examples.',
    time: '90 sec',
    task: 'Speak about the topic with a clear beginning, development and conclusion.',
    prompt:
      'Do you think young people learn more from formal education or from practical experience? Explain your opinion and give examples.',
  },
  {
    id: 'interactive-speaking',
    title: 'Interactive Speaking',
    area: 'Speaking',
    icon: Mic,
    desc: 'Respond naturally to follow-up questions in a simulated conversation.',
    time: '35 sec / response',
    task: 'Answer as if speaking with an interviewer.',
    prompt:
      'Your class is planning a community project. What problem would you choose to address, and why?',
  },
  {
    id: 'writing-sample',
    title: 'Writing Sample',
    area: 'Writing',
    icon: PenLine,
    desc: 'Produce a sustained, organised academic response.',
    time: '5 min',
    task: 'Write a complete response with examples.',
    prompt:
      'Describe a skill you learned outside the classroom. How has it influenced the way you approach challenges?',
  },
  {
    id: 'listen-speak',
    title: 'Listen, Then Speak',
    area: 'Speaking',
    icon: Mic,
    desc: 'Listen to a spoken question and respond aloud using your microphone.',
    time: '45 sec / response',
    task: 'Listen to the question, then record a clear spoken response.',
    prompt: 'Listen to the question and respond naturally.',
  },
  {
    id: 'speaking-sample',
    title: 'Speaking Sample',
    area: 'Speaking',
    icon: Mic,
    desc: 'Deliver a clear extended response suitable for an academic audience.',
    time: '3 min',
    task: 'Speak at length, developing your ideas with examples.',
    prompt:
      'Talk about a person who has positively influenced your education. What did you learn from this person, and how have you applied it?',
  },
];
const speakingTimeLimit = (skillId?: string) => skillId === 'speaking-sample' ? 180 : skillId === 'interactive-speaking' ? 35 : 90;
const speakingPrepTimeLimit = (skillId?: string) => skillId === 'interactive-speaking' ? 0 : skillId === 'speaking-sample' ? 30 : ['speak-photo', 'read-speak'].includes(skillId || '') ? 20 : 15;
const skillTimeLimit = (skillId?: string) => ({ 'fill-blanks': 20, 'read-complete': 180, 'listen-type': 60, 'interactive-reading': 480, 'write-photo': 60, 'writing-sample': 300 } as Record<string, number>)[skillId || ''] || 0;
const resources = [
  {
    name: 'DET Official Handbook',
    kind: 'DET · official guide',
    detail: 'Official explanations of question types, timing, scoring and preparation strategies.',
    url: 'https://englishtest-static.duolingo.com/media/resources/GPN%20The%20DET%20Handbook.pdf',
  },
  {
    name: 'DET Official Sample Questions',
    kind: 'DET · official practice',
    detail: 'Official sample questions and practice material for familiarising yourself with DET task formats.',
    url: 'https://englishtest-static.duolingo.com/media/resources/GPN%20DET%20Sample%20Questions%20-%20Full.pdf',
  },
  {
    name: 'DET Official Practice Test',
    kind: 'DET · official practice',
    detail: 'Official free adaptive practice test. It runs on Duolingo’s website; ISOMO cannot import its official score range or results.',
    url: 'https://englishtest.duolingo.com/practice',
  },
  {
    name: 'DET Official Test Structure and Question Types',
    kind: 'DET · official guide',
    detail: 'Review the current test stages, question families and adaptive format.',
    url: 'https://testcenter.zendesk.com/hc/en-us/articles/39104891663245-Test-Structure',
  },
  {
    name: 'DET Official Scoring Guide',
    kind: 'DET · official scoring',
    detail: 'Understand how different question types and open responses are evaluated.',
    url: 'https://testcenter.zendesk.com/hc/en-us/articles/39104960626189-How-the-Items-Are-Scored',
  },
  {
    name: 'DET Official Readiness and Preparation Hub',
    kind: 'DET · official resource hub',
    detail: 'Start from the test maker’s preparation hub for current readiness information and resources.',
    url: 'https://englishtest.duolingo.com/prepare',
  },
  {
    name: 'Arno Prep Centeraration Platform',
    kind: 'Arno · practice platform',
    detail: 'Explore Arno’s DET practice, mock tests, vocabulary tools and writing and speaking feedback. Some features may require an account or subscription.',
    url: 'https://goarno.io/',
  },
  {
    name: 'Arno Full DET Practice Test Walkthrough',
    kind: 'Arno · YouTube lesson',
    detail: 'Watch Arno work through a full DET practice test and explain strategies across the major question types.',
    url: 'https://www.youtube.com/watch?v=uVu3L63evW0',
    longVideo: true,
  },
  {
    name: 'ISOMO recommended DET video lesson',
    kind: 'YouTube · ISOMO selected lesson',
    detail: 'A recommended DET preparation lesson. After watching, complete the 45-minute independent practice task and submit a screenshot.',
    url: 'https://youtu.be/xu6Zq-K7Uwo?si=pIkH5pvnNeHpcLJf',
    longVideo: true,
  },
  {
    name: 'Teacher Luke · Full DET practice and strategy lessons',
    kind: 'Teacher Luke · YouTube channel',
    detail: 'Explore full-length DET practice tests, answer explanations and skill-specific lessons. Choose a full lesson, then complete the 45-minute independent practice task.',
    url: 'https://www.youtube.com/@teacherluke-det/videos',
  },
  {
    name: 'Teacher Luke · Full DET practice test (2026 format)',
    kind: 'Teacher Luke · long-form YouTube lesson',
    detail: 'Find the full-length 2026-format DET practice test with answers and strategy explanations. This long lesson is followed by 45 minutes of independent practice and screenshot submission.',
    url: 'https://www.youtube.com/results?search_query=Teacher+Luke+Full+Duolingo+English+Test+November+2026+Format',
    longVideo: true,
  },
  {
    name: 'Arno · Full-length DET walkthroughs and tutorials',
    kind: 'Arno · YouTube channel',
    detail: 'Explore DET question-type walkthroughs, mock-test explanations and preparation strategies from Arno.',
    url: 'https://www.youtube.com/@ArnoLearning/videos',
  },
  {
    name: 'Arno: All DET Question Types Explained',
    kind: 'Arno · YouTube lesson',
    detail: 'A guided overview of the DET question types and how they fit into the test.',
    url: 'https://www.youtube.com/watch?v=70k6WSDuidU',
  },
  {
    name: 'Quill Full Activity Library',
    kind: 'Quill · free practice library',
    detail: 'Browse Quill’s literacy activities for grammar, sentence construction, proofreading, reading and evidence-based writing.',
    url: 'https://www.quill.org/',
  },
  {
    name: 'Quill Grammar',
    kind: 'Quill · grammar',
    detail: 'Practise grammar and mechanics, including punctuation, sentence structure and usage.',
    url: 'https://www.quill.org/grammar',
  },
  {
    name: 'Quill Proofreader',
    kind: 'Quill · editing',
    detail: 'Edit passages and practise identifying grammatical and mechanical errors.',
    url: 'https://www.quill.org/proofreader',
  },
  {
    name: 'Quill Reading for Evidence',
    kind: 'Quill · reading and writing',
    detail: 'Read nonfiction texts, support claims with textual evidence and revise written explanations.',
    url: 'https://www.quill.org/reading-for-evidence',
  },
  {
    name: 'Quill Connect',
    kind: 'Quill · sentence construction',
    detail: 'Combine ideas into more precise, varied and complex sentences.',
    url: 'https://www.quill.org/connect',
  },
  {
    name: 'Quill Teacher and Student Activity Guide',
    kind: 'Quill · resource directory',
    detail: 'Learn about Quill’s free literacy tools, activity types and classroom use.',
    url: 'https://www.quill.org/faq',
  },
  {
    name: 'YouTube: Arno Prep Centeraration Videos',
    kind: 'YouTube · Arno',
    detail: 'Use this Arno practice walkthrough as a starting point, then explore related DET lessons and question-type tutorials.',
    url: 'https://www.youtube.com/watch?v=uVu3L63evW0',
  },
  {
    name: 'YouTube: Official Duolingo English Test Channel',
    kind: 'YouTube · official DET',
    detail: 'Browse official DET walkthroughs, announcements and preparation videos.',
    url: 'https://www.youtube.com/@DuolingoEnglishTest/videos',
  },
  {
    name: 'YouTube: DET Question-Type Tutorials',
    kind: 'YouTube · DET practice',
    detail: 'Find demonstrations and practice lessons for each DET question type. Check upload dates against the current test format.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+current+question+types+tutorial',
  },
  {
    name: 'YouTube: DET Speaking and Writing Practice',
    kind: 'YouTube · productive skills',
    detail: 'Explore sample responses, timed speaking drills, writing demonstrations and feedback lessons.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+speaking+writing+practice+sample+answers',
  },
  {
    name: 'YouTube: Academic Listening and Reading',
    kind: 'YouTube · receptive skills',
    detail: 'Build listening comprehension, note-taking, inference and academic reading skills.',
    url: 'https://www.youtube.com/results?search_query=advanced+academic+English+listening+reading+comprehension+practice',
  },
  {
    name: 'College Board SAT Reading and Writing',
    kind: 'College Board · academic skills',
    detail: 'Practise information and ideas, craft and structure, expression of ideas and Standard English conventions. These are transferable English skills, not DET questions.',
    url: 'https://satsuite.collegeboard.org/sat/whats-on-the-test/reading-writing',
  },
  {
    name: 'College Board Student Question Bank',
    kind: 'College Board · official practice',
    detail: 'Access thousands of official SAT Suite questions and filter Reading and Writing practice by domain, skill and difficulty.',
    url: 'https://satsuite.collegeboard.org/practice/student-question-bank',
  },
  {
    name: 'College Board Reading and Writing Question Bank',
    kind: 'College Board · reading and writing',
    detail: 'Practise evidence, inference, central ideas, vocabulary in context, text structure, transitions and grammar conventions.',
    url: 'https://satsuite.collegeboard.org/practice/student-question-bank/reading-writing',
  },
  {
    name: 'College Board Bluebook Practice Tests',
    kind: 'College Board · mock tests',
    detail: 'Use official digital SAT practice tests to build stamina, test-interface familiarity and timed reading skills.',
    url: 'https://satsuite.collegeboard.org/practice/practice-tests/bluebook',
  },
  {
    name: 'College Board SAT Practice and Preparation',
    kind: 'College Board · resource hub',
    detail: 'Find study plans, practice tests, question banks, targeted practice and educator resources.',
    url: 'https://satsuite.collegeboard.org/practice',
  },
  {
    name: 'Khan Academy Official SAT Reading and Writing',
    kind: 'College Board partner · free lessons',
    detail: 'Use the College Board partnership course for structured reading, vocabulary, grammar and writing practice.',
    url: 'https://www.khanacademy.org/sat-reading-and-writing',
  },
  {
    name: 'College Board Question of the Day',
    kind: 'College Board · daily practice',
    detail: 'Complete a short official Reading and Writing question to build a consistent practice habit.',
    url: 'https://qotd.collegeboard.org/',
  },
  {
    name: 'Official DET practice and readiness',
    kind: 'Official guide',
    detail: 'Understand the current test format, rules and question types.',
    url: 'https://englishtest.duolingo.com/prepare',
  },
  {
    name: 'DET 2026 Scoring Guide for Teachers',
    kind: 'Teacher resource',
    detail: 'Official scoring criteria, task formats and sample responses.',
    url: 'https://englishtest-static.duolingo.com/media/resources/DET_Scoring%20Guide%20for%20Teachers%20%282026%29.pdf',
  },
  {
    name: 'Official DET 2025 test walkthrough',
    kind: 'YouTube · official',
    detail: 'Watch the official Duolingo English Test walkthrough covering the current test experience and task types.',
    url: 'https://www.youtube.com/watch?v=VttOg1fbsa8',
  },
  {
    name: 'DET complete course: all question types and full practice',
    kind: 'YouTube · full course',
    detail: 'A long-form course covering the task families, strategies and a full practice test. Compare advice with current official guidance.',
    url: 'https://www.youtube.com/watch?v=v5SsL7Oqxrg',
  },
  {
    name: 'Official Duolingo English Test video library',
    kind: 'YouTube · official channel',
    detail: 'Find official walkthroughs, announcements and preparation videos from the test maker.',
    url: 'https://www.youtube.com/@DuolingoEnglishTest/videos',
  },
  {
    name: 'Read and Select: advanced vocabulary practice',
    kind: 'YouTube · reading',
    detail: 'Practise recognising real English words, spelling patterns and advanced vocabulary under time pressure.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Read+and+Select+advanced+practice',
  },
  {
    name: 'Fill in the Blanks: grammar and context',
    kind: 'YouTube · reading',
    detail: 'Learn to use sentence structure, collocations, word forms and context to complete missing words.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Fill+in+the+Blanks+lesson+practice',
  },
  {
    name: 'Read and Complete: C-test strategies',
    kind: 'YouTube · reading',
    detail: 'Build accuracy with word endings, prefixes, suffixes, grammar and context clues.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Read+and+Complete+C-test+practice',
  },
  {
    name: 'Interactive Reading: complete question-set walkthrough',
    kind: 'YouTube · reading',
    detail: 'Practise identifying main ideas, selecting evidence, completing summaries and understanding implications.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Interactive+Reading+new+format+practice',
  },
  {
    name: 'Listen and Type: dictation accuracy drills',
    kind: 'YouTube · listening',
    detail: 'Train careful listening for articles, prepositions, verb endings, plurals and sentence punctuation.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Listen+and+Type+dictation+practice',
  },
  {
    name: 'Interactive Listening: conversation and summary practice',
    kind: 'YouTube · listening',
    detail: 'Follow a conversation, track speaker intentions, complete responses and summarise key information.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Interactive+Listening+new+format+practice',
  },
  {
    name: 'Listening practice with British, American and international accents',
    kind: 'YouTube · listening',
    detail: 'Develop comprehension across different speaking speeds, accents and natural connected speech.',
    url: 'https://www.youtube.com/results?search_query=English+listening+practice+different+accents+British+American+advanced',
  },
  {
    name: 'Write About the Photo: high-scoring descriptions',
    kind: 'YouTube · writing',
    detail: 'Practise precise observation, specific vocabulary, sentence variety and coherent photo descriptions.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Write+About+the+Photo+practice+145+160',
  },
  {
    name: 'Interactive Writing: plan, develop and extend',
    kind: 'YouTube · writing',
    detail: 'Learn to answer the first prompt clearly and develop the follow-up with relevant detail and examples.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Interactive+Writing+new+format+practice',
  },
  {
    name: 'Writing Sample: extended academic responses',
    kind: 'YouTube · writing',
    detail: 'Build a clear position, logical paragraphs, relevant examples, accurate grammar and a strong conclusion.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Writing+Sample+high+score+examples',
  },
  {
    name: 'Speak About the Photo: fluent visual descriptions',
    kind: 'YouTube · speaking',
    detail: 'Practise describing people, places, actions and relationships with detail and natural fluency.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Speak+About+the+Photo+practice',
  },
  {
    name: 'Read, Then Speak: organise an extended response',
    kind: 'YouTube · speaking',
    detail: 'Turn a written prompt into a structured spoken answer with a clear point, support and examples.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Read+Then+Speak+practice',
  },
  {
    name: 'Interactive Speaking: follow-up response drills',
    kind: 'YouTube · speaking',
    detail: 'Practise responding directly, extending ideas and maintaining coherence across follow-up questions.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Interactive+Speaking+practice+new+format',
  },
  {
    name: 'Speaking Sample: extended responses and delivery',
    kind: 'YouTube · speaking',
    detail: 'Improve response organisation, pronunciation, pace, clarity and the development of examples.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Speaking+Sample+high+score+examples',
  },
  {
    name: 'Advanced vocabulary for 145–160 performance',
    kind: 'YouTube · vocabulary',
    detail: 'Build precise academic and general vocabulary through meaning, collocations and use in context.',
    url: 'https://www.youtube.com/results?search_query=advanced+English+vocabulary+for+Duolingo+English+Test+145+160',
  },
  {
    name: 'Academic grammar and complex sentence control',
    kind: 'YouTube · grammar',
    detail: 'Review clauses, agreement, tense consistency, articles, prepositions and sentence variety.',
    url: 'https://www.youtube.com/results?search_query=advanced+English+grammar+for+Duolingo+English+Test',
  },
  {
    name: 'Pronunciation, stress and connected speech',
    kind: 'YouTube · pronunciation',
    detail: 'Practise word stress, sentence stress, intonation and clear connected speech.',
    url: 'https://www.youtube.com/results?search_query=English+pronunciation+stress+intonation+connected+speech+advanced',
  },
  {
    name: 'Fluency: speak naturally without long pauses',
    kind: 'YouTube · fluency',
    detail: 'Develop idea generation, linking expressions, pacing and confident spontaneous speech.',
    url: 'https://www.youtube.com/results?search_query=English+speaking+fluency+advanced+spontaneous+speaking+practice',
  },
  {
    name: 'Timed DET practice tests and exam simulations',
    kind: 'YouTube · mock tests',
    detail: 'Watch complete practice simulations and practise managing time across mixed question types.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+full+mock+test+2026',
  },
  {
    name: 'DET scoring criteria and response analysis',
    kind: 'YouTube · scoring',
    detail: 'Understand how language proficiency, content, coherence and delivery affect performance.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+scoring+criteria+response+analysis',
  },
  {
    name: 'Academic listening: lectures and note-taking',
    kind: 'YouTube · academic English',
    detail: 'Listen for claims, supporting details, examples and transitions in short academic talks.',
    url: 'https://www.youtube.com/results?search_query=academic+English+listening+lecture+note+taking+practice',
  },
  {
    name: 'Critical reading: inference and evidence',
    kind: 'YouTube · academic English',
    detail: 'Practise distinguishing facts from opinions, drawing inferences and locating textual evidence.',
    url: 'https://www.youtube.com/results?search_query=advanced+English+reading+comprehension+inference+evidence',
  },
  {
    name: 'BBC Learning English',
    kind: 'Audio · listening',
    detail: 'Short listening lessons, vocabulary and pronunciation practice.',
    url: 'https://www.bbc.co.uk/learningenglish',
  },
  {
    name: 'VOA Learning English',
    kind: 'Audio · reading',
    detail: 'Accessible news, slow-speed audio and transcripts.',
    url: 'https://learningenglish.voanews.com/',
  },
  {
    name: 'TED-Ed',
    kind: 'Video · critical thinking',
    detail: 'Short educational videos with ideas worth discussing.',
    url: 'https://ed.ted.com/',
  },
  {
    name: 'TED Talks',
    kind: 'Video · speaking',
    detail: 'Listen to structured arguments and practise summarising them.',
    url: 'https://www.ted.com/talks',
  },
  {
    name: 'Project Gutenberg',
    kind: 'Reading',
    detail: 'Free public-domain literature for reading fluency.',
    url: 'https://www.gutenberg.org/',
  },
  {
    name: 'Breaking News English',
    kind: 'Reading · listening',
    detail: 'Levelled news lessons with audio and comprehension activities.',
    url: 'https://breakingnewsenglish.com/',
  },
];

const internalLessons = [
  { id:'det-overview', name:'Understand the DET: format and task families', kind:'DET foundations · in-app lesson', detail:'Learn how the test is organised and how to prepare for its changing task mix.', source:'Source: Duolingo English Test, The DET Handbook and official Test Structure guidance. Official ISOMO Academy identity image from https://www.isomo-rw.com/isomo-academy/ (logo hosted on the official Isomo website). ISOMO summary; consult the test maker for the latest rules.', images:[{src:'https://www.isomo-rw.com/wp-content/uploads/2024/01/isomo_academy_white-logo-1024x471.png',alt:'Official Isomo Academy logo',caption:'The official Isomo Academy identity, connecting DET preparation to the Academy’s academic preparation programme.',credit:'Image: Isomo Academy official website',sourceUrl:'https://www.isomo-rw.com/isomo-academy/',isBrand:true}], sections:[
    { heading:'What the test measures', text:'The Duolingo English Test measures how effectively you use English to understand information and communicate. Tasks sample reading, listening, writing and speaking, including tasks that combine these skills.', bullets:['Read and interpret words, sentences and short texts.','Understand spoken English and accurately capture key information.','Write clear, developed responses for a purpose and audience.','Speak fluently, organise ideas and support them with relevant details.'] },
    { heading:'How to prepare', text:'The test is adaptive: the difficulty of some questions can change in response to your performance. Focus on accurate, independent language use rather than memorising answer patterns.', bullets:['Practise every skill, not only your strongest one.','Use a timer so that planning and responding become efficient.','Read instructions carefully; task requirements differ.','Take the official practice test to familiarise yourself with the experience.'] },
    { heading:'Worked example', text:'A student receives a prompt asking whether online learning is as effective as classroom learning. A strong plan is: (1) answer directly—both can be effective, but classroom learning offers more immediate interaction; (2) explain the reason; (3) give a specific example, such as a laboratory class; and (4) acknowledge that online learning offers flexibility. This demonstrates a clear position, development and balance.'},
    { heading:'ISOMO study task', text:'Write a short weekly plan with one reading, one listening, one writing and one speaking activity. Record what you found difficult and repeat the weakest task type.'}
  ]},
  { id:'read-select', name:'Read and Select: vocabulary precision', kind:'Reading · vocabulary lesson', detail:'Build fast recognition of correctly spelled, real English words.', source:'Source: Duolingo English Test official sample-question materials and public DET preparation guidance. Explanations and exercises written by ISOMO.', sections:[
    { heading:'The skill', text:'You must distinguish genuine English words from plausible-looking invented forms. Strong vocabulary knowledge includes spelling, word families, collocations and meaning—not simply guessing from appearance.'},
    { heading:'A reliable method', bullets:['Check whether the spelling matches a word you know.','Recall the word’s meaning and how it is used in a sentence.','Watch for familiar prefixes and suffixes, but do not assume every plausible combination is a word.','Do not select a word merely because it resembles another word.']},
    { heading:'Practice set', text:'Select the real words: meticulous · drandish · eloquent · plimsy · resilient · frastive. ISOMO answer key: meticulous, eloquent and resilient. “Drandish”, “plimsy” and “frastive” are invented for this exercise.'},
    { heading:'Worked example', text:'Word: “meticulous”. Meaning: extremely careful about details. Context: “The researcher kept meticulous records of every interview.” Why it fits: the sentence describes careful, detailed record-keeping. Contrast: “The researcher kept meticulous records” is natural; “meticulous water” is not a normal collocation.'},
    { heading:'Build retention', text:'Keep a vocabulary notebook with the word, a plain-English definition, one original sentence, a synonym and the date for review. Revisit new words after one day, three days and one week.'}
  ]},
  { id:'fill-blanks', name:'Fill in the Blanks: grammar and context', kind:'Reading · grammar lesson', detail:'Use sentence meaning, grammar and word form to complete missing words.', source:'Source: DET official task descriptions and public sample materials. ISOMO-authored teaching notes and practice examples.', sections:[
    { heading:'Read around the gap', text:'Read the whole sentence before choosing. Nearby words often reveal the required meaning, part of speech, tense, number or grammatical pattern.'},
    { heading:'Three checks', bullets:['Meaning: does the word make sense in the sentence?','Grammar: does it agree with the subject and surrounding words?','Form: is a noun, verb, adjective or adverb required?']},
    { heading:'Worked example', text:'“The findings were ___ with the original hypothesis.” The best answer is “consistent”: the phrase is “consistent with”, and the sentence requires an adjective.'},
    { heading:'Try it', text:'“The committee postponed its decision until further evidence became ___.” Choose: available / availability / availably. Answer: available. It follows “became” as a subject complement.'}
  ]},
  { id:'read-complete', name:'Read and Complete: reconstructing words', kind:'Reading · spelling lesson', detail:'Use context and spelling patterns to complete partially displayed words.', source:'Source: Duolingo English Test public task descriptions and sample materials. ISOMO-authored examples.', sections:[
    { heading:'Work from meaning to spelling', text:'Read the complete sentence first. Predict the word from context, then check its spelling and grammar against the letters already visible.'},
    { heading:'Example', text:'“Effective communication depends on careful listen___ and thoughtful responses.” The missing word is “listening”. The phrase “careful listening” requires a noun/gerund.'},
    { heading:'Worked example', text:'Sentence: “The district introduced a new system to improve the reliab___ of its water supply.” The missing word is “reliability”. The clue is “the”, which requires a noun; “reliable” is an adjective and does not fit this position.'},
    { heading:'Useful habits', bullets:['Identify the part of speech before typing.','Check common suffixes such as -tion, -ment, -ing and -ity.','Reread the completed sentence for meaning and grammar.','Avoid adding letters that are not supported by the word pattern.']}
  ]},
  { id:'listening', name:'Listening: detail, purpose and inference', kind:'Listening · comprehension lesson', detail:'Practise understanding spoken information, speaker intention and key details.', source:'Source: DET official task descriptions; BBC Learning English and VOA Learning English listening-skills guidance. ISOMO synthesis; no third-party lesson text reproduced.', sections:[
    { heading:'Listen with a purpose', text:'Before listening, identify what information the task may require. During listening, follow the main idea, speaker attitude, sequence and supporting details.'},
    { heading:'Three listening passes', bullets:['First: identify the topic, speakers and overall purpose.','Next: notice names, numbers, contrasts, reasons and examples.','Finally: check whether your answer is directly supported or only guessed.']},
    { heading:'ISOMO listening script', text:'“The library will remain open later during examination week. The change follows requests from students who attend afternoon classes. Staff will monitor attendance before deciding whether to keep the extended hours.”'},
    { heading:'Worked example', text:'Listen for the reason, then separate it from the decision: “The library will remain open later during examination week because afternoon students requested more study time.” Question: Why are the hours changing? Answer: Afternoon students requested more study time. “Staff will monitor attendance” tells us how the library will evaluate the change, not why it began.'},
    { heading:'Check understanding', text:'Question: Why is the library extending its hours? Answer: To accommodate students who attend afternoon classes. What will determine whether the change continues? Answer: Staff monitoring of attendance.'}
  ]},
  { id:'writing', name:'Writing: develop a clear academic response', kind:'Writing · response lesson', detail:'Plan, develop and check a focused response with evidence and examples.', source:'Source: DET official scoring guidance for teachers and public writing-task descriptions. ISOMO-authored framework; not an official scoring rubric.', sections:[
    { heading:'A dependable response structure', bullets:['Opening: answer the prompt directly and state your position.','Development: explain the main reason and show how it supports your position.','Example: include a specific, relevant example rather than a vague claim.','Closing: connect the ideas and, where appropriate, acknowledge a limitation.']},
    { heading:'Example prompt', text:'“Should universities make community service part of the curriculum?” A strong response would take a clear position, explain educational or civic benefits, provide a realistic example and consider workload or accessibility.'},
    { heading:'Worked example', text:'Prompt: “Should universities make community service part of the curriculum?” Model response: “Universities should encourage community service because it connects academic learning with local needs. For example, education students could support reading clubs, while environmental science students could help community groups monitor waste. These activities develop communication and problem-solving skills. However, participation should be flexible so that students with employment or caring responsibilities are not disadvantaged. Overall, well-designed service learning can strengthen both professional development and civic responsibility.” Notice the direct position, explanation, concrete examples and balanced qualification.'},
    { heading:'Revision checklist', bullets:['Does every paragraph answer the prompt?','Are ideas connected with accurate transitions?','Have you used varied sentence structures without sacrificing clarity?','Are grammar, punctuation and word choice accurate?','Have you avoided unsupported statistics and memorised generic phrases?']}
  ]},
  { id:'speaking', name:'Speaking: fluency, structure and development', kind:'Speaking · oral communication lesson', detail:'Organise spoken answers and extend ideas naturally under time pressure.', source:'Source: DET official scoring guidance for teachers and public speaking-task descriptions. ISOMO-authored practice framework.', sections:[
    { heading:'Use a simple speaking arc', bullets:['Answer: respond to the question immediately.','Explain: give the reason behind your view.','Illustrate: add a concrete example or brief experience.','Reflect: explain why the example matters or what follows from it.']},
    { heading:'Practice prompt', text:'“Describe a skill that every university student should develop.” Speak for 60–90 seconds. Give a clear answer, explain its value, use a specific example and finish with a practical implication.'},
    { heading:'Worked example', text:'Prompt: “Describe a skill every university student should develop.” Model spoken response: “I believe every university student should develop critical thinking. It helps learners evaluate information rather than accepting every claim they encounter. For example, when researching an assignment, a student can compare several sources and check whether the evidence supports the conclusion. This skill is useful beyond university because people make decisions about work, health and public issues every day. For that reason, I consider critical thinking essential.” The response answers, explains, illustrates and reflects.'},
    { heading:'Improve delivery', text:'Speak at a natural pace, pronounce word endings clearly and use pauses between ideas. If you make a small mistake, correct it briefly and continue rather than restarting the entire response.'}
  ]},
  { id:'photo-description', name:'Describe a Photo: observe before you interpret', kind:'Speaking and writing · visual description', detail:'Describe visible details accurately and build a coherent picture for the listener.', source:'Photo: “Tree planting in Rwanda” by Germain92, Wikimedia Commons, 26 April 2023, CC BY-SA 4.0. Source page: https://commons.wikimedia.org/wiki/File:Tree_planting_in_Rwanda.jpg. Lesson and model response written by ISOMO.', image:{src:'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/Tree_planting_in_Rwanda.jpg/960px-Tree_planting_in_Rwanda.jpg',alt:'Young people in Rwanda crouch together and plant a small tree in the soil.',caption:'Young people planting a tree in Rwanda during an environmental activity.',credit:'Photo by Germain92 · Wikimedia Commons · CC BY-SA 4.0',sourceUrl:'https://commons.wikimedia.org/wiki/File:Tree_planting_in_Rwanda.jpg'}, sections:[
    { heading:'Move from broad to specific', bullets:['Set the scene: identify the setting and overall activity.','Describe people or objects: position, appearance and actions.','Add relationships: explain how visible elements connect.','Conclude carefully: mention atmosphere only when supported by visible evidence.']},
    { heading:'Worked example: describe the Rwanda photograph', text:'“The photograph shows a group of young people taking part in a tree-planting activity in Rwanda. They are crouching close to the ground and working together around a small seedling. One participant appears to be handling the soil while others help position or support the plant. The activity takes place outdoors on a patch of grass and exposed earth. The image suggests cooperation and environmental responsibility. It may be part of a community conservation initiative, although the exact event is not confirmed by the photograph alone.”'},
    { heading:'Why this is effective', text:'The response starts with the main activity, adds visible details, explains how participants are working together and ends with a cautious interpretation. It avoids inventing names, exact location or motives that cannot be confirmed from the image.'},
    { heading:'Practice', text:'Describe the photograph again in 45 seconds. This time, focus on the people’s positions, the seedling, the soil and the outdoor setting. Do not repeat the model word for word.'}
  ]},
  { id:'academic-reading', name:'Academic reading: evidence, inference and argument', kind:'Academic English · reading lesson', detail:'Distinguish a writer’s claim from evidence and reasonable inference.', source:'Source: College Board SAT Reading and Writing skill domains and Quill literacy pedagogy. ISOMO adaptation for transferable English skills; not DET questions.', sections:[
    { heading:'Claim, evidence and inference', text:'A claim is an idea the writer wants readers to accept. Evidence is information used to support it. An inference is a conclusion that follows from the evidence, even if it is not stated word for word.'},
    { heading:'Short passage', text:'“After the town added shaded seating and safer crossings near the market, pedestrian visits increased during the hottest part of the day. Shop owners also reported more lunchtime customers. The study did not examine changes in overall household spending.”'},
    { heading:'Questions', bullets:['What changed after the improvements? Pedestrian visits increased during the hottest part of the day.','What is a reasonable inference? More comfortable walking conditions may encourage market visits.','What cannot be concluded? That total household spending increased; the study did not measure it.']},
    { heading:'Worked example', text:'Claim: “The town’s environmental improvements caused all local businesses to become more profitable.” Evidence: pedestrian visits and lunchtime customers increased after improvements, but total spending was not measured. Evaluation: the evidence supports a possible link with more visits, but it does not prove that all businesses became more profitable. The original claim is too broad.'},
    { heading:'Reading strategy', text:'Return to the passage for evidence. Eliminate options that use absolute language, introduce facts not stated or confuse correlation with proof of causation.'}
  ]},
  { id:'vocabulary-building', name:'Academic vocabulary: learn words in context', kind:'Vocabulary · independent study', detail:'Learn precise words through collocations, word families and original sentences.', source:'Source: BBC Learning English and VOA Learning English public vocabulary-learning resources. ISOMO-authored word set and explanations.', sections:[
    { heading:'High-value vocabulary', text:'Meticulous: very careful and precise. “The researcher kept meticulous records.”\n\nSubstantial: large or important in amount. “The project requires substantial investment.”\n\nFeasible: possible and practical. “The team proposed a feasible solution.”\n\nAmbiguous: having more than one possible meaning. “The instruction was ambiguous.”\n\nResilient: able to recover after difficulty. “The community became more resilient after the floods.”'},
    { heading:'Worked example: choose the precise word', text:'Sentence: “The district’s plan is ___ because it can be completed with the available staff and budget.” Answer: “feasible”. Reason: feasible means possible and practical in the circumstances. “Substantial” means large or important, while “ambiguous” means unclear; neither expresses the intended meaning.'},
    { heading:'Learn actively', bullets:['Write a definition without copying a dictionary entry.','Record common word partners (for example, “substantial evidence”).','Create a sentence about your studies or community.','Review the word later and use it in speaking and writing.']}
  ]}
];

const mockItems = [
  {
    id: 'published-preppass-sample-grammar',
    type: 'Fill in the Blanks',
    area: 'Reading',
    q: 'She ___ to the gym every morning before work. Which choice is correct?',
    opts: ['A going', 'B go', 'C goes', 'D gone'],
    a: 2,
    seconds: 25,
    source: 'Published sample question · PrepPass (free DET practice sample)',
    explanation: "The subject 'she' is third-person singular in the present simple, so the verb takes -s: goes. 'Every morning' signals a regular habit."
  },
  {
    id: 'published-vmapu-sample-vocabulary',
    type: 'Read and Select',
    area: 'Reading',
    q: 'Is this a real English word?',
    opts: ['Yes — quixotic', 'No — it is not a real word'],
    a: [0],
    seconds: 5,
    source: 'Published sample word · VmapU DET practice',
    explanation: "Quixotic is a real adjective meaning exceedingly idealistic or impractical."
  },


  {
    id:'isomo-vocab-precision-01', type:'Read and Select', area:'Reading',
    q:'Select all correctly spelled English words.',
    opts:['accommodate','definately','conscientious','occurence','indispensable','recieve'],
    a:[0,2,4], seconds:30,
    source:'ISOMO original practice · vocabulary accuracy',
    explanation:'Accommodate, conscientious and indispensable are correctly spelled. The other options contain common spelling errors.'
  },
  {
    id:'isomo-vocab-precision-02', type:'Read and Select', area:'Reading',
    q:'Select the real English words.',
    opts:['ubiquitous','perceptive','flinter','candid','obstinate','glarm'],
    a:[0,1,3,4], seconds:30,
    source:'ISOMO original practice · vocabulary accuracy'
  },
  {
    id:'isomo-fill-01', type:'Fill in the Blanks', area:'Reading',
    q:'Despite the limited budget, the team developed a ___ solution that could be implemented immediately.',
    opts:['feasible','feasibility','feasibly','feasiblyness'], a:0, seconds:40,
    source:'ISOMO original practice · context and word form'
  },
  {
    id:'isomo-fill-02', type:'Fill in the Blanks', area:'Reading',
    q:'The report provides ___ evidence that the intervention improved attendance.',
    opts:['compel','compelling','compelled','compulsion'], a:1, seconds:40,
    source:'ISOMO original practice · context and word form'
  },
  {
    id:'isomo-fill-03', type:'Fill in the Blanks', area:'Reading',
    q:'Students are encouraged to evaluate sources ___ before using them in academic writing.',
    opts:['critical','criticism','critically','critic'], a:2, seconds:40,
    source:'ISOMO original practice · grammar and adverbs'
  },
  {
    id:'isomo-readcomplete-01', type:'Read and Complete', area:'Reading',
    q:'Complete the word: The research team collected addit___ data before reaching a conclusion.',
    expected:'additional', seconds:55,
    source:'ISOMO original practice · spelling in context'
  },
  {
    id:'isomo-readcomplete-02', type:'Read and Complete', area:'Reading',
    q:'Complete the word: Public transpor___ can reduce congestion when services are reliable.',
    expected:'transport', seconds:55,
    source:'ISOMO original practice · spelling in context'
  },
  {
    id:'isomo-reading-inference-01', type:'Interactive Reading', area:'Reading',
    q:'A university introduced peer study groups. Students who attended regularly reported greater confidence, although the study did not measure final examination results. Which conclusion is best supported?',
    opts:['Peer groups may improve students’ confidence.','Peer groups guarantee higher examination scores.','Students who did not attend failed their courses.','The university removed individual study.'],
    a:0, seconds:75, source:'ISOMO original practice · inference and evidence'
  },
  {
    id:'isomo-reading-inference-02', type:'Interactive Reading', area:'Reading',
    q:'A farmer tested two irrigation methods on similar plots. The drip-irrigated plot used less water, while crop yields were comparable. What is the most reasonable inference?',
    opts:['Drip irrigation may use water more efficiently.','Drip irrigation always doubles crop yields.','The second plot received no water.','Weather has no effect on farming.'],
    a:0, seconds:75, source:'ISOMO original practice · inference and evidence'
  },
  {
    id:'isomo-reading-inference-03', type:'Interactive Reading', area:'Reading',
    q:'A museum extended its weekend opening hours. Visitor numbers rose, but the museum also introduced free family workshops during the same period. What should a careful reader conclude?',
    opts:['The longer hours alone caused the increase.','The workshops alone caused the increase.','Both changes may have contributed; the evidence does not isolate one cause.','The museum had fewer visitors.'],
    a:2, seconds:75, source:'ISOMO original practice · evaluating evidence'
  },
  {
    id:'isomo-listen-type-01', type:'Listen and Type', area:'Listening',
    q:'Listen carefully and type the sentence exactly as you hear it.',
    audio:'Although the proposal was ambitious, the committee agreed to examine it in greater detail.',
    expected:'although the proposal was ambitious, the committee agreed to examine it in greater detail.',
    seconds:65, source:'ISOMO original practice · sentence transcription'
  },
  {
    id:'isomo-listen-type-02', type:'Listen and Type', area:'Listening',
    q:'Listen carefully and type the sentence exactly as you hear it.',
    audio:'Reliable public information helps communities make informed decisions during emergencies.',
    expected:'reliable public information helps communities make informed decisions during emergencies.',
    seconds:65, source:'ISOMO original practice · sentence transcription'
  },
  {
    id:'isomo-listen-type-03', type:'Listen and Type', area:'Listening',
    q:'Listen carefully and type the sentence exactly as you hear it.',
    audio:'The lecturer emphasised that careful observation is essential to scientific research.',
    expected:'the lecturer emphasised that careful observation is essential to scientific research.',
    seconds:65, source:'ISOMO original practice · sentence transcription'
  },
  {
    id:'isomo-listening-detail-01', type:'Interactive Listening', area:'Listening',
    q:'A student explains that she cannot attend a morning seminar because her bus arrives late. The instructor suggests watching the recorded session and submitting questions before Friday. What does the instructor recommend?',
    opts:['Skip the seminar without following up.','Watch the recording and send questions before Friday.','Ask to cancel the course.','Attend a different university.'],
    a:1, seconds:75, source:'ISOMO original practice · listening for action and detail'
  },
  {
    id:'isomo-listening-purpose-02', type:'Interactive Listening', area:'Listening',
    q:'A speaker says: “We planned to hold the event outdoors, but the weather forecast predicts heavy rain. The community hall is available, so we will move the programme there and keep the original start time.” What is the main purpose of the announcement?',
    opts:['To cancel the event.','To announce a change of venue while keeping the schedule.','To postpone the event until next month.','To ask participants to bring outdoor equipment.'],
    a:1, seconds:75, source:'ISOMO original practice · main idea and purpose'
  },
  {
    id:'isomo-writing-01', type:'Writing Sample', area:'Writing',
    q:'Some people believe that universities should prioritise practical skills, while others value theoretical knowledge. Discuss both perspectives and explain your position.',
    seconds:210, open:true, source:'ISOMO original practice · extended academic writing'
  },
  {
    id:'isomo-writing-02', type:'Interactive Writing', area:'Writing',
    q:'Describe one change that could improve public transport in your community. Explain why it is needed, who would benefit and one challenge that decision-makers should consider.',
    seconds:210, open:true, source:'ISOMO original practice · problem and solution'
  },
  {
    id:'isomo-speaking-01', type:'Speaking Sample', area:'Speaking',
    q:'Describe a time when you had to learn something difficult. What strategy helped you, and what would you do differently next time?',
    seconds:150, open:true, source:'ISOMO original practice · personal experience and reflection'
  },
  {
    id:'isomo-speaking-02', type:'Read, Then Speak', area:'Speaking',
    q:'“Technology makes education more accessible, but it cannot replace human interaction.” Do you agree or disagree? Explain your position with examples.',
    seconds:150, open:true, source:'ISOMO original practice · argument and support'
  },
  {
    id:'isomo-photo-speaking-01', type:'Speak About the Photo', area:'Speaking',
    q:'Imagine a photograph showing volunteers planting young trees along a riverbank. Describe the people, their actions, the setting and the possible purpose of the activity.',
    seconds:120, open:true, source:'ISOMO original practice · structured visual description'
  },
  {
    type: 'Read and Select',
    area: 'Reading',
    q: 'Select the real English word.',
    opts: ['meticulous', 'drandish', 'eloquent', 'plimsy'],
    a: [0, 2],
    seconds: 25,
  },
  {
    type: 'Fill in the Blanks',
    area: 'Reading',
    q: 'The findings were ___ with the original hypothesis.',
    opts: ['consistent', 'consistency', 'consistently', 'consisting'],
    a: 0,
    seconds: 45,
  },
  {
    type: 'Listen and Type',
    area: 'Listening',
    q: 'Listen and type the sentence.',
    audio:
      'A thoughtful response considers evidence from more than one perspective.',
    seconds: 60,
  },
  {
    type: 'Interactive Reading',
    area: 'Reading',
    q: 'A city introduced protected cycling lanes. After one year, bicycle use increased and local shops reported more visitors. What is the best supported conclusion?',
    opts: [
      'Cycling lanes may benefit mobility and local commerce.',
      'All residents stopped using cars.',
      'The city reduced the number of shops.',
      'Cycling is the only form of transport.',
    ],
    a: 0,
    seconds: 90,
  },
  {
    type: 'Write About the Photo',
    area: 'Writing',
    q: 'Write a description of the photograph below in one minute. Describe only details you can actually see.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ac/Students_planting_trees.jpg/960px-Students_planting_trees.jpg',
    imageAlt: 'Students and their teacher planting a young tree together on school grounds.',
    seconds: 60,
    open: true,
  },
  {
    type: 'Interactive Listening',
    area: 'Listening',
    q: 'Listen to the conversation and choose the best response.',
    audio: 'Student: Our group presentation is too long, and we have only one day left to revise it. Tutor: Remove repeated examples and keep the strongest evidence. Student: Should we add another section about the background? Tutor: No, focus on the main findings and make the conclusion clear.',
    opts: [
      'Add more examples.',
      'Remove repetition and prioritise strong evidence.',
      'Cancel the presentation.',
      'Speak more slowly without editing.',
    ],
    a: 1,
    seconds: 90,
  },
  {
    type: 'Read and Complete',
    area: 'Reading',
    q: 'Complete the unfinished word: Effective communication depends on careful listen___ and thoughtful responses.',
    expected: 'ing',
    seconds: 90,
  },
  {
    type: 'Interactive Speaking',
    area: 'Speaking',
    q: 'What makes a team work effectively when members disagree?',
    audio: 'What makes a team work effectively when members disagree?',
    seconds: 120,
    open: true,
  },
  {
    type: 'Interactive Writing',
    area: 'Writing',
    q: 'Should schools require students to complete community service? Present a position and support it with reasons.',
    seconds: 210,
    open: true,
  },
  {
    type: 'Listen and Type',
    area: 'Listening',
    q: 'Listen and type the sentence.',
    audio:
      'The committee postponed its decision until further evidence became available.',
    seconds: 60,
  },
  {
    type: 'Speak About the Photo',
    area: 'Speaking',
    q: 'Describe the people, setting and actions shown in the photograph. Explain what may be happening.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ac/Students_planting_trees.jpg/960px-Students_planting_trees.jpg',
    imageAlt: 'Students and their teacher planting a young tree together on school grounds.',
    seconds: 90,
    open: true,
  },
  {
    type: 'Fill in the Blanks',
    area: 'Reading',
    q: 'The speaker offered a comprehens___ explanation that addressed the audience’s concerns.',
    expected: 'ive',
    seconds: 20,
  },
  {
    type: 'Read, Then Speak',
    area: 'Speaking',
    q: 'Is curiosity more important than intelligence in learning? Explain your view with examples.',
    seconds: 150,
    open: true,
  },
  {
    type: 'Interactive Reading',
    area: 'Reading',
    q: 'Researchers found that students who explained ideas to peers remembered concepts longer. What does this suggest?',
    opts: [
      'Teaching others can reinforce learning.',
      'Group work always replaces reading.',
      'Memory cannot be improved.',
      'Only advanced students benefit.',
    ],
    a: 0,
    seconds: 90,
  },
  {
    type: 'Writing Sample',
    area: 'Writing',
    q: 'Describe a challenge in your community and propose a realistic solution.',
    seconds: 210,
    open: true,
  },
  {
    type: 'Interactive Speaking',
    area: 'Speaking',
    q: 'How would you persuade classmates to participate in a new school initiative?',
    audio: 'How would you persuade classmates to participate in a new school initiative?',
    seconds: 120,
    open: true,
  },
  {
    type: 'Listen and Type',
    area: 'Listening',
    q: 'Listen and type the sentence.',
    audio:
      'Students benefit when feedback is specific, timely, and actionable.',
    seconds: 60,
  },
  {
    type: 'Speaking Sample',
    area: 'Speaking',
    q: 'Describe an experience that changed how you understand leadership.',
    seconds: 180,
    open: true,
  },
];
const bankTopics = [
  "urban transport and public space",
  "community libraries and digital access",
  "renewable energy in rural communities",
  "biodiversity and conservation",
  "public health communication",
  "financial literacy for young adults",
  "agricultural innovation and food security",
  "water conservation and sanitation",
  "artificial intelligence in education",
  "language learning and memory",
  "ethical leadership in organisations",
  "inclusive design in public services",
  "climate adaptation in African cities",
  "entrepreneurship and local markets",
  "scientific research and evidence",
  "teamwork in multicultural settings",
  "the value of public parks",
  "media literacy and misinformation",
  "vocational education and employment",
  "historic preservation and tourism",
  "ocean pollution and coastal livelihoods",
  "mental health awareness at school",
  "the role of museums in society",
  "remote work and collaboration",
  "the impact of sleep on learning",
  "public transport affordability",
  "responsible use of social media",
  "the importance of early childhood reading",
  "community-based tourism",
  "the economics of recycling",
  "urban farming and nutrition",
  "disaster preparedness and resilience",
  "the future of electric mobility",
  "language diversity and identity",
  "open educational resources",
  "water harvesting in dry seasons",
  "the role of debate in critical thinking",
  "digital privacy and personal data",
  "the benefits of physical activity",
  "women in science and technology",
  "local manufacturing and supply chains",
  "the history of public health",
  "wildlife corridors and land use",
  "sustainable building materials",
  "the value of volunteering",
  "accessibility in higher education",
  "the psychology of motivation",
  "research ethics and consent",
  "community radio and civic information",
  "the relationship between art and science"
];
const expandedMockBank = buildAdaptiveMockBank(bankTopics, 200);
const allMockItems = [...mockItems, ...expandedMockBank];
const shufflePracticeItems = <T,>(items:T[]) => { const copy=[...items]; for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];} return copy; };

const targetScore = 145;
const initialProgress: Record<string, number> = {};
function normalizeObjectiveText(value: string) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function scoreDictation(response: string, expected: string) {
  const actual = normalizeObjectiveText(response).split(' ').filter(Boolean);
  const target = normalizeObjectiveText(expected).split(' ').filter(Boolean);
  if (!target.length || !actual.length) return { score: 0, matched: 0, total: target.length };
  const dp = Array.from({ length: target.length + 1 }, () => Array(actual.length + 1).fill(0));
  for (let i = 1; i <= target.length; i++) {
    for (let j = 1; j <= actual.length; j++) {
      dp[i][j] = target[i - 1] === actual[j - 1]
        ? dp[i - 1][j - 1] + 1
        : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  const matched = dp[target.length][actual.length];
  return { score: Math.round((2 * matched / (target.length + actual.length)) * 100), matched, total: target.length };
}

function estimateObjective(answer: string, item: any) {
  if (item.a instanceof Array) {
    const chosen = [...new Set(answer.split(',').map(Number).filter(Number.isFinite))];
    const correct = chosen.filter((n:number) => item.a.includes(n)).length;
    const precision = chosen.length ? correct / chosen.length : 0;
    const recall = item.a.length ? correct / item.a.length : 0;
    return precision + recall ? Math.round(200 * precision * recall / (precision + recall)) : 0;
  }
  if (typeof item.a === 'number') return Number(answer) === item.a ? 100 : 0;
  const expected = normalizeObjectiveText(item.expected).split(' ').filter(Boolean);
  const actual = normalizeObjectiveText(answer).split(' ').filter(Boolean);
  if (!expected.length || !actual.length) return 0;
  const similarity = (a:string,b:string) => {
    if (a === b) return 1;
    const prev = Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){
      const curr=[i];
      for(let j=1;j<=b.length;j++) curr[j]=Math.min(curr[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
      for(let j=0;j<=b.length;j++) prev[j]=curr[j];
    }
    return Math.max(0,1-prev[b.length]/Math.max(a.length,b.length,1));
  };
  const dp=Array.from({length:expected.length+1},()=>Array(actual.length+1).fill(0));
  for(let i=0;i<=expected.length;i++)dp[i][0]=i;
  for(let j=0;j<=actual.length;j++)dp[0][j]=j;
  for(let i=1;i<=expected.length;i++)for(let j=1;j<=actual.length;j++)dp[i][j]=Math.min(dp[i-1][j]+1,dp[i][j-1]+1,dp[i-1][j-1]+1-similarity(expected[i-1],actual[j-1]));
  return Math.max(0,Math.round((1-dp[expected.length][actual.length]/Math.max(expected.length,actual.length))*100));
}
function estimateAbilityScore(items:any[]) {
  if(!items.length)return null;
  // Transparent percentage average of the scores earned in this ISOMO practice session.
  // It is deliberately not mapped onto, or presented as, the official DET 10–160 scale.
  const scores=items.map(item=>Math.max(0,Math.min(100,Number(item.score)||0)));
  return {score:Math.round(scores.reduce((sum,value)=>sum+value,0)/scores.length),items:items.length};
}

function downloadPracticePdf(title: string, report: any) {
  const safe = (value: any) => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch] || ch));
  const rows = (report.items || []).map((item: any, index: number) => '<tr><td>'+(index+1)+'</td><td>'+safe(item.type)+'</td><td>'+safe(item.area)+'</td><td>'+safe(item.question || '—')+'</td><td>'+safe(item.response || '—')+'</td><td>'+safe(item.expected || '—')+'</td><td>'+safe(item.score)+' / 100</td><td>'+safe(item.feedback || '—')+'</td></tr>').join('');
  const skills = ['reading','listening','writing','speaking'].filter(k => report[k] != null).map(k => '<div class="metric"><span>'+k.toUpperCase()+' · ISOMO PRACTICE INDEX</span><b>'+safe(report[k])+' / 100</b></div>').join('');
  const practiceScale = String(report.scoringMethod || '').includes('percentage') ? 100 : 160;
  const overall = report.overall != null ? '<div class="overall"><small>ISOMO PRACTICE INDEX · NOT A DET SCORE</small><strong>'+safe(report.overall)+'</strong><span>/ '+practiceScale+'</span></div>' : '<div class="overall"><small>ISOMO SKILL PRACTICE SCORE</small><strong>'+safe(report.score)+'</strong><span>/ 100</span></div>';
  const feedback = [report.feedback, ...(report.strengths || []), ...(report.improvements || [])].filter(Boolean).map(safe).join('<br/>');
  const html = '<!doctype html><html><head><meta charset="utf-8"><title>'+safe(title)+'</title><style>body{font:14px Arial,sans-serif;color:#183b3a;margin:36px}header{border-bottom:4px solid #e7a93b;padding-bottom:14px}h1{margin:0;color:#087d78;font-size:25px}header p{color:#667;margin:6px 0}.overall{background:#edf7f4;padding:18px;margin:22px 0;border-radius:10px}.overall strong{font-size:34px;margin:0 8px}.overall small{display:block;font-weight:bold;letter-spacing:1px}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.metric{background:#f4f7f6;padding:12px;border-radius:8px}.metric span{display:block;font-size:11px;color:#667}.metric b{font-size:18px}table{width:100%;border-collapse:collapse;margin-top:20px;table-layout:fixed;font-size:10px}th,td{text-align:left;padding:7px;border-bottom:1px solid #ddd;vertical-align:top;overflow-wrap:anywhere}th{background:#087d78;color:white}.feedback{margin-top:22px;line-height:1.6}.disclaimer{margin-top:26px;color:#687;font-size:11px;border-top:1px solid #ddd;padding-top:12px}@media print{body{margin:18mm}button{display:none}}</style></head><body><header><h1>ISOMO ACADEMY · PREP CENTER</h1><p>'+safe(title)+' · '+safe(new Date(report.date || Date.now()).toLocaleString())+'</p></header>'+overall+(skills ? '<div class="metrics">'+skills+'</div>' : '')+(rows ? '<h2>Question-by-question performance</h2><table><thead><tr><th>#</th><th>Question type</th><th>Skill area</th><th>Prompt</th><th>Learner response</th><th>Expected answer</th><th>Score</th><th>Feedback</th></tr></thead><tbody>'+rows+'</tbody></table>' : '')+(feedback ? '<div class="feedback"><h2>Feedback</h2>'+feedback+'</div>' : '')+'<p class="disclaimer">This is an ISOMO-created practice index for tracking progress within this platform. It is not a DET score prediction, is not calibrated or equated to the Duolingo scoring scale, and must not be used as an admissions score. For a genuine estimated range, take the official free Duolingo Practice Test; only a certified DET produces an official result.</p><script>window.onload=()=>{window.print()}</script></body></html>';
  const win = window.open('', '_blank');
  if (!win) { alert('Please allow pop-ups to create your PDF report, then choose Save as PDF in the print window.'); return; }
  win.document.open(); win.document.write(html); win.document.close();
}

function App() {
  const [tab, setTab] = useState('Home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [targetPopoverOpen, setTargetPopoverOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exitPromptOpen, setExitPromptOpen] = useState(false);
  const exitPromptOpenRef = useRef(false);
  const backTabRef = useRef(tab);
  backTabRef.current = tab;
  exitPromptOpenRef.current = exitPromptOpen;
  const allowExitRef = useRef(false);
  const pageHistoryRef = useRef<string[]>([]);
  const currentTabRef = useRef(tab);
  const skipBackTrackingRef = useRef(false);
  useEffect(() => {
    if (skipBackTrackingRef.current) {
      skipBackTrackingRef.current = false;
      currentTabRef.current = tab;
      return;
    }
    if (currentTabRef.current !== tab) {
      pageHistoryRef.current = [...pageHistoryRef.current, currentTabRef.current];
      currentTabRef.current = tab;
    }
  }, [tab]);
  const [progress, setProgress] = useState<Record<string, any>>({});
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const priorMarks = (progress._prior_skill_marks || {}) as Record<string, number | ''>;
  const skillAreas = ['Reading', 'Writing', 'Listening', 'Speaking', 'Literacy', 'Comprehension', 'Conversation', 'Production'];
  const detIndividualValues = ['Reading','Writing','Listening','Speaking'].map(key => Number(priorMarks[key] ?? 0));
  const detOverallCalculated = detIndividualValues.every(value => value >= 10 && value <= 160)
    ? Math.max(10, Math.min(160, Math.round((detIndividualValues.reduce((sum,value)=>sum+value,0)/4)/5)*5))
    : null;
  const skillEvidence: Record<string, string[]> = {
    Reading: ['Reading', 'Literacy', 'Comprehension'],
    Listening: ['Listening', 'Comprehension', 'Conversation'],
    Writing: ['Writing', 'Literacy', 'Production'],
    Speaking: ['Speaking', 'Conversation', 'Production'],
  };
  const adaptiveAreas = ['Reading', 'Listening', 'Writing', 'Speaking'].map(area => {
    const priorScores = (skillEvidence[area] || [area]).map(key => Number(priorMarks[key] || 0)).filter(v => v >= 10);
    const priorPct = priorScores.length ? priorScores.reduce((n,v)=>n+((v-10)/150)*100,0)/priorScores.length : null;
    const related = skills.filter(s => s.area === area).map(s => Number(progress[s.id] || 0)).filter(v => v > 0);
    const practice = related.length ? related.reduce((n,v)=>n+v,0)/related.length : 0;
    const indicators = [priorPct, ...(related.length ? [practice] : [])].filter((v): v is number => v !== null);
    const score = indicators.length ? indicators.reduce((n,v)=>n+v,0)/indicators.length : null;
    return { area, prior: priorScores.length ? Math.round(priorScores.reduce((n,v)=>n+v,0)/priorScores.length) : 0, practice, score, evidence: indicators.length };
  }).sort((x,y) => (x.score ?? 101) - (y.score ?? 101));
  const weakestArea = adaptiveAreas.find(x => x.evidence > 0);
  const savePriorMark = (area: string, raw: string) => {
    const numeric = Number(raw);
    if (raw !== '' && (!Number.isFinite(numeric) || numeric > 160)) {
      setNotice('DET skill marks cannot exceed 160.');
      return;
    }
    const value = raw === '' ? '' : numeric;
    setProgress(current => ({ ...current, _prior_skill_marks: { ...(current._prior_skill_marks || {}), [area]: value } }));
  };
  const saveSatPreviousScores = async (scores: { readingWriting: number | ''; math: number | '' }) => {
    const next = { ...progress, _sat_previous_scores: scores };
    setProgress(next);
    try {
      await api.post('/api/progress', { progress: next });
      setNotice('Your previous SAT scores have been saved.');
    } catch (error) {
      setNotice('Your SAT scores are saved on this device, but cloud synchronisation failed.');
      throw error;
    }
  };
  const persistPriorMarks = () => {
    api.post('/api/progress', { progress }).then(() => setNotice('Your official DET subscores have been saved and will guide your personalised study priorities.')).catch(() => setNotice('Your marks are saved on this device, but cloud synchronisation failed. Please try again.'));
  };

  const [history, setHistory] = useState<any[]>([]);
  const [assessmentStage, setAssessmentStage] = useState('baseline');
  const [assessmentType, setAssessmentType] = useState('baseline');
  const [active, setActive] = useState<Skill | null>(null);
  const [checkpointArea, setCheckpointArea] = useState('');
  const [pendingSkill, setPendingSkill] = useState<Skill | null>(null);
  const [selectedVideo, setSelectedVideo] = useState<any>(null);
  const [libraryQuery, setLibraryQuery] = useState('');
  const [selectedLesson, setSelectedLesson] = useState<any>(null);
  const [lessonPendingSkill, setLessonPendingSkill] = useState<Skill | null>(null);
  const selectedLessonRef = useRef<HTMLElement | null>(null);
  useEffect(() => { if (selectedLesson) selectedLessonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [selectedLesson]);
  const [answer, setAnswer] = useState('');
  const [clozeAnswers, setClozeAnswers] = useState<string[]>([]);
  const [listenPlays, setListenPlays] = useState(0);
  const [listeningStage, setListeningStage] = useState(0);
  const [listeningCompleteAnswers, setListeningCompleteAnswers] = useState<string[]>(Array(3).fill(''));
  const [listeningPlayed, setListeningPlayed] = useState<boolean[]>(Array(5).fill(false));
  const [listeningSeconds, setListeningSeconds] = useState(390);
  const [listeningSummarySeconds, setListeningSummarySeconds] = useState(75);
  const [readingStage, setReadingStage] = useState(0);
  const [readingResponses, setReadingResponses] = useState<number[]>(Array(6).fill(-1));
  const [interactiveWritingStage, setInteractiveWritingStage] = useState(0);
  const [interactiveWritingFirstAnswer, setInteractiveWritingFirstAnswer] = useState('');
  const [interactiveWritingFollowUpPrompt, setInteractiveWritingFollowUpPrompt] = useState('');
  const [writingSeconds, setWritingSeconds] = useState(300);
  const [interactiveWritingPrepSeconds, setInteractiveWritingPrepSeconds] = useState(30);
  const [writingFollowUpSeconds, setWritingFollowUpSeconds] = useState(180);
  const [readSelectIndex, setReadSelectIndex] = useState(0);
  const [readSelectResponses, setReadSelectResponses] = useState<(boolean | null)[]>(Array(6).fill(null));
  const [readSelectSeconds, setReadSelectSeconds] = useState(5);
  const [taskSeconds, setTaskSeconds] = useState(0);
  const [listeningResponses, setListeningResponses] = useState<number[]>([]);
  const [interactiveTurnIndex, setInteractiveTurnIndex] = useState(0);
  const [interactiveResponses, setInteractiveResponses] = useState<string[]>(Array(6).fill(''));
  const [interactivePrompts, setInteractivePrompts] = useState<string[]>([interactiveSpeakingPrompt(0), '', '', '', '', '']);
  const [interactivePromptPlayed, setInteractivePromptPlayed] = useState<boolean[]>(Array(6).fill(false));
  const [interactiveEvaluations, setInteractiveEvaluations] = useState<Result[]>([]);
  const [interactiveHistory, setInteractiveHistory] = useState<{prompt:string;transcript:string}[]>([]);
  const [checked, setChecked] = useState<number[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [mock, setMock] = useState(false);
  const [mockIndex, setMockIndex] = useState(0);
  const [mockAnswer, setMockAnswer] = useState('');
  const [mockSelected, setMockSelected] = useState<number[]>([]);
  const [mockPromptPlayed, setMockPromptPlayed] = useState(false);
  const [mockWritingStage, setMockWritingStage] = useState(0);
  const [mockWritingFirstAnswer, setMockWritingFirstAnswer] = useState('');
  const [mockWritingFollowUpPrompt, setMockWritingFollowUpPrompt] = useState('');
  const [mockSeconds, setMockSeconds] = useState(45 * 60);
  const [mockScores, setMockScores] = useState<any[]>([]);
  const [difficulty, setDifficulty] = useState(2);
  const [mockDone, setMockDone] = useState(false);
  const [recording, setRecording] = useState(false);
  const [speakingPrepSeconds, setSpeakingPrepSeconds] = useState(15);
  const [speakingSeconds, setSpeakingSeconds] = useState(90);
  const [media, setMedia] = useState<MediaRecorder | null>(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!active || active.area !== 'Speaking' || result) return;
    setSpeakingPrepSeconds(speakingPrepTimeLimit(active?.id));
    setSpeakingSeconds(speakingTimeLimit(active?.id));
  }, [active?.id]);
  useEffect(() => {
    if (!active || active.area !== 'Speaking' || speakingPrepSeconds <= 0 || recording || result) return;
    const timer = window.setInterval(() => setSpeakingPrepSeconds(value => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [active?.id, active?.area, speakingPrepSeconds, recording, result]);
  useEffect(() => {
    if (!active || result || taskSeconds <= 0 || !skillTimeLimit(active.id)) return;
    const timer = window.setInterval(() => setTaskSeconds(value => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [active?.id, taskSeconds, result]);
  useEffect(() => {
    if (active?.id !== 'interactive-writing' || result || interactiveWritingStage !== 0 || interactiveWritingPrepSeconds <= 0) return;
    const timer = window.setInterval(() => setInteractiveWritingPrepSeconds(value => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [active?.id, interactiveWritingStage, interactiveWritingPrepSeconds, result]);
  useEffect(() => {
    if (active?.id !== 'interactive-writing' || result || interactiveWritingStage !== 0 || interactiveWritingPrepSeconds > 0 || writingSeconds <= 0) return;
    const timer = window.setInterval(() => setWritingSeconds(value => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [active?.id, interactiveWritingStage, interactiveWritingPrepSeconds, writingSeconds, result]);
  useEffect(() => {
    if (active?.id !== 'interactive-writing' || result || interactiveWritingStage !== 1 || writingFollowUpSeconds <= 0) return;
    const timer = window.setInterval(() => setWritingFollowUpSeconds(value => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [active?.id, interactiveWritingStage, writingFollowUpSeconds, result]);
  useEffect(() => {
    if (active?.id !== 'read-select' || result || readSelectIndex >= (active.options?.length || 0)) return;
    const timer = window.setInterval(() => setReadSelectSeconds(value => {
      if (value <= 1) {
        setReadSelectResponses(current => current.map((response, index) => index === readSelectIndex && response === null ? false : response));
        setReadSelectIndex(index => Math.min(active.options?.length || 0, index + 1));
        return 5;
      }
      return value - 1;
    }), 1000);
    return () => window.clearInterval(timer);
  }, [active?.id, readSelectIndex, result]);
  useEffect(() => {
    if (active?.id !== 'interactive-listening' || listeningStage >= 8 || listeningSeconds <= 0 || result) return;
    const timer = window.setInterval(() => setListeningSeconds(value => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [active?.id, listeningStage, listeningSeconds, result]);
  useEffect(() => {
    if (active?.id !== 'interactive-listening' || listeningStage < 8 || listeningSummarySeconds <= 0 || result) return;
    const timer = window.setInterval(() => setListeningSummarySeconds(value => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [active?.id, listeningStage, listeningSummarySeconds, result]);
  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => setSpeakingSeconds(value => {
      if (value <= 1) {
        setMedia(current => {
          if (current && current.state !== 'inactive') current.stop();
          return current;
        });
        setRecording(false);
        return 0;
      }
      return value - 1;
    }), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [integrityWarning, setIntegrityWarning] = useState('');
  const [warningCount, setWarningCount] = useState(0);
  const warningOpenRef = useRef(false);
  const cameraPreviewRef = useRef<HTMLVideoElement | null>(null);
  const [user, setUser] = useState<any>(null);
  const activeAccountIdRef = useRef('');
  const [accountReady, setAccountReady] = useState(false);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [detBaselineOpen, setDetBaselineOpen] = useState(false);
  const [detBaselineSaving, setDetBaselineSaving] = useState(false);
  const [sessionItems, setSessionItems] = useState<any[]>(mockItems);
  const [guestMode, setGuestMode] = useState(false);
  const [studentPreview, setStudentPreview] = useState(false);
  const [cohort, setCohort] = useState('');
  const [needsCohort, setNeedsCohort] = useState(false);
  const [assignedMaterials, setAssignedMaterials] = useState<any[]>([]);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [accessStatus, setAccessStatus] = useState('checking');
  const [selectedRole, setSelectedRole] = useState('student');
  const [emailAuthMode, setEmailAuthMode] = useState<'login' | 'signup'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [teacherEmails, setTeacherEmails] = useState<string[]>([]);
  const [contactTeacher, setContactTeacher] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [teachersLoading, setTeachersLoading] = useState(false);
  const [contactNotice, setContactNotice] = useState('');
  useEffect(() => {
    if (tab !== 'Contact teacher' || !user || user.role === 'teacher' || user.role === 'admin') return;
    let active = true;
    setTeachersLoading(true);
    api.get('/api/contact/teachers').then(({ data }) => {
      if (!active) return;
      const emails = Array.isArray(data.teachers) ? data.teachers : [];
      setTeacherEmails(emails);
      setContactTeacher(current => current && emails.includes(current) ? current : (emails[0] || ''));
    }).catch(() => {
      if (active) setContactNotice('We could not load the teacher email list. Please try again later.');
    }).finally(() => { if (active) setTeachersLoading(false); });
    return () => { active = false; };
  }, [tab, user?.userId, user?.role]);
  const sendTeacherEmail = (event: any) => {
    event.preventDefault();
    if (!contactTeacher || !contactMessage.trim()) {
      setContactNotice('Choose a teacher and write your question before continuing.');
      return;
    }
    const subject = encodeURIComponent(contactSubject.trim() || 'Question from an ISOMO Prep Center student');
    const body = encodeURIComponent(contactMessage.trim() + '\\n\\nFrom: ' + (user?.name || user?.email || 'ISOMO Prep Center student') + (user?.email ? ' (' + user.email + ')' : ''));
    window.location.href = 'mailto:' + contactTeacher + '?subject=' + subject + '&body=' + body;
    setContactNotice('Your email draft is ready in your device’s default email application. Review it and press Send there.');
  };
  const [themePreference, setThemePreference] = useState<'light' | 'dark' | 'default'>(() => {
    try {
      const saved = localStorage.getItem('isomo_theme_preference');
      return saved === 'light' || saved === 'dark' ? saved : 'default';
    } catch { return 'default'; }
  });
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const resolved = themePreference === 'default' ? (media.matches ? 'dark' : 'light') : themePreference;
      document.documentElement.dataset.theme = resolved;
      document.documentElement.style.colorScheme = resolved;
    };
    applyTheme();
    if (themePreference === 'default') media.addEventListener?.('change', applyTheme);
    try { localStorage.setItem('isomo_theme_preference', themePreference); } catch {}
    return () => media.removeEventListener?.('change', applyTheme);
  }, [themePreference]);
  const submitEmailAuth = async (event: any) => {
    event.preventDefault();
    const email = authEmail.trim().toLowerCase();
    if (!email || !authPassword) { setNotice('Enter your email address and password.'); return; }
    if (emailAuthMode === 'signup' && authPassword.length < 8) { setNotice('Choose a password with at least 8 characters.'); return; }
    if (emailAuthMode === 'signup' && selectedRole === 'student' && !cohort) { setNotice('Choose your cohort before creating your student account.'); return; }
    setAuthBusy(true);
    setNotice('');
    window.localStorage.setItem('isomo_requested_role', selectedRole);
    try {
      if (emailAuthMode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password: authPassword });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password: authPassword,
          options: { emailRedirectTo: window.location.origin, data: { requested_role: selectedRole, requested_cohort: selectedRole === 'student' ? cohort : null, full_name: email.split('@')[0] } },
        });
        if (error) throw error;
        if (!data.session) {
          setNotice('Your account has been created. Supabase requires email verification for new accounts on this platform; please verify your address once, then return here and sign in with your password.');
        } else {
          setNotice('Your account is created. Your access will follow ISOMO approval rules.');
        }
      }
    } catch (error: any) {
      const message = error?.message || 'Email sign-in could not be completed. Please check your details and try again.';
      setNotice(message.toLowerCase().includes('invalid login credentials') ? 'Email or password is incorrect. If your account was previously created using a sign-in link, use Google or contact the administrator to arrange a password setup.' : message);
    } finally {
      setAuthBusy(false);
    }
  };
  const handleAvatarSelection = (event: any) => {
    const file = event.target.files?.[0] as File | undefined;
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setNotice('Please choose a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setNotice('Your profile picture must be 5 MB or smaller.');
      return;
    }
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };
  const cancelAvatarPreview = () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarPreview('');
    setAvatarFile(null);
  };
  const saveAvatar = async () => {
    if (!avatarFile || !user) return;
    setAvatarUploading(true);
    try {
      const extension = avatarFile.type === 'image/png' ? 'png' : avatarFile.type === 'image/webp' ? 'webp' : 'jpg';
      const filePath = user.userId + '/avatar.' + extension;
      const { error: uploadError } = await supabase.storage.from('avatars').upload(filePath, avatarFile, {
        upsert: true,
        contentType: avatarFile.type,
        cacheControl: '3600',
      });
      if (uploadError) throw uploadError;
      const publicUrl = supabase.storage.from('avatars').getPublicUrl(filePath).data.publicUrl + '?v=' + Date.now();
      const { error: profileError } = await supabase.auth.updateUser({ data: { avatar_url: publicUrl } });
      if (profileError) throw profileError;
      setUser((current: any) => current ? { ...current, picture: publicUrl } : current);
      setNotice('Your profile picture has been updated.');
      cancelAvatarPreview();
    } catch (error: any) {
      setNotice(error?.message || 'Your profile picture could not be saved. Please try again.');
    } finally {
      setAvatarUploading(false);
    }
  };
  const removeAvatar = async () => {
    if (!user) return;
    try {
      const { error } = await supabase.auth.updateUser({ data: { avatar_url: null } });
      if (error) throw error;
      await supabase.storage.from('avatars').remove([
        user.userId + '/avatar.jpg',
        user.userId + '/avatar.png',
        user.userId + '/avatar.webp',
      ]);
      setUser((current: any) => current ? { ...current, picture: null } : current);
      setNotice('Your profile picture has been removed.');
    } catch (error: any) {
      setNotice(error?.message || 'Your profile picture could not be removed. Please try again.');
    }
  };
  const openProfileEditor = () => { setProfileName(String(user?.name || '')); setProfileOpen(true); };
  const saveProfile = async () => {
    if (!user) return;
    const cleanName = profileName.trim();
    if (!cleanName) { setNotice('Please enter your name.'); return; }
    setProfileSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ data: { full_name: cleanName } });
      if (error) throw error;
      if (cohort) await api.post('/api/profile', { cohort });
      setUser((current: any) => current ? { ...current, name: cleanName } : current);
      setProfileOpen(false);
      setNotice('Your profile details have been updated.');
    } catch (error: any) {
      setNotice(error?.message || 'Your profile could not be updated. Please try again.');
    } finally { setProfileSaving(false); }
  };
  const isTeacherAccount = ['teacher','admin'].includes(String(user?.role || ''));
  const isTeacher = isTeacherAccount && !studentPreview;
  useEffect(() => { if (user && isTeacher) setTab('Teacher dashboard'); }, [user?.userId, isTeacher]);
  useEffect(() => {
    let mounted = true;
    let loadingUserId = '';
    let loadedUserId = '';

    const loadAccount = async (supabaseUser: any) => {
      if (!mounted || !supabaseUser?.id) return;
      if (loadingUserId === supabaseUser.id || loadedUserId === supabaseUser.id) return;
      loadingUserId = supabaseUser.id;
      activeAccountIdRef.current = supabaseUser.id;
      setAccountReady(false);
      setTab('Home');
      setMobileMenuOpen(false);
      setSettingsOpen(false);
      setActive(null);
      setPendingSkill(null);
      setCheckpointArea('');
      setSelectedLesson(null);
      setLessonPendingSkill(null);
      setAnswer('');
      setChecked([]);
      setResult(null);
      setMock(false);
      setMockDone(false);
      setMockScores([]);
      setGuestMode(false);
      setStudentPreview(false);
      setAudioUrl('');
      // Clear the previous account's in-memory learner data before loading another identity.
      setProgress({});
      setHistory([]);
      setAnnouncements([]);
      setAssignedMaterials([]);
      setCohort('');
      setNeedsCohort(false);
      setAssessmentStage('baseline');
      setCloudLoaded(false);
      const current = {
        userId: supabaseUser.id,
        email: supabaseUser.email,
        name: supabaseUser.user_metadata?.full_name || supabaseUser.user_metadata?.name || supabaseUser.email,
        picture: supabaseUser.user_metadata?.avatar_url,
        scope: 'email profile',
      };
      setUser(current);
      try {
        const requestedRole = window.localStorage.getItem('isomo_requested_role');
        const accessResult = await api.get(requestedRole ? '/api/access/status?role=' + encodeURIComponent(requestedRole) : '/api/access/status');
        const access = accessResult.data;
        if (!mounted || activeAccountIdRef.current !== supabaseUser.id) return;
        window.localStorage.removeItem('isomo_requested_role');
        setAccessStatus(access.status || 'pending');
        setCohort(access.cohort || '');
        setUser({ ...current, role: access.role || requestedRole || 'student' });
        if (access.status === 'approved') {
          const [{ data }, journey, report, profile, assigned, announcementResult] = await Promise.all([
            api.get('/api/progress'),
            api.get('/api/journey'),
            api.get('/api/my-report'),
            api.get('/api/profile'),
            api.get('/api/assignments'),
            api.get('/api/announcements').catch(() => ({ data: { announcements: [] } })),
          ]);
          if (!mounted || activeAccountIdRef.current !== supabaseUser.id) return;
          if (data.progress) setProgress(data.progress);
          if (mounted) setAssessmentStage(journey.data.stage || 'baseline');
          if (mounted) setHistory((report.data.assessments || []).sort((a: any,b: any)=>b.createdAt-a.createdAt).map((x: any)=>({...x,date:new Date(x.createdAt).toISOString(),scoringMethod:x.scoringMethod || 'legacy ISOMO practice index (0–160); not calibrated to DET'})));
          if (mounted) {
            setCohort(profile.data.cohort || '');
            setNeedsCohort(!profile.data.cohort && access.role !== 'admin');
            setAssignedMaterials(assigned.data.assignments || []);
            setAnnouncements(announcementResult.data.announcements || []);
          }
          if (mounted) setCloudLoaded(true);
        }
        loadedUserId = supabaseUser.id;
      } catch (error: any) {
        if (mounted && activeAccountIdRef.current === supabaseUser.id) {
          setAccessStatus('error');
          setNotice(error?.message || 'Your account is signed in, but we could not verify approval or load cloud progress. Please try again.');
        }
      } finally {
        if (loadingUserId === supabaseUser.id) loadingUserId = '';
        if (mounted && activeAccountIdRef.current === supabaseUser.id) setAccountReady(true);
      }
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        activeAccountIdRef.current = '';
        loadedUserId = '';
        loadingUserId = '';
        if (mounted) {
          setUser(null);
          setTab('Home');
          setMobileMenuOpen(false);
          setSettingsOpen(false);
          setActive(null);
          setPendingSkill(null);
          setCheckpointArea('');
          setSelectedLesson(null);
          setLessonPendingSkill(null);
          setAnswer('');
          setChecked([]);
          setResult(null);
          setMock(false);
          setMockDone(false);
          setMockScores([]);
          setGuestMode(false);
          setStudentPreview(false);
          setAudioUrl('');
          setProgress({});
          setHistory([]);
          setAnnouncements([]);
          setAssignedMaterials([]);
          setCohort('');
          setNeedsCohort(false);
          setAssessmentStage('baseline');
          setAccessStatus('checking');
          setAccountReady(true);
          setCloudLoaded(false);
        }
        return;
      }
      if (session?.user && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'USER_UPDATED')) {
        // Defer work outside the auth callback to avoid blocking Supabase's auth lock.
        Promise.resolve().then(() => loadAccount(session.user));
      }
    });

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      if (data.session?.user) return loadAccount(data.session.user);
      if (mounted) setAccountReady(true);
    }).catch((error: any) => {
      if (mounted) {
        setAccessStatus('error');
        setNotice(error?.message || 'We could not restore your sign-in. Please refresh and try again.');
        setAccountReady(true);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (user && user.role !== 'teacher' && user.role !== 'admin' && accountReady && cloudLoaded && !guestMode) {
      const baseline = progress._det_baseline;
      if (!baseline || (!baseline.completedAt && !baseline.skippedAt)) setDetBaselineOpen(true);
    } else {
      setDetBaselineOpen(false);
    }
  }, [user?.userId, user?.role, accountReady, cloudLoaded, guestMode, progress._det_baseline]);
  const saveDetBaseline = async (skip = false) => {
    setDetBaselineSaving(true);
    const marks = { ...(progress._prior_skill_marks || {}) };
    const invalid = skillAreas.filter(key => marks[key] !== '' && marks[key] != null && (Number(marks[key]) < 10 || Number(marks[key]) > 160 || !Number.isFinite(Number(marks[key]))));
    if (!skip && invalid.length) {
      setNotice('Each DET subscore must be between 10 and 160. You may leave any fields blank.');
      setDetBaselineSaving(false);
      return;
    }
    if (!skip && !skillAreas.some(key => marks[key] !== '' && marks[key] != null)) {
      setNotice('Enter at least one previous DET subscore, or choose to do this later.');
      setDetBaselineSaving(false);
      return;
    }
    const next = {
      ...progress,
      _prior_skill_marks: marks,
      _det_baseline: skip
        ? { skippedAt: new Date().toISOString() }
        : { overall: detOverallCalculated, completedAt: new Date().toISOString(), source: 'student-reported-official-DET-result' },
    };
    setProgress(next);
    try {
      await api.post('/api/progress', { progress: next });
      setDetBaselineOpen(false);
      setNotice(skip ? 'You can add your DET results any time from Skill Practice.' : 'Your DET results are saved. Your study priorities have been personalised.');
    } catch {
      setNotice('We could not sync your DET results. Please try saving again.');
    } finally {
      setDetBaselineSaving(false);
    }
  };
  useEffect(() => {
    if (user && accountReady && cloudLoaded) {
      api.post('/api/progress', { progress }).catch(() =>
        setNotice('Progress remains saved on this device. Cloud sync will retry next time you practise.')
      );
    }
  }, [progress, user, accountReady, cloudLoaded]);
  useEffect(() => {
    if (!mock || mockDone) return;
    const t = setInterval(() => setMockSeconds(s => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [mock, mockDone]);
  useEffect(() => {
    if (!cameraStream || !cameraPreviewRef.current) return;
    cameraPreviewRef.current.srcObject = cameraStream;
    cameraPreviewRef.current.play().catch(() => {});
  }, [cameraStream, mock]);
  useEffect(() => {
    if (!mock) return;
    const warn = (message: string) => {
      if (warningOpenRef.current) return;
      warningOpenRef.current = true;
      setWarningCount(count => count + 1);
      setIntegrityWarning(message);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') warn('You left the test tab or switched to another window. Return to the test and keep your attention on the screen. Your practice test has not been cancelled.');
    };
    const onBlur = () => warn('The test window lost focus. Keep the test window active and avoid using other applications. Your practice test will continue.');
    const onFullscreen = () => {
      if (!document.fullscreenElement) warn('Full-screen mode was exited. Return to full-screen mode and continue your practice test.');
    };
    const onPaste = (event: ClipboardEvent) => {
      event.preventDefault();
      warn('Pasting answers is not allowed in DET-style practice. Write your response independently. Your practice test will continue.');
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && ['c', 'v', 'x'].includes(event.key.toLowerCase())) {
        event.preventDefault();
        warn('Copying, cutting or pasting during the test is not allowed in DET-style practice. Continue with your own response.');
      }
    };
    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      warn('Keep the test focused and do not use browser context-menu tools during this practice session.');
    };
    const videoTrack = cameraStream?.getVideoTracks()[0];
    const onCameraEnded = () => warn('The camera feed has stopped. Check your camera connection and allow access again before your next practice test. This session is not cancelled.');
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('paste', onPaste);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('fullscreenchange', onFullscreen);
    window.addEventListener('blur', onBlur);
    window.addEventListener('keydown', onKeyDown);
    videoTrack?.addEventListener('ended', onCameraEnded);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('fullscreenchange', onFullscreen);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKeyDown);
      videoTrack?.removeEventListener('ended', onCameraEnded);
    };
  }, [mock, cameraStream]);
  useEffect(() => {
    if (mock && mockSeconds === 0 && !mockDone) finishMock();
  }, [mockSeconds, mock, mockDone]);
  const completed = skills.filter(s => (progress[s.id] || 0) >= 70).length;
  const average = skills.length
    ? Math.round(
        skills.reduce((n, s) => n + (progress[s.id] || 0), 0) / skills.length
      )
    : 0;
  const estimated = Math.min(
    160,
    Math.max(10, Math.round((85 + average * 0.75) / 5) * 5)
  );
  const saveCohort = async () => {
    if (!cohort) return;
    try { await api.post('/api/profile', { cohort }); setNeedsCohort(false); setNotice('Welcome to ISOMO Academy. Your cohort has been saved.'); }
    catch { setNotice('We could not save your cohort. Please try again.'); }
  };
  const updateJourney = (stage: string) => {
    setAssessmentStage(stage);
    if (user) api.post('/api/journey', { stage }).catch(() => setNotice('Your learning stage could not be synced. Please refresh while signed in.'));
  };
  const saveSkillScore = (skillId: string, score: number) => {
    const area = skills.find(s => s.id === skillId)?.area || '';
    const checkpointUpdate = recordCheckpointSkillAttempt(progress, assessmentStage, skillId, skills.map(s => s.id));
    setProgress(p => {
      const next = { ...p, ...checkpointUpdate.progressPatch, [skillId]: Math.max(p[skillId] || 0, score), ...(area ? { _last_skill_area: area } : {}) };
      api.post('/api/progress', { progress: next }).catch(() => setNotice('Your practice score is saved locally, but cloud sync needs another attempt.'));
      return next;
    });
    api.post('/api/activity', { activityType: 'skill_practice', skill: skillId, score }).catch(() => {});
    if (checkpointUpdate.nextJourneyStage) updateJourney(checkpointUpdate.nextJourneyStage);
  };
  const lessonForSkill: Record<string, string> = {
    'read-select': 'read-select',
    'fill-blanks': 'fill-blanks',
    'read-complete': 'read-complete',
    'interactive-reading': 'academic-reading',
    'listen-type': 'listening',
    'interactive-listening': 'listening',
    'write-photo': 'photo-description',
    'interactive-writing': 'writing',
    'writing-sample': 'writing',
    'speak-photo': 'photo-description',
    'read-speak': 'speaking',
    'interactive-speaking': 'speaking',
    'speaking-sample': 'speaking',
    'listen-speak': 'speaking',
  };
  const openSkillPractice = (s: Skill) => {
    setActive(s);
    setAnswer('');
    setListenPlays(0);
    setSpeakingPrepSeconds(speakingPrepTimeLimit(s.id));
    setSpeakingSeconds(speakingTimeLimit(s.id));
    setListeningStage(0);
    setListeningResponses(s.id === 'interactive-listening' ? Array(5).fill(-1) : []);
    setListeningCompleteAnswers(s.id === 'interactive-listening' ? Array(3).fill('') : []);
    setListeningPlayed(Array(5).fill(false));
    setListeningSeconds(390);
    setListeningSummarySeconds(75);
    setReadingStage(0);
    setReadingResponses(s.id === 'interactive-reading' ? Array(6).fill(-1) : []);
    setInteractiveWritingStage(0);
    setInteractiveWritingFirstAnswer('');
    setInteractiveWritingFollowUpPrompt(s.followUpPrompt || 'Develop your first response further with a specific example and explanation.');
    setWritingSeconds(300);
    setInteractiveWritingPrepSeconds(30);
    setWritingFollowUpSeconds(180);
    setReadSelectIndex(0);
    setReadSelectResponses(s.id === 'read-select' ? Array(6).fill(null) : []);
    setReadSelectSeconds(5);
    setTaskSeconds(skillTimeLimit(s.id));
    setInteractiveTurnIndex(0);
    setInteractiveResponses(Array(6).fill(''));
    setInteractivePrompts([interactiveSpeakingPrompt(0), '', '', '', '', '']);
    setInteractivePromptPlayed(Array(6).fill(false));
    setInteractiveEvaluations([]);
    setInteractiveHistory([]);
    setClozeAnswers(s.id === 'read-complete' ? (s.blankAnswers || []).map(() => '') : []);
    setChecked([]);
    setResult(null);
    setAudioUrl('');
    setTab('Practice');
  };
  const markLessonStudied = async (lessonId: string) => {
    const next = { ...progress, _lessons_studied: { ...(progress._lessons_studied || {}), [lessonId]: new Date().toISOString() } };
    try {
      await api.post('/api/progress', { progress: next });
      setProgress(next);
      setNotice('Lesson marked as studied. The related assessment is now unlocked.');
      if (lessonPendingSkill && lessonForSkill[lessonPendingSkill.id] === lessonId) {
        const nextSkill = lessonPendingSkill;
        setLessonPendingSkill(null);
        setSelectedLesson(null);
        openSkillPractice(nextSkill);
      }
    } catch {
      setNotice('We could not sync your lesson completion. Please try again before starting the assessment.');
    }
  };
  const startSkill = (s: Skill) => {
    if (studentPreview) { setNotice('Student preview is read-only. Sign in with a student account to complete practice and save scores.'); return; }
    if (!user) { setNotice('Please sign in before starting your private baseline assessment and saving your progress.'); return; }
    if (['baseline','midline','endline'].includes(assessmentStage)) { beginMock(assessmentStage); return; }
    const requiredLessonId = lessonForSkill[s.id];
    if (requiredLessonId && !progress._lessons_studied?.[requiredLessonId]) {
      const requiredLesson = internalLessons.find(lesson => lesson.id === requiredLessonId);
      if (requiredLesson) {
        setLessonPendingSkill(s);
        setSelectedLesson(requiredLesson);
        setTab('Learning library');
        setNotice('Study the required teaching material and mark it as studied before this skill assessment can begin.');
      }
      return;
    }
    const previousArea = String(progress._last_skill_area || '');
    const checkpointPhase = String(progress._det_checkpoint_phase || 'after-baseline');
    const checkpointKey = '_checkpoint_' + checkpointPhase + '_' + previousArea;
    if (previousArea && previousArea !== s.area && !progress[checkpointKey]) {
      setPendingSkill(s);
      setCheckpointArea(previousArea);
      return;
    }
    openSkillPractice(s);
  };
  const assess = async (
    kind: string,
    prompt: string,
    response: string,
    audioBase64?: string,
    mimeType?: string,
    options: { manageBusy?: boolean; publishResult?: boolean; conversationTurn?: number; conversationHistory?: {prompt:string;transcript:string}[]; generateFollowUp?: boolean } = {}
  ) => {
    const manageBusy = options.manageBusy !== false;
    const publishResult = options.publishResult !== false;
    if (manageBusy) setBusy(true);
    if (publishResult) setResult(null);
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session?.access_token) throw new Error('Your sign-in session has expired. Please sign in again.');
      const responseResult = await fetch('/api/ai-assess', {
        method:'POST',
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},
        body:JSON.stringify({kind,prompt,response,audio:audioBase64,mimeType,conversationTurn:options.conversationTurn,conversationHistory:options.conversationHistory,generateFollowUp:options.generateFollowUp}),
      });
      const data = await responseResult.json().catch(()=>({}));
      if (!responseResult.ok) throw new Error(data.error || 'The response could not be assessed. Please retry.');
      if (publishResult) setResult(data as Result);
      return data as Result;
    } catch (e) {
      setNotice(e instanceof Error && e.message ? e.message : 'The response could not be assessed. Your answer has not been given a mark. Please retry.');
      return null;
    } finally {
      if (manageBusy) setBusy(false);
    }
  };
  const advanceInteractiveWriting = async () => {
    if (!active || active.id !== 'interactive-writing' || interactiveWritingPrepSeconds > 0 || !answer.trim() || busy) return;
    const firstResponse = answer.trim();
    setBusy(true);
    const evaluation = await assess('writing', active.prompt, firstResponse, undefined, undefined, {
      manageBusy: false,
      publishResult: false,
      generateFollowUp: true,
    });
    setBusy(false);
    if (!evaluation) return;
    const generated = String(evaluation.followUpQuestion || '').trim();
    setInteractiveWritingFirstAnswer(firstResponse);
    setInteractiveWritingFollowUpPrompt(generated || active.followUpPrompt || 'Give a specific example that supports your position. Explain why it is important.');
    setAnswer('');
    setInteractiveWritingStage(1);
    setNotice('Your follow-up prompt has been generated from your first written response.');
  };
  const assessInteractiveTurn = async (turn:number, prompt:string, response:string, audioBlob?:Blob) => {
    if (audioBlob && audioBlob.size > 1900000) {
      setNotice(`Response ${turn + 1} recording is too large. Please re-record it more briefly.`);
      return null;
    }
    let base64 = '';
    let mimeType = 'audio/webm';
    if (audioBlob) {
      try {
        base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(audioBlob);
        });
        mimeType = audioBlob.type || mimeType;
      } catch {
        setNotice(`Response ${turn + 1} could not be prepared. Please retry.`);
        return null;
      }
    }
    return assess('speaking', prompt, response || 'Recorded spoken response', base64 || undefined, base64 ? mimeType : undefined, {
      manageBusy: false,
      publishResult: false,
      conversationTurn: turn,
      conversationHistory: interactiveHistory,
    });
  };
  const nextInteractiveSpeakingTurn = async () => {
    if (busy || !active || active.id !== 'interactive-speaking' || !audioUrl) return;
    if (!interactivePromptPlayed[interactiveTurnIndex]) { setNotice('Listen to the question before recording your spoken response.'); return; }
    const turn = interactiveTurnIndex;
    const response = answer.trim();
    let audioBlob: Blob | undefined;
    if (audioUrl) {
      try { audioBlob = await (await fetch(audioUrl)).blob(); }
      catch { setNotice('The current recording could not be prepared. Please record this answer again.'); return; }
    }
    const prompt = interactivePrompts[turn] || interactiveSpeakingPrompt(turn, interactiveResponses);
    setBusy(true);
    const evaluation = await assessInteractiveTurn(turn, prompt, response, audioBlob);
    if (!evaluation) { setBusy(false); return; }
    const transcript = String(evaluation.transcript || response || '').trim();
    const nextResponses = interactiveResponses.slice();
    nextResponses[turn] = transcript || response;
    const nextEvaluations = [...interactiveEvaluations, evaluation];
    const nextHistory = [...interactiveHistory, { prompt, transcript: transcript || '[Audio response could not be transcribed reliably]' }];
    const nextPrompts = interactivePrompts.slice();
    if (turn < 5) {
      nextPrompts[turn + 1] = interactiveSpeakingFollowUp(turn + 1, evaluation, nextResponses);
    }
    setInteractiveResponses(nextResponses);
    setInteractiveEvaluations(nextEvaluations);
    setInteractiveHistory(nextHistory);
    setInteractivePrompts(nextPrompts);
    setAnswer('');
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl('');
    setSpeakingPrepSeconds(0);
    setSpeakingSeconds(35);
    setInteractiveTurnIndex(turn + 1);
    setBusy(false);
    setNotice('Your response has been assessed. The next question now follows the ideas you shared.');
  };
  const finishInteractiveSpeaking = async () => {
    if (busy || !active || active.id !== 'interactive-speaking' || !audioUrl) return;
    const turn = interactiveTurnIndex;
    const response = answer.trim();
    let audioBlob: Blob | undefined;
    if (audioUrl) {
      try { audioBlob = await (await fetch(audioUrl)).blob(); }
      catch { setNotice('The final recording could not be prepared. Please record this answer again.'); return; }
    }
    setBusy(true);
    setResult(null);
    const prompt = interactivePrompts[turn] || interactiveSpeakingPrompt(turn, interactiveResponses);
    const evaluation = await assessInteractiveTurn(turn, prompt, response, audioBlob);
    if (!evaluation) { setBusy(false); return; }
    const summary = buildInteractiveSpeakingSummary([...interactiveEvaluations, evaluation]);
    setResult(summary);
    saveSkillScore(active.id, summary.score);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl('');
    setBusy(false);
  };
  const submitSkill = async () => {
    if (!active) return;
    if (active.id === 'interactive-writing') {
      const combinedResponse = `First response:\n${interactiveWritingFirstAnswer}\n\nFollow-up response:\n${answer}`;
      const evaluation = await assess('writing', `${active.prompt}\n\nFollow-up: ${interactiveWritingFollowUpPrompt || active.followUpPrompt || 'Develop your response further with a specific example.'}`, combinedResponse);
      if (evaluation) saveSkillScore(active.id, evaluation.score);
      return;
    }
    if (active.id === 'read-select') {
      const realWords = [0, 2, 4];
      const correct = readSelectResponses.filter((response, index) => response === realWords.includes(index)).length;
      const score = Math.round(correct / (active.options?.length || 1) * 100);
      setResult({ score, feedback: `${correct} of ${active.options?.length || 0} word decisions correct. Decide whether each item is a real English word based on your vocabulary knowledge and spelling recognition.`, strengths: correct ? [`You correctly classified ${correct} word(s).`] : ['You completed the word-recognition set.'], improvements: ['Recall the meaning and spelling of each word rather than guessing from how it looks.', 'Practise distinguishing genuine words from plausible invented forms.'] });
      saveSkillScore(active.id, score);
      return;
    }
    if (active.id === 'interactive-reading') {
      const questions = active.readingQuestions || [];
      const correct = questions.filter((question, index) => readingResponses[index] === question.answer).length;
      const score = questions.length ? Math.round(correct / questions.length * 100) : 0;
      setResult({ score, feedback: `${correct} of ${questions.length} reading questions correct across ${Array.from(new Set(questions.map(question => question.kind))).length} task formats. Review the passage and the evidence for each answer. This is an ISOMO practice score, not an official DET score.`, strengths: correct ? [`You answered ${correct} reading question(s) accurately.`] : ['You completed the reading set.'], improvements: ['Return to the passage to locate direct evidence before choosing.', 'Distinguish the main idea from supporting details and examples.'] });
      saveSkillScore(active.id, score);
      return;
    }
    if (active.id === 'interactive-listening') {
      const completeQuestions = active.listeningCompleteQuestions || [];
      const responseQuestions = active.listeningQuestions || [];
      const completeScores = completeQuestions.map((question, index) => estimateObjective(listeningCompleteAnswers[index] || '', { expected: question.answer }));
      const completeScore = completeScores.length ? Math.round(completeScores.reduce((sum, value) => sum + value, 0) / completeScores.length) : 0;
      const correctResponses = responseQuestions.filter((question, index) => listeningResponses[index] === question.answer).length;
      const responseScore = responseQuestions.length ? Math.round(correctResponses / responseQuestions.length * 100) : 0;
      const summaryEvaluation = await assess('writing', 'Summarise the conversation you heard. Explain the student’s problem, the lecturer’s recommendation and why it is useful.', answer, undefined, undefined, { publishResult: false });
      if (!summaryEvaluation) return;
      const score = Math.round(completeScore * 0.25 + responseScore * 0.45 + summaryEvaluation.score * 0.30);
      setResult({ score, feedback: `Listen and Complete: ${completeScore}/100. Listen and Respond: ${correctResponses} of ${responseQuestions.length} correct. Written conversation summary: ${summaryEvaluation.score}/100. This combined ISOMO practice index reflects listening comprehension and the written summary; it is not an official DET score.`, strengths: [`${correctResponses} of ${responseQuestions.length} spoken-response choices were correct.`, ...(summaryEvaluation.strengths || []).slice(0, 2)], improvements: ['Listen for the speaker’s intention before choosing a response.', 'In the summary, include the problem, recommendation and supporting reason.', ...(summaryEvaluation.improvements || []).slice(0, 2)] });
      saveSkillScore(active.id, score);
      return;
    }
    if (active.id === 'fill-blanks') {
      const expected = normalizeObjectiveText(active.expected || '');
      const score = expected ? estimateObjective(answer, { expected: active.expected || '' }) : 0;
      setResult({
        score,
        feedback: score === 100 ? 'Correct. You completed the unfinished word accurately using the sentence context.' : score > 0 ? `You earned partial credit (${score}/100). Check the missing letters, spelling and word form in the full sentence.` : 'The missing letters were not correct. Review the sentence meaning, word form and spelling, then try another item.',
        strengths: score >= 70 ? ['You completed most or all of the missing letters accurately.'] : ['You attempted the unfinished word.'],
        improvements: score === 100 ? ['Keep using the full sentence to confirm word form and meaning.'] : ['Read the whole sentence first, then use its grammar and meaning to identify the missing letters.'],
      });
      saveSkillScore(active.id, score);
      return;
    }
    if (active.id === 'listen-type') {
      const dictation = scoreDictation(answer, active.expected || '');
      setResult({
        score: dictation.score,
        feedback: `${dictation.matched} of ${dictation.total} words matched in the correct order. Compare your response with the transcript: ${active.expected}`,
        strengths: dictation.matched ? [`You accurately captured ${dictation.matched} words.`] : ['You attempted the dictation.'],
        improvements: dictation.score === 100 ? ['Maintain accuracy while listening at natural speed.'] : ['Listen for small grammar words, word endings and the exact order of the sentence.'],
      });
      saveSkillScore(active.id, dictation.score);
      return;
    }
    if (active.id === 'read-complete') {
      const expected = active.blankAnswers || [];
      const blankScores = expected.map((letters, index) => estimateObjective(clozeAnswers[index] || '', { expected: letters }));
      const correct = blankScores.filter(value => value === 100).length;
      const score = blankScores.length ? Math.round(blankScores.reduce((sum, value) => sum + value, 0) / blankScores.length) : 0;
      setResult({
        score,
        feedback: score === 100 ? 'All missing letter groups are correct. You used context and spelling accurately.' : `${correct} of ${expected.length} missing letter groups correct. Correct letters, in order: ${expected.join(' · ')}.`,
        strengths: correct ? [`You completed ${correct} blank${correct === 1 ? '' : 's'} accurately.`] : ['You attempted every blank.'],
        improvements: score === 100 ? ['Keep building speed while maintaining accuracy.'] : ['Check the word form, spelling and grammatical fit of each missing word.'],
      });
      saveSkillScore(active.id, score);
      return;
    }
    if (
      [
        'fill-blanks',
        'interactive-listening',
        'read-complete',
        'listen-type',
      ].includes(active.id)
    ) {
      const score =
        active.id === 'read-select'
          ? estimateObjective(checked.join(','), { a: [0, 2, 4] })
          : active.id === 'listen-type' || active.id === 'read-complete'
            ? estimateObjective(answer, { expected: active.expected })
            : estimateObjective(answer, { a: active.answer });
      setResult({
        score,
        feedback:
          active.id === 'listen-type'
            ? (score === 100 ? 'Accurate transcription. Keep practising with varied sentence structures.' : 'Compare your entry with the transcript: ' + active.expected)
            : active.id === 'read-complete'
              ? (score === 100 ? 'All missing words are correct.' : 'Correct missing words, in order: ' + active.expected)
              : score >= 80
                ? 'Strong accuracy. Keep practising under strict time limits.'
                : 'Review the explanation, identify the clue you missed, and try a new item.',
        strengths:
          score >= 80
            ? ['Accurate recognition and interpretation.']
            : ['You completed the exercise.'],
        improvements:
          score >= 80
            ? ['Increase speed without sacrificing accuracy.']
            : [
                'Look for grammatical and contextual clues before selecting an answer.',
              ],
      });
      saveSkillScore(active.id, score);
    } else {
      const evaluation = await assess(
        active.area === 'Writing' ? 'writing' : 'speaking',
        active.prompt,
        answer
      );
      if (evaluation) saveSkillScore(active.id, evaluation.score);
    }
  };
  const startRecording = async () => {
    if (active && speakingPrepSeconds > 0) { setNotice('Please use the preparation time to organise your response before recording.'); return; }
    if (recording) return;
    const mockItem = sessionItems[mockIndex];
    setSpeakingSeconds(active ? speakingTimeLimit(active.id) : mockItem?.type === 'Interactive Speaking' ? 35 : Math.min(Number(mockItem?.seconds) || 180, 180));
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = e => chunks.push(e.data);
      recorder.onstop = () => {
        const blob = new Blob(chunks, {
          type: recorder.mimeType || 'audio/webm',
        });
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach(t => t.stop());
      };
      recorder.start();
      setMedia(recorder);
      setRecording(true);
    } catch {
      setNotice(
        'Microphone access is unavailable. Speaking tasks require an audio recording; allow microphone access and try again.'
      );
    }
  };
  const stopRecording = () => {
    if (media && media.state !== 'inactive') {
      media.stop();
      setRecording(false);
    }
  };
  const scoreRecording = async () => {
    if (!audioUrl || !active || busy) return;
    const elapsed = speakingTimeLimit(active.id) - speakingSeconds;
    if (active.id === 'speak-photo' && elapsed < 30) { setNotice(`Speak for at least 30 seconds about the photo. Your recording is ${elapsed} seconds; please continue or record again.`); return; }
    if (active.id === 'speaking-sample' && elapsed < 60) { setNotice(`The Speaking Sample should last at least one minute. Your recording is ${elapsed} seconds; please continue or record again.`); return; }
    setBusy(true);
    setResult(null);
    try {
      const blob = await (await fetch(audioUrl)).blob();
      if (!blob.size) {
        setNotice('The recording is empty. Please record your answer again.');
        setBusy(false);
        return;
      }
      if (blob.size > 1900000) {
        setNotice(
          'This recording exceeds the upload size limit. Please record in a quieter space, use a shorter response, and try again.'
        );
        setBusy(false);
        return;
      }
      const base64 = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1]);
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
      const evaluation = await assess(
        'speaking',
        active.prompt,
        'Recorded spoken response',
        base64,
        blob.type || 'audio/webm'
      );
      if (evaluation) {
        saveSkillScore(active.id, evaluation.score);
        setNotice(`Your ${active.title.toLowerCase()} response has been assessed and your practice result has been saved to your progress.`);
      }
    } catch {
      setNotice(
        'Could not process the recording. Please record your spoken response again.'
      );
      setBusy(false);
    }
  };
  const beginMock = async (requestedStage?: string) => {
    if (studentPreview) { setNotice('Student preview is read-only. Use a student account to take assessments and save results.'); return; }
    if (!user) { setNotice('Please sign in before starting an adaptive assessment. Your results are private to your account.'); return; }
    if (!navigator.mediaDevices?.getUserMedia) { setNotice('A camera is required for this practice simulation. Open the app in a browser with camera support and try again.'); return; }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    } catch {
      setNotice('Camera access is needed to start the DET-style practice test. Allow camera permission in your browser settings, then try again. The camera preview stays on this device and is not recorded or uploaded.');
      return;
    }
    cameraStream?.getTracks().forEach(track => track.stop());
    setCameraStream(stream);
    warningOpenRef.current = false;
    setIntegrityWarning('');
    setWarningCount(0);
    let fullscreenFailed = false;
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    } catch {
      fullscreenFailed = true;
    }
    setActive(null);
    const stage = requestedStage || (['baseline','midline','endline'].includes(assessmentStage) ? assessmentStage : 'practice');
    setAssessmentType(stage);
    api.post('/api/activity', { activityType: 'test_started', details: stage }).catch(() => {});
    const balanced = ['Reading', 'Listening', 'Writing', 'Speaking'].flatMap(area => {
      const pool = shufflePracticeItems(allMockItems.filter(item => item.area === area));
      const requiredTypes = Array.from(new Set(pool.map(item => item.type)));
      const required = requiredTypes.map(type => pool.find(item => item.type === type)).filter(Boolean);
      const requiredIds = new Set(required.map(item => item.id || item.q));
      const remaining = pool.filter(item => !requiredIds.has(item.id || item.q));
      return [...required, ...remaining].slice(0, 5);
    });
    const mixedSession = shufflePracticeItems(balanced);
    setSessionItems(mixedSession);
    setMock(true);
    setMockDone(false);
    setMockIndex(0);
    setMockSeconds(2700);
    setMockScores([]);
    setDifficulty(2);
    setMockAnswer('');
    setMockSelected([]);
    setMockPromptPlayed(false);
    setMockWritingStage(0);
    setMockWritingFirstAnswer('');
    setMockWritingFollowUpPrompt('');
    setAudioUrl('');
    setSpeakingPrepSeconds(0);
    setTab('Mock test');
    if (fullscreenFailed) {
      warningOpenRef.current = true;
      setWarningCount(1);
      setIntegrityWarning('Your browser did not allow full-screen mode. Use the full-screen control if available and keep this test window active. Your practice test will continue.');
    }
  };
  const currentMock = sessionItems[mockIndex];
  const submitMock = async () => {
    if (!currentMock) return;
    if (currentMock.type === 'Interactive Writing' && mockWritingStage === 0) {
      if (!mockAnswer.trim()) { setNotice('Write your first response before continuing to the follow-up.'); return; }
      const firstResponse = mockAnswer.trim();
      const followUpAssessment = await assess('writing', currentMock.q, firstResponse, undefined, undefined, { publishResult: false, generateFollowUp: true });
      if (!followUpAssessment) return;
      setMockWritingFirstAnswer(firstResponse);
      setMockAnswer('');
      setMockWritingStage(1);
      setMockWritingFollowUpPrompt(interactiveWritingFollowUp(followUpAssessment.followUpQuestion, currentMock.followUpPrompt));
      setNotice('Part 1 has been reviewed. Your follow-up question is based on the ideas in your response.');
      return;
    }
    if (currentMock.type === 'Interactive Speaking' && !mockPromptPlayed) { setNotice('Listen to the spoken question before recording your answer.'); return; }
    let score = 0;
    let responseForReport = '';
    let expectedForReport = '';
    let feedbackForReport = '';
    let criteriaForReport: Record<string, number> | undefined;
    if (currentMock.area === 'Speaking') {
      if (!audioUrl) { setNotice('Record your spoken response before submitting this speaking question.'); return; }
      const mockDuration = currentMock.type === 'Interactive Speaking' ? 35 : Math.min(Number(currentMock.seconds) || 180, 180);
      const elapsed = mockDuration - speakingSeconds;
      if (currentMock.type === 'Speak About the Photo' && elapsed < 30) { setNotice(`Speak for at least 30 seconds about the photo. Your recording is ${elapsed} seconds.`); return; }
      if (currentMock.type === 'Speaking Sample' && elapsed < 60) { setNotice(`The Speaking Sample should last at least one minute. Your recording is ${elapsed} seconds.`); return; }
      try {
        const blob = await (await fetch(audioUrl)).blob();
        if (!blob.size || blob.size > 1900000) { setNotice('The recording is empty or too large. Please record a shorter answer.'); return; }
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        const evaluation = await assess('speaking', currentMock.q, 'Recorded spoken response', base64, blob.type || 'audio/webm');
        if (!evaluation) return;
        score = evaluation.score;
        responseForReport = String(evaluation.transcript || 'Audio recording submitted');
        feedbackForReport = String(evaluation.feedback || '');
        criteriaForReport = evaluation.criteria;
        URL.revokeObjectURL(audioUrl);
        setAudioUrl('');
      } catch { setNotice('The speaking recording could not be submitted. Please record it again.'); return; }
    } else if (currentMock.open) {
      const writingResponse = currentMock.type === 'Interactive Writing'
        ? 'First response:\n' + mockWritingFirstAnswer + '\n\nFollow-up response:\n' + mockAnswer
        : mockAnswer;
      const writingPrompt = currentMock.type === 'Interactive Writing'
        ? currentMock.q + '\n\nFollow-up: ' + (mockWritingFollowUpPrompt || currentMock.followUpPrompt || 'Develop your first response with a specific example and explanation.')
        : currentMock.q;
      const evaluation = await assess('writing', writingPrompt, writingResponse);
      if (!evaluation) return;
      score = evaluation.score;
      responseForReport = writingResponse;
      feedbackForReport = String(evaluation.feedback || '');
      criteriaForReport = evaluation.criteria;
    } else if (currentMock.type === 'Read and Select') {
      score = estimateObjective(mockSelected.join(','), { a: currentMock.a });
      responseForReport = mockSelected.map((index:number) => currentMock.opts?.[index]).join(', ');
      expectedForReport = Array.isArray(currentMock.a) ? currentMock.a.map((index:number) => currentMock.opts?.[index]).join(', ') : '';
      feedbackForReport = 'Word recognition practice. This result is an ISOMO objective practice score.';
    } else if (currentMock.expected || (currentMock.type === 'Listen and Type' && currentMock.audio)) {
      score = estimateObjective(mockAnswer, { expected: currentMock.expected || currentMock.audio });
      responseForReport = mockAnswer;
      expectedForReport = String(currentMock.expected || currentMock.audio || '');
      feedbackForReport = 'Compare your response with the expected answer and review missed words or letters.';
    } else {
      score = estimateObjective(mockAnswer, { a: currentMock.a });
      responseForReport = currentMock.opts ? currentMock.opts[Number(mockAnswer)] || '' : mockAnswer;
      expectedForReport = currentMock.opts ? currentMock.opts[currentMock.a] || '' : '';
      feedbackForReport = 'Objective response checked against the ISOMO practice answer key.';
    }
    if (score < 70) {
      try {
        const mistakeKey = 'isomo_mistakes_' + (user?.userId || 'guest');
        const saved = JSON.parse(localStorage.getItem(mistakeKey) || '[]');
        const expected = currentMock.expected || currentMock.audio || currentMock.a || 'Review the relevant skill lesson and retry this question.';
        const mistake = { id: crypto.randomUUID(), type: currentMock.type, area: currentMock.area, question: currentMock.q, response: responseForReport, expected: expectedForReport || (Array.isArray(expected) ? expected.join(', ') : String(expected)), score: Math.round(score), createdAt: new Date().toISOString() };
        localStorage.setItem(mistakeKey, JSON.stringify([mistake, ...saved].slice(0,100)));
      } catch { /* Keep the assessment running if local mistake storage is unavailable. */ }
    }
    const itemScore = {
      type: currentMock.type,
      area: currentMock.area,
      score: Math.round(score),
      difficulty,
      question: currentMock.q,
      response: responseForReport,
      expected: expectedForReport,
      feedback: feedbackForReport,
      criteria: criteriaForReport,
    };
    const updated = [...mockScores, itemScore];
    setMockScores(updated);
    const nextDifficulty = Math.max(1, Math.min(5, difficulty + (score >= 75 ? 1 : -1)));
    setDifficulty(nextDifficulty);
    if (mockIndex < sessionItems.length - 1) {
      setSessionItems(items => {
        const next = [...items];
        const nextArea = next[mockIndex + 1].area;
        const used = new Set(next.slice(0, mockIndex + 1).map((x: any) => x.id || x.q));
        const areaPool = allMockItems.filter((x: any) =>
          x.area === nextArea && !used.has(x.id || x.q)
        );
        const exactDifficulty = areaPool.filter((x: any) => x.difficulty === nextDifficulty);
        const nearestDifficulty = areaPool.length
          ? Math.min(...areaPool.map((x: any) => Math.abs(Number(x.difficulty || 2) - nextDifficulty)))
          : Infinity;
        const fallbackPool = areaPool.filter((x: any) =>
          Math.abs(Number(x.difficulty || 2) - nextDifficulty) === nearestDifficulty
        );
        const candidates = exactDifficulty.length ? exactDifficulty : fallbackPool;
        if (candidates.length) next[mockIndex + 1] = candidates[Math.floor(Math.random() * candidates.length)];
        return next;
      });
    }
    setMockAnswer('');
    setMockSelected([]);
    setMockPromptPlayed(false);
    setMockWritingStage(0);
    setMockWritingFirstAnswer('');
    setMockWritingFollowUpPrompt('');
    if (mockIndex >= sessionItems.length - 1) {
      setMockScores(updated);
      finishMock(updated);
    } else setMockIndex(i => i + 1);
  };
  const finishMock = (scores = mockScores) => {
    setMockDone(true); setMock(false);
    cameraStream?.getTracks().forEach(track => track.stop()); setCameraStream(null);
    warningOpenRef.current = false; setIntegrityWarning('');
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    const data = scores.length ? scores : mockScores;
    const by = (area:string) => estimateAbilityScore(data.filter((x:any)=>x.area===area));
    const areas = {reading:by('Reading'),listening:by('Listening'),writing:by('Writing'),speaking:by('Speaking')};
    const available = Object.values(areas).filter((x:any)=>x!==null) as {score:number;items:number}[];
    const overall = available.length ? Math.round(available.reduce((sum,item)=>sum+item.score,0)/available.length) : 0;
    const integrated = {
      literacy:areas.reading&&areas.writing?Math.round((areas.reading.score+areas.writing.score)/2):null,
      comprehension:areas.reading&&areas.listening?Math.round((areas.reading.score+areas.listening.score)/2):null,
      conversation:areas.listening&&areas.speaking?Math.round((areas.listening.score+areas.speaking.score)/2):null,
      production:areas.writing&&areas.speaking?Math.round((areas.writing.score+areas.speaking.score)/2):null,
    };
    const report = {date:new Date().toISOString(),stage:assessmentType,overall,reading:areas.reading?.score??null,listening:areas.listening?.score??null,writing:areas.writing?.score??null,speaking:areas.speaking?.score??null,integrated,items:data,scoringMethod:'ISOMO percentage practice index (0–100); not calibrated to DET'};
    const recommendations = ['Reading','Listening','Writing','Speaking'].map(area=>({area,score:areas[area.toLowerCase() as keyof typeof areas]?.score??0})).sort((a,b)=>a.score-b.score).slice(0,2).map(x=>x.area+': prioritise timed practice and review errors (current ISOMO practice average '+x.score+'/100).');
    api.post('/api/assessment',{stage:assessmentType,overall,reading:report.reading,listening:report.listening,writing:report.writing,speaking:report.speaking,integrated,items:data,recommendations,scoringMethod:report.scoringMethod}).catch(()=>setNotice('The assessment is complete, but its cloud report could not be saved. Please retry sync.'));
    api.post('/api/activity',{activityType:'test_completed',details:assessmentType,score:overall}).catch(()=>{});
    if(assessmentType==='baseline'||assessmentType==='midline') {
      const phase = assessmentType === 'baseline' ? 'after-baseline' : 'after-midline';
      setProgress(p => {
        const next = resetCheckpointSkillPhase(p, phase);
        api.post('/api/progress', { progress: next }).catch(() => setNotice('Checkpoint completed, but your skill-attempt tracker could not sync.'));
        return next;
      });
      updateJourney('skills');
    }
    if(assessmentType==='endline')updateJourney('complete');
    setHistory(h=>[report,...h].slice(0,20)); setTab('Results');
  };
  const speakText = (text: string, rate = 0.88) => {
    if (!('speechSynthesis' in window)) {
      setNotice('Audio playback is not supported by this browser. Try an up-to-date Chrome browser.');
      return;
    }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = rate;
    const englishVoice = speechSynthesis.getVoices().find(voice => voice.lang.toLowerCase().startsWith('en'));
    if (englishVoice) u.voice = englishVoice;
    speechSynthesis.speak(u);
  };
  const playListenType = () => {
    if (listenPlays >= 3 || !active?.audioPrompt) return;
    if (!('speechSynthesis' in window)) {
      setNotice('Audio playback is not supported by this browser. Try an up-to-date Chrome browser.');
      return;
    }
    setListenPlays(count => count + 1);
    speakText(active.audioPrompt, 0.92);
  };
  const navGroups = isTeacher
    ? [{ title: 'TEACHING SPACE', items: [['Teacher dashboard', GraduationCap], ['Cohort chat', MessageCircle], ['Projects', FolderKanban]] as const }]
    : guestMode
      ? [{ title: 'EXPLORE', items: [['Home', Home], ['Learning library', Library], ['About', Info]] as const }]
      : [
          { title: 'START HERE', items: [['Home', Home], ['My dashboard', BarChart3]] as const },
          { title: 'LEARN', items: [['DET', BookOpen], ['SAT World', GraduationCap], ['Language Learning', Languages], ['Fluency Studio', Sparkles]] as const },
          { title: 'BUILD & EXPLORE', items: [['Projects', FolderKanban], ['Game Zone', Gamepad2], ['Learning library', Library], ['Study toolkit', Sparkles]] as const },
          { title: 'SUPPORT & COMMUNITY', items: [['Study Coach', GeminiMark], ['Results', BarChart3], ['Cohort chat', MessageCircle], ['Contact teacher', ExternalLink]] as const },
        ];
  const goBack = () => {
    const previousPage = pageHistoryRef.current.pop();
    if (!previousPage) return;
    skipBackTrackingRef.current = true;
    setTab(previousPage);
    setActive(null);
    setResult(null);
  };
  // Keep a pair of same-document history entries so Android/browser Back
  // produces popstate even when the installed PWA is on its launch page.
  useEffect(() => {
    const armBackGuard = () => {
      window.history.pushState({ isomoBackGuard: true, guard: 1 }, '', window.location.href);
      window.history.pushState({ isomoBackGuard: true, guard: 2 }, '', window.location.href);
    };
    armBackGuard();
    const handleAppBack = () => {
      if (allowExitRef.current) return;
      // Re-arm immediately before changing the React view. This prevents the
      // next hardware Back press from falling through to the browser by accident.
      window.history.pushState({ isomoBackGuard: true }, '', window.location.href);
      if (exitPromptOpenRef.current) {
        setExitPromptOpen(false);
        return;
      }
      if (backTabRef.current === 'Home') {
        setExitPromptOpen(true);
        return;
      }
      if (pageHistoryRef.current.length > 0) {
        goBack();
      } else {
        setTab('Home');
        setActive(null);
        setResult(null);
        setMock(false);
      }
    };
    window.addEventListener('popstate', handleAppBack);
    return () => window.removeEventListener('popstate', handleAppBack);
  }, []);
  const confirmAppExit = () => {
    allowExitRef.current = true;
    setExitPromptOpen(false);
    // A web app cannot forcibly close its own installed PWA window. Sending
    // the user to the Academy's external site hands navigation back to Chrome.
    window.location.assign('https://www.isomo-rw.com/isomo-academy/');
  };
  const returnHomeFromExitPrompt = () => {
    setExitPromptOpen(false);
    pageHistoryRef.current = [];
    currentTabRef.current = 'Home';
    skipBackTrackingRef.current = true;
    setTab('Home');
    setActive(null);
    setResult(null);
    setMock(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const go = (name: string) => {
    if (studentPreview && ['Skill practice','Mock test','Results'].includes(name)) { setNotice('Student preview is read-only. Sign in with a student account to practise, take tests and view private progress.'); return; }
    if (isTeacher && !['Teacher dashboard','Cohort chat','Language Learning','Fluency Studio','Projects'].includes(name)) { setNotice('The teacher workspace is separate. Teachers manage learners and assign materials here; tests and student lessons are not available on teacher accounts.'); return; }
    if (['DET','SAT World','Cohort chat','Skill practice','Mock test','Results','My dashboard','Study toolkit','Study Coach','Game Zone','Projects'].includes(name) && !user) { setNotice('Create a student account or sign in to practise and save your private progress.'); return; }
    if (['Skill practice','Mock test','Results'].includes(name) && ['baseline','midline','endline'].includes(assessmentStage)) { beginMock(assessmentStage); return; }
    setTab(name);
    setMobileMenuOpen(false);
    setTargetPopoverOpen(false);
    setActive(null);
    setResult(null);
  };
  if (!accountReady) return <div className="entry-screen"><div className="entry-card"><a href="https://www.isomo-rw.com/isomo-academy/" aria-label="Visit Isomo Academy website"><img className="entry-logo" src="https://www.isomo-rw.com/wp-content/uploads/2024/01/isomo_academy_white-logo-1024x471.png" alt="Isomo Academy"/></a><p>Preparing your learning space…</p></div></div>;
  if (!user && !guestMode) return <div className="entry-screen"><div className="entry-card"><a href="https://www.isomo-rw.com/isomo-academy/" aria-label="Visit Isomo Academy website"><img className="entry-logo" src="https://www.isomo-rw.com/wp-content/uploads/2024/01/isomo_academy_white-logo-1024x471.png" alt="Isomo Academy"/></a><div className="eyebrow dark">ISOMO ACADEMY · DET · SAT · LEARNING</div><h1>Welcome to ISOMO Prep Center</h1><p>Your home for DET and SAT preparation, learning games, study resources and scholar community. Students and teachers can sign in using Google or an email address and password.</p><label className="profile-field-label" htmlFor="requested-role">I want to join as</label><select id="requested-role" className="teacher-input" value={selectedRole} onChange={e => setSelectedRole(e.target.value)}><option value="student">Student</option><option value="teacher">Teacher</option></select><div className="entry-options"><button className="entry-option" onClick={async () => { try { await auth.signInWithGoogle(selectedRole); } catch (error: any) { setNotice(error?.message || 'Google sign-in could not start. Please retry.'); } }}><strong>Continue with Google</strong><span>Use your Google account to sign in or request access.</span></button></div><form className="auth-form" onSubmit={submitEmailAuth}><div className="auth-mode-switch"><button type="button" className={emailAuthMode === 'login' ? 'active' : ''} onClick={() => { setEmailAuthMode('login'); setNotice(''); }}>Sign in</button><button type="button" className={emailAuthMode === 'signup' ? 'active' : ''} onClick={() => { setEmailAuthMode('signup'); setNotice(''); }}>Create account</button></div>{emailAuthMode === 'signup' && selectedRole === 'student' && <><label className="profile-field-label" htmlFor="signup-cohort">Your cohort</label><select id="signup-cohort" className="teacher-input" required value={cohort} onChange={e => setCohort(e.target.value)}><option value="">Choose your cohort</option>{['Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS'].map(x=><option key={x} value={x}>{x}</option>)}</select><p className="score-disclaimer">Your cohort is submitted with your access request. You will not enter the class until the administrator approves you.</p></>}<label className="profile-field-label" htmlFor="auth-email">Email address</label><input id="auth-email" className="teacher-input" type="email" autoComplete="email" required value={authEmail} onChange={e => setAuthEmail(e.target.value)} placeholder="you@example.com"/><label className="profile-field-label" htmlFor="auth-password">Password</label><input id="auth-password" className="teacher-input" type="password" autoComplete={emailAuthMode === 'login' ? 'current-password' : 'new-password'} minLength={8} required value={authPassword} onChange={e => setAuthPassword(e.target.value)} placeholder={emailAuthMode === 'signup' ? 'At least 8 characters' : 'Enter your password'}/><button className="btn primary full" type="submit" disabled={authBusy}>{authBusy ? 'Please wait…' : emailAuthMode === 'login' ? 'Sign in with email' : 'Create student / teacher account'}</button></form>{notice && <div className="note-box" role="status">{notice}</div>}<div className="entry-options"><button className="entry-option guest-option" onClick={() => { setGuestMode(true); setTab('Home'); }}><strong>Use without logging in</strong><span>Explore the public learning library. Personal progress and assessments require an approved account.</span></button></div><small>Anyone may register using a valid email address or Google account, as a student or teacher. Every non-admin account must be approved by the ISOMO administrator before lessons, assessments and personal records become available. New email accounts may require one-time email verification under the current security settings.</small></div></div>;
  if (user && accessStatus !== 'approved') return <div className="entry-screen"><div className="entry-card"><div className="eyebrow dark">ISOMO ACCOUNT ACCESS</div><h1>{accessStatus === 'archived' ? 'Your ISOMO access has been removed' : accessStatus === 'rejected' ? 'Access not approved' : accessStatus === 'error' ? 'Approval check unavailable' : 'Your account is awaiting approval'}</h1><p>{accessStatus === 'archived' ? 'The administrator has removed this account from ISOMO. Your learning history is being retained. Contact the administrator if you need your access restored.' : accessStatus === 'rejected' ? 'Your request was not approved. Please contact the ISOMO Academy administrator if you believe this is a mistake.' : accessStatus === 'error' ? 'We could not confirm your account status. Please try again.' : 'Your sign-in was successful, but access to lessons, assessments and personal records is restricted until the ISOMO administrator approves your account.'}</p><p><strong>Signed in as:</strong> {user.email}</p>{user.role === 'student' && accessStatus !== 'archived' && accessStatus !== 'rejected' && <><label className="profile-field-label" htmlFor="pending-cohort">Requested cohort</label><select id="pending-cohort" className="teacher-input" value={cohort} onChange={e => setCohort(e.target.value)}><option value="">Choose your cohort</option>{['Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS'].map(x=><option key={x} value={x}>{x}</option>)}</select><button className="btn outline full" disabled={!cohort} onClick={async()=>{try{await api.post('/api/profile',{cohort});setNotice('Your cohort request has been saved for administrator review.');}catch(e:any){setNotice(e?.message||'Your cohort request could not be saved.');}}}>Save cohort request</button>{notice&&<div className="note-box">{notice}</div>}</>}<button className="btn primary full" onClick={async () => { try { const { data } = await api.get('/api/access/status?role=' + encodeURIComponent(user?.role || 'student')); setAccessStatus(data.status); if(data.cohort)setCohort(data.cohort); setUser((current:any) => current ? {...current, role:data.role} : current); if (data.status === 'approved') window.location.reload(); } catch (error:any) { setNotice(error?.message || 'Approval status could not be refreshed.'); } }}>Check approval status</button><button className="btn outline full" onClick={async () => { await auth.signOut(); setUser(null); setAccessStatus('checking'); setAccountReady(true); }}>Sign out</button></div></div>;
  if (user && !isTeacher && needsCohort) return <div className="entry-screen"><div className="entry-card"><div className="eyebrow dark">STUDENT PROFILE · REQUIRED</div><h1>Which cohort are you part of?</h1><p>Select your programme group to help your teacher organise learning and support. Your individual records remain private to you and the authorised teacher.</p><select className="teacher-input" value={cohort} onChange={e => setCohort(e.target.value)}><option value="">Select your cohort</option>{['Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS'].map(x => <option key={x} value={x}>{x}</option>)}</select><button className="btn primary full" disabled={!cohort} onClick={saveCohort}>Continue to learning</button></div></div>;
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <img className="isomo-logo" src="https://www.isomo-rw.com/wp-content/uploads/2024/01/isomo_academy_white-logo-1024x471.png" alt="Isomo Academy" />
        </div>
        <div className="side-navigation">
          {navGroups.map(group => <section className="side-nav-group" key={group.title}>
            <div className="side-label">{group.title}</div>
            {group.items.map(([name, Icon]) => (
              <button key={name} className={'nav-item ' + (tab === name ? 'selected' : '')} onMouseEnter={() => prefetchSection(name)} onFocus={() => prefetchSection(name)} onPointerDown={() => prefetchSection(name)} onClick={() => go(name)} aria-current={tab === name ? 'page' : undefined}>
                <Icon size={17} strokeWidth={1.8} />
                <span>{name}</span>
                {name === 'Mock test' && <span className="nav-tag">45 min</span>}
              </button>
            ))}
          </section>)}
        </div>

      </aside>
      {mobileMenuOpen && <div className="mobile-menu-backdrop" onClick={() => setMobileMenuOpen(false)}>
        <nav className="mobile-full-menu" aria-label="All application sections" onClick={event => event.stopPropagation()}>
          <div className="mobile-full-menu-head"><strong>All sections</strong><button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close menu"><X size={19}/></button></div>
          {navGroups.map(group => <section className="mobile-full-menu-group" key={group.title}>
            <div className="side-label">{group.title}</div>
            {group.items.map(([name, Icon]) => <button key={name} type="button" className={'nav-item ' + (tab === name ? 'selected' : '')} onFocus={() => prefetchSection(name)} onPointerDown={() => prefetchSection(name)} onClick={() => { setMobileMenuOpen(false); go(name); }} aria-current={tab === name ? 'page' : undefined}>
              <Icon size={18} strokeWidth={1.8}/><span>{name}</span>{name === 'Mock test' && <span className="nav-tag">45 min</span>}
            </button>)}
          </section>)}
          <div className="mobile-menu-account">
            {user ? <>
              <div className="mobile-menu-user">{user.picture ? <img src={user.picture} alt="" /> : <span>{String(user.name || user.email || 'I').charAt(0).toUpperCase()}</span>}<div><strong>{user.name || 'ISOMO scholar'}</strong><small>{user.email || 'Signed in'}</small></div></div>
              <button type="button" onClick={() => { setMobileMenuOpen(false); openProfileEditor(); }}><Users size={17}/> Edit profile</button>
              <button type="button" onClick={async () => { setMobileMenuOpen(false); await auth.signOut(); setUser(null); setProgress({}); setHistory([]); setAssessmentStage('baseline'); setCloudLoaded(false); setAccountReady(true); setNeedsCohort(false); setGuestMode(false); setTab('Home'); }}><LogOut size={17}/> Sign out</button>
            </> : <button type="button" onClick={() => { setMobileMenuOpen(false); setGuestMode(false); setAccountReady(true); }}><Users size={17}/> Choose access</button>}
          </div>
          <button className="mobile-menu-settings" type="button" onPointerDown={() => void loadAppSettings().catch(() => {})} onFocus={() => void loadAppSettings().catch(() => {})} onClick={() => { setMobileMenuOpen(false); setSettingsOpen(true); }}><Settings size={17}/> Settings</button>
        </nav>
      </div>}
      <main className="main" data-section={tab}>
        {checkpointArea && <SkillCheckpoint key={user?.userId || 'guest'} userId={user?.userId || 'guest'} area={checkpointArea} onCancel={() => { setCheckpointArea(''); setPendingSkill(null); }} onPass={() => {
          const target = pendingSkill;
          const checkpointPhase = String(progress._det_checkpoint_phase || 'after-baseline');
          const next = { ...progress, ['_checkpoint_' + checkpointPhase + '_' + checkpointArea]: true };
          setProgress(next);
          api.post('/api/progress', { progress: next }).catch(() => setNotice('Checkpoint passed, but cloud progress sync needs another attempt.'));
          setCheckpointArea(''); setPendingSkill(null);
          if (target) { setActive(target); setAnswer(''); setChecked([]); setResult(null); setAudioUrl(''); setTab('Practice'); }
        }} />}

        {studentPreview && <div className="note-box" style={{margin:'14px 24px 0',display:'flex',justifyContent:'space-between',alignItems:'center',gap:12}}><span><strong>Student preview · Read only</strong><br/>You are viewing the learner experience. Practice submissions, tests and student data changes are disabled.</span><button className="btn outline" onClick={() => { setStudentPreview(false); setTab('Teacher dashboard'); setNotice('You have returned to the teacher management portal.'); }}>Return to teacher portal</button></div>}
        <header className="topbar">
          <div className="mobile-brand">
            <button className="mobile-menu-trigger" type="button" onClick={() => setMobileMenuOpen(true)} aria-label="Open all sections" aria-expanded={mobileMenuOpen}><Menu size={21}/><span>Menu</span></button>
            <img className="isomo-logo mobile-logo" src="https://www.isomo-rw.com/wp-content/uploads/2024/01/isomo_academy_white-logo-1024x471.png" alt="Isomo Academy" />
            {tab === 'DET' && <div className="target-popover-wrap">
              <button className="target-popover-trigger" type="button" onClick={() => setTargetPopoverOpen(open => !open)} aria-expanded={targetPopoverOpen} aria-controls="det-target-popover"><Target size={16}/><span>Your target</span><ChevronRight size={14} className={targetPopoverOpen ? 'target-popover-chevron open' : 'target-popover-chevron'}/></button>
              {targetPopoverOpen && <div className="target-popover" id="det-target-popover" role="dialog" aria-label="Your DET target"><strong>Your target</strong><div className="goal-number">145–160</div><p>Build the skills. Trust your preparation.</p></div>}
            </div>}
          </div>
          <div className="breadcrumb">
            <button className="btn outline" type="button" onClick={goBack} disabled={pageHistoryRef.current.length === 0} aria-label="Go back to previous page" title="Go back to previous page" style={{padding:'8px 11px',marginRight:10,display:'inline-flex',alignItems:'center',gap:6}}>
              <ArrowLeft size={16} /> Back
            </button>
            <button className="btn outline mobile-exit-button" type="button" onClick={() => setExitPromptOpen(true)} aria-label="Exit app" title="Exit app">
              <LogOut size={15} /> Exit
            </button>
            Learning space <ChevronRight size={14} /> <b>{tab}</b>
          </div>
          <div className="top-right">
            <button className="account-button settings-launch-button" type="button" onClick={() => setSettingsOpen(true)} aria-label="Open settings" title="Settings"><Settings size={16}/> Settings</button>
            {user ? <div className="account-actions"><button className="account-button" onClick={openProfileEditor}>Edit profile</button><button className="account-button" onClick={async () => { await auth.signOut(); setUser(null); setProgress({}); setHistory([]); setAssessmentStage('baseline'); setCloudLoaded(false); setAccountReady(true); setNeedsCohort(false); setGuestMode(false); setTab('Home'); }}>Sign out · {user.name || user.email || 'Account'}</button></div> : <button className="account-button" onClick={() => { setGuestMode(false); setAccountReady(true); }}>Choose access</button>}
            <span className="streak">
              <Sparkles size={15} /> Aim higher, every day
            </span>
            {user ? (
              <div className="avatar-tools">
                <label className="avatar avatar-picker" htmlFor="avatar-file-input" title="Add or change profile picture">
                  {user.picture ? <img src={user.picture} alt="Your profile" /> : String(user.name || user.email || 'I').charAt(0).toUpperCase()}
                </label>
                <input id="avatar-file-input" className="avatar-file-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatarSelection} />
                {user.picture && <button className="avatar-remove" type="button" onClick={removeAvatar} title="Remove profile picture" aria-label="Remove profile picture"><X size={12} /></button>}
              </div>
            ) : <div className="avatar">IA</div>}
          </div>
        </header>
        <nav className="primary-module-nav" aria-label="Quick destinations">
          {[
            ...(isTeacher ? [{label:'Teaching', icon:GraduationCap, target:'Teacher dashboard'}] : [{label:'Home', icon:Home, target:'Home'}]),
            ...(isTeacher ? [{label:'Community', icon:Users, target:'Cohort chat'}, {label:'Projects', icon:FolderKanban, target:'Projects'}] : guestMode ? [{label:'Library', icon:Library, target:'Learning library'}, {label:'About', icon:Info, target:'About'}] : [{label:'Learn', icon:BookOpen, target:'DET'}, {label:'SAT', icon:GraduationCap, target:'SAT World'}, {label:'Projects', icon:FolderKanban, target:'Projects'}, {label:'Library', icon:Library, target:'Learning library'}, {label:'Progress', icon:BarChart3, target:'My dashboard'}]),
          ].map(item => <button key={item.target} type="button" className={'primary-module-item '+((tab===item.target || (item.target==='DET' && ['Skill practice','Practice'].includes(tab)) || (item.target==='My dashboard' && tab==='Results'))?'active':'')} onClick={()=>go(item.target)} aria-label={'Open '+item.label} title={'Open '+item.label}>
            <span className="primary-module-icon"><item.icon size={19}/></span><span>{item.label}</span>
          </button>)}
        </nav>
        {profileOpen && (
          <div className="avatar-preview-backdrop" role="dialog" aria-modal="true" aria-label="Edit your profile">
            <div className="profile-editor-card">
              <div className="eyebrow dark">ACCOUNT SETTINGS</div>
              <h2>Edit profile</h2>
              <label className="profile-field-label">Full name</label>
              <input className="teacher-input" value={profileName} onChange={e => setProfileName(e.target.value)} placeholder="Your full name" autoComplete="name" />
              <label className="profile-field-label">Email address</label>
              <input className="teacher-input" value={user?.email || ''} readOnly />
              <label className="profile-field-label">Cohort</label>
              <select className="teacher-input" value={cohort} onChange={e => setCohort(e.target.value)}><option value="">Select your cohort</option>{['Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS'].map(x => <option key={x} value={x}>{x}</option>)}</select>
              <p className="profile-help">You can also change your profile picture using the profile image in the top bar.</p>
              <div className="avatar-preview-actions"><button className="btn outline" onClick={() => setProfileOpen(false)} disabled={profileSaving}>Cancel</button><button className="btn primary" onClick={saveProfile} disabled={profileSaving}>{profileSaving ? 'Saving…' : 'Save changes'}</button></div>
            </div>
          </div>
        )}
        {avatarPreview && (
          <div className="avatar-preview-backdrop" role="dialog" aria-modal="true" aria-label="Preview profile picture">
            <div className="avatar-preview-card">
              <div className="eyebrow dark">PROFILE PHOTO</div>
              <h2>Preview your picture</h2>
              <p>This photo will appear beside your name in ISOMO Academy.</p>
              <img className="avatar-preview-image" src={avatarPreview} alt="Selected profile preview" />
              <div className="avatar-preview-actions">
                <button className="btn outline" type="button" onClick={cancelAvatarPreview} disabled={avatarUploading}>Cancel</button>
                <button className="btn primary" type="button" onClick={saveAvatar} disabled={avatarUploading}>{avatarUploading ? 'Saving…' : 'Save picture'}</button>
              </div>
            </div>
          </div>
        )}
        {notice && (
          <div className="notice">
            {notice}
            <button onClick={() => setNotice('')}>
              <X size={14} />
            </button>
          </div>
        )}
        {detBaselineOpen && user && !isTeacher && !guestMode && (
          <div className="avatar-preview-backdrop det-baseline-backdrop" role="dialog" aria-modal="true" aria-labelledby="det-baseline-title">
            <div className="profile-editor-card det-baseline-card">
              <div className="eyebrow dark">YOUR STARTING POINT</div>
              <h2 id="det-baseline-title">Have you taken the Duolingo English Test?</h2>
              <p>Enter the scores from your latest official DET score report. ISOMO will use all eight subscores to identify where you should focus first. Your results are self-reported and are not independently verified.</p>
              <div className="previous-overall-score"><span>Automatically calculated DET overall</span><strong>{detOverallCalculated ?? '—'}</strong><small>{detOverallCalculated !== null ? 'Average of Reading, Writing, Listening and Speaking, rounded to the nearest 5.' : 'Enter all four individual subscores to calculate your overall score.'}</small></div>
              <h3>Individual subscores</h3>
              <div className="adaptive-mark-grid">
                {['Reading','Writing','Listening','Speaking'].map(area => <label key={area} className="adaptive-mark-field"><span>{area}</span><input type="number" min="10" max="160" step="1" inputMode="numeric" placeholder="10–160" value={priorMarks[area] ?? ''} onChange={e=>savePriorMark(area,e.target.value)} /></label>)}
              </div>
              <h3>Integrated subscores</h3>
              <div className="adaptive-mark-grid">
                {['Literacy','Comprehension','Conversation','Production'].map(area => <label key={area} className="adaptive-mark-field"><span>{area}</span><input type="number" min="10" max="160" step="1" inputMode="numeric" placeholder="10–160" value={priorMarks[area] ?? ''} onChange={e=>savePriorMark(area,e.target.value)} /></label>)}
              </div>
              <p className="score-disclaimer">Enter any scores you have; blank fields are allowed. Each entered score must be within the official 10–160 DET scale. Your overall is calculated automatically when all four individual subscores are available.</p>
              <div className="avatar-preview-actions">
                <button className="btn outline" onClick={()=>saveDetBaseline(true)} disabled={detBaselineSaving}>Do this later</button>
                <button className="btn primary" onClick={()=>saveDetBaseline(false)} disabled={detBaselineSaving}>{detBaselineSaving ? 'Saving…' : 'Save my DET results'}</button>
              </div>
            </div>
          </div>
        )}
        {integrityWarning && mock && (
          <div className="integrity-overlay">
            <div className="integrity-dialog" role="alertdialog" aria-modal="true" aria-labelledby="integrity-title">
              <div className="integrity-icon">!</div>
              <div className="eyebrow dark">PRACTICE INTEGRITY REMINDER</div>
              <h2 id="integrity-title">Please follow the test rules</h2>
              <p>{integrityWarning}</p>
              <small>Warning {warningCount} · This is an ISOMO practice simulation. No automatic cancellation.</small>
              <button className="btn primary full" onClick={() => { warningOpenRef.current = false; setIntegrityWarning(''); }}>I understand — continue test</button>
            </div>
          </div>
        )}
        {!isTeacher && !guestMode && tab === 'Contact teacher' && (
          <div className="page">
            <div className="page-intro">
              <div className="eyebrow dark">STUDENT SUPPORT</div>
              <h1>Contact your teacher.</h1>
              <p>Write your question here and prepare an email addressed to a teacher registered on the ISOMO platform.</p>
            </div>
            <div className="panel" style={{maxWidth:820}}>
              <div className="panel-head"><div><div className="eyebrow dark">EMAIL YOUR TEACHER</div><h3>Write a question</h3></div><GraduationCap size={24}/></div>
              <form className="auth-form" onSubmit={sendTeacherEmail}>
                <label className="profile-field-label" htmlFor="contact-teacher">Choose a teacher</label>
                <select id="contact-teacher" className="teacher-input" value={contactTeacher} onChange={e => setContactTeacher(e.target.value)} disabled={teachersLoading || !teacherEmails.length}>
                  {teachersLoading && <option value="">Loading teachers…</option>}
                  {!teachersLoading && !teacherEmails.length && <option value="">No approved teacher email is available yet</option>}
                  {teacherEmails.map(email => <option key={email} value={email}>{email}</option>)}
                </select>
                <label className="profile-field-label" htmlFor="contact-subject">Subject</label>
                <input id="contact-subject" className="teacher-input" value={contactSubject} onChange={e => setContactSubject(e.target.value)} placeholder="What is your question about?"/>
                <label className="profile-field-label" htmlFor="contact-message">Your question</label>
                <textarea id="contact-message" className="teacher-input" rows={7} value={contactMessage} onChange={e => setContactMessage(e.target.value)} placeholder="Write your question or explain where you need help…" required/>
                <button className="btn primary full" type="submit" disabled={!contactTeacher || !contactMessage.trim() || teachersLoading}>Prepare email <ArrowRight size={16}/></button>
              </form>
              {contactNotice && <div className="note-box" role="status" style={{marginTop:14}}>{contactNotice}</div>}
              <p style={{marginTop:14,color:'var(--muted)',fontSize:13}}>Your message is written in ISOMO. When you continue, your device opens its default email application with the teacher’s address, subject and message already filled in. You can review and send it there; Gmail is not required.</p>
            </div>
            <div className="panel" style={{maxWidth:820,marginTop:18}}>
              <div className="panel-head"><div><div className="eyebrow dark">DIRECT ADMIN SUPPORT</div><h3>Need help from the administrator?</h3></div><span style={{fontSize:24}}>💬</span></div>
              <p>Contact the ISOMO administrator directly on WhatsApp for account or platform support.</p>
              <a className="btn primary" href="whatsapp://send?phone=250798597486&text=Hello%20ISOMO%20Administrator%2C%20I%20need%20help%20with%20ISOMO%20DET%20Prep.">Message administrator on WhatsApp <ArrowRight size={16}/></a>
            </div>
          </div>
        )}
        {isTeacher && tab === 'Teacher dashboard' && <TeacherDashboard user={user} progress={{}} onViewAsStudent={() => { setStudentPreview(true); setTab('Home'); setNotice('You are viewing the student experience in read-only preview mode. No student scores or activity will be changed.'); }} />}
        {!isTeacher && !guestMode && tab === 'My dashboard' && <StudentGrowthDashboard key={user?.userId || 'guest'} progress={progress} history={history} user={user} onPractice={() => go('DET')} onSAT={() => go('SAT World')} onNavigate={(name:string)=>go(name)} />}
        {!isTeacher && !guestMode && tab === 'Study Coach' && <AIStudyCoach user={user} priorMarks={priorMarks} progress={progress} onPractice={(skill?:string)=>{const s=skills.find(x=>x.area.toLowerCase()===String(skill||'').toLowerCase());if(s)startSkill(s);else go('Skill practice')}} />}
        {!isTeacher && !guestMode && tab === 'Study toolkit' && <LearningToolkit key={user?.userId || 'guest'} user={user} progress={progress} history={history} onPractice={(skill?:string)=>{if(skill){const s=skills.find(x=>x.area.toLowerCase()===skill.toLowerCase());if(s)startSkill(s);else go('Skill practice')}else go('Skill practice')}} />}
        {!isTeacher && tab === 'Home' && (
          <div className="page isomo-home-page">
            <section className="hero" style={{minHeight:300,marginBottom:26}}>
              <div className="hero-copy">
                <div className="eyebrow"><span></span> ISOMO PREP CENTER</div>
                <h1>Learn with purpose.<br/><em>Grow with confidence.</em></h1>
                <p>A connected learning space for English proficiency, university readiness, independent study and a community of curious learners.</p>
                <div className="hero-actions">
                  <button className="btn primary" onClick={()=>go('DET')}><BookOpen size={16}/> Continue learning <ArrowRight size={16}/></button>
                </div>
                <div className="hero-foot"><span><CheckCircle2 size={14}/> Free learning resources</span><span><CheckCircle2 size={14}/> One connected platform</span></div>
              </div>
              <div className="hero-art isomo-hero-gallery-wrap">
                <IsomoPhotoGallery />
              </div>
            </section>
            <section className="home-story" aria-label="The ISOMO learning approach">
              <div className="home-story-intro">
                <div className="eyebrow dark">A CULTURE OF LEARNING</div>
                <h2>More than a place to prepare. A place to become.</h2>
                <p>At ISOMO, we learn with curiosity, treat one another with kindness and take an active role in shaping our shared progress.</p>
              </div>
              <div className="home-principles">
                <article className="home-principle">
                  <span>01</span>
                  <h3>CURIOUS</h3>
                  <p>Ask questions, explore new ideas and stay open to learning something every day.</p>
                </article>
                <article className="home-principle">
                  <span>02</span>
                  <h3>KIND</h3>
                  <p>Show respect, offer encouragement and make space for others to learn and grow.</p>
                </article>
                <article className="home-principle">
                  <span>03</span>
                  <h3>ENGAGED</h3>
                  <p>Participate fully, take initiative and contribute positively to our learning community.</p>
                </article>
              </div>
              <div className="home-signature">
                <div className="home-signature-mark">I</div>
                <div>
                  <div className="eyebrow">THE ISOMO SPIRIT</div>
                  <h3>CURIOUS. KIND. ENGAGED.</h3>
                  <p>How we learn, how we treat one another and how we contribute every day.</p>
                </div>
              </div>
            </section>
            <section className="home-learning-approach" aria-label="How learning happens at ISOMO">
              <div className="home-learning-heading">
                <div className="eyebrow dark">LEARNING THAT MOVES YOU FORWARD</div>
                <h2>Build knowledge. Put it into practice. See your growth.</h2>
                <p>Strong preparation is more than completing questions. It is a cycle of understanding, deliberate practice and reflection.</p>
              </div>
              <div className="home-learning-steps">
                <article><span>01 / UNDERSTAND</span><h3>Start with clarity</h3><p>Explore ideas through explanations, examples and guided lessons that make difficult concepts easier to approach.</p></article>
                <article><span>02 / PRACTISE</span><h3>Make learning active</h3><p>Apply what you learn through purposeful exercises, challenges and opportunities to test your thinking.</p></article>
                <article><span>03 / REFLECT</span><h3>Recognise your progress</h3><p>Use feedback and learning records to notice what is improving and decide what deserves attention next.</p></article>
              </div>
              <div className="home-community-note"><strong>Learning is a shared effort.</strong><span>Every question, contribution and act of encouragement helps build a stronger learning community.</span></div>
            </section>
          </div>
        )}
        {!isTeacher && !guestMode && tab === 'SAT World' && user && <SATCenter key={user.userId} userId={user.userId} scores={progress._sat_previous_scores || {readingWriting:'',math:''}} onSaveScores={saveSatPreviousScores} onBack={()=>go('Home')}/>}
        {tab === 'Language Learning' && <LanguageLearning key={user?.userId || 'guest'} userId={user?.userId || 'guest'} />}
        {tab === 'Fluency Studio' && <div className="page"><FluencyStudio /></div>}
        {tab === 'Projects' && user && <ProjectsHub key={user?.userId || 'guest'} user={user} />}
        {tab === 'About' && (
          <div className="page about-page">
            <div className="about-hero">
              <div className="about-mark"><img src="https://www.isomo-rw.com/wp-content/uploads/2024/01/isomo_academy_white-logo-1024x471.png" alt="ISOMO Academy"/></div>
              <div className="eyebrow">ISOMO ACADEMY · LEARNING WITHOUT LIMITS</div>
              <h1>Welcome to ISOMO Prep Center.</h1>
              <p>A connected learning space for English proficiency, SAT readiness, purposeful practice and a supportive scholar community.</p>
              <a className="about-website-link" href="https://www.isomo-rw.com/isomo-academy/" target="_blank" rel="noreferrer">Visit ISOMO Academy <ExternalLink size={15}/></a>
            </div>
            <div className="about-feature-grid">
              <article><BookOpen size={24}/><h3>DET preparation</h3><p>Build reading, writing, listening and speaking skills with guided lessons, timed practice and progress feedback.</p></article>
              <article><GraduationCap size={24}/><h3>SAT readiness</h3><p>Strengthen Reading and Writing, mathematical reasoning and academic vocabulary.</p></article>
              <article><Gamepad2 size={24}/><h3>Learning through games</h3><p>Use interactive challenges to practise problem-solving, focus and vocabulary.</p></article>
              <article><Users size={24}/><h3>Learn together</h3><p>Connect with your cohort and take part in a community built around shared learning goals.</p></article>
            </div>
            <div className="about-principles"><div className="eyebrow dark">OUR APPROACH</div><h2>Practice with purpose. Progress with confidence.</h2><p>ISOMO Prep Center brings preparation resources and learner support into one place. Your progress is a journey: set a goal, practise consistently, review feedback and return to the skills that need more attention.</p></div>
          </div>
        )}
        {!isTeacher && !guestMode && tab === 'Game Zone' && user && <GameZone userId={user.userId} name={user.name || user.email || 'Scholar'} progress={progress} onBack={() => go('Home')} onStudySkill={(area:string)=>{const skill=skills.find(x=>x.area.toLowerCase()===area.toLowerCase());if(skill)startSkill(skill);else go('Skill practice')}} />}
        {!isTeacher && !guestMode && (tab === 'Skill practice' || tab === 'DET') && (
          <div className="page">
            <div className="page-intro">
              <div className="eyebrow dark">YOUR ADAPTIVE LEARNING JOURNEY</div>
              <h1>Practise with intention.</h1>
              <p>ISOMO uses your previous marks and practice results to identify the skills that need the most attention. Update your marks whenever you receive a new result.</p>
            </div>
            <section className="panel" style={{marginBottom:18,display:'flex',alignItems:'center',justifyContent:'space-between',gap:16,flexWrap:'wrap'}}><div><div className="eyebrow dark">FULL-LENGTH PRACTICE</div><h2 style={{margin:'6px 0'}}>Ready for a complete DET mock test?</h2><p style={{margin:0}}>Take the timed assessment from inside your DET learning space. Your score report appears after you finish.</p></div><button className="btn primary" onClick={()=>go('Mock test')}><Target size={16}/> Start DET mock test <ArrowRight size={15}/></button></section>
            <section className="panel adaptive-marks-panel">
              <div className="eyebrow dark">PERSONALISE YOUR LEARNING</div>
              <h2>Enter your previous skill marks</h2>
              <p>Enter any previous skill marks you have. Each DET score must be between 10 and 160; leave unknown fields blank. Your overall DET score updates automatically when all four individual subscores are entered.</p>
              <div className="adaptive-mark-grid">
                {skillAreas.map(area => <label key={area} className="adaptive-mark-field">
                  <span>{area}</span>
                  <input type="number" min="10" max="160" step="1" inputMode="numeric" placeholder="10–160" value={priorMarks[area] ?? ''} onChange={e=>savePriorMark(area,e.target.value)} onBlur={e=>{if(e.target.value!=='' && Number(e.target.value)<10){setNotice('DET subscores must be at least 10.');return;}persistPriorMarks();}}/>
                </label>)}
              </div>
              <p className="score-disclaimer">Individual subscores: Reading, Writing, Listening and Speaking. Integrated subscores: Literacy, Comprehension, Conversation and Production. Each is scored from 10–160.</p>
              <div className="previous-overall-score"><span>Automatically calculated DET overall</span><strong>{detOverallCalculated ?? '—'}</strong><small>{detOverallCalculated !== null ? 'Based on the average of your four individual subscores, rounded to the nearest 5.' : 'Enter Reading, Writing, Listening and Speaking to calculate your overall score.'}</small></div>
              <p className="score-disclaimer">Your marks are private to your account. You can update them as your performance changes.</p>
            </section>
            <section className="panel adaptive-plan-panel">
              <div className="eyebrow dark">YOUR PERSONAL STUDY PRIORITIES</div>
              <h2>{weakestArea ? 'Your current priority is ' + weakestArea.area : 'Start by adding your previous marks'}</h2>
              <p>{weakestArea ? 'The learning plan ranks skills using your previous marks and recorded practice results. Lower results receive more practice time; new results continuously update this recommendation.' : 'Add any previous skill marks above, then complete short practice activities. ISOMO will use both sources to build a more useful study plan.'}</p>
              <div className="adaptive-priority-list">
                {adaptiveAreas.map((item,index)=><div className="adaptive-priority-row" key={item.area}>
                  <div><strong>{index+1}. {item.area}</strong><small>{item.prior ? 'Previous mark: '+item.prior+'/160' : 'No previous mark'} · {item.practice ? 'Practice average: '+Math.round(item.practice)+'%' : 'No practice result yet'}</small></div>
                  <span>{item.score===null?'Awaiting results':Math.round(item.score)+'/100'}</span>
                  <div className="mini-track"><span style={{width:(item.score===null?0:item.score)+'%'}}/></div>
                </div>)}
              </div>
              {weakestArea && <button className="btn primary" onClick={()=>{const first=skills.find(s=>s.area===weakestArea.area);if(first)startSkill(first);}}>Start with {weakestArea.area} <ArrowRight size={15}/></button>}
            </section>
            {adaptiveAreas.map(({area}) => <section key={area}>
              <div className="area-heading">
                <h2>{area}</h2>
                <span>{area==='Reading'?'Comprehension · Vocabulary · Accuracy':area==='Listening'?'Understanding · Detail · Interaction':area==='Writing'?'Ideas · Organisation · Language control':'Fluency · Clarity · Pronunciation'}</span>
                {adaptiveAreas.findIndex(x=>x.area===area)===0 && adaptiveAreas.find(x=>x.area===area)?.evidence>0 && <span className="adaptive-focus-tag">Priority skill</span>}
              </div>
              <div className="skill-cards">
                {skills.filter(s=>s.area===area).sort((x,y)=>(Number(progress[x.id]||0)||0)-(Number(progress[y.id]||0)||0)).map(s=>(
                  <SkillCard key={s.id} s={s} progress={progress[s.id]||0} onClick={()=>startSkill(s)}/>
                ))}
              </div>
            </section>)}
          </div>
        )}
        {!isTeacher && !guestMode && tab === 'Practice' && active?.id === 'listen-speak' && (
          <ListenSpeakPractice
            onExit={() => { setActive(null); setResult(null); go('Skill practice'); }}
            onComplete={async (prompt, audioBase64, mimeType) => {
              const evaluation = await assess('speaking', prompt, 'Recorded spoken response', audioBase64, mimeType);
              if (!evaluation) throw new Error('Your response could not be assessed. Your recording is still available; please try again.');
              saveSkillScore('listen-speak', evaluation.score);
              return evaluation.score;
            }}
          />
        )}
        {!isTeacher && !guestMode && tab === 'Practice' && active && active.id !== 'listen-speak' && (
          <div className="page narrow">
            <button className="back-link" onClick={() => go('Skill practice')}>
              ← All skills
            </button>
            <div className="practice-head">
              <div className="practice-icon">
                <active.icon size={22} />
              </div>
              <div>
                <div className="eyebrow dark">
                  {active.area.toUpperCase()} PRACTICE
                </div>
                <h1>{active.title}</h1>
                <p>{active.desc}</p>
              </div>
              <span className="time-chip">
                <Clock3 size={14} />
                {active.time}
              </span>
            </div>
            <div className="practice-card">
              <div className="task-label">YOUR TASK</div>
              <h2>{active.task}</h2>
              {taskSeconds > 0 && <div className="listening-stage-indicator">Time remaining · {Math.floor(taskSeconds / 60)}:{String(taskSeconds % 60).padStart(2, '0')}</div>}
              {taskSeconds === 0 && skillTimeLimit(active.id) > 0 && <p className="hint">The practice timer has ended. You can still submit, but this response is now outside the suggested task time.</p>}
              <div className="prompt-box">{active.id === 'interactive-speaking' ? `Interactive Speaking · Question ${interactiveTurnIndex + 1} of 6` : active.id === 'interactive-writing' && interactiveWritingStage === 1 ? interactiveWritingFollowUpPrompt : active.prompt}</div>
              {(active.id === 'speak-photo' || active.id === 'write-photo') && active.imageUrl && (
                <figure className="speaking-photo-figure">
                  <img src={active.imageUrl} alt={active.imageAlt || 'Photo for the speaking task'} loading="eager" />
                  <figcaption>Photo: Otuo-Akyampong Boakye · Wikimedia Commons · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a></figcaption>
                </figure>
              )}

              {active.id === 'interactive-speaking' ? (
                <div className="interactive-speaking-session">
                  <div className="listening-stage-indicator">Conversation turn {interactiveTurnIndex + 1} of 6</div>
                  <p className="hint">Listen to each question once, then record your spoken answer. You have up to 35 seconds for each response. Question audio uses a synthetic browser voice.</p>
                  {!interactivePromptPlayed[interactiveTurnIndex] ? <button className="audio-play" onClick={() => { speakText(interactivePrompts[interactiveTurnIndex] || interactiveSpeakingPrompt(interactiveTurnIndex, interactiveResponses), 0.9); setInteractivePromptPlayed(current => current.map((played, index) => index === interactiveTurnIndex ? true : played)); }}><Volume2 size={17} /> Play question once</button> : <p className="hint">Question audio played. Record your answer now.</p>}
                  <div className="speaking-session-tools">
                    <div className="speaking-timer-row">
                      <span>{speakingPrepSeconds > 0 ? 'PREPARATION' : recording ? 'RECORDING TIME' : audioUrl ? 'RECORDING COMPLETE' : 'READY TO SPEAK'}</span>
                      <strong>{speakingPrepSeconds > 0 ? '00:' + String(speakingPrepSeconds).padStart(2, '0') : '00:' + String(speakingSeconds).padStart(2, '0')}</strong>
                    </div>
                    <div className="record-tools">
                      <button className={'btn ' + (recording ? 'danger' : 'outline')} onClick={recording ? stopRecording : startRecording} disabled={!interactivePromptPlayed[interactiveTurnIndex] || Boolean(audioUrl && !recording)}>
                        {recording ? <Pause size={16} /> : <Mic size={16} />}{' '}
                        {recording ? 'Stop recording' : audioUrl ? 'Recording ready' : 'Record this answer'}
                      </button>
                      {audioUrl && <><span className="record-ready"><CheckCircle2 size={15} /> Recording ready</span><button className="btn outline" type="button" onClick={() => { URL.revokeObjectURL(audioUrl); setAudioUrl(''); startRecording(); }}>Record again</button></>}
                    </div>
                  </div>
                  <div className="listening-stage-indicator">{interactiveTurnIndex} of 5 earlier responses completed</div>
                </div>
              ) : active.id === 'fill-blanks' ? (
                <div className="cloze-answer-list" aria-label="Complete the unfinished word">
                  <label className="cloze-answer-item">
                    <span>Missing letters</span>
                    <input
                      className="teacher-input"
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      value={answer}
                      onChange={event => setAnswer(event.target.value)}
                      placeholder="Type only the missing letters"
                      aria-label="Missing letters"
                    />
                  </label>
                </div>
              ) : active.id === 'read-complete' ? (
                <div className="cloze-answer-list" aria-label="Missing words">
                  {(active.blankAnswers || []).map((word, index) => (
                    <label className="cloze-answer-item" key={index}>
                      <span>Missing word {index + 1}</span>
                      <input
                        className="teacher-input"
                        type="text"
                        autoComplete="off"
                        spellCheck={false}
                        value={clozeAnswers[index] || ''}
                        onChange={event => setClozeAnswers(current => current.map((value, i) => i === index ? event.target.value : value))}
                        placeholder="Type only the missing letters"
                        aria-label={`Missing word ${index + 1}`}
                      />
                    </label>
                  ))}
                </div>
              ) : active.id === 'interactive-listening' ? (
                <div className="interactive-listening-set">
                  <div className="listening-stage-indicator">
                    {listeningStage < 3 ? `Listen and Complete · ${listeningStage + 1} of 3 · ${Math.floor(listeningSeconds / 60)}:${String(listeningSeconds % 60).padStart(2, '0')} remaining` : listeningStage < 8 ? `Listen and Respond · ${listeningStage - 2} of 5 · ${Math.floor(listeningSeconds / 60)}:${String(listeningSeconds % 60).padStart(2, '0')} remaining` : `Summarise the Conversation · ${Math.floor(listeningSummarySeconds / 60)}:${String(listeningSummarySeconds % 60).padStart(2, '0')} remaining`}
                  </div>
                  <button className="audio-play" onClick={() => speakText(active.audioPrompt || '', 0.9)}><Volume2 size={17} /> Replay scenario audio</button>
                  {listeningStage < 3 ? (
                    <>
                      <p className="hint">Listen to the scenario and type the missing word or short phrase. The scenario audio may be replayed. Audio uses a synthetic browser voice, which can vary by device.</p>
                      <p><strong>{active.listeningCompleteQuestions?.[listeningStage]?.prompt}</strong></p>
                      <input className="teacher-input" value={listeningCompleteAnswers[listeningStage] || ''} onChange={event => setListeningCompleteAnswers(current => current.map((value, index) => index === listeningStage ? event.target.value : value))} placeholder="Type the missing word or phrase" />
                      <button className="primary-button" disabled={!listeningCompleteAnswers[listeningStage]?.trim()} onClick={() => setListeningStage(stage => stage + 1)}>Continue</button>
                    </>
                  ) : listeningStage < 8 ? (
                    <>
                      <p className="hint">Listen to the short conversation turn. Each response clip can be played once. Choose the most natural and relevant reply. Audio uses a synthetic browser voice.</p>
                      {!listeningPlayed[listeningStage - 3] && <button className="audio-play" onClick={() => { const index = listeningStage - 3; speakText(active.listeningQuestions?.[index]?.audioPrompt || '', 0.9); setListeningPlayed(current => current.map((value, i) => i === index ? true : value)); }}><Volume2 size={17} /> Play conversation turn once</button>}
                      {listeningPlayed[listeningStage - 3] && <p className="hint">Audio played. Select your response based on what you heard.</p>}
                      <p><strong>{active.listeningQuestions?.[listeningStage - 3]?.prompt}</strong></p>
                      <div className="option-list">
                        {(active.listeningQuestions?.[listeningStage - 3]?.options || []).map((option, index) => (
                          <button key={option} className={'option ' + (listeningResponses[listeningStage - 3] === index ? 'chosen' : '')} onClick={() => setListeningResponses(current => current.map((value, i) => i === listeningStage - 3 ? index : value))}>
                            <span>{String.fromCharCode(65 + index)}</span>{option}
                          </button>
                        ))}
                      </div>
                      <button className="primary-button" disabled={listeningResponses[listeningStage - 3] < 0} onClick={() => setListeningStage(stage => stage + 1)}>Continue</button>
                    </>
                  ) : (
                    <>
                      <p>Summarise the conversation in your own words. Include the student’s problem, the lecturer’s recommendation and why it is useful.</p>
                      <textarea className="answer-box" value={answer} onChange={event => setAnswer(event.target.value)} placeholder="Write a concise summary of the conversation..." />
                    </>
                  )}
                </div>
              ) : active.id === 'interactive-writing' ? (
                <div className="interactive-writing-set">
                  <div className="listening-stage-indicator">{interactiveWritingStage === 0 ? interactiveWritingPrepSeconds > 0 ? `Read and plan · 00:${String(interactiveWritingPrepSeconds).padStart(2, '0')}` : `First response · ${Math.floor(writingSeconds / 60)}:${String(writingSeconds % 60).padStart(2, '0')}` : `Follow-up response · ${Math.floor(writingFollowUpSeconds / 60)}:${String(writingFollowUpSeconds % 60).padStart(2, '0')}`}</div>
                  <textarea className="answer-box" value={answer} onChange={event => setAnswer(event.target.value)} disabled={interactiveWritingStage === 0 && interactiveWritingPrepSeconds > 0} placeholder={interactiveWritingStage === 0 ? interactiveWritingPrepSeconds > 0 ? 'Read the prompt and plan your response. Writing begins when preparation ends.' : 'Write your first response. Support your position with reasons.' : 'Extend your first response with a specific example and a further explanation.'} />
                  {interactiveWritingStage === 0 ? interactiveWritingPrepSeconds > 0 ? <button className="primary-button" onClick={() => setInteractiveWritingPrepSeconds(0)}>Start writing now</button> : <button className="primary-button" disabled={!answer.trim() || busy} onClick={advanceInteractiveWriting}>{busy ? 'Preparing your follow-up…' : 'Continue to the follow-up'}</button> : <><div className="reading-passage"><strong>Your first response</strong><p>{interactiveWritingFirstAnswer}</p></div><p className="hint">Your first response remains visible. Submit both written responses together for writing feedback.</p></>}
                </div>
              ) : active.id === 'interactive-reading' ? (
                <div className="interactive-reading-set">
                  <div className="listening-stage-indicator">{readingStage + 1} of 6 · {active.readingQuestions?.[readingStage]?.kind || 'Reading question'}</div>
                  {readingStage === 3 ? (
                    <div className="reading-highlight-passage" aria-label="Select a sentence from the passage">
                      {(active.readingQuestions?.[readingStage]?.options || []).map((sentence, index) => (
                        <button key={sentence} className={'highlight-sentence ' + (readingResponses[readingStage] === index ? 'chosen' : '')} onClick={() => setReadingResponses(current => current.map((value, i) => i === readingStage ? index : value))}>{sentence}</button>
                      ))}
                    </div>
                  ) : <div className="reading-passage"><p>{active.readingPassage}</p></div>}
                  <p><strong>{active.readingQuestions?.[readingStage]?.prompt}</strong></p>
                  {readingStage !== 3 && <div className="option-list">
                    {(active.readingQuestions?.[readingStage]?.options || []).map((option, index) => (
                      <button key={option} className={'option ' + (readingResponses[readingStage] === index ? 'chosen' : '')} onClick={() => setReadingResponses(current => current.map((value, i) => i === readingStage ? index : value))}>
                        <span>{String.fromCharCode(65 + index)}</span>{option}
                      </button>
                    ))}
                  </div>}
                  {readingStage < 5 && <button className="primary-button" disabled={readingResponses[readingStage] < 0} onClick={() => setReadingStage(stage => stage + 1)}>Continue</button>}
                </div>
              ) : active.id === 'read-select' ? (
                <div className="read-select-single">
                  {readSelectIndex < (active.options?.length || 0) ? (
                    <>
                      <div className="listening-stage-indicator">Word {readSelectIndex + 1} of {active.options?.length || 0} · {readSelectSeconds}s</div>
                      <div className="read-select-word">{active.options?.[readSelectIndex]}</div>
                      <p className="hint">Is this a real English word? Decide within five seconds.</p>
                      <div className="option-list">
                        <button className="option" onClick={() => { setReadSelectResponses(current => current.map((response, index) => index === readSelectIndex ? true : response)); setReadSelectIndex(index => Math.min(active.options?.length || 0, index + 1)); setReadSelectSeconds(5); }}>Yes, it is a real word</button>
                        <button className="option" onClick={() => { setReadSelectResponses(current => current.map((response, index) => index === readSelectIndex ? false : response)); setReadSelectIndex(index => Math.min(active.options?.length || 0, index + 1)); setReadSelectSeconds(5); }}>No, it is not a real word</button>
                      </div>
                    </>
                  ) : <p className="hint">You have classified all words. Submit to see your practice result.</p>}
                </div>
              ) : active.options ? (
                <div className="option-list">
                  {active.options.map((o, i) => (
                    <button
                      key={o}
                      className={
                        'option ' + (answer === String(i) ? 'chosen' : '')
                      }
                      onClick={() => setAnswer(String(i))}
                    >
                      <span>{String.fromCharCode(65 + i)}</span>
                      {o}
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  {active.area !== 'Speaking' && <textarea
                    className="answer-box"
                    value={answer}
                    onChange={e => setAnswer(e.target.value)}
                    placeholder="Write your response here. Develop your ideas and use specific examples."
                  />}
                  {active.area === 'Listening' &&
                    ['listen-type', 'interactive-listening'].includes(active.id) && (
                      <div className="listening-audio-tools">
                        <button
                          className="audio-play"
                          disabled={active.id === 'listen-type' && listenPlays >= 3}
                          onClick={() => active.id === 'listen-type' ? playListenType() : speakText(active.audioPrompt || '')}
                        >
                          <Volume2 size={17} /> {active.id === 'interactive-listening' ? 'Play conversation audio' : listenPlays === 0 ? 'Play sentence' : 'Play again'}
                        </button>
                        {active.id === 'listen-type' && (
                          <span className="hint" aria-live="polite">{listenPlays} of 3 plays used</span>
                        )}
                      </div>
                    )}
                  {active.area === 'Speaking' && active.id !== 'interactive-speaking' && (
                    <div className="speaking-session-tools">
                      <div className="speaking-timer-row">
                        <span>{speakingPrepSeconds > 0 ? 'PREPARATION' : recording ? 'RECORDING TIME' : audioUrl ? 'RECORDING COMPLETE' : 'READY TO SPEAK'}</span>
                        <strong>{speakingPrepSeconds > 0 ? '00:' + String(speakingPrepSeconds).padStart(2, '0') : String(Math.floor(speakingSeconds / 60)).padStart(2, '0') + ':' + String(speakingSeconds % 60).padStart(2, '0')}</strong>
                      </div>
                      <p className="hint">{`You have 15 seconds to plan, followed by up to ${speakingTimeLimit(active.id)} seconds to speak. Recording starts only when you press the microphone button. You can stop earlier.`}</p>
                      <div className="record-tools">
                      <button
                        className={'btn ' + (recording ? 'danger' : 'outline')}
                        onClick={recording ? stopRecording : startRecording}
                        disabled={(!recording && speakingPrepSeconds > 0) || Boolean(audioUrl && !recording)}
                      >
                        {recording ? <Pause size={16} /> : <Mic size={16} />}{' '}
                        {recording ? 'Stop recording' : 'Record spoken answer'}
                      </button>
                      {audioUrl && (
                        <>
                          <span className="record-ready">
                            <CheckCircle2 size={15} /> Recording ready
                          </span>
                          <audio controls preload="metadata" src={audioUrl} aria-label="Play back your recorded speaking response" style={{ width: '100%', marginTop: 10 }} />
                        </>
                      )}
                      </div>
                    </div>
                  )}
                </>
              )}
              {(active.id === 'read-complete' || active.id === 'fill-blanks') && (
                <p className="hint">
                  {active.sample || 'Identify the grammatical form and meaning of each missing word.'}
                </p>
              )}
              <button
                className="btn primary submit-btn"
                disabled={busy || (active.id === 'interactive-speaking' ? !audioUrl : active.id === 'interactive-writing' ? interactiveWritingStage < 1 || !answer.trim() : active.id === 'read-select' ? readSelectIndex < (active.options?.length || 0) : active.id === 'interactive-reading' ? readingStage < 5 || readingResponses[5] < 0 : active.id === 'fill-blanks' ? !answer.trim() : active.id === 'read-complete' ? clozeAnswers.length === 0 || clozeAnswers.some(value => !value.trim()) : active.id === 'interactive-listening' ? listeningStage < 8 || answer.trim().split(/\\s+/).filter(Boolean).length < 10 : active.area === 'Speaking' ? !audioUrl : !answer.trim() && !checked.length)}
                onClick={
                  active.id === 'interactive-speaking'
                    ? (interactiveTurnIndex < 5 ? nextInteractiveSpeakingTurn : finishInteractiveSpeaking)
                    : audioUrl && active.area === 'Speaking'
                      ? scoreRecording
                      : submitSkill
                }
              >
                {busy ? 'Assessing your responses…' : active.id === 'interactive-speaking' ? (interactiveTurnIndex < 5 ? 'Save response and continue' : 'Finish conversation and assess') : active.id === 'interactive-writing' ? 'Submit both writing responses' : audioUrl && active.area === 'Speaking' ? 'Submit recording for assessment' : 'Submit for score'}{' '}
                <ArrowRight size={16} />
              </button>
            </div>
            {result && (
              <div className="result-card">
                <div className="result-top">
                  <div>
                    <div className="eyebrow dark">YOUR PRACTICE RESULT</div>
                    <h2>Skill score</h2>
                  </div>
                  <div className="score-circle">
                    <strong>{result.score}</strong>
                    <span>/ 100</span>
                  </div>
                </div>
                <div className="result-track">
                  <span style={{ width: result.score + '%' }} />
                </div>
                <p>{result.feedback}</p>
                {result.criteria && <div className="assessment-criteria"><div className="eyebrow dark">ASSESSMENT CRITERIA</div>{Object.entries(result.criteria).map(([name,value])=><div className="subscore" key={name}><span>{name.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase())}</span><div className="mini-track"><span style={{width:(Number(value)/5)*100+'%'}}/></div><strong>{value}/5</strong></div>)}</div>}
                <div className="feedback-grid">
                  <div>
                    <strong>
                      <CheckCircle2 size={15} /> What went well
                    </strong>
                    {(result.strengths || []).map(x => (
                      <p key={x}>{x}</p>
                    ))}
                  </div>
                  <div>
                    <strong>
                      <Target size={15} /> What to improve
                    </strong>
                    {(result.improvements || []).map(x => (
                      <p key={x}>{x}</p>
                    ))}
                  </div>
                </div>
                <button
                  className="btn primary"
                  onClick={() => {
                    setActive(null);
                    setResult(null);
                    go('Skill practice');
                  }}
                >
                  Continue to next skill <ArrowRight size={16} />
                </button>
                <p className="score-disclaimer">
                  Practice rubric estimate only — not an official DET score.
                </p>
              </div>
            )}
          </div>
        )}
        {user && !guestMode && tab === 'Cohort chat' && <CohortChat user={{...user, cohort}} isTeacher={isTeacher} />}
        {!isTeacher && tab === 'Learning library' && (
          <div className="page">
            <div className="page-intro">
              <div className="eyebrow dark">CURATED LEARNING COLLECTION</div>
              <h1>Bring English into every day.</h1>
              <p>
                Use authentic public resources to build vocabulary, understand
                different accents and develop ideas worth sharing.
              </p>
            </div>
            <div className="library-search-row">
              <label className="library-search-label" htmlFor="library-search">FIND A LESSON</label>
              <div className="library-search-control"><Search size={17}/><input id="library-search" type="search" value={libraryQuery} onChange={e=>setLibraryQuery(e.target.value)} placeholder="Search lessons by title, topic or skill…" /></div>
              <span className="library-result-count">{internalLessons.filter((lesson:any)=>[lesson.name,lesson.kind,lesson.detail].join(' ').toLowerCase().includes(libraryQuery.trim().toLowerCase())).length} lessons</span>
            </div>
            <div className="library-feature">
              <div className="library-feature-icon">
                <GraduationCap size={34} />
              </div>
              <div>
                <div className="eyebrow">A SMARTER STUDY ROUTINE</div>
                <h2>Read. Listen. Reflect. Respond.</h2>
                <p>
                  Follow Isomo's learning cycle: read an article, engage with related audio or video, read a second perspective, write a reflection, and discuss your ideas with peers.
                </p>
              </div>
            </div>
            {user && assignedMaterials.length > 0 && <div className="panel teacher-panel"><div className="eyebrow dark">ASSIGNED BY YOUR TEACHER</div><h2>Your learning assignments</h2><div className="resource-grid">{assignedMaterials.map((m: any) => <a key={m.id} className="resource-card" href={m.url} target="_blank" rel="noreferrer" onClick={() => api.post('/api/activity', { activityType: 'resource_opened', details: 'Assigned: ' + m.title }).catch(() => {})}><span className="resource-kind">{m.cohort}</span><strong>{m.title}</strong><p>{m.description}</p><span className="resource-open">Open assigned material <ExternalLink size={14}/></span></a>)}</div></div>}
            <div className="lesson-pathway"><div className="eyebrow dark">ISOMO IN-APP LEARNING LIBRARY</div><h2>Study the lesson without leaving ISOMO.</h2><p>These original learning notes, examples and practice activities are organised around DET task types and transferable academic English skills. Source references are credited in each lesson.</p><div className="lesson-steps"><span>1 · Read the lesson</span><span>2 · Study the example</span><span>3 · Complete the practice</span><span>4 · Apply the skill in Mock Test</span></div></div>
            <div className="resource-grid">
              {internalLessons.filter((lesson:any)=>[lesson.name,lesson.kind,lesson.detail].join(' ').toLowerCase().includes(libraryQuery.trim().toLowerCase())).map(lesson => (
                <Fragment key={lesson.id}>
                  <button type="button" className="resource-card internal-resource-card" onClick={() => { setSelectedLesson(current => current?.id === lesson.id ? null : lesson); api.post('/api/activity', { activityType: 'resource_opened', details: lesson.name }).catch(() => {}); }}>
                    <span className="resource-kind">{lesson.kind}</span>
                    <strong>{lesson.name}</strong>
                    <p>{lesson.detail}</p>
                    <span className="resource-open">Study inside ISOMO <ArrowRight size={14} /></span>
                  </button>
                    {selectedLesson?.id === lesson.id && <section ref={selectedLessonRef} className="panel internal-lesson-view internal-lesson-inline">
              <div className="internal-lesson-heading"><div><div className="eyebrow dark">IN-APP LESSON</div><h2>{selectedLesson.name}</h2></div><button className="btn outline" type="button" onClick={() => setSelectedLesson(null)}>Close lesson</button></div>
              {[...(selectedLesson.images || []), ...(selectedLesson.image ? [selectedLesson.image] : [])].map((image: any, imageIndex: number) => <figure className={`internal-lesson-image ${image.isBrand ? 'isomo-brand-image' : ''}`} key={image.src}><img src={image.src} alt={image.alt} loading="lazy" /><figcaption>{image.caption}<span>{image.credit} · <a href={image.sourceUrl} target="_blank" rel="noreferrer">View original source</a></span></figcaption></figure>)}
              {selectedLesson.sections.map((section: any, index: number) => <article className="internal-lesson-section" key={index}>
                <h3>{section.heading}</h3>
                {section.text && section.text.split('\n\n').map((paragraph: string, pIndex: number) => <p key={pIndex}>{paragraph}</p>)}
                {section.bullets && <ul>{section.bullets.map((item: string, itemIndex: number) => <li key={itemIndex}>{item}</li>)}</ul>}
              </article>)}
              <div className="internal-source-note"><strong>Source acknowledgement</strong><p>{selectedLesson.source}</p></div>
              <div className="lesson-completion-panel">
                {progress._lessons_studied?.[selectedLesson.id] ? <p className="lesson-complete-message"><CheckCircle2 size={16}/> Teaching material studied · assessment unlocked</p> : <p>Before attempting the related assessment, study this material and confirm that you have completed it.</p>}
                <button className="btn primary" type="button" onClick={() => markLessonStudied(selectedLesson.id)}>{progress._lessons_studied?.[selectedLesson.id] ? 'Review and confirm lesson' : 'I have studied this material — unlock assessment'}</button>
                {lessonPendingSkill && lessonForSkill[lessonPendingSkill.id] === selectedLesson.id && <p className="lesson-next-step">Your selected assessment, {lessonPendingSkill.title}, will open after you confirm.</p>}
              </div>
              <button className="btn outline" type="button" onClick={() => { setSelectedLesson(null); setTab('Mock test'); }}>Go to full mock test</button>
                    </section>}
                </Fragment>
              ))}
            </div>

            {selectedVideo && user && !isTeacher && !guestMode && <StudySubmission key={selectedVideo.url} user={user} cohort={cohort} resourceTitle={selectedVideo.name} resourceUrl={selectedVideo.url} onSubmitted={() => setNotice('Your screenshot submission has reached the teacher dashboard.')} />}

            {history.length > 0 && <div className="panel results-main" style={{marginTop:20}}><div className="eyebrow dark">PAST PRACTICE REPORTS</div><h3>Download a report for each practice</h3><div className="subscore-list">{history.map((item: any, index: number) => <div className="subscore" key={item.id || item.date || index}><span>{String(item.stage || 'Mock practice').toUpperCase()} · {new Date(item.date || Date.now()).toLocaleDateString()}</span><strong>{item.overall ?? '—'} / {String(item.scoringMethod || '').includes('percentage') ? 100 : 160}</strong><button className="btn outline" onClick={() => downloadPracticePdf('Mock practice score report', item)}>Print / Save PDF</button></div>)}</div></div>}
            <div className="note-box">
              <strong>Use resources actively</strong>
              <p>
                Do not only watch or read. Pause, summarise the main idea, note
                useful vocabulary and explain the content in your own words. All
                practice prompts in this app are original and are not live or
                leaked DET questions.
              </p>
            </div>
          </div>
        )}
        {!isTeacher && !guestMode && tab === 'Mock test' && (
          <div className="page narrow">
            <div className="page-intro">
              <div className="eyebrow dark">
                TIMED PRACTICE SIMULATION
              </div>
              <h1>Test your readiness.</h1>
              <p>
                A timed 45-minute session with 20 questions sampled from an original practice bank across reading, listening, writing and speaking. The practice library covers all 13 current DET task families. Interactive Reading and Interactive Listening are shorter single-prompt practice approximations here, not the full official multi-part sets. This is a compact adaptive-style simulation, not a reproduction of the official DET sequence or item counts. Marks are withheld while you work; your complete practice report appears only after you finish or submit the session.
              </p>
            </div>
            {!mock && !mockDone ? (
              <div className="mock-intro">
                <div className="mock-clock">
                  <Clock3 size={30} />
                  <strong>45:00</strong>
                  <span>MINUTES</span>
                </div>
                <h2>
                  One focused session. A clearer picture of your readiness.
                </h2>
                <div className="mock-facts">
                  <span>
                    <CheckCircle2 /> Mixed task types
                  </span>
                  <span>
                    <CheckCircle2 /> Difficulty adjusts
                  </span>
                  <span>
                    <CheckCircle2 /> Performance report
                  </span>
                </div>
                <p>
                  This is an original practice simulation inspired by the
                  current DET task families. It is not an official test, does
                  not reproduce the certified adaptive engine, and cannot
                  guarantee a particular score.
                </p>
                <div className="camera-prep-note">
                  <strong>Camera and testing environment check</strong>
                  <p>Before starting, choose a quiet, well-lit room, stay alone, remove notes, headphones and extra devices, and keep your face visible. Your browser camera will show a live local preview during the test. ISOMO does not record or upload this camera feed. The official DET also requires a secondary phone camera, room scan and ear scan; this practice page cannot perform those official checks.</p>
                  <a href="https://testcenter.zendesk.com/hc/en-us/articles/360052828331-Test-Policies-Rules-and-Requirements" target="_blank" rel="noreferrer">Read the official DET rules <ExternalLink size={13}/></a>
                </div>
                <div className="mastery-gate">{skills.every(s => (progress[s.id] || 0) >= 80) ? 'All skill modules have reached the 80% mastery benchmark. You are ready for a full mock.' : 'Recommended mastery pathway: aim for at least 80% in every skill module before relying on a full mock. You can still take a diagnostic mock at any time.'}</div>
                <button className="btn primary full" onClick={beginMock}>
                  Begin 20-question practice <ArrowRight size={17} />
                </button>
              </div>
            ) : mock && currentMock ? (
              <div className="mock-live">
                <div className="camera-monitor">
                  <div className="camera-preview-frame">
                    <video ref={cameraPreviewRef} autoPlay muted playsInline aria-label="Live local camera preview" />
                  </div>
                  <div className="camera-preview-copy"><strong><span className="camera-live-dot" /> Camera active</strong><span>Local preview only · not recorded or uploaded</span><small>Keep your face clearly visible and stay in a quiet room.</small></div>
                </div>
                <div className="mock-live-top">
                  <span className="live-label">
                    <span className="live-dot" /> ADAPTIVE PRACTICE
                  </span>
                  <div className="timer">
                    <Clock3 size={17} />
                    {Math.floor(mockSeconds / 60)
                      .toString()
                      .padStart(2, '0')}
                    :{(mockSeconds % 60).toString().padStart(2, '0')}
                  </div>
                </div>
                <div className="mock-progress">                  <span
                    style={{
                      width: ((mockIndex + 1) / sessionItems.length) * 100 + '%',
                    }}
                  />
                </div>
                <div className="mock-meta">
                  <span>{currentMock.type}</span>
                  <span>{currentMock.area}</span>
                  <span>Difficulty {difficulty}/5</span>
                </div>
                <h2>{currentMock.type === 'Interactive Speaking' ? 'Listen to the question, then record your answer.' : currentMock.type === 'Interactive Writing' && mockWritingStage === 1 ? (mockWritingFollowUpPrompt || currentMock.followUpPrompt || 'Develop your first response further with a specific example.') : currentMock.q}</h2>
                {currentMock.imageUrl && <figure className="speaking-photo-figure"><img src={currentMock.imageUrl} alt={currentMock.imageAlt || 'Photograph for this DET-style task'} loading="eager" /><figcaption>Photo: Otuo-Akyampong Boakye · Wikimedia Commons · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a></figcaption></figure>}
                {currentMock.source && (
                  <div className="question-source-note">
                    <span>{currentMock.source}</span>
                  </div>
                )}
                {currentMock.audio && (currentMock.type === 'Interactive Speaking' ? !mockPromptPlayed && (
                  <button className="audio-play" onClick={() => { speakText(currentMock.audio); setMockPromptPlayed(true); }}>
                    <Volume2 size={17} /> Play question once
                  </button>
                ) : (
                  <button className="audio-play" onClick={() => speakText(currentMock.audio)}>
                    <Volume2 size={17} /> Play audio
                  </button>
                ))}
                {currentMock.audio && <p className="hint">Audio is generated by your browser’s English voice; accent and pronunciation may vary by device.</p>}
                {currentMock.area === 'Speaking' ? (
                  <div className="speaking-session-tools">
                    <p className="hint">Record your answer. Typed text is not accepted as a speaking response.</p>
                    <div className="record-tools">
                      <button className={'btn ' + (recording ? 'danger' : 'outline')} onClick={recording ? stopRecording : startRecording} disabled={(currentMock.type === 'Interactive Speaking' && !mockPromptPlayed) || Boolean(audioUrl && !recording)}>
                        {recording ? <Pause size={16} /> : <Mic size={16} />}{' '}{recording ? 'Stop recording' : audioUrl ? 'Recording ready' : 'Record spoken answer'}
                      </button>
                      {audioUrl && <><span className="record-ready"><CheckCircle2 size={15} /> Recording ready</span><audio controls preload="metadata" src={audioUrl} aria-label="Play back your mock speaking response" style={{width:'100%',marginTop:10}} /><button className="btn outline" type="button" onClick={() => { URL.revokeObjectURL(audioUrl); setAudioUrl(''); startRecording(); }}>Record again</button></>}
                    </div>
                  </div>
                ) : currentMock.opts ? (
                  <div className="option-list">
                    {currentMock.opts.map((o, i) => (
                      <button
                        key={o}
                        className={
                          'option ' +
                          (currentMock.type === 'Read and Select'
                            ? mockSelected.includes(i)
                              ? 'chosen'
                              : ''
                            : mockAnswer === String(i)
                              ? 'chosen'
                              : '')
                        }
                        onClick={() =>
                          currentMock.type === 'Read and Select'
                            ? setMockSelected(a =>
                                a.includes(i)
                                  ? a.filter(x => x !== i)
                                  : [...a, i]
                              )
                            : setMockAnswer(String(i))
                        }
                      >
                        <span>{String.fromCharCode(65 + i)}</span>
                        {o}
                      </button>
                    ))}
                  </div>
                ) : (
                  <textarea
                    className="answer-box mock-answer"
                    value={mockAnswer}
                    onChange={e => setMockAnswer(e.target.value)}
                    placeholder={currentMock.type === 'Listen and Type' ? 'Type exactly what you hear…' : currentMock.type === 'Interactive Writing' && mockWritingStage === 1 ? 'Develop your first response with a specific example…' : 'Develop your written response here…'}
                  />
                )}
                <div className="mock-footer">
                  <span>
                    Question {mockIndex + 1} of {sessionItems.length}
                  </span>
                  <button
                    className="btn primary"
                    onClick={submitMock}
                    disabled={
                      busy || (currentMock.area === 'Speaking' ? !audioUrl : !mockAnswer.trim() && !mockSelected.length)
                    }
                  >
                    {busy ? 'Assessing…' : 'Submit answer'}{' '}
                    <ArrowRight size={16} />
                  </button>
                </div>
                <button className="end-early" onClick={() => finishMock()}>
                  End practice and view current results
                </button>
              </div>
            ) : null}
          </div>
        )}

        {!isTeacher && !guestMode && tab === 'Results' && (
          <div className="page">
            <div className="page-intro">
              <div className="eyebrow dark">YOUR PERFORMANCE</div>
              <h1>Progress you can build on.</h1>
              <p>
                Review skill practice and mock results. Use your lowest area to
                guide your next study session.
              </p>
            </div>
            <div className="results-layout">
              <div className="panel results-main">
                <div className="panel-head">
                  <div>
                    <div className="eyebrow dark">LATEST ISOMO PRACTICE INDEX</div>
                    <h3>
                      {history.length
                        ? 'Mock test result'
                        : 'Your score report'}
                    </h3>
                  </div>
                  <span className="estimate-pill">NOT A DET SCORE</span>
                </div>
                {history.length ? (
                  <>
                    <div className="overall-score">
                      <strong>{history[0].overall}</strong>
                      <span>/ {String(history[0].scoringMethod || '').includes('percentage') ? 100 : 160}</span>
                      <p>
                        ISOMO practice average · not DET-calibrated ·{' '}
                        {new Date(history[0].date).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="subscore-list">
                      {['reading', 'listening', 'writing', 'speaking'].map(
                        k => (
                          <div className="subscore" key={k}>
                            <span>{k[0].toUpperCase() + k.slice(1)}</span>
                            <div className="mini-track">
                              <span
                                style={{
                                  width: (history[0][k] / (String(history[0].scoringMethod || '').includes('percentage') ? 100 : 160)) * 100 + '%',
                                }}
                              />
                            </div>
                            <strong>{history[0][k]}</strong>
                          </div>
                        )
                      )}
                    </div>
                    <p className="score-disclaimer">This is an ISOMO practice index for tracking progress in this app. New reports use a transparent 0–100 percentage average; older reports retain their original legacy index. Neither is a Duolingo English Test score prediction or calibrated to DET scoring. Use the official Duolingo Practice Test for an authentic estimated range.</p>
                    {history[0].integrated && <div className="integrated-score-panel"><div className="eyebrow dark">INTEGRATED PRACTICE AVERAGES</div><div className="subscore-list">{Object.entries(history[0].integrated).filter(([,v])=>v!=null).map(([k,v])=><div className="subscore" key={k}><span>{k[0].toUpperCase()+k.slice(1)}</span><div className="mini-track"><span style={{width:(Number(v)/(String(history[0].scoringMethod || '').includes('percentage') ? 100 : 160))*100+'%'}}/></div><strong>{String(v)}</strong></div>)}</div></div>}
                  </>
                ) : (
                  <div className="empty-state">
                    <BarChart3 size={34} />
                    <h3>No mock results yet</h3>
                    <p>
                      Take the 20-question practice simulation to receive
                      your first report.
                    </p>
                    <button className="btn primary" onClick={beginMock}>
                      Start mock test
                    </button>
                  </div>
                )}
              </div>
              <div className="panel results-main">
                <div className="eyebrow dark">SKILL MASTERY</div>
                <h3>Practice scores</h3>
                <div className="subscore-list">
                  {skills.map(s => (
                    <div className="subscore" key={s.id}>
                      <span>{s.title}</span>
                      <div className="mini-track">
                        <span style={{ width: (progress[s.id] || 0) + '%' }} />
                      </div>
                      <strong>{progress[s.id] || 0}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="note-box">
              <strong>Understanding your results</strong>
              <p>
                The official DET uses computer-adaptive item selection and specialised scoring methods. ISOMO uses an adaptive-style practice flow that adjusts the next question's difficulty, plus a transparent 0–100 percentage average for scored practice responses. Its integrated figures are simple averages of the relevant skill practice scores; ISOMO does not use calibrated item-response parameters or Duolingo's scoring engine. These results are learning indicators only, not a DET score, prediction or equivalent. For an authentic estimated range, take the official free Duolingo Practice Test.
              </p>
            </div>
          </div>
        )}
        {exitPromptOpen && <div className="app-exit-overlay" role="presentation" onClick={() => setExitPromptOpen(false)}>
          <section className="app-exit-dialog" role="dialog" aria-modal="true" aria-labelledby="app-exit-title" onClick={event => event.stopPropagation()}>
            <div className="app-exit-icon"><Home size={25} /></div>
            <h2 id="app-exit-title">Would you like to leave ISOMO Prep Center?</h2>
            <p>Thank you for showing up today, {user?.name?.split(' ')[0] || 'scholar'} — your visit has made an impact. Every return builds your confidence and keeps your goals within reach. Come back tomorrow to keep your learning streak alive. You can stay here or return to the home page.</p>
            <button className="btn primary full" type="button" onClick={() => setExitPromptOpen(false)}>Stay in the app</button>
            <button className="btn outline full" type="button" onClick={returnHomeFromExitPrompt}><Home size={16} /> Go to home page</button>
            <button className="app-exit-leave" type="button" onClick={confirmAppExit}>Yes, leave the app</button>
          </section>
        </div>}
        {settingsOpen && <AppSettings themePreference={themePreference} setThemePreference={setThemePreference} onClose={() => setSettingsOpen(false)} />}
        <FloatingFocusMusic/><footer className="footer">
          <span>ISOMO ACADEMY · PREP CENTER</span>
          <span>Learn with purpose. Lead with confidence.</span>
          <a
            href="https://www.isomo-rw.com/isomo-academy/"
            target="_blank"
            rel="noreferrer"
          >
            About Isomo <ExternalLink size={12} />
          </a>
        </footer>
      </main>
    </div>
  );
}
function SkillCard({
  s,
  progress,
  onClick,
}: {
  s: Skill;
  progress: number;
  onClick: () => void;
}) {
  return (
    <button className="skill-card" onClick={onClick}>
      <div className={'skill-icon ' + s.area.toLowerCase()}>
        <s.icon size={20} />
      </div>
      <div className="skill-card-top">
        <span>{s.area}</span>
        <span>{s.time}</span>
      </div>
      <strong>{s.title}</strong>
      <p>{s.desc}</p>
      <div className="skill-card-bottom">
        <div className="mini-track">
          <span style={{ width: progress + '%' }} />
        </div>
        <small>{progress ? progress + '% best score' : 'Not attempted'}</small>
        <ArrowRight size={16} />
      </div>
    </button>
  );
}
export default App;
