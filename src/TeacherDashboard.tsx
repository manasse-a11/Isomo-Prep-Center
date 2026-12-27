import type { ListenTypeAttempt } from './ListenTypePractice';
import { ListeningResultLine, type ListeningReport } from './InteractiveListeningPractice';
import { useEffect, useMemo, useState } from 'react';
import { api } from './lib';
import DocumentManagement from './DocumentManagement';
import CoursePlanEditor from './CoursePlanEditor';
import { Users, Plus, RefreshCw, Download, ShieldCheck, Activity, Target, BookOpen, Trash2 } from 'lucide-react';

type Props = { user: any; progress: Record<string, number>; onViewAsStudent: () => void };
const cohorts = ['Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS'];
const label = (key: string) => key === 'listen-type' ? 'Listen and Type' : key.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

export default function TeacherDashboard({ user, onViewAsStudent }: Props) {
  const [overview, setOverview] = useState<any>(null);
  const [selected, setSelected] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [accessRequests, setAccessRequests] = useState<any[]>([]);
  const [requestedCohorts, setRequestedCohorts] = useState<Record<string,string>>({});
  const [editingRecord, setEditingRecord] = useState<any>(null);
  const [recordJson, setRecordJson] = useState('');
  const [recordCohort, setRecordCohort] = useState('');
  const [recordBusy, setRecordBusy] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [cohortSubmissionCounts, setCohortSubmissionCounts] = useState<Record<string,number>>({});
  const [submissionFeedback, setSubmissionFeedback] = useState<Record<string,string>>({});
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [cohort, setCohort] = useState(cohorts[0]);
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementMessage, setAnnouncementMessage] = useState('');
  const [announcementCohort, setAnnouncementCohort] = useState('');
  const [cohortFilter, setCohortFilter] = useState('All cohorts');
  const isAdmin = user?.role === 'admin';
  const isTeacher = isAdmin || user?.role === 'teacher';

  const loadOverview = async () => {
    setBusy(true);
    try { const path = cohortFilter === 'All cohorts' ? '/api/teacher/overview' : '/api/teacher/overview?cohort=' + encodeURIComponent(cohortFilter); const { data } = await api.get(path); setOverview(data); }
    catch { setMessage('Teacher analytics could not be loaded. Confirm that you are signed in with the authorised teacher account.'); }
    finally { setBusy(false); }
  };
  const loadSubmissions = async () => {
    if (cohortFilter === 'All cohorts') { setSubmissions([]); return; }
    try { const { data } = await api.get('/api/study-submissions?cohort=' + encodeURIComponent(cohortFilter)); setSubmissions(data.submissions || []); }
    catch (error:any) { setMessage(error?.message || 'Practice submissions could not be loaded.'); }
  };
  const reviewSubmission = async (submission:any, status:'reviewed'|'needs_revision') => {
    setBusy(true);
    try {
      await api.post('/api/study-submissions/review', { id:submission.id, cohort:cohortFilter, status, teacher_feedback:submissionFeedback[submission.id] || '' });
      setMessage(status === 'reviewed' ? 'Submission marked as reviewed.' : 'Revision requested. The learner will see the review status.');
      await loadSubmissions();
    } catch (error:any) { setMessage(error?.message || 'The submission review could not be saved.'); }
    finally { setBusy(false); }
  };
  const loadAccessRequests = async () => { try { const { data } = await api.get('/api/admin/access-requests'); const rows=data.requests || []; setAccessRequests(rows); setRequestedCohorts(Object.fromEntries(rows.map((r:any)=>[r.user_id,r.cohort||'']))); } catch { setMessage('The access approval list could not be loaded.'); } };
  const reviewAccess = async (userId: string, decision: 'approved'|'rejected'|'archived') => { if (decision === 'archived' && !window.confirm('Move this student to Trash? They will disappear from the class dashboard, lose app access, and all their data will remain available if restored.')) return; const selectedCohort=requestedCohorts[userId]; if(decision==='approved'&&!cohorts.includes(selectedCohort)){setMessage('Select a cohort before approving this student.');return;} setBusy(true); try { await api.post('/api/admin/access-requests', { userId, decision, ...(decision==='approved'?{cohort:selectedCohort}:{}) }); setMessage(decision === 'archived' ? 'Student moved to Trash. Their records are preserved.' : decision === 'approved' ? 'Student approved into '+selectedCohort+'. Their previous records are available again.' : 'Access request rejected.'); await Promise.all([loadAccessRequests(),loadOverview()]); } catch (error:any) { setMessage(error?.message || 'The account could not be updated.'); } finally { setBusy(false); } };
  const permanentlyDeleteStudent = async (userId:string) => { if (!window.confirm('Permanently delete this student and their ISOMO records? This cannot be undone.')) return; setBusy(true); try { await api.post('/api/admin/access-requests',{userId,decision:'purged'}); setAccessRequests(rows=>rows.filter(r=>r.user_id!==userId)); setMessage('Student and their stored ISOMO records were permanently deleted.'); await loadOverview(); } catch(error:any) { setMessage(error?.message || 'The student could not be permanently deleted.'); } finally { setBusy(false); } };
  const emptyTrash = async () => { const trashed=accessRequests.filter((r:any)=>r.requested_role==='student'&&r.status==='archived'); if(!trashed.length)return; if(!window.confirm('Empty Trash permanently? This will delete '+trashed.length+' student account(s) and their saved ISOMO records. This cannot be undone.'))return; setBusy(true); let deleted=0; try { for(const r of trashed){ await api.post('/api/admin/access-requests',{userId:r.user_id,decision:'purged'}); deleted++; } setAccessRequests(rows=>rows.filter(r=>!trashed.some(t=>t.user_id===r.user_id))); setMessage('Trash emptied. '+deleted+' student account(s) and their stored records were permanently deleted.'); await loadOverview(); } catch(error:any) { setMessage(deleted+' student account(s) permanently deleted. The remaining items are still in Trash. '+(error?.message||'')); await loadAccessRequests(); } finally { setBusy(false); } };
  const loadCohortSubmissionCounts = async () => {
    if (!isAdmin) return;
    try {
      const entries = await Promise.all(cohorts.map(async name => {
        const { data } = await api.get('/api/study-submissions?cohort=' + encodeURIComponent(name));
        return [name, (data.submissions || []).filter((row:any) => !['reviewed','needs_revision'].includes(row.status)).length] as const;
      }));
      setCohortSubmissionCounts(Object.fromEntries(entries));
    } catch { /* Keep the last successful counts; the dashboard remains usable if a refresh fails. */ }
  };
  useEffect(() => {
    if (isTeacher && (isAdmin || cohortFilter !== 'All cohorts')) { loadOverview(); if (cohortFilter !== 'All cohorts') loadSubmissions(); else setSubmissions([]); }
    else { setOverview(null); setSubmissions([]); }
    if (isAdmin) { loadAccessRequests(); loadCohortSubmissionCounts(); }
  }, [user?.userId, isAdmin, isTeacher, cohortFilter]);
  useEffect(() => {
    if (!isAdmin) return;
    const timer = window.setInterval(() => { loadAccessRequests(); loadCohortSubmissionCounts(); }, 60000);
    return () => window.clearInterval(timer);
  }, [isAdmin]);

  const openStudentEditor = async (student:any) => {
    setRecordBusy(true); setEditingRecord(student); setRecordJson(''); setRecordCohort(student.cohort||'');
    try { const {data}=await api.get('/api/admin/student-data?userId='+encodeURIComponent(student.userId)); setRecordJson(JSON.stringify(data.progress||{},null,2)); setRecordCohort(data.cohort||student.cohort||''); setEditingRecord({...student,email:data.email,status:data.status}); }
    catch(error:any){setEditingRecord(null);setMessage(error?.message||'Student records could not be loaded.');}
    finally{setRecordBusy(false);}
  };
  const saveStudentEditor = async () => {
    if(!editingRecord)return;
    let parsed:any; try{parsed=JSON.parse(recordJson);}catch{setMessage('Learning data must be valid JSON before saving.');return;}
    if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)){setMessage('Learning data must be a JSON object.');return;}
    if(!cohorts.includes(recordCohort)){setMessage('Select a valid student cohort.');return;}
    setRecordBusy(true);
    try{await api.post('/api/admin/student-data',{userId:editingRecord.userId,cohort:recordCohort,progress:parsed,replaceProgress:true});setMessage('Student cohort and learning data saved.');setEditingRecord(null);await loadOverview();}
    catch(error:any){setMessage(error?.message||'Student records could not be saved.');}
    finally{setRecordBusy(false);}
  };
  const assignMaterial = async () => {
    if (!title.trim() || !/^https:\/\//i.test(url.trim())) { setMessage('Enter a material title and a valid HTTPS link.'); return; }
    setBusy(true); setMessage('');
    try {
      await api.post('/api/assignments', { title: title.trim(), url: url.trim(), description: description.trim(), cohort });
      setTitle(''); setUrl(''); setDescription('');
      setMessage('Material assigned to ' + cohort + '. Students in that cohort will see it in their learning library.');
    } catch { setMessage('The material could not be assigned. Check the link and try again.'); }
    finally { setBusy(false); }
  };
  const publishAnnouncement = async () => {
    if (!announcementTitle.trim() || !announcementMessage.trim()) { setMessage('Enter an announcement title and message.'); return; }
    setBusy(true);
    try { await api.post('/api/announcements', { title: announcementTitle.trim(), message: announcementMessage.trim(), cohort: announcementCohort }); setAnnouncementTitle(''); setAnnouncementMessage(''); setMessage('Announcement published successfully.'); }
    catch (error:any) { setMessage(error?.message || 'Announcement could not be published.'); }
    finally { setBusy(false); }
  };
  const downloadPdf = () => {
    if (!overview) return;
    const rows = overview.students.filter((s:any)=>cohortFilter==='All cohorts'||s.cohort===cohortFilter).map((s:any)=>{const q=s.satQuest||{},m=s.satMaths?.summary||{};return '<tr><td>'+String(s.name||'Student').replace(/[&<>]/g,'')+'</td><td>'+String(s.cohort||'—')+'</td><td>'+s.average+'%</td><td>'+s.practiceCount+'</td><td>'+String(s.growth??'—')+'</td><td>'+String((s.supportNeeds||[]).map((x:any)=>label(x.skill)+' '+x.score+'%').join(', ')||'—')+'</td><td>'+String(q.attempts||0)+' attempts · '+(q.best!=null?q.best+'%':'—')+'</td><td>'+String(m.lessonsCompleted||0)+' lessons · '+String(m.quizzesSubmitted||0)+' quizzes · '+(m.quizAccuracy!=null?m.quizAccuracy+'%':'—')+'</td></tr>';}).join('');
    const w=window.open('','_blank'); if(!w){setMessage('Allow pop-ups to create the PDF report.');return;}
    w.document.write('<html><head><title>ISOMO cohort report</title><style>body{font:12px Arial;padding:28px;color:#183b3b}h1{color:#087f78}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccd8d5;padding:8px;text-align:left}th{background:#e8f3ef}</style></head><body><h1>ISOMO Academy · DET Prep</h1><h2>Student performance report</h2><p>Generated '+new Date().toLocaleString()+' · '+cohortFilter+'</p><table><thead><tr><th>Student</th><th>Cohort</th><th>Average</th><th>Activities</th><th>Growth</th><th>Support needs</th><th>SAT Quest practice</th><th>SAT Maths practice</th></tr></thead><tbody>'+rows+'</tbody></table><script>window.onload=()=>window.print()<\/script></body></html>'); w.document.close();
  };
  const downloadReport = () => {
    if (!overview) return;
    const rows = [['Student','Cohort','DET practice average','DET practice activities','Growth','Support needs','Baseline','Midline','Endline','SAT Quest attempts (practice)','SAT Quest best (practice %)','SAT Maths lessons completed','SAT Maths quizzes submitted','SAT Maths quiz accuracy (practice %)']];
    overview.students.filter((s:any)=>cohortFilter==='All cohorts'||s.cohort===cohortFilter).forEach((s: any) => {
      const scores = Object.fromEntries((s.assessments || []).map((a: any) => [a.stage, a.overall]));
      const q=s.satQuest||{},m=s.satMaths?.summary||{};
      rows.push([s.name, s.cohort || '', s.average, s.practiceCount, s.growth ?? 'Not yet available', (s.supportNeeds || []).map((x: any) => label(x.skill) + ': ' + x.score).join('; '), scores.baseline ?? '', scores.midline ?? '', scores.endline ?? '', q.attempts||0, q.best??'', m.lessonsCompleted||0, m.quizzesSubmitted||0, m.quizAccuracy??'']);
    });
    const csv = rows.map(r => r.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
    const objectUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = objectUrl; a.download = 'isomo-student-progress-report.csv'; a.click(); URL.revokeObjectURL(objectUrl);
  };
  const participation = useMemo(() => {
    const activities = overview?.activities || [];
    return (overview?.students || []).filter((s:any)=>cohortFilter==='All cohorts'||s.cohort===cohortFilter).map((s:any)=>{
      const own=activities.filter((a:any)=>a.userId===s.userId || a.user_id===s.userId || (a.name&&a.name===s.name));
      const last=own.reduce((latest:any,a:any)=>!latest||new Date(a.createdAt||a.created_at).getTime()>new Date(latest).getTime()?(a.createdAt||a.created_at):latest,null);
      const activeDays=new Set(own.map((a:any)=>new Date(a.createdAt||a.created_at||Date.now()).toLocaleDateString('en-CA'))).size;
      return {...s,last,activeDays,signals:own.length};
    }).sort((a:any,b:any)=>b.signals-a.signals);
  },[overview,cohortFilter]);
  const downloadParticipation = () => {
    const rows=[['Student','Cohort','Recent activity signals','Distinct active days in loaded activity','Last recorded activity'],...participation.map((s:any)=>[s.name||'Student',s.cohort||'',s.signals,s.activeDays,s.last?new Date(s.last).toLocaleString():'No recent activity'])];
    const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='isomo-class-participation.csv';a.click();URL.revokeObjectURL(url);
  };
  const summary = useMemo(() => {
    const students = overview?.students || [];
    return { students: students.length, active: students.filter((s: any) => s.practiceCount > 0).length, support: students.filter((s: any) => (s.supportNeeds || []).length > 0).length, assessments: overview?.assessments?.length || 0 };
  }, [overview]);

  if (!isTeacher) return <div className="page narrow"><div className="panel teacher-panel"><h2>Teacher access is restricted</h2><p>This management portal is available only to approved ISOMO teachers.</p></div></div>;
  return <div className="page teacher-dashboard-page">
    <div className="page-intro teacher-dashboard-intro"><div className="eyebrow dark">RESTRICTED · TEACHER MANAGEMENT</div><h1>{isAdmin?'ISOMO administration.':'ISOMO teaching workspace.'}</h1><p>{isAdmin?'Oversee student access, learning activity and the resources that support the whole platform.':'Support your learners, review their work and guide progress across your assigned cohorts.'}</p><button className="btn primary" onClick={onViewAsStudent}>View as a student <Users size={15}/></button><p className="score-disclaimer">Opens a read-only preview of the learner experience. It does not switch your account role or let you submit student tests.</p></div>
    <nav className="teacher-section-nav" aria-label="Dashboard sections">
      {isAdmin&&<a href="#teacher-accounts">Student accounts</a>}
      <a href="#teacher-submissions">Submissions</a><a href="#teacher-overview">Growth overview</a><a href="#teacher-activity">Activity</a><a href="#teacher-resources">Resources</a>
      {isAdmin&&<a href="#teacher-announcements">Announcements</a>}
    </nav>
    <section className="teacher-cohort-switcher" aria-label="Navigate student data by cohort">
      <div className="teacher-cohort-switcher-copy"><span className="eyebrow dark">COHORT WORKSPACES</span><strong>View one cohort at a time</strong><small>Student lists, growth data, submissions and activity follow the selected cohort.</small></div>
      <div className="teacher-cohort-tabs">
        {isAdmin&&<button type="button" className={cohortFilter==='All cohorts'?'active':''} aria-pressed={cohortFilter==='All cohorts'} onClick={()=>setCohortFilter('All cohorts')}>All cohorts</button>}
        {cohorts.map(name=>{const requestCount=isAdmin?accessRequests.filter((r:any)=>r.requested_role==='student'&&r.status==='pending'&&(r.cohort===name||r.requested_cohort===name)).length:0;const submissionCount=isAdmin?(cohortSubmissionCounts[name]||0):0;const total=requestCount+submissionCount;return <button type="button" key={name} className={cohortFilter===name?'active':''} aria-pressed={cohortFilter===name} onClick={()=>setCohortFilter(name)}>{name}{total>0&&<span className="teacher-cohort-badge" aria-label={requestCount+' new requests and '+submissionCount+' new submissions'}>{total}</span>}</button>;})}
      </div>
      {!isAdmin&&cohortFilter==='All cohorts'&&<small className="teacher-cohort-hint">Choose one of your assigned cohorts to load its records.</small>}
    </section>
    {isAdmin && <section id="teacher-accounts" className="panel access-requests-panel"><div className="section-heading"><div><div className="eyebrow dark">ADMINISTRATOR CONTROL</div><h2>Student account management</h2><p>Remove a student from class to hide them from the dashboard and move their account into Trash. Restore them any time with all their data intact.</p></div><button className="btn outline" onClick={loadAccessRequests} disabled={busy}><RefreshCw size={14}/> Refresh</button></div><div className="access-actions" style={{margin:'12px 0 18px'}}><button className={showTrash?'btn outline':'btn primary'} onClick={()=>setShowTrash(false)}>Class accounts ({accessRequests.filter((r:any)=>r.requested_role==='student'&&r.status!=='archived').length})</button><button className={showTrash?'btn primary':'btn outline'} onClick={()=>setShowTrash(true)}><Trash2 size={14}/> Trash ({accessRequests.filter((r:any)=>r.requested_role==='student'&&r.status==='archived').length})</button>{showTrash && <button className="btn outline" disabled={busy||!accessRequests.some((r:any)=>r.requested_role==='student'&&r.status==='archived')} onClick={emptyTrash}><Trash2 size={14}/> Empty Trash</button>}</div>{(() => { const visible=accessRequests.filter((r:any)=>r.requested_role==='student'&&(showTrash?r.status==='archived':r.status!=='archived')&&(cohortFilter==='All cohorts'||r.cohort===cohortFilter||(!r.cohort&&r.status==='pending'))); return visible.length===0 ? <p>{showTrash?'Trash is empty.':'No student accounts or access requests yet.'}</p> : <div className="access-request-list">{visible.map((r:any)=><div className="access-request-row" key={r.user_id}><div><strong>{r.email}</strong><span>STUDENT · Added {new Date(r.created_at).toLocaleDateString()}</span></div><span className={'access-status '+r.status}>{showTrash?'In Trash':r.status}</span>{!showTrash&&<label className="profile-field-label" style={{minWidth:160}}>Cohort<select className="teacher-input" value={requestedCohorts[r.user_id]||''} onChange={e=>setRequestedCohorts(p=>({...p,[r.user_id]:e.target.value}))}><option value="">Not selected</option>{cohorts.map(c=><option key={c} value={c}>{c}</option>)}</select></label>}<div className="access-actions">{showTrash ? <><button className="btn primary" disabled={busy} onClick={()=>reviewAccess(r.user_id,'approved')}>Restore to class</button><button className="btn outline" disabled={busy} onClick={()=>permanentlyDeleteStudent(r.user_id)}><Trash2 size={14}/> Delete permanently</button></> : r.status==='approved' ? <><button className="btn outline" disabled={busy} onClick={()=>reviewAccess(r.user_id,'approved')}>Save cohort</button><button className="btn outline" disabled={busy} onClick={()=>reviewAccess(r.user_id,'archived')}>Remove from class</button></> : <><button className="btn primary" disabled={busy} onClick={()=>reviewAccess(r.user_id,'approved')}>{r.status==='rejected'?'Approve & add':'Approve & add student'}</button>{r.status==='pending'&&<button className="btn outline" disabled={busy} onClick={()=>reviewAccess(r.user_id,'rejected')}>Reject</button>}</>}</div></div>)}</div>; })()}<p className="score-disclaimer">Students moved to Trash disappear from class lists, analytics, activity feeds and reports. Their learning progress, scores, submissions and activity remain saved until you permanently delete them. Empty Trash permanently deletes the accounts and associated app records.</p></section>}
    <section id="teacher-submissions" className="panel teacher-panel submission-review-panel">
      <div className="panel-head"><div><div className="eyebrow dark">INDIVIDUAL SCHOLAR SUBMISSIONS</div><h3>45-minute practice evidence</h3><p>Submissions are private to the scholar and authorised teachers. This list is scoped to <strong>{cohortFilter}</strong>; select a cohort above to switch workspaces.</p></div><button className="btn outline" onClick={loadSubmissions} disabled={busy || cohortFilter === 'All cohorts'}><RefreshCw size={14}/> Refresh</button></div>
      {cohortFilter === 'All cohorts' ? <p>Select a specific cohort in the cohort filter to view its submissions.</p> : submissions.length ? <div className="submission-review-list">{submissions.map((s:any)=><article className="submission-review-item" key={s.id}>
        <div className="submission-review-heading"><div><strong>{s.student_name || 'Scholar'}</strong><span>{s.cohort} · {s.skill} · {s.practice_minutes} minutes</span></div><span className={'access-status '+(s.status==='reviewed'?'approved':s.status==='needs_revision'?'pending':'')}>{s.status.replace('_',' ')}</span></div>
        <p><strong>Lesson:</strong> {s.resource_title || 'Skill practice'}{s.resource_url ? <> · <a href={s.resource_url} target="_blank" rel="noreferrer">Open lesson</a></> : null}</p>
        {s.reflection && <p>{s.reflection}</p>}
        {s.screenshot_url && <a href={s.screenshot_url} target="_blank" rel="noreferrer" className="submission-evidence-link">View private screenshot evidence ↗</a>}
        <small>Submitted {new Date(s.submitted_at).toLocaleString()}</small>
        <textarea className="teacher-input" rows={2} value={submissionFeedback[s.id] ?? s.teacher_feedback ?? ''} onChange={e=>setSubmissionFeedback(p=>({...p,[s.id]:e.target.value}))} placeholder="Feedback for this scholar (optional)"/>
        <div className="access-actions"><button className="btn primary" disabled={busy} onClick={()=>reviewSubmission(s,'reviewed')}>Mark reviewed</button><button className="btn outline" disabled={busy} onClick={()=>reviewSubmission(s,'needs_revision')}>Request revision</button></div>
      </article>)}</div> : <p>No submissions have been received for {cohortFilter} yet.</p>}
    </section>
    <section id="teacher-resources" className="teacher-resource-section"><DocumentManagement /></section>
    <div className="stats-grid">
      <div className="stat-card"><div className="stat-icon teal"><Users/></div><div className="stat-label">Student accounts with records</div><div className="stat-value">{summary.students}</div></div>
      <div className="stat-card"><div className="stat-icon gold"><Activity/></div><div className="stat-label">Recorded app activities</div><div className="stat-value">{overview?.activityCount || 0}</div></div>
      <div className="stat-card"><div className="stat-icon purple"><Target/></div><div className="stat-label">Assessment submissions</div><div className="stat-value">{summary.assessments}</div></div>
    </div>
    {message && <div className="note-box">{message}</div>}
    <div id="teacher-overview" className="panel teacher-panel"><div className="panel-head"><div><div className="eyebrow dark">COHORT GROWTH & SUPPORT</div><h3>{cohortFilter==='All cohorts'?'Student growth and support tracker':cohortFilter+' · growth and support'}</h3></div><div><button className="btn outline" onClick={loadOverview} disabled={busy || (!isAdmin && cohortFilter === 'All cohorts')}><RefreshCw size={14}/> Refresh</button> <button className="btn outline" onClick={downloadPdf} disabled={!overview}><Download size={14}/> PDF</button> <button className="btn primary" onClick={downloadReport} disabled={!overview}><Download size={14}/> Excel / CSV</button></div></div>
      <p className="score-disclaimer"><ShieldCheck size={14}/> Teacher-only view. Student records are retrieved through server-side administrator permission checks.</p>
      {!isAdmin && cohortFilter === 'All cohorts' ? <p>Select one cohort in the filter to view its learners separately.</p> : overview?.students?.length ? <div className="class-list">{overview.students.map((s: any) => <div className="class-row" key={s.userId}><div style={{flex:1,minWidth:0}}><strong>{s.name || 'Student'} · {s.cohort || 'Cohort not selected'}</strong><span>Practice average: {s.average}% · Activities: {s.practiceCount} · {s.assessments?.length || 0} milestone tests</span><div className="mini-track"><span style={{width:s.average+'%'}}/></div><div className="support-chips">{(s.supportNeeds || []).length ? s.supportNeeds.map((x: any) => <span key={x.skill}>{label(x.skill)} · {x.score}%</span>) : <span>No low-scoring skill flagged yet</span>}</div></div><div style={{textAlign:'right'}}><strong>{s.growth === null ? '—' : (s.growth > 0 ? '+' : '') + s.growth}</strong><span>Growth pts</span>{isAdmin&&<button className="btn outline" disabled={recordBusy} onClick={()=>openStudentEditor(s)}>Edit student data</button>}<button className="btn outline" onClick={() => setSelected(selected?.userId === s.userId ? null : s)}>{selected?.userId === s.userId ? 'Close' : 'Details'}</button></div></div>)}</div> : <p>{busy ? 'Loading student records…' : 'No student activity has been recorded yet.'}</p>}
      {selected && <CoursePlanEditor key={selected.userId} studentId={selected.userId}/>}
      {selected && <div className="note-box"><strong>{selected.name} · individual support plan</strong><p>Cohort: {selected.cohort || 'Not selected'}</p><p>Skill scores: {Object.entries(selected.skills || {}).map(([k,v]) => label(k)+': '+v+'%').join(' · ') || 'No skill practice scores yet'}</p>
  <div style={{borderTop:'1px solid var(--line,#dce5e2)',paddingTop:12,marginTop:12}}>
   <strong>Listen and Type · practice only</strong>
   <p>{selected.listenTypeCount || 0} completed attempts · Best accuracy {selected.skills?.['listen-type'] == null ? '—' : selected.skills['listen-type'] + '%'}</p>
   {(selected.listenTypeAttempts || []).map((attempt: ListenTypeAttempt) => (
     <small key={attempt.id} style={{display:'block'}}>{new Date(attempt.completedAt).toLocaleDateString()} · {attempt.level} · {attempt.questionId} · {attempt.accuracy}% accuracy</small>
   ))}
   <strong style={{display:'block',marginTop:12}}>Interactive Listening · practice only</strong>
   <p>{selected.interactiveListeningCompleted || 0} completed scenarios</p>
   {(selected.interactiveListeningAttempts || []).map((attempt: ListeningReport) => (
     <div key={attempt.id}><strong>{attempt.title}</strong><br/><ListeningResultLine report={attempt} /></div>
   ))}
   <strong style={{display:'block',marginTop:12}}>SAT Quest · practice only</strong>
   <p>{selected.satQuest?.attempts||0} attempts · Best: {selected.satQuest?.best!=null?selected.satQuest.best+'%':'—'}</p>
   {(selected.satQuest?.history||[]).slice(0,3).map((a:any)=><small key={a.date} style={{display:'block'}}>{new Date(a.date).toLocaleDateString()} · {a.section} · {a.score}/{a.total} ({Math.round(a.score/Math.max(1,a.total)*100)}%)</small>)}
   <strong style={{display:'block',marginTop:12}}>SAT Maths mastery · practice only</strong>
   <p>{selected.satMaths?.summary?.lessonsCompleted||Object.values(selected.satMaths?.lessonDone||{}).filter(Boolean).length} of {selected.satMaths?.summary?.totalSkills||16} lessons completed · {selected.satMaths?.summary?.quizzesSubmitted||Object.values(selected.satMaths?.submitted||{}).filter(Boolean).length} quizzes submitted</p>
   <p>{selected.satMaths?.summary?.quizAccuracy!=null?'Quiz accuracy: '+selected.satMaths.summary.quizAccuracy+'%':'No completed SAT Maths quiz results yet.'}</p>
   {(selected.satMaths?.summary?.domains||[]).map((item:any)=><small key={item.domain} style={{display:'block'}}>{item.domain}: {item.attempted?item.accuracy+'% accuracy':'Not yet assessed'}</small>)}
   <small>Practice indicators only; separate from official SAT records and formal ISOMO assessments.</small>
  </div><p>Priority support: {(selected.supportNeeds || []).map((x: any) => label(x.skill)+' ('+x.score+'%)').join(', ') || 'Continue monitoring progress.'}</p><p>Assessment growth: {selected.assessments?.map((a: any) => a.stage+': '+a.overall+'/160').join(' → ') || 'Complete the baseline assessment first.'}</p><p>Suggested action: assign a focused video or reading, add a guided practice task, then compare the learner's next scored attempt.</p></div>}
    </div>
    {isAdmin&&editingRecord&&<div className="panel teacher-panel student-record-editor"><div className="panel-head"><div><div className="eyebrow dark">ADMINISTRATOR · STUDENT DATA</div><h3>Edit learning record: {editingRecord.email||editingRecord.name||editingRecord.userId}</h3><p>Editing the saved progress object. Save replaces this JSON snapshot; use care and retain a backup if changing many values.</p></div><button className="btn outline" onClick={()=>setEditingRecord(null)}>Close</button></div><label className="profile-field-label">Student cohort<select className="teacher-input" value={recordCohort} onChange={e=>setRecordCohort(e.target.value)}><option value="">Choose cohort</option>{cohorts.map(x=><option key={x}>{x}</option>)}</select></label><label className="profile-field-label">Learning data (JSON)<textarea className="teacher-input" rows={14} spellCheck={false} value={recordJson} onChange={e=>setRecordJson(e.target.value)} /></label><div className="access-actions"><button className="btn primary" disabled={recordBusy} onClick={saveStudentEditor}>{recordBusy?'Saving…':'Save student data'}</button><button className="btn outline" disabled={recordBusy} onClick={()=>openStudentEditor(editingRecord)}>Reload original</button></div></div>}
    <div id="teacher-activity" className="panel teacher-panel"><div className="panel-head"><div><div className="eyebrow dark">COHORT ACTIVITY FEED</div><h3>{cohortFilter==='All cohorts'?'Recent app activity':'Recent activity · '+cohortFilter}</h3></div><span className="estimate-pill">{overview?.activities?.length || 0} EVENTS</span></div>{overview?.activities?.length ? <div className="class-list">{overview.activities.slice(0,30).map((a: any) => <div className="class-row" key={a.id}><div><strong>{a.name || 'Student'} · {label(a.activityType)}</strong><span>{label(a.skill || a.details || 'App activity')} {a.score !== null && a.score !== undefined ? '· '+a.score+'%' : ''}</span></div><span>{a.createdAt ? new Date(a.createdAt).toLocaleString() : ''}</span></div>)}</div> : <p>No activity events yet.</p>}</div>
    <div className="panel teacher-panel"><div className="panel-head"><div><div className="eyebrow dark">CLASS PARTICIPATION</div><h3>Recent learning engagement</h3></div><button className="btn outline" onClick={downloadParticipation} disabled={!overview}><Download size={14}/> Export participation CSV</button></div><p className="score-disclaimer">Participation signals are derived from recorded app activity events. This is an engagement view, not a formal attendance register; activity history shown here depends on the records returned by the platform.</p>{participation.length?<div className="class-list">{participation.map((s:any)=><div className="class-row" key={s.userId}><div><strong>{s.name||'Student'} · {s.cohort||'No cohort'}</strong><span>{s.signals} recent activity signals · {s.activeDays} distinct active days in the loaded records</span></div><span>{s.last?new Date(s.last).toLocaleString():'No recent activity'}</span></div>)}</div>:<p>Participation records will appear when students use learning activities.</p>}</div>
    <div className="panel teacher-panel"><div className="panel-head"><div><div className="eyebrow dark">ASSESSMENT REPORTS</div><h3>Baseline · Midline · Endline</h3></div></div>{overview?.assessments?.length ? <div className="class-list">{overview.assessments.slice(0,50).map((a: any) => <div className="class-row" key={a.id}><div><strong>{a.name} · {label(a.stage)}</strong><span>Overall {a.overall}/160 · R {a.reading} · L {a.listening} · W {a.writing} · S {a.speaking}</span><span>{(a.recommendations || []).join(' · ')}</span></div><span>{new Date(a.createdAt).toLocaleDateString()}</span></div>)}</div> : <p>Milestone reports will appear as students complete each assessment.</p>}</div>
    <div className="panel teacher-panel"><div className="eyebrow dark">TEACHING RESOURCES</div><h2><BookOpen size={20}/> Assign additional materials</h2><p>Publish a reading, listening task, video lesson or other HTTPS resource to one cohort. Students see only materials assigned to their selected cohort.</p><div className="teacher-grid"><input className="teacher-input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="Material title"/><select className="teacher-input" value={cohort} onChange={e=>setCohort(e.target.value)}>{cohorts.map(x=><option key={x}>{x}</option>)}</select><input className="teacher-input" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https:// resource link"/><input className="teacher-input" value={description} onChange={e=>setDescription(e.target.value)} placeholder="What should students learn or do?"/></div><button className="btn primary" disabled={busy || !title.trim() || !url.trim()} onClick={assignMaterial}><Plus size={15}/> Assign material</button></div>
    {isAdmin && <div id="teacher-announcements" className="panel teacher-panel"><div className="eyebrow dark">SCHOOL-WIDE COMMUNICATION</div><h3>Publish a student announcement</h3><p>Share deadlines, study guidance or important updates with all students or a selected cohort.</p><div className="teacher-grid"><input className="teacher-input" value={announcementTitle} onChange={e=>setAnnouncementTitle(e.target.value)} placeholder="Announcement title"/><select className="teacher-input" value={announcementCohort} onChange={e=>setAnnouncementCohort(e.target.value)}><option value="">All cohorts</option>{cohorts.map(x=><option key={x}>{x}</option>)}</select><textarea className="teacher-input" value={announcementMessage} onChange={e=>setAnnouncementMessage(e.target.value)} placeholder="Write your announcement..." rows={3}/></div><button className="btn primary" disabled={busy||!announcementTitle.trim()||!announcementMessage.trim()} onClick={publishAnnouncement}><Plus size={15}/> Publish announcement</button></div>}
  </div>;
}
