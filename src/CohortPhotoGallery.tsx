import { useEffect, useState } from 'react';
import { Images, LockKeyhole, RefreshCw } from 'lucide-react';
import { supabase } from './lib';

type CohortPhoto = { name: string; url: string };

function cohortFolder(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export default function CohortPhotoGallery({ cohort }: { cohort: string }) {
  const [photos, setPhotos] = useState<CohortPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const objectUrls: string[] = [];
    const load = async () => {
      setLoading(true);
      setError('');
      setPhotos([]);
      if (!cohort?.trim()) {
        setLoading(false);
        setError('Your approved cohort is not available on your profile yet. Please contact your teacher.');
        return;
      }
      const folder = cohortFolder(cohort);
      try {
        const { data: files, error: listError } = await supabase.storage
          .from('cohort-photos')
          .list(folder, { limit: 100, sortBy: { column: 'name', order: 'asc' } });
        if (listError) throw listError;
        const images = (files || []).filter(file =>
          /\.(jpe?g|png|webp|gif)$/i.test(file.name) && !file.name.startsWith('.')
        );
        const loaded = await Promise.all(images.map(async file => {
          const { data, error: downloadError } = await supabase.storage
            .from('cohort-photos')
            .download(folder + '/' + file.name);
          if (downloadError || !data) return null;
          const url = URL.createObjectURL(data);
          objectUrls.push(url);
          return { name: file.name, url };
        }));
        if (!cancelled) setPhotos(loaded.filter((photo): photo is CohortPhoto => Boolean(photo)));
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'The cohort gallery could not be loaded.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
      objectUrls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [cohort]);

  return <section className="cohort-gallery-page" aria-labelledby="cohort-gallery-title">
    <div className="cohort-gallery-heading">
      <span className="cohort-gallery-kicker"><LockKeyhole size={14}/> PRIVATE COHORT SPACE</span>
      <h1 id="cohort-gallery-title">{cohort || 'Your cohort'} photos</h1>
      <p>A shared collection of memories from your cohort. Only approved members of this cohort can retrieve these photographs.</p>
    </div>
    {loading ? <div className="cohort-gallery-state"><RefreshCw size={22} className="cohort-gallery-spin"/> Loading your cohort photos…</div>
      : error ? <div className="cohort-gallery-state cohort-gallery-error"><LockKeyhole size={22}/><strong>Gallery unavailable</strong><span>{error}</span></div>
      : photos.length ? <div className="cohort-gallery-grid">{photos.map(photo => <figure key={photo.name}><img src={photo.url} alt={photo.name.replace(/[-_]/g, ' ').replace(/\.[^.]+$/, '')}/><figcaption>{photo.name.replace(/[-_]/g, ' ').replace(/\.[^.]+$/, '')}</figcaption></figure>)}</div>
      : <div className="cohort-gallery-state"><Images size={30}/><strong>Your cohort gallery is being prepared.</strong><span>There are no photos uploaded to this private gallery yet. Once the cohort collection is transferred, it will appear here.</span></div>}
  </section>;
}
