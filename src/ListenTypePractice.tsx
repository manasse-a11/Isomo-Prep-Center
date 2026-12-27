/// <reference types="vite/client" />
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Headphones, RotateCcw, Volume2 } from 'lucide-react';
import { api } from './lib';
import './listenTypePractice.css';

type Question = {
  id: string;
  level: string;
  topic: string;
  expectedWords: number;
  maxPlays: number;
  attemptId: string;
  ticket: string;
};

type EditKind = 'correct' | 'incorrect' | 'missing' | 'extra';

export type ListenTypeAttempt = {
  id: string;
  questionId: string;
  level: string;
  accuracy: number;
  completedAt: number;
  playsUsed: number;
  counts: Record<EditKind, number>;
};

type Result = {
  accuracy: number;
  counts: Record<EditKind, number>;
  alignment: { kind: EditKind; expected: string | null; entered: string | null }[];
  feedback: string;
  mechanics: string[];
  answer: string;
  reference: string;
  attempt: ListenTypeAttempt;
};

const QUESTIONS_PER_SET = 4;
const MAX_ANSWER_LENGTH = 1000;

const editLabels: Record<EditKind, string> = {
  correct: 'Correct',
  incorrect: 'Incorrect',
  missing: 'Missing',
  extra: 'Extra',
};

