import { useEffect, useRef, useState, type RefObject } from 'react';
import { ArrowRight, Headphones, Mic, Square } from 'lucide-react';
import { api } from './lib';
import './interactiveListeningPractice.css';

type Segment = { id: string; title: string; speakers: number[] };
type Question = { id: string; prompt: string; options: string[] };
type Scenario = { id: string; title: string; context: string; level: string; speakers: string[]; objectives: string[]; segments: Segment[]; questions: Question[] };
export type ListeningReport = {
  id: string;
  scenarioId: string;
  title: string;
  level: string;
  listened: number;
  segments: number;
  comprehensionScore: number | null;
  summaryScore: number | null;
  summaryStatus: 'unfinished' | 'pending' | 'assessed';
  overall: number | null;
  startedAt: number;
  completedAt: number | null;
  durationSeconds: number | null;
  elapsedSeconds: number;
};
type Attempt = ListeningReport & {
  heard: string[];
  selections: Record<string, number>;
  summaryStartedAt: number | null;
  feedback: { id: string; answer: number; explanation: string; selected: number }[] | null;
  summaryFeedback: { score: number; feedback: string; criteria: Record<string, number>; strengths: string[]; improvements: string[] } | null;
};
type AttemptResponse = { attempt: Attempt; serverTime: number };
const endpoint = '/api/interactive-listening';
const duration = 90_000;
const answerLimit = 1_980_000;

function stamp(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function ListeningResultLine({ report }: { report: ListeningReport }) {
  return <span>
    {report.listened}/{report.segments} parts · {report.completedAt ? 'Complete' : 'Incomplete'}
    {report.comprehensionScore !== null && ' · Comprehension ' + report.comprehensionScore + '%'}
    {' · Summary ' + (report.summaryScore !== null ? report.summaryScore + '%' : report.summaryStatus === 'pending' ? 'pending assessment' : 'unfinished')}
    {report.overall !== null && ' · Overall ' + report.overall + '%'}
    {report.completedAt && ' · ' + new Date(report.completedAt).toLocaleDateString() + ' · ' + stamp(report.elapsedSeconds)}
  </span>;
}

function SegmentAudio({ segment, onEnded }: { segment: Segment; onEnded: () => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const player = audio.current;
    return () => { player?.pause(); };
  }, []);
  return <>
    <audio ref={audio} controls preload="metadata" aria-label={'Play ' + segment.title}
      src={import.meta.env.BASE_URL + 'interactive-listening-audio/' + segment.id + '.wav'}
      onEnded={onEnded} onError={() => setError(true)} />
    {error && <p role="alert">The clip could not load. Check your connection and <button className="btn outline" onClick={() => { setError(false); audio.current?.load(); }}>reload audio</button>.</p>}
  </>;
}

type Capture = { blob: Blob; seconds: number };

function encodeRecording(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('The recording could not be read. Try recording again.'));
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(blob);
  });
}

