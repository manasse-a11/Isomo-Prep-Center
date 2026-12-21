export type CourseOutcome = {title:string; verified:boolean};
export type LearnerCourse = {
 id?:string; pathway:string; title:string; milestone:string; due_date:string|null;
 outcomes:CourseOutcome[]; feedback:string; revision_requested:boolean;
 portfolio_title:string; portfolio_url:string; word_target:number; destination:string; updated_at?:string;
};
export type Review = {id:string; skill:string; resource_title:string; status:string; teacher_feedback:string; submitted_at:string; reviewed_at?:string};
export type DashboardData = {courses:LearnerCourse[]; submissions:Review[]; projectDeadlines?:{id:string;title:string;project:string;due_date:string}[];languageCourses?:{code:string;title:string;completed:number;total:number;nextLevel:number|null}[]; writing:{words:number;timedWords:number;seconds:number;pace:number|null}};
