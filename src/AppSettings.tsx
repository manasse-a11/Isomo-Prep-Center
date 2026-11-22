import { useEffect, useState } from 'react';
import { Settings, X, Sun, Moon, Monitor, Type, Layout, Accessibility, Volume2, Music2, RotateCcw, Eye } from 'lucide-react';
import './AppSettings.css';

type Theme = 'default' | 'light' | 'dark';
type Props = { themePreference: Theme; setThemePreference: (value: Theme) => void; onClose: () => void };

export default function AppSettings({ themePreference, setThemePreference, onClose }: Props) {
  const [textSize, setTextSize] = useState(() => localStorage.getItem('isomo_text_size') || 'normal');
  const [density, setDensity] = useState(() => localStorage.getItem('isomo_density') || 'comfortable');
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem('isomo_reduce_motion') === 'true');
  const [highContrast, setHighContrast] = useState(() => localStorage.getItem('isomo_high_contrast') === 'true');
  const [soundEffects, setSoundEffects] = useState(() => localStorage.getItem('isomo_sound_effects') !== 'false');

  useEffect(() => {
    document.documentElement.dataset.textSize = textSize;
    document.documentElement.dataset.density = density;
    document.documentElement.dataset.reduceMotion = String(reduceMotion);
    document.documentElement.dataset.highContrast = String(highContrast);
    try {
      localStorage.setItem('isomo_text_size', textSize);
      localStorage.setItem('isomo_density', density);
      localStorage.setItem('isomo_reduce_motion', String(reduceMotion));
      localStorage.setItem('isomo_high_contrast', String(highContrast));
      localStorage.setItem('isomo_sound_effects', String(soundEffects));
    } catch {}
  }, [textSize, density, reduceMotion, highContrast, soundEffects]);

  const reset = () => {
    setThemePreference('default'); setTextSize('normal'); setDensity('comfortable');
    setReduceMotion(false); setHighContrast(false); setSoundEffects(true);
  };
  const openMusic = () => { document.dispatchEvent(new Event('isomo-open-focus-music')); onClose(); };

  return <div className="app-settings-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="app-settings-panel" role="dialog" aria-modal="true" aria-label="App settings">
      <header className="app-settings-header"><div><span className="app-settings-icon"><Settings size={19}/></span><span><strong>Settings</strong><small>Make ISOMO feel right for you</small></span></div><button onClick={onClose} aria-label="Close settings"><X size={19}/></button></header>
      <div className="app-settings-content">
        <section className="app-settings-section"><h3><Sun size={16}/> Appearance</h3><p>Choose the look that feels most comfortable.</p>
          <div className="app-settings-choice-row">
            <button className={themePreference === 'default' ? 'selected' : ''} onClick={() => setThemePreference('default')}><Monitor size={17}/>System</button>
            <button className={themePreference === 'light' ? 'selected' : ''} onClick={() => setThemePreference('light')}><Sun size={17}/>Light</button>
            <button className={themePreference === 'dark' ? 'selected' : ''} onClick={() => setThemePreference('dark')}><Moon size={17}/>Dark</button>
          </div>
        </section>
        <section className="app-settings-section"><h3><Type size={16}/> Reading comfort</h3><label className="app-settings-field"><span>Text size</span><select value={textSize} onChange={e => setTextSize(e.target.value)}><option value="small">Small</option><option value="normal">Normal</option><option value="large">Large</option></select></label>
          <label className="app-settings-field"><span>Page spacing</span><select value={density} onChange={e => setDensity(e.target.value)}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label>
        </section>
        <section className="app-settings-section"><h3><Accessibility size={16}/> Accessibility</h3>
          <label className="app-settings-toggle"><span><strong>Reduce motion</strong><small>Limit animations and transitions.</small></span><input type="checkbox" checked={reduceMotion} onChange={e => setReduceMotion(e.target.checked)}/></label>
          <label className="app-settings-toggle"><span><strong>Higher contrast</strong><small>Strengthen text and interface contrast.</small></span><input type="checkbox" checked={highContrast} onChange={e => setHighContrast(e.target.checked)}/></label>
        </section>
        <section className="app-settings-section"><h3><Volume2 size={16}/> Sound & focus</h3>
          <label className="app-settings-toggle"><span><strong>Sound effects</strong><small>Preference for app interface sounds where supported.</small></span><input type="checkbox" checked={soundEffects} onChange={e => setSoundEffects(e.target.checked)}/></label>
          <button className="app-settings-action" onClick={openMusic}><Music2 size={16}/> Open Focus Music library</button>
        </section>
        <section className="app-settings-section"><h3><Layout size={16}/> Workspace</h3><div className="app-settings-note"><Eye size={16}/><span>Compact spacing reduces the amount of space used by cards and sections. Your choice is saved on this device.</span></div></section>
      </div>
      <footer className="app-settings-footer"><button className="app-settings-reset" onClick={reset}><RotateCcw size={15}/> Reset settings</button><button className="app-settings-done" onClick={onClose}>Done</button></footer>
    </section>
  </div>;
}
