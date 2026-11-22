import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Music2, Play, Pause, X, Grip, Volume2 } from 'lucide-react';
import './FloatingFocusMusic.css';

const tracks = [
  { id: 'lofi', title: 'Soft Lo-fi Study Beats', style: 'Gentle mellow beats', video: 'pe0UjxjNfLY' },
  { id: 'handpan', title: 'Handpan & Flute', style: 'Slow, airy instrumentals', video: 'p4mYhEGC7Z4' },
  { id: 'piano', title: 'Felt Piano & Cello', style: 'Quiet piano and strings', video: '65J3eJH_yMY' },
  { id: 'rain', title: 'Rainy Deep Focus', style: 'Soft ambient rain', video: 'xJmw-kzd9uo' },
  { id: 'chill', title: 'Chill Instrumental', style: 'Calm instrumental mix', video: 'PSvcVB8uV0g' },
];

export default function FloatingFocusMusic() {
  const [open, setOpen] = useState(false);
  const [track, setTrack] = useState<typeof tracks[number] | null>(null);
  const [position, setPosition] = useState({ x: 0, y: 160 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{px:number;py:number;x:number;y:number}|null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const draggedRef = useRef(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('isomo-focus-music-position');
      if (saved) setPosition(JSON.parse(saved));
    } catch {}
    const openPanel = () => setOpen(true);
    document.addEventListener('isomo-open-focus-music', openPanel);
    return () => document.removeEventListener('isomo-open-focus-music', openPanel);
  }, []);

  const startDrag = (e: PointerEvent<HTMLButtonElement>) => {
    dragRef.current = { px: e.clientX, py: e.clientY, x: position.x, y: position.y };
    draggedRef.current = false;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveDrag = (e: PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    const d = dragRef.current;
    const x = Math.max(0, Math.min(window.innerWidth - 64, d.x + e.clientX - d.px));
    const y = Math.max(8, Math.min(window.innerHeight - 64, d.y + e.clientY - d.py));
    setPosition({ x, y });
  };
  const endDrag = () => {
    dragRef.current = null;
    setDragging(false);
    try { localStorage.setItem('isomo-focus-music-position', JSON.stringify(position)); } catch {}
  };

  return (
    <>
      {track && <div className="focus-music-persistent-player" aria-hidden="true">
        <iframe key={track.id} src={`https://www.youtube-nocookie.com/embed/${track.video}?autoplay=1&controls=1&rel=0&playsinline=1`} title={track.title} allow="autoplay; encrypted-media; picture-in-picture" />
      </div>}
      <div className="focus-music-float-wrap" style={{ left: position.x || undefined, right: position.x ? undefined : 14, top: position.y }}>
        <button ref={buttonRef} className={'focus-music-float-button' + (dragging ? ' dragging' : '')} aria-label="Drag or open Focus Music" title="Drag to move · Click to open controls" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onClick={() => { if (!draggedRef.current) setOpen(v => !v); draggedRef.current = false; }}>
          <Grip size={14} className="focus-music-grip"/><Music2 size={18}/>{track ? <span className="focus-music-live-dot"/> : null}
        </button>
        <section className={'focus-music-float-panel' + (open ? '' : ' closed')} aria-label="Focus Music controls">
          <header><div><Music2 size={17}/><strong>Focus Music</strong></div><button onClick={() => setOpen(false)} aria-label="Close music panel"><X size={17}/></button></header>
          <p>Choose music to play while you move around the app. It stays playing until you stop it.</p>
          <div className="focus-music-track-list">{tracks.map(t => <button key={t.id} className={track?.id === t.id ? 'chosen' : ''} onClick={() => setTrack(t)}><span><strong>{t.title}</strong><small>{t.style}</small></span>{track?.id === t.id ? <Pause size={16}/> : <Play size={16}/>}</button>)}</div>
          {track && <iframe className="focus-music-player-embed" key={track.id} src={`https://www.youtube-nocookie.com/embed/${track.video}?autoplay=1&controls=1&rel=0&playsinline=1`} title={track.title} allow="autoplay; encrypted-media; picture-in-picture" />}
          {track ? <div className="focus-music-now-playing"><Volume2 size={15}/><span>Playing: {track.title}</span><button onClick={() => setTrack(null)}>Stop</button></div> : <small className="focus-music-not-playing">Music is off until you choose a track.</small>}
          <div className="focus-music-tip">Use the embedded player controls to pause or adjust volume. Music continues across app pages.</div>
        </section>}
      </div>
    </>
  );
}
