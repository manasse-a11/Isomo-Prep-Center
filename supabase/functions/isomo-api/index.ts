import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildDocumentPayload, buildTaskPayload, buildTaskProgress, isUuid } from "./dms-validation.mjs";
import { fetchAllPages } from "./fetchAllPages.mjs";
import { languageCourseProgress, normalizeCourse, writingTotals } from './dashboardMetrics.mjs';
import { handleListenType, listenTypeAttempt } from './listenTypeApi.mjs';
import { handleInteractiveListening, listeningReport } from './interactiveListening.mjs';
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json"
};
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(data), { status, headers: { ...cors, ...headers } });
const fail = (message: string, status = 400) => json({ error: message }, status);
const cohorts = ["Cohort I","Cohort II","Cohort III","Cohort IV","Cohort V","Cohort VI","Cohort VII","Isomo Circles","IRIS"];
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  const route = url.pathname.split("/isomo-api").pop() || "/";
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const apiKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
  const supabase = createClient(Deno.env.get("SUPABASE_URL") || "", apiKey, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: authData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authData.user) return fail("Please sign in to continue.", 401);
  const user = authData.user;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!serviceKey) return fail("The account approval service is not configured.",500);
  const adminDb = createClient(Deno.env.get("SUPABASE_URL") || "", serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  // Drain a small bounded batch of durable background work. A job is only
  // acknowledged after its database write succeeds; retries are idempotent.
  const processBackgroundQueue = async () => {
    const { data: jobs, error: claimError } = await adminDb.rpc("isomo_claim_jobs", {
      p_queue: "isomo_background",
      p_limit: 5,
      p_visibility_seconds: 60
    });
    if (claimError) {
      console.error("ISOMO background queue claim failed:", claimError.message);
      return;
    }
    for (const job of jobs || []) {
      try {
        const message = job.message || {};
        if (message.job_type !== "analytics_event") {
          if (Number(job.read_ct) >= 5) {
            await adminDb.rpc("isomo_archive_job", { p_queue: "isomo_background", p_msg_id: job.msg_id });
          }
          continue;
        }
        const event = message.payload || {};
        if (!event.id || !event.userId || !event.activityType) throw new Error("Invalid analytics event payload");
        const { error: saveError } = await adminDb.from("isomo_activity")
          .upsert(event, { onConflict: "id", ignoreDuplicates: true });
        if (saveError) throw saveError;
        const { error: ackError } = await adminDb.rpc("isomo_ack_job", {
          p_queue: "isomo_background",
          p_msg_id: job.msg_id
        });
        if (ackError) throw ackError;
      } catch (jobError) {
        console.error("ISOMO background job failed:", job.msg_id, jobError?.message || jobError);
        if (Number(job.read_ct) >= 5) {
          const { error: archiveError } = await adminDb.rpc("isomo_archive_job", {
            p_queue: "isomo_background",
            p_msg_id: job.msg_id
          });
          if (archiveError) console.error("ISOMO failed job archive error:", archiveError.message);
        }
      }
    }
  };
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const now = Date.now();
  const configuredAdminEmail = String(Deno.env.get("ISOMO_ADMIN_EMAIL") || "manasse@icircles.rw").trim().toLowerCase();
  const adminEmail = String(user.email || "").trim().toLowerCase() === configuredAdminEmail;
  const hasAdminAccess = async () => {
    if (adminEmail) return true;
    const { data, error } = await adminDb.from("isomo_access_requests")
      .select("requested_role,status,reviewed_by").eq("user_id",user.id).maybeSingle();
    if (error) throw error;
    return data?.requested_role === "admin" && data?.status === "approved" && !!data?.reviewed_by;
  };
  const ensureAccess = async () => {
    const roleHint = url.searchParams.get("role");
    const { data: existing, error: lookupError } = await adminDb.from("isomo_access_requests")
      .select("email,requested_role,status,reviewed_at,reviewed_by").eq("user_id",user.id).maybeSingle();
    if (lookupError) throw lookupError;
    const role = adminEmail ? "admin" : roleHint === "teacher" ? "teacher" : roleHint === "student" ? "student" : existing?.requested_role && existing.requested_role !== "admin" ? existing.requested_role : (user.user_metadata?.requested_role === "teacher" ? "teacher" : "student");
    // Every non-admin account, regardless of email domain or sign-in method, requires explicit administrator approval.
    // Preserve an existing approval or rejection for the same requested role.
    const status = role === "admin" ? "approved" : existing?.requested_role === role && existing?.status === "archived" ? "archived" : existing?.requested_role === role && existing?.status === "approved" && !!existing?.reviewed_by ? "approved" : existing?.requested_role === role && existing?.status === "rejected" ? "rejected" : "pending";
    const row = {
      user_id:user.id,email:String(user.email || "").toLowerCase(),requested_role:role,status,
      updated_at:new Date().toISOString(),
      reviewed_at:status === "approved" ? existing?.reviewed_at || new Date().toISOString() : null,
      reviewed_by:status === "approved" ? existing?.reviewed_by || (role === "admin" ? user.id : null) : null
    };
    // Avoid rewriting the access row on every authenticated request. Under load,
    // repeated no-op upserts create needless WAL, index work, and row churn.
    const needsWrite = !existing
      || String(existing.email || "").trim().toLowerCase() !== row.email
      || existing.requested_role !== row.requested_role
      || existing.status !== row.status
      || existing.reviewed_at !== row.reviewed_at
      || existing.reviewed_by !== row.reviewed_by;
    if (needsWrite) {
      const { error } = await adminDb.from("isomo_access_requests").upsert(row,{onConflict:"user_id"});
      if (error) throw error;
    }
    return { status, requested_role:role };
  };
  try {
    if (route === "/api/ai/rate-limit" && req.method === "POST") {
      const bucket = body.bucket === "assessment" || body.bucket === "chat" ? body.bucket : null;
      if (!bucket) return fail("A valid AI rate-limit bucket is required.");
      const access = await ensureAccess();
      if (access.status !== "approved") {
        return fail("AI features are available after your ISOMO account is approved.",403);
      }
      const requestLimit = bucket === "assessment" ? 10 : 12;
      const { data, error } = await adminDb.rpc("consume_isomo_ai_rate_limit", {
        p_user_id:user.id,
        p_bucket:bucket,
        p_limit:requestLimit,
        p_window_seconds:60
      });
      if (error) throw error;
      const result = Array.isArray(data) ? data[0] : data;
      if (!result) return fail("The shared AI rate limiter returned no result.",500);
      const allowed = result.allowed === true;
      const resetAt = result.reset_at || null;
      const retryAfter = resetAt ? Math.max(1,Math.ceil((new Date(resetAt).getTime()-Date.now())/1000)) : 60;
      return json({
        status:access.status,
        allowed,
        remaining:Number(result.remaining || 0),
        resetAt
      },allowed ? 200 : 429,allowed ? {} : {"Retry-After":String(retryAfter)});
    }
    if (route === "/api/access/status" && req.method === "GET") {
      const access = await ensureAccess();
      const requestedCohort = String(user.user_metadata?.requested_cohort || "").trim();
      const { data: profile, error: profileError } = await adminDb.from("isomo_profiles").select("cohort").eq("id",user.id).maybeSingle();
      if (profileError) throw profileError;
      let cohort = profile?.cohort || null;
      if (access.status === "pending" && !cohort && cohorts.includes(requestedCohort)) {
        const { error } = await adminDb.from("isomo_profiles").upsert({ id:user.id, cohort:requestedCohort, updatedAt:now });
        if (error) throw error;
        cohort = requestedCohort;
      }
      return json({ status:access.status, role:access.requested_role, cohort });
    }
    if (route === "/api/contact/teachers" && req.method === "GET") {
      const access = await ensureAccess();
      if (access.status !== "approved") return fail("Approved ISOMO accounts only.",403);
      const { data, error } = await adminDb.from("isomo_access_requests")
        .select("email").eq("requested_role","teacher").eq("status","approved").order("email");
      if (error) throw error;
      const emails = Array.from(new Set((data || []).map((row:any) => String(row.email || "").trim().toLowerCase()).filter((email:string) => /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))));
      return json({ teachers: emails });
    }
    if (route === "/api/admin/access-requests" && req.method === "GET") {
      if (!(await hasAdminAccess())) return fail("Administrator access required.",403);
      const { data, error } = await adminDb.from("isomo_access_requests").select("user_id,email,requested_role,status,created_at,reviewed_at").order("created_at",{ascending:false});
      if (error) throw error;
      const { data: profiles, error: profileError } = await adminDb.from("isomo_profiles").select("id,cohort");
      if (profileError) throw profileError;
      const cohortMap = new Map((profiles || []).map((p:any) => [p.id,p.cohort]));
      return json({ requests:(data || []).map((r:any) => ({...r,cohort:cohortMap.get(r.user_id) || null})) });
    }
    if (route === "/api/admin/access-requests" && req.method === "POST") {
      if (!(await hasAdminAccess())) return fail("Administrator access required.",403);
      if (!body.userId || !["approved","rejected","archived","purged"].includes(body.decision)) return fail("A valid user and account decision are required.");
      const { data: target, error: targetError } = await adminDb.from("isomo_access_requests")
        .select("user_id,requested_role,status").eq("user_id",body.userId).maybeSingle();
      if (targetError) throw targetError;
      if (!target || target.requested_role !== "student" || target.user_id === user.id) return fail("The student account was not found or cannot be changed.",404);
      if (body.decision === "purged") {
        if (target.status !== "archived") return fail("Only students in Trash can be permanently deleted.",409);
        const studentId = String(target.user_id);

        // Storage is outside the Postgres transaction. Remove every object owned by
        // this account first; if a later step fails, the archived account remains in
        // Trash and this operation can safely be retried.
        const ownedObjects:{bucket_id:string,name:string}[] = [];
        for (let offset = 0; ; offset += 1000) {
          const { data: objects, error: objectsError } = await adminDb.schema("storage").from("objects")
            .select("bucket_id,name").or(`owner_id.eq.${studentId},owner.eq.${studentId}`)
            .range(offset,offset + 999);
          if (objectsError) throw objectsError;
          const batch = (objects || []) as {bucket_id:string,name:string}[];
          ownedObjects.push(...batch);
          if (batch.length < 1000) break;
        }
        const byBucket = new Map<string,string[]>();
        for (const object of ownedObjects) {
          if (!object.bucket_id || !object.name) continue;
          const paths = byBucket.get(object.bucket_id) || [];
          paths.push(object.name);
          byBucket.set(object.bucket_id,paths);
        }
        for (const [bucket,paths] of byBucket) {
          for (let i = 0; i < paths.length; i += 100) {
            const { error } = await adminDb.storage.from(bucket).remove(paths.slice(i,i + 100));
            if (error) throw error;
          }
        }

        // All relational cleanup, including auth.users and the Trash row, is one
        // Postgres transaction. A failure rolls back every database deletion.
        const { data: purgeResult, error: purgeError } = await adminDb.rpc("purge_archived_student",{p_student_id:studentId});
        if (purgeError) throw purgeError;
        return json(purgeResult || {saved:true,permanentlyDeleted:true});
      }
      if (body.decision === "approved" && body.cohort !== undefined) {
        if (!cohorts.includes(body.cohort)) return fail("Select a valid cohort before approving this student.");
        const { error: cohortError } = await adminDb.from("isomo_profiles").upsert({ id:body.userId, cohort:body.cohort, updatedAt:now });
        if (cohortError) throw cohortError;
      }
      const { data, error } = await adminDb.from("isomo_access_requests").update({
        status:body.decision,reviewed_at:new Date().toISOString(),reviewed_by:user.id,updated_at:new Date().toISOString()
      }).eq("user_id",body.userId).select("user_id").maybeSingle();
      if (error) throw error;
      if (!data) return fail("The access request was not found or cannot be changed.",404);
      return json({ saved:true });
    }
    if (route === "/api/profile" && req.method === "POST") {
      if (!cohorts.includes(body.cohort)) return fail("Select a valid cohort.");
      const { error } = await adminDb.from("isomo_profiles").upsert({ id:user.id, cohort:body.cohort, updatedAt:now });
      if (error) throw error;
      return json({ saved:true, cohort:body.cohort });
    }
    if (route === "/api/admin/student-data" && (req.method === "GET" || req.method === "POST")) {
      if (!(await hasAdminAccess())) return fail("Administrator access required.",403);
      const studentId = String(req.method === "GET" ? url.searchParams.get("userId") || "" : body.userId || "");
      if (!studentId) return fail("A student account is required.");
      const { data: target, error: targetError } = await adminDb.from("isomo_access_requests")
        .select("user_id,email,requested_role,status").eq("user_id",studentId).maybeSingle();
      if (targetError) throw targetError;
      if (!target || target.requested_role !== "student" || target.status === "archived" || target.status === "purged") return fail("Student account not found or not editable.",404);
      const { data: profile, error: profileError } = await adminDb.from("isomo_profiles").select("cohort").eq("id",studentId).maybeSingle();
      if (profileError) throw profileError;
      const { data: record, error: recordError } = await adminDb.from("isomo_progress").select("progress").eq("id",studentId).maybeSingle();
      if (recordError) throw recordError;
      if (req.method === "GET") return json({ userId:studentId, email:target.email, status:target.status, cohort:profile?.cohort||null, progress:record?.progress||{} });
      if (body.cohort !== undefined && !cohorts.includes(body.cohort)) return fail("Select a valid cohort.");
      if (body.progress !== undefined && (!body.progress || typeof body.progress !== "object" || Array.isArray(body.progress) || JSON.stringify(body.progress).length > 900000)) return fail("Provide a valid progress JSON object under 900 KB.");
      if (body.progress !== undefined) {
        const merge = (base:any, patch:any):any => {
          if (!patch || typeof patch !== "object" || Array.isArray(patch)) return patch;
          const result = base && typeof base === "object" && !Array.isArray(base) ? {...base} : {};
          for (const [key,value] of Object.entries(patch)) result[key] = value && typeof value === "object" && !Array.isArray(value) ? merge(result[key],value) : value;
          return result;
        };
        const merged = body.replaceProgress === true ? body.progress : merge(record?.progress||{},body.progress);
        const { error } = await adminDb.from("isomo_progress").upsert({ id:studentId, progress:merged, updatedAt:now });
        if (error) throw error;
      }
      if (body.cohort !== undefined) {
        const { error } = await adminDb.from("isomo_profiles").upsert({ id:studentId, cohort:body.cohort, updatedAt:now });
        if (error) throw error;
      }
      return json({ saved:true, cohort:body.cohort ?? profile?.cohort ?? null });
    }
    const access = await ensureAccess();
    if (access.status !== "approved") {
      return fail(access.status === "rejected" ? "Your access request was not approved. Contact the ISOMO administrator." : "Your account is awaiting approval by the ISOMO administrator.",403);
    }
    const isAdmin = access.requested_role === "admin";
    const isTeacher = isAdmin || access.requested_role === "teacher";
    if (route === '/api/student-dashboard' && req.method === 'GET') {
      if (access.requested_role !== 'student') return fail('Student access required.',403);
      const [courses, submissions, assessments, writing, owned, memberships, languages] = await Promise.all([
        fetchAllPages((offset,size)=>adminDb.from('isomo_learner_courses').select('id,pathway,title,milestone,due_date,outcomes,feedback,revision_requested,portfolio_title,portfolio_url,word_target,destination,updated_at').eq('student_id',user.id).order('id').range(offset,offset+size-1)),
        fetchAllPages((offset,size)=>adminDb.from('isomo_study_submissions').select('id,skill,resource_title,status,teacher_feedback,submitted_at,reviewed_at').eq('student_id',user.id).order('id').range(offset,offset+size-1)),
        fetchAllPages((offset,size)=>adminDb.from('isomo_assessments').select('id,items').eq('userId',user.id).order('id').range(offset,offset+size-1)),
        fetchAllPages((offset,size)=>adminDb.from('isomo_activity').select('id,details').eq('userId',user.id).eq('activityType','writing_practice').order('id').range(offset,offset+size-1)),
        fetchAllPages((offset,size)=>adminDb.from('isomo_projects').select('id,title').eq('owner_id',user.id).order('id').range(offset,offset+size-1)),
        fetchAllPages((offset,size)=>adminDb.from('isomo_project_members').select('project_id').eq('user_id',user.id).neq('role','teacher').order('project_id').range(offset,offset+size-1)),
        adminDb.from('isomo_language_progress').select('progress').eq('user_id',user.id).maybeSingle(),
      ]);
      if(languages.error) throw languages.error;
      const projectIds=[...new Set([...owned.map(p=>p.id),...memberships.map(m=>m.project_id)])];
      const projectDeadlines=[];
      for (let i=0;i<projectIds.length;i+=100) {
        const ids=projectIds.slice(i,i+100);
        const [projects,tasks]=await Promise.all([
          fetchAllPages((offset,size)=>adminDb.from('isomo_projects').select('id,title').in('id',ids).order('id').range(offset,offset+size-1)),
          fetchAllPages((offset,size)=>adminDb.from('isomo_project_tasks').select('id,project_id,title,due_date,assignee_id').in('project_id',ids).neq('status','done').not('due_date','is',null).or(`assignee_id.is.null,assignee_id.eq.${user.id}`).order('id').range(offset,offset+size-1)),
        ]);
        const titles=new Map(projects.map(p=>[p.id,p.title]));
        projectDeadlines.push(...tasks.filter(t=>titles.has(t.project_id)).map(t=>({id:t.id,title:t.title,project:titles.get(t.project_id),due_date:t.due_date})));
      }
      return json({courses,submissions,projectDeadlines,languageCourses:languageCourseProgress(languages.data?.progress),writing:writingTotals(assessments,writing)});
    }
    if (route === '/api/student-dashboard/courses' && ['GET','POST'].includes(req.method)) {
      if (!isTeacher) return fail('Teacher access required.',403);
      const studentId = req.method === 'GET' ? url.searchParams.get('studentId') : body.studentId;
      if (!isUuid(studentId)) return fail('Choose a valid learner.');
      const {data:target,error:targetError}=await adminDb.from('isomo_access_requests').select('user_id,status,requested_role').eq('user_id',studentId).maybeSingle();
      if(targetError) throw targetError;
      if (!target || target.status!=='approved' || target.requested_role!=='student') return fail('Learner access denied.',403);
      if (!isAdmin) {
        const memberships=await fetchAllPages((offset,size)=>adminDb.from('isomo_members').select('classCode').eq('userId',studentId).order('classCode').range(offset,offset+size-1));
        let authorized=false;
        for(let i=0;i<memberships.length;i+=100) {
          const {data,error}=await adminDb.from('isomo_classes').select('code').eq('ownerId',user.id).in('code',memberships.slice(i,i+100).map(m=>m.classCode)).limit(1);
          if(error) throw error;
          if(data?.length){authorized=true;break;}
        }
        if(!authorized) return fail('This learner has not joined a class you own.',403);
      }
      if(req.method==='GET') {
        const courses=await fetchAllPages((offset,size)=>adminDb.from('isomo_learner_courses').select('*').eq('student_id',studentId).order('id').range(offset,offset+size-1));
        return json({courses});
      }
      const id=body.id;
      if (id && !isUuid(id)) return fail('Invalid course.');
      if (body.delete===true) {
        if(!id) return fail('Choose a course.');
        const {error}=await adminDb.from('isomo_learner_courses').delete().eq('id',id).eq('student_id',studentId);
        if(error) throw error;
        return json({saved:true});
      }
      const course=normalizeCourse(body.course||{});
      if(!course) return fail('Provide a pathway, course, unique outcomes, and valid dates, target and portfolio link.');
      const row={...course,student_id:studentId,updated_at:new Date().toISOString()};
      const query=id ? adminDb.from('isomo_learner_courses').update(row).eq('id',id).eq('student_id',studentId) : adminDb.from('isomo_learner_courses').insert(row);
      const {data,error}=await query.select().maybeSingle();
      if(error) throw error;
      if(!data) return fail('Course not found.',404);
      return json({course:data});
    }
    if (route === "/api/language-progress" && req.method === "GET") {
      const { data, error } = await adminDb.from("isomo_language_progress")
        .select("progress,updated_at").eq("user_id",user.id).maybeSingle();
      if (error) throw error;
      return json({ progress:data?.progress && typeof data.progress === "object" && !Array.isArray(data.progress) ? data.progress : {}, updatedAt:data?.updated_at || null });
    }
    if (route === "/api/language-progress" && req.method === "POST") {
      if (!body.progress || typeof body.progress !== "object" || Array.isArray(body.progress)) return fail("A valid language progress record is required.");
      if (JSON.stringify(body.progress).length > 900000) return fail("The language progress record is too large to save.");
      const progress:Record<string,any[]> = {};
      for (const [key, value] of Object.entries(body.progress)) {
        if (!/^(rw|sw|fr|es|zh-Hans):(100|[1-9][0-9]?)$/.test(key) || !Array.isArray(value) || value.length > 250) return fail("The language progress record contains an invalid level.");
        const attempts = value.map((attempt:any) => {
          if (!attempt || typeof attempt !== "object" || Array.isArray(attempt)) return null;
          const score = Number(attempt.score), correct = Number(attempt.correct), total = Number(attempt.total);
          const date = String(attempt.date || "");
          if (!Number.isInteger(score) || score < 0 || score > 100 || !Number.isInteger(correct) || correct < 0 || correct > 20 || total !== 20 || !Number.isFinite(Date.parse(date))) return null;
          return { score, correct, total:20, date:new Date(date).toISOString() };
        });
        if (attempts.some((attempt:any) => attempt === null)) return fail("A language attempt contains invalid marks or a date.");
        progress[key] = attempts;
      }
      const { error } = await adminDb.from("isomo_language_progress").upsert({
        user_id:user.id, progress, updated_at:new Date().toISOString()
      }, { onConflict:"user_id" });
      if (error) throw error;
      return json({ saved:true, levels:Object.keys(progress).length });
    }
    if ((route === "/api/ai-coach" || route === "/api/assess") && req.method === "POST") return fail("ISOMO does not process paid AI requests. Use the free external AI assistant hub.",410);
    if (route === "/api/announcements" && req.method === "GET") {
      const { data, error } = await adminDb.from("isomo_announcements")
        .select("id,title,message,cohort,created_at").eq("published",true)
        .order("created_at",{ascending:false}).limit(100);
      if (error) throw error;
      let cohort: string | null = null;
      if (!isAdmin) {
        const { data: profile, error: profileError } = await adminDb.from("isomo_profiles")
          .select("cohort").eq("id",user.id).maybeSingle();
        if (profileError) throw profileError;
        cohort = profile?.cohort || null;
      }
      const announcements = (data || []).filter((item:any) => isAdmin || !item.cohort || item.cohort === cohort);
      return json({ announcements });
    }
    if (route === "/api/announcements" && req.method === "POST") {
      if (!isAdmin) return fail("Administrator access required.",403);
      const title = String(body.title || "").trim().slice(0,140);
      const message = String(body.message || "").trim().slice(0,3000);
      const cohort = String(body.cohort || "");
      if (title.length < 3 || message.length < 3 || (cohort && !cohorts.includes(cohort))) {
        return fail("Provide a title, message and valid cohort.");
      }
      const id = "ann_" + now.toString(36) + "_" + crypto.randomUUID().slice(0,8);
      const { error } = await adminDb.from("isomo_announcements").insert({
        id,title,message,cohort:cohort || null,published:true,created_by:user.id,created_at:now
      });
      if (error) throw error;
      return json({ saved:true,id });
    }
    if (route === "/api/dms" && req.method === "GET") {
      if (!isTeacher) return fail("Approved teacher access required.",403);
      const [documents,tasks] = await Promise.all([
        adminDb.from("isomo_documents").select("*").order("updated_at",{ascending:false}).limit(500),
        adminDb.from("isomo_document_tasks").select("*").order("created_at",{ascending:false}).limit(500)
      ]);
      if (documents.error) throw documents.error;
      if (tasks.error) throw tasks.error;
      return json({documents:documents.data || [],tasks:tasks.data || []});
    }
    if (route === "/api/dms/documents" && req.method === "POST") {
      if (!isTeacher) return fail("Approved teacher access required.",403);
      const built = buildDocumentPayload(body,user.id,now);
      if (built.error) return fail(built.error);
      if (built.id) {
        const { data, error } = await adminDb.from("isomo_documents").update(built.payload)
          .eq("id",built.id).select("id").maybeSingle();
        if (error) throw error;
        if (!data) return fail("Document not found.",404);
        return json({saved:true,id:data.id});
      }
      const { data, error } = await adminDb.from("isomo_documents").insert(built.payload)
        .select("id").single();
      if (error) throw error;
      return json({saved:true,id:data.id});
    }
    if (route === "/api/dms/documents/delete" && req.method === "POST") {
      if (!isTeacher) return fail("Approved teacher access required.",403);
      const id = String(body.id || "");
      if (!isUuid(id)) return fail("Choose a valid document.");
      const { data, error } = await adminDb.from("isomo_documents").delete()
        .eq("id",id).select("id").maybeSingle();
      if (error) throw error;
      if (!data) return fail("Document not found.",404);
      return json({deleted:true});
    }
    if (route === "/api/dms/tasks" && req.method === "POST") {
      if (!isTeacher) return fail("Approved teacher access required.",403);
      const built = buildTaskPayload(body,user.id,now);
      if (built.error) return fail(built.error);
      if (built.payload.document_id) {
        const {data:document,error} = await adminDb.from("isomo_documents")
          .select("id,title").eq("id",built.payload.document_id).maybeSingle();
        if (error) throw error;
        if (!document) return fail("The linked document does not exist.",404);
        built.payload.document_title = document.title;
      }
      const {data,error} = await adminDb.from("isomo_document_tasks").insert(built.payload)
        .select("id").single();
      if (error) throw error;
      return json({saved:true,id:data.id});
    }
    if (route === "/api/dms/tasks/update" && req.method === "POST") {
      if (!isTeacher) return fail("Approved teacher access required.",403);
      const built = buildTaskProgress(body);
      if (built.error) return fail(built.error);
      const {data,error} = await adminDb.from("isomo_document_tasks")
        .update({progress:built.progress,updated_at:new Date().toISOString()})
        .eq("id",built.id).select("id").maybeSingle();
      if (error) throw error;
      if (!data) return fail("Task not found.",404);
      return json({saved:true});
    }
    if (route === "/api/dms/tasks/delete" && req.method === "POST") {
      if (!isTeacher) return fail("Approved teacher access required.",403);
      const id = String(body.id || "");
      if (!isUuid(id)) return fail("Choose a valid task.");
      const {data,error} = await adminDb.from("isomo_document_tasks").delete()
        .eq("id",id).select("id").maybeSingle();
      if (error) throw error;
      if (!data) return fail("Task not found.",404);
      return json({deleted:true});
    }

    if (route === "/api/profile" && req.method === "GET") {
      const { data, error } = await supabase.from("isomo_profiles").select("cohort").eq("id", user.id).maybeSingle();
      if (error) throw error;
      return json({ cohort: data?.cohort || null });
    }
    if (route === "/api/profile" && req.method === "POST") {
      if (!cohorts.includes(body.cohort)) return fail("Select a valid cohort.");
      const { error } = await supabase.from("isomo_profiles").upsert({ id: user.id, cohort: body.cohort, updatedAt: now });
      if (error) throw error;
      return json({ saved: true, cohort: body.cohort });
    }
    if (route === "/api/assignments" && req.method === "GET") {
      let query = supabase.from("isomo_assignments").select("*").order("createdAt", { ascending: false }).limit(100);
      if (!isTeacher) {
        const { data: profile, error: profileError } = await adminDb.from("isomo_profiles").select("cohort").eq("id",user.id).maybeSingle();
        if (profileError) throw profileError;
        if (!profile?.cohort) return json({ assignments: [] });
        query = query.eq("cohort",profile.cohort);
      }
      const { data, error } = await query;
      if (error) throw error;
      return json({ assignments: data || [] });
    }
    if (route === "/api/assignments" && req.method === "POST") {
      if (!isTeacher) return fail("Teacher access denied.", 403);
      const title = String(body.title || "").trim().slice(0,120);
      const link = String(body.url || "").trim();
      const description = String(body.description || "").trim().slice(0,400);
      if (!title || !/^https:\/\//i.test(link) || !cohorts.includes(body.cohort)) return fail("Provide a title, secure HTTPS link and valid cohort.");
      const id = "assign_" + now.toString(36) + "_" + crypto.randomUUID().slice(0,8);
      const { error } = await supabase.from("isomo_assignments").insert({ id, title, url: link, description, cohort: body.cohort, assignedBy: user.id, createdAt: now });
      if (error) throw error;
      return json({ saved: true, id });
    }
    if (route === "/api/vocabulary" && req.method === "GET") {
      const {data,error}=await adminDb.from("isomo_vocabulary").select("words,updated_at").eq("user_id",user.id).maybeSingle();
      if(error) throw error;
      return json({words:Array.isArray(data?.words)?data.words:[],updatedAt:data?.updated_at||null});
    }
    if (route === "/api/vocabulary" && req.method === "POST") {
      if(!Array.isArray(body.words) || body.words.length>500) return fail("Provide a vocabulary list containing no more than 500 words.");
      const words=body.words.map((item:any)=>{
        if(!item || typeof item!=="object" || Array.isArray(item)) return null;
        const word=String(item.word||item.term||"").trim().slice(0,160);
        const meaning=String(item.meaning||"").trim().slice(0,1000);
        if(!word || !meaning) return null;
        const due=Number(item.dueAt), added=Number(item.addedAt), interval=Number(item.interval);
        return {
          id:String(item.id||crypto.randomUUID()).slice(0,100),
          word,term:word,meaning,
          example:String(item.example||"").trim().slice(0,1000),
          dueAt:Number.isFinite(due)&&due>0?due:now,
          addedAt:Number.isFinite(added)&&added>0?added:now,
          interval:Number.isFinite(interval)?Math.max(0,Math.min(365,interval)):0
        };
      });
      if(words.some((item:any)=>item===null)) return fail("Each vocabulary entry needs a word and meaning.");
      if(JSON.stringify(words).length>350000) return fail("The vocabulary list is too large to save.");
      const {error}=await adminDb.from("isomo_vocabulary").upsert({user_id:user.id,words,updated_at:new Date().toISOString()},{onConflict:"user_id"});
      if(error) throw error;
      return json({saved:true,count:words.length});
    }
    if (((route === "/api/listen-type/question" || route === "/api/listen-type/history") && req.method === "GET")
      || (route === "/api/listen-type/submit" && req.method === "POST")) {
      return await handleListenType({ route, method: req.method, body, db: adminDb, user, secret: serviceKey, json, fail });
    }
    if ((req.method === "GET" && ["/api/interactive-listening", "/api/interactive-listening/attempt", "/api/interactive-listening/recording"].includes(route))
      || (req.method === "POST" && route === "/api/interactive-listening/attempt")) {
      if (isTeacher) return fail("Use a student account to complete listening practice.",403);
      return await handleInteractiveListening({ route, method:req.method, url, body, db:adminDb, user, token,
        assessmentUrl:Deno.env.get("ISOMO_LISTENING_ASSESSMENT_URL"), json, fail });
    }
    if (route === "/api/progress" && req.method === "GET") {
      const { data, error } = await supabase.from("isomo_progress").select("progress").eq("id",user.id).maybeSingle();
      if (error) throw error;
      return json({ progress: data?.progress || {} });
    }
    if (route === "/api/progress" && req.method === "POST") {
      if (!body.progress || typeof body.progress !== "object" || Array.isArray(body.progress)) return fail("A valid progress record is required.");
      if (JSON.stringify(body.progress).length > 900000) return fail("The progress record is too large to save.");
      const { error } = await supabase.rpc("isomo_save_progress", { p_progress:body.progress });
      if (error) throw error;
      return json({saved:true});
    }
    if (route === "/api/activity" && req.method === "POST") {
      const allowed = ["skill_practice","resource_opened","test_started","test_completed","recommendation_viewed","writing_practice"];
      if (!allowed.includes(body.activityType)) return fail("Invalid activity type.");
      if (body.activityType === 'writing_practice' && (access.requested_role !== 'student' || !Number.isInteger(body.words) || body.words<1 || body.words>100000 || !Number.isFinite(body.seconds) || body.seconds<0 || body.seconds>86400)) return fail('Invalid writing activity.');
      const event = {
        id:user.id+"_"+now.toString(36)+"_"+crypto.randomUUID().slice(0,6),
        userId:user.id, name:user.user_metadata?.full_name || user.email || "Student",
        activityType:body.activityType, skill:String(body.skill||"").slice(0,80),
        score:typeof body.score==="number"?Math.max(0,Math.min(100,body.score)):null,
        details:body.activityType==='writing_practice' ? JSON.stringify({words:body.words,seconds:body.seconds}) : String(body.details||"").slice(0,240), createdAt:now
      };
      const { error: queueError } = await adminDb.rpc("isomo_enqueue_job", {
        p_queue:"isomo_background", p_job_type:"analytics_event",
        p_payload:event, p_user_id:user.id
      });
      if (queueError) {
        // Preserve the original synchronous write path if queue infrastructure
        // is temporarily unavailable; never lose a learner activity record.
        const { error } = await supabase.from("isomo_activity").insert(event);
        if (error) throw error;
        return json({saved:true,queued:false});
      }
      EdgeRuntime.waitUntil(processBackgroundQueue());
      return json({saved:true,queued:true});
    }
    if (route === "/api/assessment" && req.method === "POST") {
      if (!["baseline","midline","endline","practice"].includes(body.stage)) return fail("Invalid assessment stage.");
      const row = {
        id:user.id+"_"+body.stage+"_"+now.toString(36), userId:user.id,
        name:user.user_metadata?.full_name || user.email || "Student", stage:body.stage,
        overall:Number(body.overall)||0, reading:Number(body.reading)||0, listening:Number(body.listening)||0,
        writing:Number(body.writing)||0, speaking:Number(body.speaking)||0,
        items:Array.isArray(body.items)?body.items.slice(0,24):[],
        recommendations:Array.isArray(body.recommendations)?body.recommendations.slice(0,8):[], createdAt:now
      };
      const { error } = await supabase.from("isomo_assessments").insert(row);
      if (error) throw error;
      return json({saved:true});
    }
    if (route === "/api/journey" && req.method === "GET") {
      const { data, error } = await supabase.from("isomo_journey").select("stage").eq("id",user.id).maybeSingle();
      if (error) throw error;
      return json({stage:data?.stage || "baseline"});
    }
    if (route === "/api/journey" && req.method === "POST") {
      if (!["baseline","skills","midline","endline","complete"].includes(body.stage)) return fail("Invalid learning stage.");
      const { error } = await supabase.from("isomo_journey").upsert({id:user.id,stage:body.stage,updatedAt:now});
      if (error) throw error;
      return json({saved:true,stage:body.stage});
    }
    if (route === "/api/my-report" && req.method === "GET") {
      const [a,b] = await Promise.all([
        supabase.from("isomo_activity").select("*").eq("userId",user.id).order("createdAt",{ascending:false}).limit(100),
        supabase.from("isomo_assessments").select("*").eq("userId",user.id).order("createdAt",{ascending:false}).limit(50)
      ]);
      if (a.error) throw a.error; if (b.error) throw b.error;
      return json({activity:a.data||[],assessments:b.data||[]});
    }
    if (route === "/api/study-submissions" && req.method === "POST") {
      if (isTeacher) return fail("Only student accounts can submit learner practice evidence.",403);
      const { data: profile, error: profileError } = await adminDb.from("isomo_profiles").select("cohort").eq("id",user.id).maybeSingle();
      if (profileError) throw profileError;
      const cohort = String(body.cohort || "");
      if (!cohorts.includes(cohort) || profile?.cohort !== cohort) return fail("Your submission must use your currently assigned cohort. Update your profile or contact your teacher.",403);
      const taskType = String(body.task_type || "");
      const minutes = Number(body.practice_minutes);
      if (!["long_video_practice","skill_checkpoint"].includes(taskType) || ![20,45].includes(minutes)) return fail("Invalid practice task.");
      if ((taskType === "long_video_practice" && minutes !== 45) || (taskType === "skill_checkpoint" && minutes !== 20)) return fail("The required practice duration does not match this task.");
      const screenshotPath = String(body.screenshot_path || "");
      if (taskType === "long_video_practice" && (!screenshotPath.startsWith(user.id + "/") || screenshotPath.length > 300)) return fail("Upload your practice screenshot before submitting.");
      if (screenshotPath && !screenshotPath.startsWith(user.id + "/")) return fail("Evidence must belong to your own account.",403);
      const resourceUrl = String(body.resource_url || "").trim();
      if (resourceUrl && !/^https:\/\//i.test(resourceUrl)) return fail("Resource link must use HTTPS.");
      const skill = String(body.skill || "").trim().slice(0,80);
      if (!skill) return fail("Choose the skill covered by your practice.");
      const { data: saved, error } = await adminDb.from("isomo_study_submissions").insert({
        student_id:user.id, cohort, student_name:String(user.user_metadata?.full_name || user.email || "Student").slice(0,120),
        task_type:taskType, skill, resource_title:String(body.resource_title || "").slice(0,160),
        resource_url:resourceUrl || null, practice_minutes:minutes, reflection:String(body.reflection || "").trim().slice(0,1200),
        screenshot_path:screenshotPath || null
      }).select("id,submitted_at,status").single();
      if (error) throw error;
      return json({saved:true,submission:saved});
    }
    if (route === "/api/study-submissions" && req.method === "GET") {
      if (isTeacher) {
        const cohort = String(url.searchParams.get("cohort") || "");
        if (!cohorts.includes(cohort)) return fail("Select one cohort to view its submissions.");
        const [{data,error},{data:activeRows,error:activeError}] = await Promise.all([
          adminDb.from("isomo_study_submissions").select("*").eq("cohort",cohort).order("submitted_at",{ascending:false}).limit(200),
          adminDb.from("isomo_access_requests").select("user_id").eq("requested_role","student").eq("status","approved").limit(1000)
        ]);
        if (error) throw error;
        if (activeError) throw activeError;
        const activeStudentIds = new Set((activeRows || []).map((row:any)=>row.user_id));
        const submissions = await Promise.all((data || []).filter((row:any)=>activeStudentIds.has(row.student_id)).map(async (row:any) => {
          if (!row.screenshot_path) return {...row,screenshot_url:null};
          const signed = await adminDb.storage.from("study-evidence").createSignedUrl(row.screenshot_path,3600);
          return {...row,screenshot_url:signed.data?.signedUrl || null};
        }));
        return json({submissions});
      }
      const { data, error } = await adminDb.from("isomo_study_submissions").select("id,cohort,task_type,skill,resource_title,practice_minutes,reflection,status,teacher_feedback,submitted_at").eq("student_id",user.id).order("submitted_at",{ascending:false}).limit(50);
      if (error) throw error;
      return json({submissions:data || []});
    }
    if (route === "/api/study-submissions/review" && req.method === "POST") {
      if (!isTeacher) return fail("Teacher access denied.",403);
      const id = String(body.id || "");
      const status = String(body.status || "");
      if (!id || !["reviewed","needs_revision"].includes(status)) return fail("Choose a valid submission and review status.");
      const { data: existing, error: lookupError } = await adminDb.from("isomo_study_submissions").select("id,cohort,student_id").eq("id",id).maybeSingle();
      if (lookupError) throw lookupError;
      if (!existing || (body.cohort && existing.cohort !== body.cohort)) return fail("Submission not found in the selected cohort.",404);
      const {data:activeStudent,error:activeError} = await adminDb.from("isomo_access_requests").select("user_id").eq("user_id",existing.student_id).eq("requested_role","student").eq("status","approved").maybeSingle();
      if (activeError) throw activeError;
      if (!activeStudent) return fail("This student account is in Trash. Restore it before reviewing submissions.",409);
      const { error } = await adminDb.from("isomo_study_submissions").update({status,teacher_feedback:String(body.teacher_feedback || "").trim().slice(0,1200),reviewed_at:new Date().toISOString(),reviewed_by:user.id}).eq("id",id);
      if (error) throw error;
      return json({saved:true});
    }
    if (route === "/api/teacher/overview" && req.method === "GET") {
      if (!isTeacher) return fail("Teacher access denied.",403);
      const selectedCohort = String(url.searchParams.get("cohort") || "");
      if (selectedCohort && !cohorts.includes(selectedCohort)) return fail("Select a valid cohort.");
      if (!isAdmin && !selectedCohort) return fail("Select one cohort to view its private learner records.");
      const names=["isomo_progress","isomo_activity","isomo_assessments","isomo_classes","isomo_members","isomo_profiles","isomo_access_requests"];
      // Supabase's default response cap can silently truncate teacher reports.
      // Fetch in ordered batches until the final partial page so large cohorts
      // and activity histories are not omitted from analytics.
      const fetchAllRows = (table:string,columns="*",order?:string) => fetchAllPages(async (offset,pageSize) => {
        let query=adminDb.from(table).select(columns);
        if (order) query=query.order(order,{ascending:false}).order("id");
        const {data,error}=await query.range(offset,offset+pageSize-1);
        return {data,error};
      },1000);
      const [allProgress,allActivity,allAssessments,classes,allMembers,profiles,accessRows,listeningRows]=await Promise.all([
        ...names.map(n=>fetchAllRows(n)),
        fetchAllRows("isomo_interactive_listening","id,user_id,scenario_id,heard,comprehension_score,recording_seconds,started_at,updated_at,completed_at,summary_score:summary_feedback->score","updated_at"),
      ]);
      const activeStudentIds=new Set(accessRows.filter((a:any)=>a.requested_role==="student" && a.status==="approved").map((a:any)=>a.user_id));
      const cohortMap=new Map(profiles.map(p=>[p.id,p.cohort]));
      const allowedIds=new Set(profiles.filter(p=>activeStudentIds.has(p.id) && (!selectedCohort || p.cohort===selectedCohort)).map(p=>p.id));
      const progress=allProgress.filter((p:any)=>allowedIds.has(p.id));
      const activity=allActivity.filter((a:any)=>allowedIds.has(a.userId)).sort((a,b)=>b.createdAt-a.createdAt);
      const assessments=allAssessments.filter((a:any)=>allowedIds.has(a.userId));
      const members=allMembers.filter((m:any)=>allowedIds.has(m.userId));
      const students=new Map<string,any>();
      for(const m of members) students.set(m.userId,{userId:m.userId,name:m.name||"Student",average:0,skills:{},lastActive:m.joinedAt||null,practiceCount:0,assessments:[]});
      for(const p of progress){
        const vals=Object.entries(p.progress||{}).filter(([k,v]:any)=>!k.startsWith("_")&&typeof v==="number");
        const existing=students.get(p.id);
        students.set(p.id,{...(existing||{}),userId:p.id,name:existing?.name||"Student",average:vals.length?Math.round(vals.reduce((n:number,[,v]:any)=>n+v,0)/vals.length):0,skills:Object.fromEntries(vals),lastActive:p.updatedAt||existing?.lastActive||null,practiceCount:existing?.practiceCount||0,assessments:existing?.assessments||[],satQuest:(p.progress||{}).satQuest?.[p.id]||existing?.satQuest||null,satMaths:(p.progress||{}).satMaths?.[p.id]||existing?.satMaths||null});
      }
      for (const event of activity) {
        const student = students.get(event.userId) || { userId: event.userId, name: event.name || "Student", average: 0, skills: {}, lastActive: null, practiceCount: 0, assessments: [] };
        student.practiceCount++;
        student.lastActive = Math.max(student.lastActive || 0, event.createdAt || 0);
        const attempt = listenTypeAttempt(event);
        if (attempt) {
          student.listenTypeCount = (student.listenTypeCount || 0) + 1;
          student.listenTypeAttempts ||= [];
          if (student.listenTypeAttempts.length < 5) student.listenTypeAttempts.push(attempt);
        }
        students.set(event.userId, student);
      }
      for (const row of listeningRows) {
        if (!allowedIds.has(row.user_id)) continue;
        const student = students.get(row.user_id) || { userId:row.user_id, name:"Student", average:0, skills:{}, lastActive:null, practiceCount:0, assessments:[] };
        student.interactiveListeningAttempts ||= [];
        student.interactiveListeningCompleted = (student.interactiveListeningCompleted || 0) + Number(row.completed_at !== null);
        student.practiceCount += Number(row.completed_at !== null);
        student.lastActive = Math.max(student.lastActive || 0, row.updated_at);
        if (student.interactiveListeningAttempts.length < 5) student.interactiveListeningAttempts.push(listeningReport(row));
        students.set(row.user_id, student);
      }
      for(const a of assessments){const s=students.get(a.userId)||{userId:a.userId,name:a.name||"Student",average:0,skills:{},lastActive:null,practiceCount:0,assessments:[]};s.assessments.push({stage:a.stage,overall:a.overall,reading:a.reading,listening:a.listening,writing:a.writing,speaking:a.speaking,createdAt:a.createdAt,recommendations:a.recommendations||[]});s.lastActive=Math.max(s.lastActive||0,a.createdAt||0);students.set(a.userId,s);}
      const studentRows=Array.from(students.values()).map(s=>{s.assessments.sort((a:any,b:any)=>a.createdAt-b.createdAt);const low=Object.entries(s.skills).filter(([,v]:any)=>v<70).sort((a:any,b:any)=>a[1]-b[1]).map(([k,v])=>({skill:k,score:v}));const baseline=s.assessments.find((a:any)=>a.stage==="baseline");const latest=[...s.assessments].filter((a:any)=>["midline","endline"].includes(a.stage)).pop();return {...s,cohort:cohortMap.get(s.userId)||null,growth:baseline&&latest?latest.overall-baseline.overall:null,supportNeeds:low.slice(0,4)};}).sort((a,b)=>a.average-b.average);
      return json({students:studentRows,activities:activity.slice(0,100),assessments:assessments.sort((a,b)=>b.createdAt-a.createdAt).slice(0,100),classes,memberCount:members.length,activityCount:activity.length,cohort:selectedCohort||"All cohorts"});
    }
    if (route === "/api/classes" && req.method === "POST") {
      if(!isTeacher) return fail("Teacher access denied.",403);
      const className=String(body.className||"").trim().slice(0,100);
      if(!className) return fail("A class name is required.");
      const code=crypto.randomUUID().replace(/-/g,"").slice(0,6).toUpperCase();
      const {error}=await supabase.from("isomo_classes").insert({code,className,ownerId:user.id,ownerName:user.user_metadata?.full_name||user.email||"Teacher",createdAt:now});
      if(error) throw error;
      return json({code,className});
    }
    if (route === "/api/classes" && req.method === "GET") {
      const [owned,memberships]=await Promise.all([
        adminDb.from("isomo_classes").select("*").eq("ownerId",user.id),
        adminDb.from("isomo_members").select("*").eq("userId",user.id)
      ]);
      if(owned.error) throw owned.error; if(memberships.error) throw memberships.error;
      const codes=(memberships.data||[]).map(m=>m.classCode);
      let joined:any[]=[];
      if(codes.length){const q=await adminDb.from("isomo_classes").select("*").in("code",codes);if(q.error)throw q.error;joined=q.data||[];}
      return json({owned:owned.data||[],joined});
    }
    if (route === "/api/classes/join" && req.method === "POST") {
      const code=String(body.code||"").trim().toUpperCase();
      if(!/^[A-Z0-9]{5,8}$/.test(code)) return fail("Enter a valid class code.");
      const {data:klass,error:findError}=await adminDb.from("isomo_classes").select("*").eq("code",code).maybeSingle();
      if(findError) throw findError; if(!klass) return fail("Class not found.",404);
      const {error}=await adminDb.from("isomo_members").upsert({id:code+"_"+user.id,classCode:code,userId:user.id,name:user.user_metadata?.full_name||user.email||"Student",joinedAt:now},{onConflict:"classCode,userId"});
      if(error) throw error;
      return json({joined:true,className:klass.className});
    }
    const classMatch=route.match(/^\/api\/classes\/([A-Z0-9]+)\/report$/);
    if(classMatch && req.method==="GET"){
      if(!isTeacher) return fail("Teacher access denied.",403);
      const code=classMatch[1];
      const {data:klass,error:ke}=await adminDb.from("isomo_classes").select("*").eq("code",code).maybeSingle();
      if(ke) throw ke; if(!klass || klass.ownerId!==user.id) return fail("Class report access denied.",403);
      const {data:members,error:me}=await adminDb.from("isomo_members").select("*").eq("classCode",code);
      if(me) throw me;
      const memberIds=(members||[]).map((m:any)=>m.userId);
      const {data:activeRows,error:activeError}=memberIds.length
        ? await adminDb.from("isomo_access_requests").select("user_id").in("user_id",memberIds).eq("requested_role","student").eq("status","approved")
        : {data:[],error:null};
      if(activeError) throw activeError;
      const activeIds=new Set((activeRows||[]).map((row:any)=>row.user_id));
      const activeMembers=(members||[]).filter((m:any)=>activeIds.has(m.userId));
      const students=await Promise.all(activeMembers.map(async m=>{const {data}=await adminDb.from("isomo_progress").select("progress").eq("id",m.userId).maybeSingle();const vals=Object.values(data?.progress||{}).filter((v:any)=>typeof v==="number") as number[];return {userId:m.userId,name:m.name,average:vals.length?Math.round(vals.reduce((a,b)=>a+b,0)/vals.length):0,mastered:vals.filter(v=>v>=80).length};}));
      return json({className:klass.className,students});
    }
    if (route === "/api/chat/messages" && req.method === "GET") {
      const requested = String(url.searchParams.get("cohort") || "");
      const { data: profile, error: pe } = await adminDb.from("isomo_profiles").select("cohort").eq("id", user.id).maybeSingle();
      if (pe) throw pe;
      const ownCohort = String(profile?.cohort || "");
      const target = isTeacher ? requested : ownCohort;
      if (!cohorts.includes(target) || (!isTeacher && requested && requested !== ownCohort)) return fail("Your cohort chat is not available for this account.",403);
      const { data, error } = await adminDb.from("isomo_chat_messages").select("id,cohort,user_id,sender_name,message,created_at").eq("cohort",target).order("created_at",{ascending:false}).limit(100);
      if (error) throw error;
      return json({messages:(data||[]).reverse(),cohort:target});
    }
    if (route === "/api/chat/messages" && req.method === "POST") {
      if (isTeacher) return fail("Teacher accounts have read-only access to cohort chats.",403);
      const { data: profile, error: pe } = await adminDb.from("isomo_profiles").select("cohort").eq("id", user.id).maybeSingle();
      if (pe) throw pe;
      const ownCohort = String(profile?.cohort || "");
      const target = isAdmin ? String(body.cohort || "") : ownCohort;
      if (!cohorts.includes(target) || (!isAdmin && body.cohort && body.cohort !== ownCohort)) return fail("Your cohort chat is not available for this account.",403);
      const message = String(body.message || "").trim();
      if (!message || message.length > 2000) return fail("Write a message of 1–2000 characters.");
      const { data, error } = await adminDb.from("isomo_chat_messages").insert({cohort:target,user_id:user.id,sender_name:String(user.user_metadata?.full_name || user.user_metadata?.name || user.email || "Scholar").slice(0,120),message}).select("id,cohort,user_id,sender_name,message,created_at").single();
      if (error) throw error;
      return json({message:data});
    }

    const projectCategories = ["Science","Psychology","Community","Economics","DIY","Technology","Environment","Business","Arts & Design","Health","Agriculture","Humanities"];
    const projectSubcategories: Record<string,string[]> = {
      "Science":["Biology","Chemistry","Physics","Mathematics","Engineering","Astronomy","Earth science","Computer science","Robotics","Biotechnology"],
      "Psychology":["Cognitive psychology","Social psychology","Developmental psychology","Educational psychology","Behaviour"],
      "Community":["Public health","Education","Civic engagement","Community research","Social impact"],
      "Economics":["Microeconomics","Macroeconomics","Entrepreneurship","Personal finance","Development economics"],
      "DIY":["Woodworking","Electronics","Crafts","Repair","Home projects","Prototyping"],
      "Technology":["Web development","App development","AI and data","Cybersecurity","Digital media"],
      "Environment":["Climate","Conservation","Water","Waste management","Renewable energy"],
      "Business":["Marketing","Product design","Operations","Social enterprise"],
      "Arts & Design":["Visual arts","Writing","Music","Photography","Fashion"],
      "Health":["Nutrition","Wellbeing","Health education","Medical innovation"],
      "Agriculture":["Crop science","Livestock","Agri-tech","Food systems"],
      "Humanities":["History","Languages","Philosophy","Culture"]
    };
    const syncProjectTeachers = async (projectId:string) => {
      const {data:teachers,error:te}=await adminDb.from("isomo_access_requests").select("user_id").eq("status","approved").in("requested_role",["teacher","admin"]).limit(500);
      if(te) throw te;
      if(teachers?.length){
        const rows=teachers.map((t:any)=>({project_id:projectId,user_id:t.user_id,role:"teacher"}));
        const {error}=await adminDb.from("isomo_project_members").upsert(rows,{onConflict:"project_id,user_id",ignoreDuplicates:true});
        if(error) throw error;
      }
    };
    const projectAccess = async (projectId:string) => {
      const {data:membership,error}=await adminDb.from("isomo_project_members").select("role").eq("project_id",projectId).eq("user_id",user.id).maybeSingle();
      if(error) throw error;
      return membership?.role || null;
    };
    if(route==="/api/projects/categories" && req.method==="GET") return json({categories:projectCategories,subcategories:projectSubcategories});
    if(route==="/api/projects" && req.method==="GET"){
      const {data:owned,error:oe}=await adminDb.from("isomo_projects").select("*").eq("owner_id",user.id).order("updated_at",{ascending:false}).limit(100);
      if(oe) throw oe;
      if(isTeacher){
        const {data:groupProjects,error:ge}=await adminDb.from("isomo_projects").select("id").eq("project_type","group").limit(500);
        if(ge) throw ge;
        for(const p of (groupProjects||[])) await syncProjectTeachers(p.id);
      }
      const {data:memberships,error:me}=await adminDb.from("isomo_project_members").select("project_id,role").eq("user_id",user.id).limit(500);
      if(me) throw me;
      const ids=Array.from(new Set((memberships||[]).map((m:any)=>m.project_id)));
      let joined:any[]=[];
      if(ids.length){const {data,error}=await adminDb.from("isomo_projects").select("*").in("id",ids).order("updated_at",{ascending:false}).limit(200);if(error)throw error;joined=data||[];}
      const all=Array.from(new Map([...(owned||[]),...joined].map((p:any)=>[p.id,p])).values());
      const projects=await Promise.all(all.map(async (p:any)=>{
        const [members,tasks]=await Promise.all([
          adminDb.from("isomo_project_members").select("user_id,role,joined_at").eq("project_id",p.id),
          adminDb.from("isomo_project_tasks").select("id,status").eq("project_id",p.id)
        ]);
        if(members.error) throw members.error;if(tasks.error)throw tasks.error;
        return {...p,members:members.data||[],task_count:(tasks.data||[]).length,done_count:(tasks.data||[]).filter((t:any)=>t.status==="done").length,viewer_role:(memberships||[]).find((m:any)=>m.project_id===p.id)?.role||"owner"};
      }));
      return json({projects,categories:projectCategories,subcategories:projectSubcategories});
    }
    if(route==="/api/projects" && req.method==="POST"){
      const title=String(body.title||"").trim().slice(0,140);
      const description=String(body.description||"").trim().slice(0,2500);
      const category=String(body.category||"");
      const subcategory=String(body.subcategory||"");
      const projectType=String(body.project_type||"");
      if(title.length<3 || !projectCategories.includes(category) || !(projectSubcategories[category]||[]).includes(subcategory) || !["individual","group"].includes(projectType)) return fail("Complete the project title, category, subject area and project type.");
      const {data:project,error}=await adminDb.from("isomo_projects").insert({title,description,category,subcategory,project_type:projectType,owner_id:user.id}).select("*").single();
      if(error) throw error;
      const {error:memberError}=await adminDb.from("isomo_project_members").insert({project_id:project.id,user_id:user.id,role:"owner"});
      if(memberError) throw memberError;
      if(projectType==="group") await syncProjectTeachers(project.id);
      return json({project:{...project,members:[{user_id:user.id,role:"owner"}],task_count:0,done_count:0}});
    }
    const projectDetail=route.match(/^\/api\/projects\/([0-9a-f-]+)$/i);
    if(projectDetail && req.method==="GET"){
      const id=projectDetail[1];let role=await projectAccess(id);
      if(!role) return fail("This project is private. You must be a member of this project.",403);
      const {data:project,error:pe}=await adminDb.from("isomo_projects").select("*").eq("id",id).maybeSingle();
      if(pe)throw pe;if(!project)return fail("Project not found.",404);
      if(project.project_type==="group" && isTeacher) await syncProjectTeachers(id);
      const [members,tasks,updates]=await Promise.all([
        adminDb.from("isomo_project_members").select("user_id,role,joined_at").eq("project_id",id).order("joined_at"),
        adminDb.from("isomo_project_tasks").select("*").eq("project_id",id).order("created_at"),
        adminDb.from("isomo_project_updates").select("*").eq("project_id",id).order("created_at",{ascending:false}).limit(100)
      ]);
      if(members.error)throw members.error;if(tasks.error)throw tasks.error;if(updates.error)throw updates.error;
      return json({project:{...project,viewer_role:role},members:members.data||[],tasks:tasks.data||[],updates:updates.data||[]});
    }
    const projectMembers=route.match(/^\/api\/projects\/([0-9a-f-]+)\/members$/i);
    if(projectMembers && req.method==="POST"){
      const id=projectMembers[1];const role=await projectAccess(id);
      const {data:project,error:pe}=await adminDb.from("isomo_projects").select("project_type,owner_id").eq("id",id).maybeSingle();
      if(pe)throw pe;if(!project)return fail("Project not found.",404);
      if(role!=="owner" || project.project_type!=="group")return fail("Only the group project owner can invite members.",403);
      const email=String(body.email||"").trim().toLowerCase();
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail("Enter the email address used by the student's approved ISOMO account.");
      const {data:invite,error:ie}=await adminDb.from("isomo_access_requests").select("user_id,email,requested_role,status").eq("email",email).eq("requested_role","student").eq("status","approved").maybeSingle();
      if(ie)throw ie;if(!invite)return fail("No approved student account was found for that email address.",404);
      const {error}=await adminDb.from("isomo_project_members").upsert({project_id:id,user_id:invite.user_id,role:"member"},{onConflict:"project_id,user_id"});
      if(error)throw error;
      return json({added:true});
    }
    const projectTasks=route.match(/^\/api\/projects\/([0-9a-f-]+)\/tasks$/i);
    if(projectTasks && req.method==="POST"){
      const id=projectTasks[1];const role=await projectAccess(id);
      if(!role)return fail("This project is private.",403);
      const title=String(body.title||"").trim().slice(0,180);
      if(title.length<2)return fail("Enter a task title.");
      const assignee=body.assignee_id?String(body.assignee_id):null;
      if(assignee){const {data:m,error}=await adminDb.from("isomo_project_members").select("user_id").eq("project_id",id).eq("user_id",assignee).maybeSingle();if(error)throw error;if(!m)return fail("Tasks can only be assigned to project members.");}
      const {data:task,error}=await adminDb.from("isomo_project_tasks").insert({project_id:id,title,description:String(body.description||"").trim().slice(0,1200),status:"todo",priority:["low","medium","high"].includes(body.priority)?body.priority:"medium",assignee_id:assignee,due_date:body.due_date||null,created_by:user.id}).select("*").single();
      if(error)throw error;await adminDb.from("isomo_projects").update({updated_at:new Date().toISOString()}).eq("id",id);
      return json({task});
    }
    const taskStatus=route.match(/^\/api\/projects\/tasks\/([0-9a-f-]+)$/i);
    if(taskStatus && req.method==="POST"){
      const taskId=taskStatus[1];const {data:task,error:te}=await adminDb.from("isomo_project_tasks").select("project_id,assignee_id,created_by").eq("id",taskId).maybeSingle();
      if(te)throw te;if(!task)return fail("Task not found.",404);
      const role=await projectAccess(task.project_id);if(!role)return fail("This project is private.",403);
      const status=String(body.status||"");if(!["todo","doing","done"].includes(status))return fail("Choose a valid task status.");
      if(!["owner","teacher"].includes(role) && task.assignee_id!==user.id && task.created_by!==user.id)return fail("You can only update tasks assigned to you or created by you.",403);
      const {error}=await adminDb.from("isomo_project_tasks").update({status}).eq("id",taskId);if(error)throw error;
      await adminDb.from("isomo_projects").update({updated_at:new Date().toISOString()}).eq("id",task.project_id);
      return json({saved:true});
    }
    const projectUpdates=route.match(/^\/api\/projects\/([0-9a-f-]+)\/updates$/i);
    if(projectUpdates && req.method==="POST"){
      const id=projectUpdates[1];const role=await projectAccess(id);if(!role)return fail("This project is private.",403);
      const message=String(body.body||"").trim().slice(0,3000);if(!message)return fail("Write an update before posting.");
      const {data:update,error}=await adminDb.from("isomo_project_updates").insert({project_id:id,user_id:user.id,body:message}).select("*").single();
      if(error)throw error;return json({update});
    }
    const projectStatus=route.match(/^\/api\/projects\/([0-9a-f-]+)\/status$/i);
    if(projectStatus && req.method==="POST"){
      const id=projectStatus[1];const role=await projectAccess(id);if(!["owner","teacher"].includes(role))return fail("Only the project owner or an enrolled teacher can change project status.",403);
      const status=String(body.status||"");if(!["planning","active","review","completed"].includes(status))return fail("Choose a valid project status.");
      const {error}=await adminDb.from("isomo_projects").update({status,updated_at:new Date().toISOString()}).eq("id",id);if(error)throw error;return json({saved:true});
    }
    return fail("Endpoint not found.",404);
  } catch (err) {
    console.error("ISOMO API error",err);
    return fail("The service could not complete this request. Please try again.",500);
  }
});
