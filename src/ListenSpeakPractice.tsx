import { useEffect, useMemo, useRef, useState } from 'react';
import './listenSpeakPractice.css';

type Prompt = { id: string; level: 'B1' | 'B2' | 'C1'; question: string };
type Props = {
  onExit: () => void;
  onComplete: (prompt: string, audioBase64: string, mimeType: string) => Promise<number>;
};

const BANK: Prompt[] = [
  { id: 'LS-B1-01', level: 'B1', question: 'What time does the campus library close during exam week, and why do students use it?' },
  { id: 'LS-B1-02', level: 'B1', question: 'If a group meeting moves to a larger room downstairs, what should you tell your teammates?' },
  { id: 'LS-B2-01', level: 'B2', question: 'Why do researchers need more than one source of evidence before publishing initial findings?' },
  { id: 'LS-B2-02', level: 'B2', question: 'How would you explain a postponed committee decision to participants waiting for an update?' },
  { id: 'LS-C1-01', level: 'C1', question: 'What unintended consequences can policy changes have on smaller communities?' },
  { id: 'LS-C1-02', level: 'C1', question: 'Why should small-sample research findings be interpreted cautiously?' },
];

function shuffle<T,>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('The recording could not be prepared.'));
    reader.onloadend = () => {
      const value = String(reader.result || '');
      const comma = value.indexOf(',');
      if (comma < 0) reject(new Error('The recording could not be encoded.'));
      else resolve(value.slice(comma + 1));
    };
    reader.readAsDataURL(blob);
  });
}

