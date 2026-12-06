import React from 'react';
import './IsomoHome.css';

type IsomoHomeProps = {
  user: { name?: string; email?: string };
  cohort?: string;
  progress?: Record<string, unknown>;
  history?: Array<Record<string, any>>;
  assignedMaterials?: Array<Record<string, any>>;
  onNavigate: (section: string) => void;
};

const formatDate = (value: unknown) => {
  if (!value) return '';
  const date = new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

export default function IsomoHome({
  user,
  cohort = '',
  progress = {},
  history = [],
  assignedMaterials = [],
  onNavigate,
}: IsomoHomeProps) {
  const firstName = (user?.name || user?.email || 'Scholar').trim().split(/[\s@]+/)[0] || 'Scholar';
  const completed = history.length;
  const practiced = Object.entries(progress).filter(([key, value]) =>
    !key.startsWith('_') && typeof value === 'number' && Number.isFinite(value) && value > 0
  ).length;
  const latest = history[0];
  const score = latest?.overall ?? latest?.score;
  const scoreScale = String(latest?.scoringMethod || '').includes('percentage') || latest?.overall == null ? 100 : 160;
  const assignmentList = assignedMaterials.filter(item => item && item.title).slice(0, 3);

  return (
    <div className="ih-page">
      <section className="ih-welcome">
        <div className="ih-welcome-copy">
          <span className="ih-kicker">ISOMO PREP CENTER</span>
          <h1>Good to see you, <span>{firstName}.</span></h1>
          <p>Your learning journey is built one thoughtful practice session at a time. Choose where you want to make progress today.</p>
          <div className="ih-welcome-actions">
            <button type="button" className="ih-button ih-button-primary" onClick={() => onNavigate('DET')}>Continue learning <span aria-hidden="true">→</span></button>
            <button type="button" className="ih-button ih-button-quiet" onClick={() => onNavigate('My dashboard')}>View progress</button>
          </div>
        </div>
        <div className="ih-welcome-mark" aria-hidden="true"><span>I</span><small>CURIOUS<br/>KIND<br/>ENGAGED</small></div>
      </section>

      <section className="ih-overview" aria-label="Your learning overview">
        <article className="ih-stat">
          <span className="ih-stat-label">LATEST PRACTICE</span>
          <strong>{score == null ? '—' : score}<small>{score == null ? 'No result yet' : ` / ${scoreScale}`}</small></strong>
          <p>{latest ? 'Most recent saved assessment' : 'Your first result will appear here'}</p>
        </article>
        <article className="ih-stat">
          <span className="ih-stat-label">SKILLS PRACTISED</span>
          <strong>{practiced}</strong>
          <p>Skills with a saved practice result</p>
        </article>
        <article className="ih-stat">
          <span className="ih-stat-label">ASSESSMENTS COMPLETED</span>
          <strong>{completed}</strong>
          <p>Saved assessment records</p>
        </article>
        <article className="ih-stat">
          <span className="ih-stat-label">YOUR COHORT</span>
          <strong className="ih-cohort-value">{cohort || '—'}</strong>
          <p>{cohort ? 'Your learning community' : 'Cohort not assigned yet'}</p>
        </article>
      </section>

      <section className="ih-section">
        <div className="ih-section-heading">
          <div><span className="ih-kicker">YOUR LEARNING SPACE</span><h2>Where would you like to grow?</h2></div>
          <span className="ih-section-note">Choose a pathway</span>
        </div>
        <div className="ih-pathways">
          <button type="button" className="ih-pathway ih-pathway-featured" onClick={() => onNavigate('DET')}>
            <span className="ih-pathway-index">01 / ENGLISH PROFICIENCY</span>
            <strong>DET preparation</strong>
            <span>Build the reading, writing, listening and speaking skills behind confident communication.</span>
            <b>Explore DET <i aria-hidden="true">↗</i></b>
          </button>
          <button type="button" className="ih-pathway" onClick={() => onNavigate('SAT World')}>
            <span className="ih-pathway-index">02 / UNIVERSITY READINESS</span>
            <strong>SAT World</strong>
            <span>Strengthen academic reading, writing, mathematics and vocabulary.</span>
            <b>Explore SAT <i aria-hidden="true">↗</i></b>
          </button>
          <button type="button" className="ih-pathway" onClick={() => onNavigate('Study toolkit')}>
            <span className="ih-pathway-index">03 / LEARNING RESOURCES</span>
            <strong>Study toolkit</strong>
            <span>Use guided lessons and learning resources to prepare before you practise.</span>
            <b>Open toolkit <i aria-hidden="true">↗</i></b>
          </button>
          <button type="button" className="ih-pathway" onClick={() => onNavigate('Game Zone')}>
            <span className="ih-pathway-index">04 / LEARN THROUGH PLAY</span>
            <strong>Game Zone</strong>
            <span>Build focus and sharpen skills through interactive learning challenges.</span>
            <b>Enter Game Zone <i aria-hidden="true">↗</i></b>
          </button>
        </div>
      </section>

      <section className="ih-section ih-assignment-section">
        <div className="ih-section-heading">
          <div><span className="ih-kicker">TEACHER GUIDANCE</span><h2>Next from your teacher</h2></div>
        </div>
        {assignmentList.length ? (
          <div className="ih-assignments">
            {assignmentList.map((item, index) => (
              <a className="ih-assignment" href={item.url || undefined} key={item.id || item.title} target={item.url ? '_blank' : undefined} rel={item.url ? 'noreferrer' : undefined}>
                <span className="ih-assignment-number">0{index + 1}</span>
                <span className="ih-assignment-copy"><small>{item.cohort || 'ASSIGNED RESOURCE'}</small><strong>{item.title}</strong><span>{item.description || 'Open the material shared by your teacher.'}</span></span>
                <b>{item.url ? 'Open ↗' : 'View details'}</b>
              </a>
            ))}
          </div>
        ) : (
          <div className="ih-empty">
            <span className="ih-empty-mark" aria-hidden="true">＋</span>
            <div><strong>No new assignment yet</strong><p>When your teacher shares a learning resource, it will appear here.</p></div>
          </div>
        )}
      </section>

      <footer className="ih-footer"><span>ISOMO ACADEMY · PREP CENTER</span><span>CURIOUS. KIND. ENGAGED.</span></footer>
    </div>
  );
}
