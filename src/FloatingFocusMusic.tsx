import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Music2, Play, Pause, X, Grip, Volume2, Search, ChevronDown } from 'lucide-react';
import './FloatingFocusMusic.css';

const genres = [
  { id: 'lofi', name: 'Lo-fi & chill beats', description: 'Soft rhythms for steady study', tracks: [
    { id: 'lofi-study', title: 'Soft Lo-fi Study Beats', style: 'Gentle mellow beats', video: 'pe0UjxjNfLY' },
    { id: 'chill-instrumental', title: 'Chill Instrumental Mix', style: 'Relaxed background instrumentals', video: 'PSvcVB8uV0g' },
  ]},
  { id: 'world', name: 'Acoustic & world instrumentals', description: 'Airy, organic sounds', tracks: [
    { id: 'handpan', title: 'Handpan & Flute', style: 'Slow, airy instrumentals', video: 'p4mYhEGC7Z4' },
  ]},
  { id: 'classical', name: 'Piano & strings', description: 'Quiet melodies for deep concentration', tracks: [
    { id: 'piano', title: 'Felt Piano & Cello', style: 'Quiet piano and strings', video: '65J3eJH_yMY' },
  ]},
  { id: 'ambient', name: 'Nature & ambient', description: 'Gentle soundscapes without a strong beat', tracks: [
    { id: 'rain', title: 'Rainy Deep Focus', style: 'Soft ambient rain', video: 'xJmw-kzd9uo' },
  ]},
];
type Track = (typeof genres)[number]['tracks'][number];

export default function FloatingFocusMusic() {
  const [open, setOpen] = useState(false);
  const [track, setTrack] = useState<Track | null>(null);
  const [position, setPosition] = useState({ x: 0, y: 160 });
  const [dragging, setDragging] = useState(false);
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const dragRef = useRef<{px:number;py:number;x:number;y:number}|null>(null);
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
    if (Math.abs(e.clientX-d.px)+Math.abs(e.clientY-d.py)>5) draggedRef.current = true;
    const x = Math.max(0, Math.min(window.innerWidth - 64, d.x + e.clientX - d.px));
    const y = Math.max(8, Math.min(window.innerHeight - 64, d.y + e.clientY - d.py));
    setPosition({ x, y });
  };
  const endDrag = () => {
    dragRef.current = null;
    setDragging(false);
    try { localStorage.setItem('isomo-focus-music-position', JSON.stringify(position)); } catch {}
  };
  const toggleGenre = (id: string) => setCollapsed(items => items.includes(id) ? items.filter(x => x !== id) : [...items, id]);
  const query = search.trim().toLowerCase();

  return (
    <div className="focus-music-float-wrap" style={{ left: position.x || undefined, right: position.x ? undefined : 14, top: position.y }}>
      <button className={'focus-music-float-button' + (dragging ? ' dragging' : '')} aria-label="Drag or open Focus Music" title="Drag to move · Click to open music library" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onClick={() => { if (!draggedRef.current) setOpen(v => !v); draggedRef.current = false; }}>
        <Grip size={14} className="focus-music-grip"/><Music2 size={18}/>{track ? <span className="focus-music-live-dot"/> : null}
      </button>
      <section className={'focus-music-float-panel' + (open ? '' : ' closed')} aria-label="Focus Music library" aria-hidden={!open}>
        <header><div><Music2 size={17}/><strong>Focus Music Library</strong></div><button onClick={() => setOpen(false)} aria-label="Close music panel"><X size={17}/></button></header>
        <p>Browse the full list by genre. Choose a track to start; your music stays available as you move around ISOMO.</p>
        <label className="focus-music-search"><Search size={15}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search songs or genres..." aria-label="Search music"/></label>
        <div className="focus-music-genres">
          {genres.map(genre => {
            const visible = genre.tracks.filter(t => (t.title + ' ' + t.style + ' ' + genre.name).toLowerCase().includes(query));
            if (!visible.length) return null;
            const isCollapsed = collapsed.includes(genre.id) && !query;
            return <section className="focus-music-genre" key={genre.id}>
              <button className="focus-music-genre-heading" onClick={() => toggleGenre(genre.id)} aria-expanded={!isCollapsed}>
                <span><strong>{genre.name}</strong><small>{genre.description} · {visible.length} {visible.length === 1 ? 'track' : 'tracks'}</small></span><ChevronDown size={16} className={isCollapsed ? 'rotated' : ''}/>
              </button>
              {!isCollapsed && <div className="focus-music-track-list">{visible.map(t => <button key={t.id} className={track?.id === t.id ? 'chosen' : ''} onClick={() => setTrack(t)}><span><strong>{t.title}</strong><small>{t.style}</small></span>{track?.id === t.id ? <Pause size={16}/> : <Play size={16}/>}</button>)}</div>}
            </section>;
          })}
          {query && !genres.some(g => g.tracks.some(t => (t.title + ' ' + t.style + ' ' + g.name).toLowerCase().includes(query))) && <p className="focus-music-empty">No tracks match that search. Try another title or genre.</p>}
        </div>
        {track && <iframe className="focus-music-player-embed" key={track.id} src={'https://www.youtube-nocookie.com/embed/' + track.video + '?autoplay=1&controls=1&rel=0&playsinline=1'} title={track.title} allow="autoplay; encrypted-media; picture-in-picture" />}
        {track ? <div className="focus-music-now-playing"><Volume2 size={15}/><span>Selected: {track.title}</span><button onClick={() => setTrack(null)}>Stop</button></div> : <small className="focus-music-not-playing">Music is off until you choose a track.</small>}
        <div className="focus-music-tip">Use the player controls to pause or adjust volume. Music does not start automatically.</div>
      </section>
    </div>
  );
}
