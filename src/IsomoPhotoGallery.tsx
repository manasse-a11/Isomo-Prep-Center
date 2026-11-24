import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ExternalLink, Image as ImageIcon } from 'lucide-react';

type OfficialPhoto = {
  image: string;
  alt: string;
  title: string;
  url: string;
};

const API = 'https://www.isomo-rw.com/wp-json/wp/v2';
const SEARCHES = [
  'Isomo Academy Cohort III',
  'Isomo Academy scholars',
  'Isomo Circles students',
  'Model Umushyikirano Isomo',
];

function plainText(value: string) {
  return value.replace(/<[^>]*>/g, '').replace(/&#8217;|&#8216;/g, "'").replace(/&amp;/g, '&').trim();
}

export default function IsomoPhotoGallery() {
  const [photos, setPhotos] = useState<OfficialPhoto[]>([]);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const loadOfficialPhotos = async () => {
      try {
        const results = await Promise.all(SEARCHES.map(async term => {
          const response = await fetch(`${API}/posts?search=${encodeURIComponent(term)}&per_page=8&_embed=1`, {
            headers: { Accept: 'application/json' },
          });
          if (!response.ok) return [];
          return await response.json();
        }));
        const collected: OfficialPhoto[] = [];
        const seen = new Set<string>();
        for (const posts of results) {
          for (const post of posts) {
            const media = post?._embedded?.['wp:featuredmedia']?.[0];
            const image = media?.media_details?.sizes?.large?.source_url
              || media?.media_details?.sizes?.medium_large?.source_url
              || media?.source_url;
            if (!image || !String(image).startsWith('https://www.isomo-rw.com/')) continue;
            if (seen.has(image)) continue;
            seen.add(image);
            collected.push({
              image,
              alt: media?.alt_text || plainText(post?.title?.rendered || 'Isomo Academy scholars'),
              title: plainText(post?.title?.rendered || 'Isomo Academy'),
              url: post?.link || 'https://www.isomo-rw.com/isomo-academy/',
            });
          }
        }
        collected.sort((a, b) => Number(/cohort iii|third cohort/i.test(b.title)) - Number(/cohort iii|third cohort/i.test(a.title)));
        if (!cancelled) setPhotos(collected.slice(0, 8));
      } catch {
        if (!cancelled) setPhotos([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadOfficialPhotos();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (photos.length < 2) return;
    const timer = window.setInterval(() => setActive(current => (current + 1) % photos.length), 5600);
    return () => window.clearInterval(timer);
  }, [photos.length]);

  const current = photos[active];
  const next = () => setActive(value => photos.length ? (value + 1) % photos.length : 0);
  const previous = () => setActive(value => photos.length ? (value - 1 + photos.length) % photos.length : 0);

  if (!current) {
    return <div className="isomo-photo-gallery isomo-gallery-empty">
      <div className="isomo-gallery-empty-mark"><ImageIcon size={30}/></div>
      <span className="isomo-gallery-kicker">ISOMO ACADEMY · OFFICIAL STORIES</span>
      <strong>{loading ? 'Finding scholar stories…' : 'Discover the people behind Isomo.'}</strong>
      <p>Explore official scholar stories, learning experiences and Academy milestones.</p>
      <a href="https://www.isomo-rw.com/isomo-academy/" target="_blank" rel="noreferrer">Explore Isomo Academy <ExternalLink size={13}/></a>
    </div>;
  }

  return <section className="isomo-photo-gallery" aria-label="Photographs from the official Isomo website">
    <div className="isomo-gallery-topline">
      <span><i/> FROM ISOMO'S OFFICIAL WEBSITE</span>
      <span className="isomo-gallery-counter">{String(active + 1).padStart(2,'0')} / {String(photos.length).padStart(2,'0')}</span>
    </div>
    <a className="isomo-gallery-image-link" href={current.url} target="_blank" rel="noreferrer" aria-label={`Read: ${current.title}`}>
      <img key={current.image} className="isomo-gallery-main-image" src={current.image} alt={current.alt} loading="eager" />
      <span className="isomo-gallery-image-shade"/>
      <span className="isomo-gallery-caption">
        <small>ISOMO ACADEMY</small>
        <strong>{current.title}</strong>
        <em>View story <ExternalLink size={12}/></em>
      </span>
    </a>
    {photos.length > 1 && <div className="isomo-gallery-controls">
      <div className="isomo-gallery-dots" aria-label="Choose a photograph">
        {photos.slice(0,6).map((photo,index)=><button key={photo.image} type="button" className={index===active?'active':''} onClick={()=>setActive(index)} aria-label={`Show photograph ${index+1}: ${photo.title}`} />)}
      </div>
      <div className="isomo-gallery-arrows">
        <button type="button" onClick={previous} aria-label="Previous photograph"><ArrowLeft size={16}/></button>
        <button type="button" onClick={next} aria-label="Next photograph"><ArrowRight size={16}/></button>
      </div>
    </div>}
    {photos.length > 1 && <div className="isomo-gallery-thumbnails">
      {photos.slice(0,3).map((photo,index)=><button key={photo.image} type="button" onClick={()=>setActive(index)} className={index===active?'selected':''} aria-label={`Select ${photo.title}`}>
        <img src={photo.image} alt="" loading="lazy"/>
      </button>)}
    </div>}
  </section>;
}
