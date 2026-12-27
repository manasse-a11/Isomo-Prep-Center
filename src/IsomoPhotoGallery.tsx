import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ExternalLink, Image as ImageIcon, Pause, Play } from 'lucide-react';

type OfficialPhoto = { image: string; alt: string; title: string; url: string; label: string };
const API = 'https://www.isomo-rw.com/wp-json/wp/v2';
const PAGE_SLUGS = [
  { slug: 'isomo-academy', label: 'ISOMO ACADEMY', url: 'https://www.isomo-rw.com/isomo-academy/' },
  { slug: 'university-access', label: 'UNIVERSITY ACCESS', url: 'https://www.isomo-rw.com/university-access/' },
  { slug: 'isomo-circles', label: 'ISOMO CIRCLES', url: 'https://www.isomo-rw.com/isomo-circles/' },
];
const SEARCHES = [
  'Isomo Academy students classroom',
  'Isomo Academy scholars learning',
  'Isomo Academy cohort students',
  'Isomo Circles students activities',
  'Isomo scholars university campus',
  'Isomo scholars community activities',
  'Isomo students group learning',
  'Isomo Academy events students',
  'Isomo scholars education activities',
];
const MEDIA_SEARCHES = ['students', 'scholars', 'classroom', 'learning', 'community', 'cohort', 'university', 'activities', 'ISOMO'];

