import {useState} from 'react';
import {ArrowLeft,BookOpen,Download,ExternalLink,FileText} from 'lucide-react';
const tests=[6,7,8,9,10,11].map(n=>({n,pdf:`https://satsuite.collegeboard.org/media/pdf/sat-practice-test-${n}-digital.pdf`,scoring:`https://satsuite.collegeboard.org/media/pdf/scoring-sat-practice-test-${n}-digital.pdf`,answers:`https://satsuite.collegeboard.org/media/pdf/sat-practice-test-${n}-answers-digital.pdf`}));
export default function SATOfficialTests({onBack}:{onBack:()=>void}){
 const [preview,setPreview]=useState<{n:number;url:string}|null>(null);
 return <main className="page sat-maths-page">
  <div className="sat-maths-top"><button className="btn outline" onClick={onBack}><ArrowLeft size={16}/> SAT World</button><span className="sat-maths-kicker"><FileText size={16}/> COLLEGE BOARD · OFFICIAL TESTS</span></div>
  <header className="sat-maths-hero"><div><span className="sat-maths-eyebrow">FREE RELEASED PRACTICE</span><h1>Choose an official SAT practice test.</h1><p>Select a test below to open its actual paper. Preview it here first, or download the PDF and work through it under timed conditions.</p></div><div className="sat-maths-hero-icon"><FileText size={40}/></div></header>
  <section className="sat-maths-resource"><div className="sat-maths-resource-heading"><div><h2>Available full-length tests</h2><p>Official College Board paper tests, with separate scoring guides and answer explanations.</p></div></div>
   <div className="sat-maths-paper-grid">{tests.map(t=><article className="sat-maths-paper" key={t.n}><strong>Practice Test {t.n}</strong><small>Official College Board · Full-length digital SAT paper</small><div><button onClick={()=>setPreview({n:t.n,url:t.pdf})}><BookOpen size={14}/> Open test</button><a href={t.pdf} target="_blank" rel="noreferrer"><Download size={14}/> Download</a></div><div className="sat-maths-paper-links"><a href={t.scoring} target="_blank" rel="noreferrer">Scoring guide</a><a href={t.answers} target="_blank" rel="noreferrer">Answer explanations</a></div></article>)}</div>
   <div className="sat-maths-external"><a href="https://bluebook.collegeboard.org/students/practice" target="_blank" rel="noreferrer"><ExternalLink size={14}/> Open Bluebook to choose an official adaptive digital test</a><a href="https://satsuite.collegeboard.org/practice/practice-tests/paper" target="_blank" rel="noreferrer"><ExternalLink size={14}/> Check College Board for the latest official test releases</a></div>
  </section>
  {preview&&<div className="sat-maths-modal" role="dialog" aria-modal="true" aria-label={'SAT Practice Test '+preview.n}><div className="sat-maths-modal-head"><strong>Official SAT Practice Test {preview.n}</strong><div><a href={preview.url} target="_blank" rel="noreferrer"><Download size={15}/> Download PDF</a><button onClick={()=>setPreview(null)} aria-label="Close preview">✕</button></div></div><iframe src={preview.url} title={'SAT Practice Test '+preview.n+' PDF preview'}/></div>}
 </main>;
}
