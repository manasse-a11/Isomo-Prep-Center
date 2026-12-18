import { Check, Moon, Sun, Sunrise } from 'lucide-react';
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
  return <>
    <div className="theme-options" role="group" aria-label="Appearance">
      {options.map(({ value, label, Icon }) => (
        <button key={value} type="button" className="theme-option" aria-pressed={theme === value} onClick={() => selectTheme(value)}>
          <span className="theme-preview" data-preview={value} aria-hidden="true"><Icon size={19}/></span>
          <span>{label}</span>
          {theme === value && <Check className="theme-check" size={14} aria-hidden="true"/>}
        </button>
      ))}
    </div>
    {saveFailed && <p className="theme-save-message" role="status">Appearance is saved on this device. Select it again to retry syncing to your account.</p>}
  </>;
}
