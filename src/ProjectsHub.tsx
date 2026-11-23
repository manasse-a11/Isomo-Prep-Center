import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './lib';
import {
  ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, Circle, ClipboardList,
  FolderKanban, Plus, Users, X, MessageSquare, UserPlus, BookOpen, Search,
  FlaskConical, Target, Sparkles, Clock3, TrendingUp, LayoutGrid, Filter, Brain, Globe2, ChartNoAxesCombined, Wrench, Laptop, Sprout, Lightbulb, Palette, Heart, Wheat
} from 'lucide-react';
import './ProjectsHub.css';

type Project = {
  id:string; title:string; description:string; category:string; subcategory:string;
  project_type:'individual'|'group'; owner_id:string; status:string; members:any[];
  task_count:number; done_count:number; viewer_role:string; updated_at?:string;
};
type Task = {
  id:string; title:string; description:string; status:'todo'|'doing'|'done';
  priority:string; assignee_id:string|null; due_date:string|null; created_by?:string;
};
const categoryIcons:Record<string,ReactNode>={Science:<FlaskConical size={17}/>,Psychology:<Brain size={17}/>,Community:<Globe2 size={17}/>,Economics:<ChartNoAxesCombined size={17}/>,DIY:<Wrench size={17}/>,Technology:<Laptop size={17}/>,Environment:<Sprout size={17}/>,Business:<Lightbulb size={17}/>, 'Arts & Design':<Palette size={17}/>,Health:<Heart size={17}/>,Agriculture:<Wheat size={17}/>,Humanities:<BookOpen size={17}/>};
const statusLabels:Record<string,string>={planning:'Planning',active:'In progress',review:'Ready for review',completed:'Completed'};
const taskLabels:Record<string,string>={todo:'To do',doing:'In progress',done:'Done'};
const templates = [
  {id:'research',icon:'🔬',title:'Research investigation',category:'Science',subcategory:'Biology',projectTitle:'Investigate a question',description:'Research question:\nWhat do I want to find out?\n\nWhy it matters:\nWhat do I already know, and what do I need to learn?\n\nMethod and evidence:\nHow will I collect reliable evidence?\n\nExpected outcome:\nWhat will I explain or demonstrate?\n\nSuccess criteria:\nWhat evidence will show that I achieved my goal?'},
  {id:'community',icon:'🌍',title:'Community impact',category:'Community',subcategory:'Social impact',projectTitle:'Improve something in my community',description:'Community need:\nWho experiences the problem, and what do they need?\n\nResearch:\nWhat evidence confirms the need?\n\nProposed solution:\nWhat small, practical change can I test?\n\nImpact measure:\nHow will I know whether the solution helped?'},
  {id:'prototype',icon:'🧩',title:'Build a prototype',category:'Technology',subcategory:'App development',projectTitle:'Design and test a prototype',description:'Problem to solve:\nWhat is difficult or inefficient today?\n\nUser or audience:\nWho will use this?\n\nPrototype:\nWhat is the smallest useful version I can build?\n\nTest plan:\nHow will I collect feedback and improve it?\n\nDefinition of done:\nWhat must work before I call this complete?'},
  {id:'creative',icon:'🎨',title:'Creative portfolio',category:'Arts & Design',subcategory:'Visual arts',projectTitle:'Create a portfolio piece',description:'Creative brief:\nWhat do I want to communicate or create?\n\nAudience and inspiration:\nWho is it for, and what influences the idea?\n\nProduction steps:\nWhat will I make first, test and refine?\n\nFinal presentation:\nHow will I share the finished work and reflect on it?'}
];
export default function ProjectsHub({user}:{user:any}){
 const [projects,setProjects]=useState<Project[]>([]);
 const [categories,setCategories]=useState<string[]>([]);
 const [subcategories,setSubcategories]=useState<Record<string,string[]>>({});
 const [selected,setSelected]=useState<any>(null);
 const [tasks,setTasks]=useState<Task[]>([]);
 const [members,setMembers]=useState<any[]>([]);
 const [updates,setUpdates]=useState<any[]>([]);
 const [filter,setFilter]=useState('All');
 const [statusFilter,setStatusFilter]=useState('All');
 const [search,setSearch]=useState('');
 const [sort,setSort]=useState('recent');
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const [creating,setCreating]=useState(false);
 const [showTemplates,setShowTemplates]=useState(true);
 const [title,setTitle]=useState('');
 const [description,setDescription]=useState('');
 const [category,setCategory]=useState('Science');
 const [subcategory,setSubcategory]=useState('Biology');
 const [projectType,setProjectType]=useState<'individual'|'group'>('individual');
 const [inviteEmail,setInviteEmail]=useState('');
 const [taskTitle,setTaskTitle]=useState('');
 const [taskDescription,setTaskDescription]=useState('');
 const [taskPriority,setTaskPriority]=useState('medium');
 const [taskDue,setTaskDue]=useState('');
 const [taskAssignee,setTaskAssignee]=useState('');
 const [taskFilter,setTaskFilter]=useState('All');
 const [updateText,setUpdateText]=useState('');

 const load=async()=>{
  setLoading(true);
  try{
   const r=await api.get('/api/projects');
   setProjects(r.data.projects||[]);
   setCategories(r.data.categories||[]);
   setSubcategories(r.data.subcategories||{});
  }catch(e:any){setNotice(e.message||'Projects could not be loaded.');}
  finally{setLoading(false);}
 };
 useEffect(()=>{load();},[]);
 const openProject=async(p:Project)=>{
  setBusy(true);
  try{
   const r=await api.get('/api/projects/'+p.id);
   setSelected(r.data.project);
   setTasks(r.data.tasks||[]);
   setMembers(r.data.members||[]);
   setUpdates(r.data.updates||[]);
   setTaskFilter('All');
  }catch(e:any){setNotice(e.message||'This project could not be opened.');}
  finally{setBusy(false);}
 };
 const filtered=useMemo(()=>{
  const rows=projects.filter(p=>(filter==='All'||p.category===filter)
   &&(statusFilter==='All'||p.status===statusFilter)
   &&((p.title+' '+p.description+' '+p.subcategory).toLowerCase().includes(search.toLowerCase())));
  return rows.sort((a,b)=>sort==='name'?a.title.localeCompare(b.title):sort==='progress'?(b.done_count/(b.task_count||1))-(a.done_count/(a.task_count||1)):new Date(b.updated_at||0).getTime()-new Date(a.updated_at||0).getTime());
 },[projects,filter,statusFilter,search,sort]);
 const totals=useMemo(()=>({
  active:projects.filter(p=>p.status==='active').length,
  completed:projects.filter(p=>p.status==='completed').length,
  tasks:projects.reduce((n,p)=>n+(p.task_count||0),0),
  done:projects.reduce((n,p)=>n+(p.done_count||0),0)
 }),[projects]);
 const createProject=async()=>{
  if(title.trim().length<3)return;
  setBusy(true);
  try{
   const r=await api.post('/api/projects',{title,description,category,subcategory,project_type:projectType});
   setCreating(false);setShowTemplates(false);setTitle('');setDescription('');
   setNotice('Your project workspace is ready. Add the first milestone to get moving.');
   await load();
   await openProject(r.data.project);
  }catch(e:any){setNotice(e.message||'Project could not be created.');}
  finally{setBusy(false);}
 };
 const chooseTemplate=(t:any)=>{
  setTitle(t.projectTitle);setDescription(t.description);setCategory(t.category);setSubcategory(t.subcategory);
  setProjectType('individual');setCreating(true);setShowTemplates(false);
 };
 const refreshProject=async()=>{
  if(!selected)return;
  const r=await api.get('/api/projects/'+selected.id);
  setSelected(r.data.project);setTasks(r.data.tasks||[]);setMembers(r.data.members||[]);setUpdates(r.data.updates||[]);
 };
 const invite=async()=>{
  if(!inviteEmail.trim()||!selected)return;
  setBusy(true);
  try{await api.post('/api/projects/'+selected.id+'/members',{email:inviteEmail});setInviteEmail('');await refreshProject();setNotice('Student added to this private group.');}
  catch(e:any){setNotice(e.message||'Could not add this student.');}
  finally{setBusy(false);}
 };
 const addTask=async()=>{
  if(!taskTitle.trim()||!selected)return;
  setBusy(true);
  try{
   await api.post('/api/projects/'+selected.id+'/tasks',{title:taskTitle,description:taskDescription,priority:taskPriority,due_date:taskDue||null,assignee_id:taskAssignee||null});
   setTaskTitle('');setTaskDescription('');setTaskDue('');setTaskAssignee('');
   await refreshProject();setNotice('Milestone added to your project plan.');
  }catch(e:any){setNotice(e.message||'Task could not be added.');}
  finally{setBusy(false);}
 };
 const updateTask=async(t:Task,status:Task['status'])=>{
  const previous=tasks;
  setTasks(v=>v.map(x=>x.id===t.id?{...x,status}:x));
  try{await api.post('/api/projects/tasks/'+t.id,{status});}
  catch(e:any){setTasks(previous);setNotice(e.message||'Task status could not be changed.');}
 };
 const postUpdate=async()=>{
  if(!updateText.trim()||!selected)return;
  setBusy(true);
  try{await api.post('/api/projects/'+selected.id+'/updates',{body:updateText});setUpdateText('');await refreshProject();}
  catch(e:any){setNotice(e.message||'Update could not be posted.');}
  finally{setBusy(false);}
 };
 const changeStatus=async(status:string)=>{
  const previous=selected.status;setSelected((p:any)=>({...p,status}));
  try{await api.post('/api/projects/'+selected.id+'/status',{status});setProjects(v=>v.map(p=>p.id===selected.id?{...p,status}:p));}
  catch(e:any){setSelected((p:any)=>({...p,status:previous}));setNotice(e.message||'Status could not be changed.');}
 };
 const progress=(p:any)=>p.task_count?Math.round((p.done_count/p.task_count)*100):0;
 const isOverdue=(t:Task)=>!!t.due_date&&t.status!=='done'&&new Date(t.due_date+'T23:59:59')<new Date();
 const displayMember=(id:string|null)=>members.find(m=>m.user_id===id)?.role==='owner'?'Project owner':members.find(m=>m.user_id===id)?.role==='teacher'?'Teacher':'Team member';
 const visibleTasks=tasks.filter(t=>taskFilter==='All'||t.status===taskFilter);
 
 return <div className="page projects-page">
  <div className="projects-hero">
   <div><span className="projects-kicker">ISOMO PROJECT LAB · LEARN BY MAKING</span><h1>Turn good questions into real work.</h1><p>Research, build, test and improve ideas. Every project gives you a clear plan, shared responsibilities, milestones and a record of what you learn.</p></div>
   <div className="projects-hero-mark"><FolderKanban size={34}/><span>PLAN · BUILD · SHARE</span></div>
  </div>
  {notice&&<div className="projects-notice" role="status">{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss"><X size={14}/></button></div>}

  {selected? <div className="project-detail">
   <button className="project-back" onClick={()=>{setSelected(null);load();}}><ArrowLeft size={16}/> All projects</button>
   <div className="project-detail-head">
    <div><span className="projects-kicker">{categoryIcons[selected.category]||<FolderKanban size={17}/>} {selected.category} / {selected.subcategory} · {selected.project_type==='group'?'PRIVATE GROUP WORKSPACE':'INDIVIDUAL PROJECT'}</span><h2>{selected.title}</h2><p>{selected.description||'A space to explore the question, plan the work and document what you discover.'}</p></div>
    <label className="project-status-control"><span>PROJECT STAGE</span><select aria-label="Project status" value={selected.status} disabled={!['owner','teacher'].includes(selected.viewer_role)||busy} onChange={e=>changeStatus(e.target.value)}>{Object.entries(statusLabels).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
   </div>
   <div className="project-progress-strip">
    <div><span className="projects-kicker">DELIVERY PROGRESS</span><strong>{progress({task_count:tasks.length,done_count:tasks.filter(t=>t.status==='done').length})}%</strong><small>{tasks.filter(t=>t.status==='done').length} of {tasks.length} milestones completed</small></div>
    <div className="project-progress-track"><span style={{width:progress({task_count:tasks.length,done_count:tasks.filter(t=>t.status==='done').length})+'%'}}/></div>
    <div className="project-progress-stats"><span><b>{tasks.filter(t=>t.status==='todo').length}</b> To do</span><span><b>{tasks.filter(t=>t.status==='doing').length}</b> In progress</span><span><b>{tasks.filter(t=>t.status==='done').length}</b> Done</span></div>
   </div>
   <div className="project-workspace-grid">
    <section className="project-panel project-tasks">
     <div className="project-panel-title"><div><span className="projects-kicker">ACTION PLAN</span><h3>Milestones and tasks</h3></div><span className="project-count">{tasks.length} total</span></div>
     <div className="project-add-task">
      <div className="project-task-form-heading"><Target size={17}/><strong>Add a clear next step</strong></div>
      <input value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} placeholder="What is the next action or milestone?" maxLength={180}/>
      <textarea value={taskDescription} onChange={e=>setTaskDescription(e.target.value)} placeholder="Describe the expected result or evidence (optional)" rows={2}/>
      <div className="project-task-controls">
       <select value={taskPriority} onChange={e=>setTaskPriority(e.target.value)} aria-label="Priority"><option value="low">Low priority</option><option value="medium">Medium priority</option><option value="high">High priority</option></select>
       <input type="date" value={taskDue} onChange={e=>setTaskDue(e.target.value)} aria-label="Due date"/>
       <select value={taskAssignee} onChange={e=>setTaskAssignee(e.target.value)} aria-label="Assign to"><option value="">Unassigned</option>{members.map((m:any)=><option key={m.user_id} value={m.user_id}>{m.role==='owner'?'Project owner':m.role==='teacher'?'Teacher':'Team member'}</option>)}</select>
       <button disabled={busy||!taskTitle.trim()} onClick={addTask}><Plus size={15}/> Add milestone</button>
      </div>
     </div>
     <div className="project-task-filter">{['All','todo','doing','done'].map(s=><button key={s} className={taskFilter===s?'active':''} onClick={()=>setTaskFilter(s)}>{s==='All'?'All tasks':taskLabels[s]}</button>)}</div>
     <div className="project-task-list">{visibleTasks.length?visibleTasks.map(t=><article className={'project-task '+t.status+(isOverdue(t)?' overdue':'')} key={t.id}>
      <button className="project-task-check" onClick={()=>updateTask(t,t.status==='done'?'todo':t.status==='todo'?'doing':'done')} title="Move task to next stage">{t.status==='done'?<CheckCircle2/>:t.status==='doing'?<Circle className="doing-icon"/>:<Circle/>}</button>
      <div className="project-task-main"><strong>{t.title}</strong>{t.description&&<p>{t.description}</p>}<small><span className={'priority-'+t.priority}>{t.priority.toUpperCase()}</span> PRIORITY {t.due_date?' · DUE '+new Date(t.due_date+'T00:00:00').toLocaleDateString():''}{isOverdue(t)?' · OVERDUE':''}{t.assignee_id?' · '+displayMember(t.assignee_id):''}</small></div>
      <select value={t.status} onChange={e=>updateTask(t,e.target.value as Task['status'])} aria-label={'Status for '+t.title}><option value="todo">To do</option><option value="doing">Doing</option><option value="done">Done</option></select>
     </article>):<div className="project-empty-small"><ClipboardList size={24}/><p>{tasks.length?'No tasks in this view.':'No milestones yet. Break your project into small, achievable steps.'}</p></div>}</div>
    </section>
    <aside className="project-side-column">
     <section className="project-panel">
      <div className="project-panel-title"><div><span className="projects-kicker">PROJECT TEAM</span><h3>People involved</h3></div><span className="project-count"><Users size={14}/> {members.length}</span></div>
      <div className="project-member-list">{members.map((m:any)=><div className="project-member" key={m.user_id}><span className="project-avatar">{m.role==='teacher'?'T':m.role==='owner'?'★':'S'}</span><div><strong>{m.role==='teacher'?'Teacher':m.role==='owner'?'Project owner':'Student member'}</strong><small>{m.role==='teacher'?'Guidance and review':m.role==='owner'?'Workspace creator':'Collaborator'}</small></div></div>)}</div>
      {selected.project_type==='group'&&selected.viewer_role==='owner'&&<div className="project-invite"><label>Add a student by approved ISOMO email</label><div><input type="email" value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} placeholder="student@example.com"/><button onClick={invite} disabled={busy||!inviteEmail.trim()}><UserPlus size={15}/></button></div><small>Only the invited student and enrolled teachers can see this group.</small></div>}
     </section>
     <section className="project-panel">
      <div className="project-panel-title"><div><span className="projects-kicker">WORKSHOP JOURNAL</span><h3>Evidence, updates and reflection</h3></div><MessageSquare size={18}/></div>
      <div className="project-update-compose"><textarea value={updateText} onChange={e=>setUpdateText(e.target.value)} rows={3} placeholder="Record an observation, share a result, explain a challenge or reflect on what changed…"/><button onClick={postUpdate} disabled={busy||!updateText.trim()}>Post journal entry <ArrowRight size={14}/></button></div>
      <div className="project-update-list">{updates.map((u:any)=><article key={u.id}><p>{u.body}</p><small>{u.user_id===user.userId?'You':members.find((m:any)=>m.user_id===u.user_id)?.role==='teacher'?'Teacher':'Team member'} · {new Date(u.created_at).toLocaleString()}</small></article>)}{!updates.length&&<p className="project-muted">Use the journal to keep evidence of decisions, experiments, feedback and learning.</p>}</div>
     </section>
     <section className="project-method-card"><Sparkles size={17}/><div><strong>Keep momentum</strong><p>Work in small steps. Test assumptions early, record what you learn and improve the next version rather than waiting for a perfect first attempt.</p></div></section>
    </aside>
   </div>
  </div>:<>
   <div className="projects-summary">
    <div><span className="projects-summary-icon"><FolderKanban size={17}/></span><small>YOUR PROJECTS</small><strong>{projects.length}</strong></div>
    <div><span className="projects-summary-icon"><TrendingUp size={17}/></span><small>IN PROGRESS</small><strong>{totals.active}</strong></div>
    <div><span className="projects-summary-icon"><CheckCircle2 size={17}/></span><small>COMPLETED</small><strong>{totals.completed}</strong></div>
    <div><span className="projects-summary-icon"><ClipboardList size={17}/></span><small>MILESTONES DONE</small><strong>{totals.done}/{totals.tasks}</strong></div>
   </div>
   <div className="projects-toolbar"><div><span className="projects-kicker">YOUR WORKSPACES</span><h2>Projects and workshops</h2></div><div className="projects-toolbar-actions"><button className="project-template-toggle" onClick={()=>{setShowTemplates(v=>!v);setCreating(false);}}><Sparkles size={14}/> {showTemplates?'Hide templates':'Project templates'}</button><button className="project-create-button" onClick={()=>{setCreating(v=>!v);setShowTemplates(false);}}><Plus size={17}/> Start a project</button></div></div>
   {showTemplates&&<section className="project-template-section"><div className="project-template-heading"><div><span className="projects-kicker">START WITH A STRONG PLAN</span><h3>Choose a project pathway</h3><p>Use a practical structure as your starting point. You can change every detail before creating the workspace.</p></div><button onClick={()=>setShowTemplates(false)} aria-label="Hide templates"><X size={16}/></button></div><div className="project-template-grid">{templates.map(t=><button key={t.id} className="project-template-card" onClick={()=>chooseTemplate(t)}><span>{t.icon}</span><strong>{t.title}</strong><small>Use this structure <ArrowRight size={13}/></small></button>)}</div></section>}
   <div className="projects-filter-row">
    <div className="projects-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search projects, questions or subject areas…"/></div>
    <div className="projects-filter-controls"><div className="projects-filter-chips"><button className={filter==='All'?'active':''} onClick={()=>setFilter('All')}>All subjects</button>{categories.map(c=><button key={c} className={filter===c?'active':''} onClick={()=>setFilter(c)}>{categoryIcons[c]} {c}</button>)}</div>
     <label><Filter size={13}/><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="All">All stages</option>{Object.entries(statusLabels).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
     <label><LayoutGrid size={13}/><select value={sort} onChange={e=>setSort(e.target.value)}><option value="recent">Recently updated</option><option value="progress">Most progress</option><option value="name">Name A–Z</option></select></label>
    </div>
   </div>
   {creating&&<section className="project-create-panel">
    <div className="project-panel-title"><div><span className="projects-kicker">NEW WORKSPACE</span><h3>Give your idea a clear direction</h3></div><button className="project-close" onClick={()=>setCreating(false)}><X size={18}/></button></div>
    <div className="project-form-grid">
     <label>Project title<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Build a low-cost water filter" maxLength={140}/></label>
     <label>Category<select value={category} onChange={e=>{setCategory(e.target.value);setSubcategory((subcategories[e.target.value]||[])[0]||'');}}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
     <label>Subject / section<select value={subcategory} onChange={e=>setSubcategory(e.target.value)}>{(subcategories[category]||[]).map(s=><option key={s}>{s}</option>)}</select></label>
     <label>Project format<select value={projectType} onChange={e=>setProjectType(e.target.value as any)}><option value="individual">Individual project</option><option value="group">Group project (private team)</option></select></label>
     <label className="project-description-field">Project brief<textarea rows={7} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Define the problem or question. Explain why it matters, the outcome you want, how you will investigate or build it, and what evidence will show success."/></label>
    </div>
    <div className="project-create-footer"><span>{projectType==='group'?'Private team: only invited students and enrolled teachers can access it.':'Private workspace: only you and enrolled teachers can access it.'}</span><button disabled={busy||title.trim().length<3||!subcategory} onClick={createProject}>{busy?'Creating…':'Create project workspace'} <ArrowRight size={15}/></button></div>
   </section>}
   {loading?<div className="project-loading">Loading your project spaces…</div>:filtered.length?<div className="projects-grid">{filtered.map(p=><button className="project-card" key={p.id} onClick={()=>openProject(p)}>
    <div className="project-card-top"><span className="project-category-icon">{categoryIcons[p.category]||<FolderKanban size={17}/>}</span><span className={'project-status status-'+p.status}>{statusLabels[p.status]||p.status}</span></div>
    <span className="projects-kicker">{p.category} · {p.subcategory}</span><h3>{p.title}</h3><p>{p.description||'A new learning project. Open the workspace to plan your next steps.'}</p>
    <div className="project-card-progress"><span style={{width:progress(p)+'%'}}/></div>
    <div className="project-card-bottom"><span>{p.project_type==='group'?<><Users size={14}/> Private group</>:<>👤 Individual</>} · {p.members?.length||1} members</span><span>{p.done_count||0}/{p.task_count||0} tasks <ArrowRight size={14}/></span></div>
   </button>)}</div>:<div className="projects-empty"><div><FlaskConical size={30}/></div><h3>{projects.length?'No matching projects':'Your next idea starts here.'}</h3><p>{projects.length?'Try a different search or filter, or start a new workspace.':'Create an investigation, prototype, creative build or community initiative. Set a clear objective, break the work into milestones and keep evidence of what you discover.'}</p><button onClick={()=>setCreating(true)}><Plus size={16}/> {projects.length?'Start a project':'Create your first project'}</button></div>}
  </>}
  <div className="projects-guidance"><BookOpen size={17}/><span><strong>A reliable project cycle:</strong> define a meaningful question, research existing knowledge, plan a small test, assign responsibilities, collect evidence, improve the work, reflect on limitations and present the outcome.</span></div>
 </div>;
}