export default function ListenSpeakPractice({ onExit, onComplete }: Props) {
  const prompts = useMemo(() => shuffle(BANK).slice(0, 4), []);
  const [index, setIndex] = useState(0);
  const [plays, setPlays] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [recording, setRecording] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(45);
  const [audioUrl, setAudioUrl] = useState('');
  const [scores, setScores] = useState<number[]>([]);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const blobRef = useRef<Blob | null>(null);
  const audioUrlRef = useRef('');
  const playbackRef = useRef(0);
  const current = prompts[index];

  const clearRecording = () => {
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioUrlRef.current = '';
    blobRef.current = null;
    setAudioUrl('');
  };

  const stopQuestion = () => {
    playbackRef.current += 1;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  };

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((remaining) => {
        if (remaining <= 1) {
          stopRecording();
          return 0;
        }
        return remaining - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => () => {
    playbackRef.current += 1;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
  }, []);

  const playQuestion = () => {
    if (!('speechSynthesis' in window)) {
      setNotice('Question audio is not supported in this browser.');
      return;
    }
    if (speaking || recording || plays >= 2) return;
    const id = playbackRef.current + 1;
    playbackRef.current = id;
    const utterance = new SpeechSynthesisUtterance(current.question);
    utterance.lang = 'en-US';
    utterance.rate = 0.95;
    utterance.onstart = () => {
      if (playbackRef.current !== id) return;
      setSpeaking(true);
      setPlays((value) => value + 1);
    };
    utterance.onend = () => {
      if (playbackRef.current === id) setSpeaking(false);
    };
    utterance.onerror = () => {
      if (playbackRef.current === id) {
        setSpeaking(false);
        setNotice('The question audio could not be played.');
      }
    };
    setNotice('');
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  const startRecording = async () => {
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setNotice('Microphone recording is not supported here. Use a recent Chrome or Edge browser over HTTPS.');
      return;
    }
    stopQuestion();
    clearRecording();
    setNotice('');
    setSecondsLeft(45);
    chunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = preferred ? new MediaRecorder(stream, { mimeType: preferred }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data?.size) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        setRecording(false);
        setNotice('The microphone encountered an error. Please record again.');
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || preferred || 'audio/webm' });
        stream.getTracks().forEach((track) => track.stop());
        if (streamRef.current === stream) streamRef.current = null;
        if (!blob.size) {
          setNotice('No audio was captured. Check your microphone and try again.');
          setRecording(false);
          return;
        }
        blobRef.current = blob;
        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;
        setAudioUrl(url);
        setRecording(false);
      };
      recorder.start(250);
      setRecording(true);
    } catch {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setNotice('Microphone permission was not granted. Allow microphone access and try again.');
    }
  };

  const submit = async () => {
    const blob = blobRef.current;
    if (!blob || busy) return;
    if (blob.size > 1900000) {
      setNotice('This recording is too large for the assessment service. Please record a shorter response.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const encoded = await blobToBase64(blob);
      const score = await onComplete(current.question, encoded, blob.type || 'audio/webm');
      if (!Number.isFinite(score)) throw new Error('The assessment returned an invalid practice score.');
      const updated = [...scores, Math.max(0, Math.min(100, Math.round(score)))];
      setScores(updated);
      clearRecording();
      if (index + 1 < prompts.length) {
        setIndex((value) => value + 1);
        setPlays(0);
        setSecondsLeft(45);
      } else {
        setFinished(true);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Your response could not be assessed. Your recording is still available; please retry.');
    } finally {
      setBusy(false);
    }
  };

  const average = scores.length ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length) : 0;

  if (finished) {
    return (
      <main className="page narrow listen-speak-page">
        <div className="practice-head">
          <div>
            <div className="eyebrow dark">SPEAKING PRACTICE · COMPLETE</div>
            <h1>Listen, Then Speak review</h1>
            <p>Average ISOMO practice score across {scores.length} assessed responses.</p>
          </div>
          <div className="score-circle"><strong>{average}</strong><span>/ 100</span></div>
        </div>
        <section className="practice-card listen-speak-summary">
          <p>This is an ISOMO practice result, not an official DET score.</p>
          <ol>{prompts.map((prompt, promptIndex) => (
            <li key={prompt.id}><span>{prompt.id} · {prompt.level}</span><strong>{scores[promptIndex] ?? 'Not assessed'} / 100</strong></li>
          ))}</ol>
          <button className="btn primary" type="button" onClick={onExit}>Back to DET skills</button>
        </section>
      </main>
    );
  }

  return (
    <main className="page narrow listen-speak-page">
      <button className="back-link" type="button" onClick={() => { stopQuestion(); stopRecording(); onExit(); }}>← All skills</button>
      <div className="practice-head">
        <div className="practice-icon">🎙</div>
        <div>
          <div className="eyebrow dark">SPEAKING · {current.level}</div>
          <h1>Listen, Then Speak</h1>
          <p>Listen to the question (up to two plays), then record your answer for up to 45 seconds.</p>
        </div>
        <span className="time-chip">Prompt {index + 1} of {prompts.length}</span>
      </div>
      <section className="practice-card">
        <div className="listen-speak-question"><span className="eyebrow dark">YOUR QUESTION</span><p>{current.question}</p></div>
        <div className="listening-audio-tools">
          <button className="audio-play" type="button" onClick={playQuestion} disabled={speaking || recording || plays >= 2}>
            {speaking ? 'Playing question…' : plays === 0 ? 'Play question' : 'Replay question'} ({plays}/2)
          </button>
          <span className="hint">Browser-generated English voice · accent may vary by device</span>
        </div>
        {notice && <p className="hint listen-speak-notice" role="alert">{notice}</p>}
        <div className="listen-speak-recorder">
          <div><strong>{recording ? 'Recording your answer' : audioUrl ? 'Recording ready' : 'Ready to record'}</strong><span>{recording ? secondsLeft + ' seconds remaining' : 'Record your response using your microphone.'}</span></div>
          <button className={'btn ' + (recording ? 'danger' : 'outline')} type="button" onClick={recording ? stopRecording : startRecording} disabled={busy || Boolean(audioUrl && !recording)}>
            {recording ? 'Stop recording' : 'Record answer'}
          </button>
        </div>
        {audioUrl && <div className="listen-speak-playback"><label htmlFor="listen-speak-audio">Review your recording</label><audio id="listen-speak-audio" controls preload="metadata" src={audioUrl} /><button className="btn outline" type="button" onClick={startRecording} disabled={busy}>Record again</button></div>}
        <div className="listen-actions"><span className="hint">Response {index + 1} of {prompts.length}</span><button className="btn primary" type="button" onClick={submit} disabled={busy || recording || !audioUrl}>{busy ? 'Assessing response…' : index + 1 === prompts.length ? 'Submit and finish' : 'Submit and continue'}</button></div>
      </section>
      <p className="listen-speak-disclaimer">Original ISOMO practice prompts. Audio is generated by your browser. This is a practice activity, not an official DET question set or score.</p>
    </main>
  );
}