function SummaryRecorder({ startedAt, offset, busy, startTimer, submit }: {
  startedAt: number | null; offset: number; busy: boolean; startTimer: () => void; submit: (capture: Capture) => void;
}) {
  const deadline = startedAt === null ? null : startedAt + duration;
  const remaining = () => deadline === null ? 90 : Math.min(90, Math.max(0, Math.ceil((deadline - Date.now() - offset) / 1000)));
  const [seconds, setSeconds] = useState(remaining);
  const [elapsed, setElapsed] = useState(0);
  const [capture, setCapture] = useState<Capture | null>(null);
  const [preview, setPreview] = useState('');
  const [recording, setRecording] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState('');
  const active = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const live = useRef(true);
  const started = useRef(0);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      if (active.current?.state === 'recording') active.current.stop();
      stream.current?.getTracks().forEach(track => track.stop());
    };
  }, []);

  useEffect(() => {
    const tick = () => {
      setSeconds(remaining());
      if (active.current?.state === 'recording') {
        setElapsed(Math.min(90, Math.floor((performance.now() - started.current) / 1000)));
        if (deadline !== null && Date.now() + offset >= deadline) active.current.stop();
      }
    };
    tick();
    if (deadline === null) return;
    const timer = window.setInterval(tick, 150);
    return () => window.clearInterval(timer);
  }, [deadline, offset]);

  useEffect(() => {
    if (!capture) { setPreview(''); return; }
    const src = URL.createObjectURL(capture.blob);
    setPreview(src);
    return () => URL.revokeObjectURL(src);
  }, [capture]);

  const record = async () => {
    if (requesting || recording || deadline === null || !remaining()) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('This browser cannot record audio here. Try a current browser on a secure connection.');
      return;
    }
    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) { setError('This browser has no supported audio recording format. Try another browser.'); return; }
    setRequesting(true);
    setError('');
    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!live.current || Date.now() + offset >= deadline) {
        input.getTracks().forEach(track => track.stop());
        return;
      }
      stream.current = input;
      const recorder = new MediaRecorder(input, { mimeType, audioBitsPerSecond: 64_000 });
      active.current = recorder;
      const chunks: Blob[] = [];
      let failed = false;
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => {
        failed = true;
        input.getTracks().forEach(track => track.stop());
        if (live.current) { setRecording(false); setError('Recording was interrupted. Try again if time remains.'); }
      };
      recorder.onstop = () => {
        input.getTracks().forEach(track => track.stop());
        if (active.current === recorder) active.current = null;
        if (!live.current) return;
        setRecording(false);
        const length = Math.min(90, (performance.now() - started.current) / 1000);
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType });
        if (failed) return;
        if (blob.size > answerLimit) { setError('The recording is too large. Try a shorter recording if time remains.'); return; }
        if (length < 1 || blob.size < 384) { setError('Record at least one second of audio before submitting.'); return; }
        setCapture({ blob, seconds: length });
      };
      started.current = performance.now();
      recorder.start(250);
      setCapture(null);
      setElapsed(0);
      setRecording(true);
    } catch (cause) {
      stream.current?.getTracks().forEach(track => track.stop());
      if (live.current) {
        setError(cause instanceof DOMException && cause.name === 'NotAllowedError'
          ? 'Microphone access was denied. Allow it in your browser settings, then try again if time remains.'
          : 'The microphone could not start. Check that a microphone is connected and available.');
      }
    } finally {
      if (live.current) setRequesting(false);
    }
  };

  return <div className="il-summary">
    <h2>Summarise the conversation</h2>
    <p>Based on the conversation you have just heard, explain briefly what the conversation was about. Include the main topic, the important points discussed, and the outcome or decision reached by the speakers.</p>
    <p className="il-clock"><span>Time remaining</span> <strong aria-label={seconds + ' seconds remaining'}>{stamp(seconds)}</strong></p>
    {startedAt === null ? <button className="btn primary" disabled={busy} onClick={startTimer}>Start 90-second timer</button> : <>
      <p className="hint">The 90 seconds cover preparation and recording. You can preview and submit after time ends.</p>
      <div className="il-actions">
        {recording
          ? <button className="btn outline" onClick={() => active.current?.state === 'recording' && active.current.stop()}><Square size={16} /> Stop recording</button>
          : <button className="btn outline" disabled={!seconds || requesting || busy} onClick={record}><Mic size={16} /> {requesting ? 'Requesting microphone…' : capture ? 'Record again' : 'Start recording'}</button>}
        {recording && <span>Recording · {stamp(elapsed)}</span>}
      </div>
      {preview && capture && <div className="il-summary-review">
        <p>Recording duration · {stamp(Math.round(capture.seconds))}</p>
        <audio src={preview} controls aria-label="Preview your summary recording" />
        <button className="btn primary" disabled={busy || recording} onClick={() => submit(capture)}>Submit recording</button>
      </div>}
      {!seconds && !capture && !recording && <p role="status">Time has ended. You can leave this attempt incomplete or start a fresh attempt from the scenario list.</p>}
    </>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

function LeaveConfirmation({ items, cancel, leave }: { items: string[]; cancel: () => void; leave: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="il-dialog" aria-labelledby="il-leave-title" onCancel={event => { event.preventDefault(); cancel(); }}>
    <h2 id="il-leave-title">Leave this scenario?</h2>
    <p>Your saved progress will be here when you return. This attempt will remain incomplete.</p>
    <ul>{items.map(item => <li key={item}>{item}</li>)}</ul>
    <div className="il-actions">
      <button className="btn outline" autoFocus onClick={cancel}>Return to activity</button>
      <button className="btn primary" onClick={leave}>Continue anyway</button>
    </div>
  </dialog>;
}

export default function InteractiveListeningPractice({ exitGuard, onContinue, onScore }: {
  exitGuard: RefObject<((next: () => void) => boolean) | null>;
  onContinue: () => void; onScore: (score: number) => void;
}) {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [attempts, setAttempts] = useState<ListeningReport[]>([]);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [segmentIndex, setSegmentIndex] = useState(0);
  const [showQuestions, setShowQuestions] = useState(false);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [savedAudio, setSavedAudio] = useState('');
  const lock = useRef(false);
  const exitDestination = useRef<(() => void) | null>(null);
  const live = useRef(true);
  const startingIds = useRef(new Map<string, string>());
  const synced = useRef(new Set<string>());

  const accept = ({ attempt: next, serverTime }: AttemptResponse) => {
    if (!live.current) return;
    setOffset(serverTime - Date.now());
    setAttempt(next);
    setAttempts(rows => [next, ...rows.filter(item => item.id !== next.id)]);
    if (next.overall !== null && !synced.current.has(next.id)) {
      synced.current.add(next.id);
      onScore(next.overall);
    }
  };

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(endpoint, AbortSignal.timeout(30_000));
      if (!live.current) return;
      setScenarios(data.scenarios);
      setAttempts(data.attempts);
    } catch (cause) {
      if (live.current) setError(cause instanceof Error ? cause.message : 'Could not load the scenarios.');
    } finally {
      if (live.current) setLoading(false);
    }
  };

  useEffect(() => {
    live.current = true;
    void load();
    return () => { live.current = false; };
  }, []);

  const perform = async (operation: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await operation();
    } catch (cause) {
      if (live.current) setError(cause instanceof Error ? cause.message : 'Could not save your progress. Try again.');
    } finally {
      lock.current = false;
      if (live.current) setBusy(false);
    }
  };
  const request = async (id: string, action: string, values: Record<string, unknown> = {}) => {
    const { data } = await api.post(endpoint + '/attempt', { id, action, ...values }, AbortSignal.timeout(30_000));
    accept(data);
    return data.attempt as Attempt;
  };
  const act = (action: string, values?: Record<string, unknown>) => {
    if (attempt) void perform(async () => { await request(attempt.id, action, values); });
  };
  const open = (scenario: Scenario, existing?: string) => void perform(async () => {
    setSavedAudio('');
    if (existing) {
      const { data } = await api.get(endpoint + '/attempt?id=' + existing, AbortSignal.timeout(30_000));
      setSegmentIndex(Math.min(data.attempt.heard.length, scenario.segments.length - 1));
      setShowQuestions(data.attempt.heard.length === scenario.segments.length);
      accept(data);
    } else {
      const id = startingIds.current.get(scenario.id) || crypto.randomUUID();
      startingIds.current.set(scenario.id, id);
      await request(id, 'start', { scenarioId: scenario.id });
      startingIds.current.delete(scenario.id);
      setSegmentIndex(0);
      setShowQuestions(false);
    }
  });
  const submitRecording = (capture: Capture) => {
    if (!attempt) return;
    const { id } = attempt;
    void perform(async () => {
      const audio = await encodeRecording(capture.blob);
      await request(id, 'recording', { audio, mime: capture.blob.type, seconds: capture.seconds });
      await request(id, 'assess');
    });
  };

  const scenario = scenarios.find(item => item.id === attempt?.scenarioId);
  useEffect(() => {
    exitGuard.current = next => {
      if (lock.current) return true;
      if (!attempt || attempt.completedAt) return false;
      exitDestination.current = next;
      setConfirm(true);
      return true;
    };
    return () => { exitGuard.current = null; };
  }, [attempt, exitGuard]);
  const leave = () => {
    setConfirm(false);
    const next = exitDestination.current || onContinue;
    exitDestination.current = null;
    next();
  };

  if (!scenario || !attempt) {
    return <div className="practice-card il-practice">
      <h2>Choose a conversation</h2>
      <p>Listen one part at a time, answer the comprehension questions, then record a 90-second summary.</p>
      {loading && <p role="status">Loading scenarios…</p>}
      {error && <p role="alert">{error} {scenarios.length === 0 && <button className="btn outline" onClick={load}>Try again</button>}</p>}
      <ul className="il-scenarios">{scenarios.map(item => {
        const latest = attempts.find(row => row.scenarioId === item.id);
        return <li key={item.id}>
          <div><h3>{item.title}</h3><p>{item.level} · {item.segments.length} parts · {item.context}</p>
            {latest && <ListeningResultLine report={latest} />}
          </div>
          <div className="il-actions">
            <button className="btn primary" disabled={busy} onClick={() => open(item, latest?.id)}>
              {latest ? latest.completedAt ? 'Review' : 'Resume' : 'Start scenario'}
            </button>
            {latest && <button className="btn outline" disabled={busy} onClick={() => open(item)}>New attempt</button>}
            {attempts.some(row => row.scenarioId === item.id && row.id !== latest?.id && !row.completedAt) &&
              <details><summary>Earlier incomplete attempts</summary>
                {attempts.filter(row => row.scenarioId === item.id && row.id !== latest?.id && !row.completedAt).map(row =>
                  <button className="btn outline" key={row.id} disabled={busy} onClick={() => open(item, row.id)}>
                    Resume {new Date(row.startedAt).toLocaleDateString()} · {row.listened}/{row.segments} parts
                  </button>)}
              </details>}
          </div>
        </li>;
      })}</ul>
      <button className="btn outline" onClick={leave}>Continue to next section <ArrowRight size={16} /></button>
    </div>;
  }

  const segment = scenario.segments[segmentIndex];
  const listeningComplete = attempt.heard.length === scenario.segments.length;
  const [missingParts, missingAnswers] = [scenario.segments.length - attempt.heard.length, scenario.questions.filter(question => !(question.id in attempt.selections)).length];
  const unfinished = [
    missingParts > 0 ? missingParts + ' conversation part(s) to listen to' : '',
    missingAnswers > 0 ? missingAnswers + ' comprehension question(s) to answer' : attempt.comprehensionScore === null ? 'Comprehension questions to submit' : '',
    attempt.completedAt ? '' : 'Summary recording to submit. Any unsubmitted audio preview will be discarded.',
  ].filter(Boolean);
  const continueSection = () => { if (!exitGuard.current?.(onContinue)) leave(); };
  const reviewClip = () => void perform(async () => {
    const { data } = await api.get(endpoint + '/recording?id=' + attempt.id, AbortSignal.timeout(30_000));
    if (live.current) setSavedAudio('data:' + data.mime + ';base64,' + data.audio);
  });
  const answered = scenario.questions.length - missingAnswers;

  return <div className="practice-card il-practice">
    <div className="il-scenario-heading">
      <div><h2>{scenario.title}</h2><p>{scenario.context}</p><ListeningResultLine report={attempt} /></div>
      <button className="btn outline" disabled={busy} onClick={continueSection}>Continue to next section <ArrowRight size={16} /></button>
    </div>
    <ol className="il-stages" aria-label="Scenario progress">
      <li aria-current={!showQuestions && attempt.comprehensionScore === null ? 'step' : undefined}>Listen · {attempt.heard.length}/{scenario.segments.length}</li>
      <li aria-current={showQuestions && attempt.comprehensionScore === null ? 'step' : undefined}>Comprehension · {answered}/{scenario.questions.length}</li>
      <li aria-current={attempt.comprehensionScore !== null && !attempt.completedAt ? 'step' : undefined}>Summary · {attempt.completedAt ? 'Saved' : 'Incomplete'}</li>
    </ol>
    {error && <p className="il-error" role="alert">{error}</p>}
    {attempt.comprehensionScore === null && !showQuestions && <section className="il-listen" aria-label="Conversation">
      <h3>Part {segmentIndex + 1} of {scenario.segments.length} · {segment.title}</h3>
      <p className="il-speakers"><Headphones size={17} /> {segment.speakers.map(index => scenario.speakers[index]).join(' → ')}</p>
      <SegmentAudio key={segment.id} segment={segment} onEnded={() => act('segment', { segmentId: segment.id })} />
      <div className="il-actions">
        {segmentIndex > 0 && <button className="btn outline" disabled={busy} onClick={() => setSegmentIndex(segmentIndex - 1)}>Previous part</button>}
        <button className="btn primary" disabled={busy || !attempt.heard.includes(segment.id)}
          onClick={() => segmentIndex + 1 < scenario.segments.length ? setSegmentIndex(segmentIndex + 1) : setShowQuestions(true)}>
          {segmentIndex + 1 < scenario.segments.length ? 'Next part' : 'Continue to questions'}
        </button>
      </div>
    </section>}
    {listeningComplete && showQuestions && attempt.comprehensionScore === null && <section aria-label="Comprehension questions">
      <h3>Comprehension questions</h3>
      <p>Review or change your choices before submitting.</p>
      <button className="btn outline" type="button" disabled={busy} onClick={() => { setSegmentIndex(0); setShowQuestions(false); }}>Review conversation audio</button>
      {scenario.questions.map((question, index) => <fieldset key={question.id} className="il-question" disabled={busy}>
        <legend>{index + 1}. {question.prompt}</legend>
        {question.options.map((option, choice) => <label key={option}><input type="radio" name={question.id} checked={attempt.selections[question.id] === choice}
          onChange={() => act('choice', { questionId: question.id, option: choice })} /> <span>{option}</span></label>)}
      </fieldset>)}
      <button className="btn primary" disabled={busy || missingAnswers > 0} onClick={() => act('quiz')}>Submit comprehension answers</button>
    </section>}
    {attempt.feedback && <details className="il-feedback" open>
      <summary>Comprehension feedback · {attempt.comprehensionScore}%</summary>
      <ol>{attempt.feedback.map((row, index) => {
        const question = scenario.questions[index];
        return <li key={row.id}><strong>{question.prompt}</strong>
          <p>{row.selected === row.answer ? 'Correct' : 'Your answer: ' + question.options[row.selected]}</p>
          <p>Correct answer: {question.options[row.answer]} · {row.explanation}</p>
        </li>;
      })}</ol>
    </details>}
    {attempt.comprehensionScore !== null && (attempt.completedAt ? <section className="il-summary">
      <h3>Summary recording saved</h3>
      <p role="status">{attempt.summaryFeedback ? 'Assessment complete.' : 'Pending assessment. Your recording is saved, and you may retry assessment.'}</p>
      <p>Recording duration · {stamp(attempt.durationSeconds ?? 0)}</p>
      {savedAudio ? <audio src={savedAudio} controls aria-label="Play your saved summary" /> : <button className="btn outline" disabled={busy} onClick={reviewClip}>Load saved recording</button>}
      {attempt.summaryFeedback ? <div className="il-summary-review">
        <p><strong>Summary {attempt.summaryFeedback.score}% · Overall practice {attempt.overall}%</strong></p>
        <p>{attempt.summaryFeedback.feedback}</p>
        <dl>{Object.entries(attempt.summaryFeedback.criteria).map(([criterion, score]) => <div key={criterion}><dt>{criterion}</dt><dd>{score}/5</dd></div>)}</dl>
        {attempt.summaryFeedback.improvements.length > 0 && <ul>{attempt.summaryFeedback.improvements.map(item => <li key={item}>{item}</li>)}</ul>}
      </div> : <button className="btn outline" disabled={busy} onClick={() => act('assess')}>Retry summary assessment</button>}
      <button className="btn primary" disabled={busy} onClick={() => { setAttempt(null); setSavedAudio(''); setError(''); }}>Choose another scenario</button>
    </section> : <SummaryRecorder startedAt={attempt.summaryStartedAt} offset={offset} busy={busy} startTimer={() => act('timer')} submit={submitRecording} />)}
    {busy && <p className="hint" role="status">Saving your progress…</p>}
    {confirm && <LeaveConfirmation items={unfinished} cancel={() => { exitDestination.current = null; setConfirm(false); }} leave={leave} />}
  </div>;
}