function plainText(value: string) {
  return value.replace(/<[^>]*>/g, '').replace(/&#8217;|&#8216;/g, "'").replace(/&amp;/g, '&').trim();
}
function trustedImage(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'www.isomo-rw.com' ? url.href : null;
  } catch { return null; }
}
function isRealPhoto(photo: Pick<OfficialPhoto, 'image' | 'alt' | 'title'>): boolean {
  const description = `${photo.image} ${photo.alt} ${photo.title}`.toLowerCase();
  return !/(partnership|partners|sponsor|logo|brandmark|wordmark|banner|badge|certificate|brochure|flyer|icon|thumbnail-placeholder|(^|[\\/_ -])rise([\\/_ .-]|$))/i.test(description) && !/\\.svg(?:$|[?#])/i.test(photo.image);
}
function pageImages(page: any, label: string, url: string): OfficialPhoto[] {
  const result: OfficialPhoto[] = [];
  const media = page?._embedded?.['wp:featuredmedia']?.[0];
  const featured = trustedImage(media?.media_details?.sizes?.large?.source_url || media?.media_details?.sizes?.medium_large?.source_url || media?.source_url);
  const title = plainText(page?.title?.rendered || label);
  if (featured) {
    const photo = { image: featured, alt: media?.alt_text || title, title, url, label };
    if (isRealPhoto(photo)) result.push(photo);
  }
  const html = String(page?.content?.rendered || '');
  const matches = [...html.matchAll(/<img[^>]+(?:src|data-src)=["']([^"']+)["'][^>]*>/gi)];
  for (const match of matches) {
    const image = trustedImage(match[1]);
    if (!image || result.some(item => item.image === image)) continue;
    const tag = match[0];
    const alt = tag.match(/alt=["']([^"']*)["']/i)?.[1] || title;
    const photo = { image, alt: plainText(alt), title, url, label };
    if (isRealPhoto(photo)) result.push(photo);
  }
  return result;
}
export default function IsomoPhotoGallery() {
  const [photos, setPhotos] = useState<OfficialPhoto[]>([]);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const loadOfficialPhotos = async () => {
      try {
        const pageRequests = PAGE_SLUGS.map(async page => {
          const response = await fetch(`${API}/pages?slug=${encodeURIComponent(page.slug)}&_embed=1`, { headers: { Accept: 'application/json' } });
          if (!response.ok) return [];
          const pages = await response.json();
          return pages.flatMap((item: any) => pageImages(item, page.label, page.url));
        });
        const mediaRequests = MEDIA_SEARCHES.map(async term => {
          const response = await fetch(`${API}/media?search=${encodeURIComponent(term)}&media_type=image&per_page=50`, { headers: { Accept: 'application/json' } });
          if (!response.ok) return [];
          const mediaItems = await response.json();
          return mediaItems.flatMap((media: any) => {
            const image = trustedImage(media?.media_details?.sizes?.large?.source_url || media?.media_details?.sizes?.medium_large?.source_url || media?.source_url);
            if (!image) return [];
            const title = plainText(media?.title?.rendered || 'ISOMO community');
            const alt = plainText(media?.alt_text || title);
            const width = Number(media?.media_details?.width || 0);
            const height = Number(media?.media_details?.height || 0);
            if ((width && width < 480) || (height && height < 300)) return [];
            const photo = { image, alt, title, url: media?.link || 'https://www.isomo-rw.com/', label: /university|campus/i.test(`${title} ${alt}`) ? 'UNIVERSITY ACCESS' : /circles/i.test(`${title} ${alt}`) ? 'ISOMO CIRCLES' : 'ISOMO ACADEMY' };
            return isRealPhoto(photo) ? [photo] : [];
          });
        });
        const postRequests = SEARCHES.map(async term => {
          const response = await fetch(`${API}/posts?search=${encodeURIComponent(term)}&per_page=8&_embed=1`, { headers: { Accept: 'application/json' } });
          if (!response.ok) return [];
          const posts = await response.json();
          return posts.flatMap((post: any) => {
            const media = post?._embedded?.['wp:featuredmedia']?.[0];
            const image = trustedImage(media?.media_details?.sizes?.large?.source_url || media?.media_details?.sizes?.medium_large?.source_url || media?.source_url);
            if (!image) return [];
            const title = plainText(post?.title?.rendered || 'ISOMO scholars');
            const photo = { image, alt: media?.alt_text || title, title, url: post?.link || 'https://www.isomo-rw.com/', label: /circles/i.test(term) ? 'ISOMO CIRCLES' : /university|campus/i.test(term) ? 'UNIVERSITY ACCESS' : 'ISOMO ACADEMY' };
            return isRealPhoto(photo) ? [photo] : [];
          });
        });
        const groups = await Promise.all([...pageRequests, ...mediaRequests, ...postRequests]);
        const collected = groups.flat();
        const seen = new Set<string>();
        const unique = collected.filter(photo => {
          if (!isRealPhoto(photo)) return false;
          if (!photo.image || seen.has(photo.image)) return false;
          seen.add(photo.image);
          return true;
        });
        if (!cancelled) setPhotos(unique.slice(0, 24));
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
    if (!playing || photos.length < 2) return;
    const timer = window.setInterval(() => setActive(current => (current + 1) % photos.length), 4800);
    return () => window.clearInterval(timer);
  }, [photos.length, playing]);

  const current = photos[active];
  const next = () => setActive(value => photos.length ? (value + 1) % photos.length : 0);
  const previous = () => setActive(value => photos.length ? (value - 1 + photos.length) % photos.length : 0);

  if (!current) return <div className="isomo-photo-gallery isomo-gallery-empty">
    <div className="isomo-gallery-empty-mark"><ImageIcon size={30}/></div>
    <span className="isomo-gallery-kicker">OFFICIAL ISOMO PHOTOGRAPHY</span>
    <strong>{loading ? 'Bringing the ISOMO story to life…' : 'A closer look at the ISOMO community.'}</strong>
    <p>Photographs and stories are sourced directly from ISOMO's official website.</p>
    <a href="https://www.isomo-rw.com/isomo-academy/" target="_blank" rel="noreferrer">Visit ISOMO website <ExternalLink size={13}/></a>
  </div>;

  return <section className="isomo-photo-gallery" aria-label="Official photographs from ISOMO">
    <div className="isomo-gallery-topline">
      <span><i/> OFFICIAL ISOMO MOMENTS</span>
      <span className="isomo-gallery-counter">{String(active + 1).padStart(2,'0')} <b>/</b> {String(photos.length).padStart(2,'0')}</span>
    </div>
    <a className="isomo-gallery-image-link" href={current.url} target="_blank" rel="noreferrer" aria-label={`Open ${current.title} on the official ISOMO website`}>
      <img key={current.image} className="isomo-gallery-main-image" src={current.image} alt={current.alt} loading="eager"/>
      <span className="isomo-gallery-image-shade"/>
      <span className="isomo-gallery-caption"><small>{current.label}</small><strong>{current.title}</strong><em>Explore this story <ExternalLink size={13}/></em></span>
    </a>
    <div className="isomo-gallery-controls">
      <div className="isomo-gallery-dots" aria-label="Choose a photograph">
        {photos.slice(0,9).map((photo,index)=><button key={photo.image} type="button" className={index===active?'active':''} onClick={()=>setActive(index)} aria-label={`Show photograph ${index+1}: ${photo.title}`}/>)}
      </div>
      <div className="isomo-gallery-arrows">
        <button type="button" onClick={()=>setPlaying(value=>!value)} aria-label={playing?'Pause slideshow':'Play slideshow'}>{playing?<Pause size={15}/>:<Play size={15}/>}</button>
        <button type="button" onClick={previous} aria-label="Previous photograph"><ArrowLeft size={16}/></button>
        <button type="button" onClick={next} aria-label="Next photograph"><ArrowRight size={16}/></button>
      </div>
    </div>
    <div className="isomo-gallery-thumbnails">
      {photos.slice(0,4).map((photo,index)=><button key={photo.image} type="button" onClick={()=>setActive(index)} className={index===active?'selected':''} aria-label={`Select ${photo.title}`}>
        <img src={photo.image} alt="" loading="lazy"/><span>{photo.label}</span>
      </button>)}
    </div>
  </section>;
}
