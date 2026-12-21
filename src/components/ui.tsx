import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { AlertTriangle, Monitor, Moon, Sun, WifiOff } from 'lucide-react';

type Choice = 'system' | 'light' | 'dark';
const KEY = 'marganetra_theme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

/** Light or dark follows the device unless you pick one; the choice is kept in this browser. */
export function applyTheme(choice: Choice = (localStorage.getItem(KEY) as Choice) || 'system') {
  const dark = choice === 'dark' || (choice === 'system' && media().matches);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#111317' : '#f7f7f5');
}

const CHOICES: [Choice, string, React.FC<{ className?: string }>][] = [
  ['system', 'Auto', Monitor],
  ['light', 'Light', Sun],
  ['dark', 'Dark', Moon],
];

/** Auto / Light / Dark. `onDark` is for bars drawn over a photo or video, which stay dark in both modes. */
export const ThemeToggle: React.FC<{ onDark?: boolean }> = ({ onDark }) => {
  const [choice, setChoice] = useState<Choice>(() => (localStorage.getItem(KEY) as Choice) || 'system');
  useEffect(() => {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
    applyTheme(choice);
    if (choice !== 'system') return;
    const m = media(), on = () => applyTheme('system');
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [choice]);

  return (
    <div role="radiogroup" aria-label="Theme" className={`inline-flex gap-0.5 rounded-md p-0.5 ${onDark ? 'bg-black/40' : 'bg-slate-100'}`}>
      {CHOICES.map(([c, label, Icon]) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={choice === c}
          aria-label={label}
          title={`Theme: ${label}`}
          onClick={() => setChoice(c)}
          className={`rounded px-1.5 py-1 ${
            onDark
              ? choice === c ? 'bg-snow text-[#16181D]' : 'text-snow/80 hover:text-snow'
              : choice === c ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Icon className="h-3.5 w-3.5" />
        </button>
      ))}
    </div>
  );
};

/** Every error shows a warning icon with its words, never colour alone. */
export const ErrorText: React.FC<{ title?: string; className?: string; children: React.ReactNode }> = ({ title, className = '', children }) => (
  <div role="alert" className={`flex items-start gap-2 text-red-700 ${className}`}>
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
    <div>
      {title && <p className="font-bold">{title}</p>}
      <div>{children}</div>
    </div>
  </div>
);

export type Source = 'trained' | 'fitted' | 'rules' | 'demo' | 'live' | 'recorded';

const SOURCES: Record<Source, string> = {
  trained: 'Trained model',
  fitted: 'Fitted formula',
  rules: 'Rules',
  demo: 'Demo data (made up)',
  live: 'Live data',
  recorded: 'Recorded data (not live)',
};

/** Says where a result comes from. MargaNetra uses no language model and no pretrained encoder. */
export const SourceBadge: React.FC<{ kind: Source; detail?: string; className?: string }> = ({ kind, detail, className = '' }) => (
  <span
    data-source={kind}
    className={`inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 ${className}`}
  >
    <span className="text-slate-900">Source:</span> {SOURCES[kind]}
    {detail && <span className="font-normal text-slate-600">· {detail}</span>}
  </span>
);

/** Calls `cb` when the browser goes on or offline (for useSyncExternalStore). */
export const watchOnline = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};

/** Shown on every screen while offline: what still works and what needs the internet. */
export const OfflineBanner: React.FC = () => {
  const online = useSyncExternalStore(watchOnline, () => navigator.onLine);
  if (online) return null;
  return (
    <div role="status" className="fixed inset-x-2 bottom-2 z-[60] mx-auto flex max-w-2xl items-start gap-2 rounded-md border border-amber-400 bg-amber-50 px-3 py-2 text-xs text-slate-900 shadow-lg">
      <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
      <p>
        <strong>You are offline.</strong> Works offline: the Bay Area forecast, the demo city, your alerts, About and Your data.
        Needs the internet: maps, live New York speeds, weather and place search.
      </p>
    </div>
  );
};

/**
 * Maps and 3D views need WebGL. If the browser has it turned off (or no graphics support), their library throws while
 * starting; this keeps the rest of the screen working and says why that part is missing.
 */
export class NeedsWebGL extends React.Component<{ what: string; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="absolute inset-0 grid place-items-center bg-slate-900 p-6 text-center text-sm text-slate-100">
        <p role="alert" className="flex max-w-sm items-start gap-2 text-left">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          {this.props.what} needs WebGL, which this browser has turned off or does not support. The rest of this screen still works.
        </p>
      </div>
    );
  }
}