function TranscriptFeedback({ result }: { result: Result }) {
  return (
    <section className="result-card dictation-result" aria-labelledby="dictation-result-title">
      <h2 id="dictation-result-title">Practice accuracy · {result.accuracy}%</h2>
      <p>{result.feedback}</p>
      <div className="dictation-transcripts">
        <div><h3>Your transcription</h3><p>{result.answer}</p></div>
        <div><h3>Correct transcription</h3><p>{result.reference}</p></div>
      </div>
      {result.mechanics.length > 0 && <ul>{result.mechanics.map(note => <li key={note}>{note}</li>)}</ul>}
      <h3>Word comparison</h3>
      <p className="hint">Case and punctuation are reviewed separately from word accuracy. Contractions and accepted spelling variants can be shown in their normalized forms.</p>
      <ul className="dictation-edits" aria-label="Word counts by result">
        {Object.entries(result.counts).map(([kind, count]) => (
          <li key={kind} className={'dictation-word ' + kind}>{editLabels[kind as EditKind]} {count}</li>
        ))}
      </ul>
      <ol className="dictation-edits" aria-label="Suggested corrections in transcript order">
        {result.alignment.map(({ kind, expected, entered }, index) => (
          <li className={'dictation-word ' + kind} key={index}>
            {kind === 'correct' ? <><span className="dictation-sr-only">Correct: </span>{entered}</>
              : kind === 'missing' ? <>Add <ins>{expected}</ins></>
                : kind === 'extra' ? <>Remove <del>{entered}</del></>
                  : <><del>{entered}</del> <span aria-hidden="true">→</span><span className="dictation-sr-only"> replace with </span> <ins>{expected}</ins></>}
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function ListenTypePractice({ onComplete }: { onComplete: (attempt: ListenTypeAttempt) => void }) {
  const [question, setQuestion] = useState<Question | null>(null);
  const [index, setIndex] = useState(0);
  const [loadVersion, setLoadVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [plays, setPlays] = useState(0);
  const [heard, setHeard] = useState(false);
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submissionStarted, setSubmissionStarted] = useState(false);
  const [error, setError] = useState('');
  const [finished, setFinished] = useState(false);
  const [scores, setScores] = useState<number[]>([]);
  const audioRef = useRef<HTMLAudioElement>(null);
  const playbackRef = useRef(false);
  const submitRef = useRef(false);
  const alive = useRef(false);
  const feedbackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    let current = true;
    api.get('/api/listen-type/question').then(({ data }) => {
      if (current) setQuestion(data.question);
    }).catch(() => {
      if (current) setError('The question could not load. Check your connection and try again.');
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [loadVersion]);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      playbackRef.current = false;
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
    };
  }, [question?.id, question?.attemptId, result]);

  useEffect(() => {
    if (result || finished) feedbackRef.current?.focus();
  }, [result, finished]);

  const loadNext = (nextIndex: number) => {
    setIndex(nextIndex);
    setQuestion(null);
    setResult(null);
    setAnswer('');
    setError('');
    setLoading(true);
    setPlays(0);
    setHeard(false);
    setPlaying(false);
    setSubmissionStarted(false);
    setLoadVersion(version => version + 1);
  };

  const stopWithError = (message: string) => {
    if (!playbackRef.current) return;
    playbackRef.current = false;
    setPlaying(false);
    setError(message);
  };

  const play = async () => {
    const audio = audioRef.current;
    if (!audio || !question || result || playbackRef.current || submitRef.current || plays >= question.maxPlays) return;
    if (!audio.canPlayType?.('audio/wav')) {
      setError('This browser cannot play the clip. Open the activity in another browser or on another device.');
      return;
    }
    playbackRef.current = true;
    setPlaying(true);
    setError('');
    try {
      if (audio.error || !audio.hasAttribute('src')) {
        audio.src = import.meta.env.BASE_URL + 'listen-type-audio/' + question.id + '.wav';
      }
      audio.currentTime = 0;
      await audio.play();
    } catch {
      stopWithError('The clip could not play. Check your connection and try again. If the problem continues, try a different browser.');
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!question || !heard || playbackRef.current || submitRef.current || result) return;
    if (!/[\p{L}\p{N}]/u.test(answer)) {
      setError('Enter the words you heard before submitting.');
      return;
    }
    submitRef.current = true;
    setSubmissionStarted(true);
    setSubmitting(true);
    setError('');
    try {
      const { data } = await api.post('/api/listen-type/submit', {
        questionId: question.id, attemptId: question.attemptId, ticket: question.ticket, answer, playsUsed: plays,
      });
      if (!alive.current) return;
      const scored: Result | undefined = data?.result;
      if (!scored?.attempt || typeof scored.accuracy !== 'number') {
        throw new Error(data?.error || 'The server did not return a saved result. Your answer is still here; please try again.');
      }
      setResult(scored);
      setScores(previous => [...previous, scored.accuracy]);
      onComplete(scored.attempt);
    } catch (submissionError) {
      if (alive.current) {
        setSubmissionStarted(false);
        const message = submissionError instanceof Error ? submissionError.message : '';
        setError(message || 'We could not save your answer. Your transcription is still here. Check your connection and try submitting again.');
      }
    } finally {
      submitRef.current = false;
      if (alive.current) setSubmitting(false);
    }
  };

  return (
    <div className="practice-card dictation-card">
      {finished ? (
        <div ref={feedbackRef} tabIndex={-1}>
          <h2>Practice set complete</h2>
          <p>Average transcription accuracy · {Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length)}%</p>
          <button className="btn primary" onClick={() => { setFinished(false); setScores([]); loadNext(0); }}>
            Practise again <RotateCcw size={16} />
          </button>
        </div>
      ) : (
        <>
          <h2>Listen carefully to the audio and type everything you hear.</h2>
          <div className="dictation-status">
            <span>Question {index + 1} of {QUESTIONS_PER_SET}</span>
            {question && <span>{question.level} · {question.topic} · About {question.expectedWords} words</span>}
          </div>
          <progress max={QUESTIONS_PER_SET} value={scores.length} aria-label="Questions completed" />
          {loading && <p role="status">Loading question…</p>}
          {error && <p className="dictation-error" role="alert">{error}</p>}
          {!loading && !question && <button className="btn outline" onClick={() => loadNext(index)}>Retry loading question</button>}
          {question && !result && (
            <form onSubmit={submit}>
              <div className="dictation-player" role="group" aria-label="Question audio player">
                <audio
                  ref={audioRef}
                  preload="none"
                  onEnded={() => {
                    if (!playbackRef.current) return;
                    playbackRef.current = false;
                    setPlaying(false);
                    setPlays(count => count + 1);
                    setHeard(true);
                  }}
                  onError={() => stopWithError('The audio could not load. Check your connection and try again.')}
                />
                <button type="button" className="audio-play" onClick={play} disabled={playing || plays > 0 || submitting}>
                  <Volume2 size={17} /> Play
                </button>
                <button type="button" className="btn outline" onClick={play} disabled={playing || !plays || plays >= question.maxPlays || submitting}>
                  <RotateCcw size={16} /> Replay
                </button>
                <span role="status"><Headphones size={16} aria-hidden="true" /> {playing ? 'Playing audio…' : (question.maxPlays - plays) + (question.maxPlays - plays === 1 ? ' play remaining' : ' plays remaining')}</span>
              </div>
              <label htmlFor="dictation-answer">Your transcription</label>
              <textarea
                id="dictation-answer"
                className="answer-box"
                value={answer}
                onChange={event => setAnswer(event.target.value)}
                maxLength={MAX_ANSWER_LENGTH}
                readOnly={submitting}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                aria-describedby="dictation-word-count"
              />
              <p className="hint" id="dictation-word-count">{answer.trim().split(/\s+/).filter(Boolean).length} words</p>
              <div className="dictation-actions">
                <button className="btn primary" type="submit" disabled={!heard || playing || submitting || !answer.trim()}>
                  {submitting ? 'Submitting…' : submissionStarted ? 'Retry submission' : 'Submit Answer'}
                </button>
                <button className="btn outline" type="button" onClick={() => { setAnswer(''); setError(''); }} disabled={!answer || submitting}>
                  Clear Answer
                </button>
              </div>
            </form>
          )}
          {result && (
            <div ref={feedbackRef} tabIndex={-1}>
              <TranscriptFeedback result={result} />
              <button className="btn primary" onClick={() => index + 1 === QUESTIONS_PER_SET ? setFinished(true) : loadNext(index + 1)}>
                {index + 1 === QUESTIONS_PER_SET ? 'Finish set' : 'Next Question'} <ArrowRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
