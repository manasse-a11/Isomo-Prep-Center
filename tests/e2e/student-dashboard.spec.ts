import {test,expect} from '@playwright/test';

const user={id:'b0ffaf52-759a-45e2-b915-1d10345052ca',email:'learner@example.test',aud:'authenticated',role:'authenticated',user_metadata:{full_name:'Test Learner'}};
const progress={_det_baseline:{skippedAt:'2026-12-01'},'read-select':70,'writing-sample':85};
const course={id:'course-1',title:'Academic Writing',pathway:'College preparation',milestone:'Revise evidence paragraph',due_date:'2027-01-10',outcomes:[{title:'Write a claim',verified:true},{title:'Develop supporting evidence',verified:false}],feedback:'Add a concrete example to your paragraph.',revision_requested:true,portfolio_title:'First academic essay',portfolio_url:'https://example.test/essay',word_target:1000,destination:'Learning library',updated_at:'2026-12-20T12:00:00Z'};
async function openDashboard(page:any,mode:'populated'|'empty'|'failure'='populated'){
 await page.addInitScript(({user})=>{const session={access_token:'test-token',refresh_token:'test-refresh',token_type:'bearer',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,user};for(const project of ['isomo-e2e','test-project'])localStorage.setItem('sb-'+project+'-auth-token',JSON.stringify(session));},{user});
 await page.route('**/auth/v1/user',(route:any)=>route.fulfill({json:user}));
 await page.route('**/functions/v1/isomo-api/**',async (route:any)=>{
  const path=new URL(route.request().url()).pathname.split('/isomo-api')[1];
  if(path==='/api/student-dashboard'){
   if(mode==='failure')return route.fulfill({status:503,json:{error:'Unavailable'}});
   return route.fulfill({json:{courses:mode==='empty'?[]:[course],submissions:mode==='empty'?[]:[{id:'s1',skill:'Writing',resource_title:'Practice reflection',status:'needs_revision',teacher_feedback:'Clarify your reflection.',submitted_at:'2026-12-19T12:00:00Z'}],projectDeadlines:mode==='empty'?[]:[{id:'project-task',title:'Submit project outline',project:'Community research',due_date:'2027-01-08'}],languageCourses:mode==='empty'?[]:[{code:'fr',title:'French',completed:8,total:100,nextLevel:9}],writing:{words:mode==='empty'?0:600,timedWords:300,seconds:1800,pace:mode==='empty'?null:600}}});
  }
  const payloads:Record<string,unknown>={'/api/access/status':{status:'approved',role:'student',cohort:'Cohort I'},'/api/profile':{cohort:'Cohort I'},'/api/journey':{stage:'skills'},'/api/progress':{progress},'/api/my-report':{assessments:[]},'/api/announcements':{announcements:[]},'/api/assignments':{assignments:[]},'/api/vocabulary':{words:[]},'/api/listen-type/history':{attempts:[]},'/api/interactive-listening':{attempts:[]}};
  await route.fulfill({json:payloads[path]||{}});
 });
 await page.goto('/');
 await expect(page.getByRole('heading',{name:/Learn with purpose/i})).toBeVisible();
 const mobile=page.getByRole('button',{name:'Open Progress',exact:true});
 if(await mobile.isVisible()) await mobile.click();
 else {await page.getByRole('button',{name:'Open all sections',exact:true}).click();await page.locator('.mobile-full-menu').getByRole('button',{name:'My dashboard',exact:true}).click();}
 await expect(page.getByRole('heading',{name:'My Dashboard',exact:true})).toBeVisible();
}
test('student dashboard shows real course verification, revision priority and writing metrics at 360px',async({page},testInfo)=>{
 await page.setViewportSize({width:360,height:800});
 await openDashboard(page);
 const overview=page.locator('.dashboard-overview');
 await expect(overview.getByText('50%',{exact:true}).first()).toBeVisible();
 await expect(overview.getByText('60%',{exact:true})).toBeVisible();
 await expect(overview.getByText('2 open revisions')).toBeVisible();
 await expect(overview.getByText('First academic essay')).toBeVisible();
 await expect(overview.getByText('Jan 10, 2027').first()).toBeVisible();
 await expect(overview.getByText('Submit project outline')).toBeVisible();
 await expect(overview.getByText('8/100 levels practiced')).toBeVisible();
 await expect(overview.getByText('Add a concrete example to your paragraph.')).toBeVisible();
 await page.getByRole('button',{name:'View feedback'}).click();
 await expect(page.locator('#dashboard-feedback')).toBeFocused();
 await overview.getByText('View learning outcomes').click();
 await expect(overview.getByText('Develop supporting evidence')).toBeVisible();
 for(const width of [360,768,1440]){
  await page.setViewportSize({width,height:900});
  expect(await overview.evaluate((el:HTMLElement)=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:testInfo.outputPath(`dashboard-${width}.png`),fullPage:true});
 }
});
test('new learner sees honest empty states rather than fabricated results',async({page})=>{
 await openDashboard(page,'empty');
 await expect(page.getByText('No course outcomes assigned yet.')).toBeVisible();
 await expect(page.getByText('No pending deadlines.')).toBeVisible();
 await expect(page.getByText('No writing target assigned yet.')).toBeVisible();
 await expect(page.getByText('No staff feedback yet.',{exact:false})).toBeVisible();
});
test('failed dashboard request preserves practice and offers retry',async({page})=>{
 await openDashboard(page,'failure');
 await expect(page.getByRole('alert')).toContainText('could not be loaded');
 await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'DET preparation',exact:true})).toBeVisible();
});
