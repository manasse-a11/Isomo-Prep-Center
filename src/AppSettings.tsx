import { useEffect, useState } from 'react';
import { Settings, X, Sun, Type, Layout, Accessibility, Volume2, Music2, RotateCcw, Eye, Languages } from 'lucide-react';
import './AppSettings.css';

import ThemeSelector, { type ThemeSelectorProps } from './ThemeSelector';
type AppLanguage = 'en'|'rw'|'sw'|'fr'|'es'|'zh-CN';
type Props = ThemeSelectorProps & { onClose: () => void };
const languageOptions: {code:AppLanguage;label:string;native:string;flag:string}[] = [
 {code:'en',label:'English',native:'English',flag:'🇬🇧'},
 {code:'rw',label:'Kinyarwanda',native:'Ikinyarwanda',flag:'🇷🇼'},
 {code:'sw',label:'Swahili',native:'Kiswahili',flag:'🌍'},
 {code:'fr',label:'French',native:'Français',flag:'🇫🇷'},
 {code:'es',label:'Spanish',native:'Español',flag:'🇪🇸'},
 {code:'zh-CN',label:'Chinese',native:'中文',flag:'🇨🇳'},
];
declare global { interface Window { googleTranslateElementInit?: () => void; google?: any; } }
export default function AppSettings({ onClose, ...appearance }: Props) {
  const [textSize, setTextSize] = useState(() => localStorage.getItem('isomo_text_size') || 'normal');
  const [density, setDensity] = useState(() => localStorage.getItem('isomo_density') || 'comfortable');
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem('isomo_reduce_motion') === 'true');
  const [highContrast, setHighContrast] = useState(() => localStorage.getItem('isomo_high_contrast') === 'true');
  const [soundEffects, setSoundEffects] = useState(() => localStorage.getItem('isomo_sound_effects') !== 'false');
  const [appLanguage, setAppLanguage] = useState<AppLanguage>(() => (localStorage.getItem('isomo_app_language') as AppLanguage)||'en');
  const [translateReady,setTranslateReady]=useState(false);
  const [translateFailed,setTranslateFailed]=useState(false);
  useEffect(() => {
    document.documentElement.dataset.textSize = textSize;
    document.documentElement.dataset.density = density;
    document.documentElement.dataset.reduceMotion = String(reduceMotion);
    document.documentElement.dataset.highContrast = String(highContrast);
    document.documentElement.dataset.soundEffects = String(soundEffects);
    try {
      localStorage.setItem('isomo_text_size', textSize);localStorage.setItem('isomo_density', density);
      localStorage.setItem('isomo_reduce_motion', String(reduceMotion));localStorage.setItem('isomo_high_contrast', String(highContrast));
      localStorage.setItem('isomo_sound_effects', String(soundEffects));
    } catch {}
  }, [textSize, density, reduceMotion, highContrast, soundEffects]);
  useEffect(()=>{
    const init=()=>{if(!window.google?.translate?.TranslateElement)return;new window.google.translate.TranslateElement({pageLanguage:'en',includedLanguages:'rw,sw,fr,es,zh-CN',autoDisplay:false,layout:window.google.translate.TranslateElement.InlineLayout.SIMPLE},'isomo-google-translate');setTranslateReady(true);const saved=localStorage.getItem('isomo_app_language')||'en';if(saved!=='en')window.setTimeout(()=>{const combo=document.querySelector<HTMLSelectElement>('.goog-te-combo');if(combo){combo.value=saved;combo.dispatchEvent(new Event('change'));}},900);};
    window.googleTranslateElementInit=init;
    const onScriptError=()=>setTranslateFailed(true);
    if(window.google?.translate?.TranslateElement){init();return;}
    let script=document.querySelector<HTMLScriptElement>('script[data-isomo-translate]');
    if(!script){script=document.createElement('script');script.src='https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';script.async=true;script.dataset.isomoTranslate='true';script.addEventListener('error',onScriptError,{once:true});document.head.appendChild(script);}
    else {script.addEventListener('load',init);script.addEventListener('error',onScriptError,{once:true});}
    return()=>{if(script){script.removeEventListener('load',init);script.removeEventListener('error',onScriptError);}};
  },[]);
  const previewSound = (enabled:boolean) => {
    if (!enabled) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const context = new AudioContextClass();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(660, context.currentTime);
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.045, context.currentTime + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.11);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(); oscillator.stop(context.currentTime + 0.12);
      oscillator.onended = () => { void context.close(); };
    } catch {}
  };
  const changeLanguage=(code:AppLanguage)=>{
    setAppLanguage(code);try{localStorage.setItem('isomo_app_language',code);}catch{}
    const apply=()=>{const combo=document.querySelector<HTMLSelectElement>('.goog-te-combo');if(combo){combo.value=code==='en'?'':code;combo.dispatchEvent(new Event('change'));}};
    apply();window.setTimeout(apply,500);window.setTimeout(apply,1400);
  };
  const reset = () => {appearance.selectTheme(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');setTextSize('normal');setDensity('comfortable');setReduceMotion(false);setHighContrast(false);setSoundEffects(true);changeLanguage('en');};
  const openMusic = () => { document.dispatchEvent(new Event('isomo-open-focus-music')); onClose(); };
  return <div className="app-settings-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="app-settings-panel" role="dialog" aria-modal="true" aria-label="App settings">
      <header className="app-settings-header"><div><span className="app-settings-icon"><Settings size={19}/></span><span><strong>Settings</strong><small>Make ISOMO feel right for you</small></span></div><button onClick={onClose} aria-label="Close settings"><X size={19}/></button></header>
      <div className="app-settings-content">
        <section className="app-settings-section"><h3><Sun size={16}/> Appearance</h3><ThemeSelector {...appearance}/></section>
        <section className="app-settings-section"><h3><Languages size={16}/> App language</h3><p>Translate the app interface and visible learning content. Translation quality may vary; specialist study content should be checked against trusted references.</p>
          <label className="app-settings-field"><span>Display language</span><select value={appLanguage} onChange={e=>changeLanguage(e.target.value as AppLanguage)}>{languageOptions.map(l=><option key={l.code} value={l.code}>{l.flag} {l.label} · {l.native}</option>)}</select></label>
          <div id="isomo-google-translate" className="isomo-google-translate" aria-live="polite"></div><small className="translate-status">{translateReady?'Translation service ready.':translateFailed?'Translation service could not load. Check your connection or browser content-blocking settings.':'Connecting translation service…'} English is the original app language.</small>
        </section>
        <section className="app-settings-section"><h3><Type size={16}/> Reading comfort</h3><label className="app-settings-field"><span>Text size</span><select value={textSize} onChange={e=>setTextSize(e.target.value)}><option value="small">Small</option><option value="normal">Normal</option><option value="large">Large</option></select></label><label className="app-settings-field"><span>Page spacing</span><select value={density} onChange={e=>setDensity(e.target.value)}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label></section>
        <section className="app-settings-section"><h3><Accessibility size={16}/> Accessibility</h3><label className="app-settings-toggle"><span><strong>Reduce motion</strong><small>Limit animations and transitions.</small></span><input type="checkbox" checked={reduceMotion} onChange={e=>setReduceMotion(e.target.checked)}/></label><label className="app-settings-toggle"><span><strong>Higher contrast</strong><small>Strengthen text and interface contrast.</small></span><input type="checkbox" checked={highContrast} onChange={e=>setHighContrast(e.target.checked)}/></label></section>
        <section className="app-settings-section"><h3><Volume2 size={16}/> Sound & focus</h3><label className="app-settings-toggle"><span><strong>Sound effects</strong><small>Play a short confirmation tone when this setting is changed.</small></span><input type="checkbox" checked={soundEffects} onChange={e=>{const next=e.target.checked;setSoundEffects(next);previewSound(next);}}/></label><button className="app-settings-action" onClick={openMusic}><Music2 size={16}/> Open Focus Music library</button></section>
        <section className="app-settings-section"><h3><Layout size={16}/> Workspace</h3><div className="app-settings-note"><Eye size={16}/><span>Compact spacing reduces the amount of space used by cards and sections. Your choice is saved on this device.</span></div></section>
      </div>
      <footer className="app-settings-footer"><button className="app-settings-reset" onClick={reset}><RotateCcw size={15}/> Reset settings</button><button className="app-settings-done" onClick={onClose}>Done</button></footer>
    </section>
  </div>;
}
