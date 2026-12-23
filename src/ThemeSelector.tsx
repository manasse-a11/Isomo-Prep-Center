import { Moon, Sun, Sunrise } from 'lucide-react';
import type { Theme } from './useTheme';

const options = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'mild', label: 'Mild', Icon: Sunrise },
  { value: 'dark', label: 'Dark', Icon: Moon },
] as const;

export type ThemeSelectorProps = {
  theme: Theme;
  selectTheme: (theme: Theme) => void;
  saveFailed: boolean;
};

export default function ThemeSelector({ theme, selectTheme, saveFailed }: ThemeSelectorProps) {
  const currentIndex = options.findIndex(option => option.value === theme);
  const current = options[currentIndex] ?? options[0];
  const next = options[(currentIndex + 1) % options.length];
  const Icon = current.Icon;

  return (
    <div className="theme-control-wrap">
      <button
        type="button"
        className="theme-cycle-button"
        aria-label={`Current theme: ${current.label}. Switch to ${next.label} theme.`}
        title={`Theme: ${current.label} · Click to switch to ${next.label}`}
        onClick={() => selectTheme(next.value)}
      >
        <span className="theme-cycle-icon" aria-hidden="true"><Icon size={18} /></span>
        <span className="theme-cycle-label">{current.label}</span>
        <span className="theme-cycle-hint" aria-hidden="true">↻</span>
      </button>
      {saveFailed && <span className="theme-save-message" role="status">Theme is saved on this device; account sync will retry when online.</span>}
    </div>
  );
}
