import { useState, useSyncExternalStore } from 'react';
import s from './meetings.module.css';

const themes = ['Classic', 'Traced'] as const;
const layouts = ['Orbit', 'Index', 'Atlas'];
const storageKey = 'dege.meetings.appearance';
function saved() {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}
function subscribe(refresh: () => void) {
  window.addEventListener('storage', refresh);
  return () => window.removeEventListener('storage', refresh);
}

export function useAppearance() {
  const stored = useSyncExternalStore(subscribe, saved, () => null);
  const [choice, setChoice] = useState<string>();
  const [mode, layout] = (choice ?? stored ?? '').split('/');
  const theme = mode === 'Classic' ? 'Classic' : 'Traced';
  const design = layouts.indexOf(layout || 'Index');
  function choose(value: string) {
    setChoice(value);
    try {
      localStorage.setItem(storageKey, value);
    } catch {
      // The in-memory choice still works with storage disabled.
    }
  }
  return { theme, design: design < 0 ? 1 : design, choose };
}

export function Appearance({
  theme,
  design,
  choose,
  network,
}: ReturnType<typeof useAppearance> & { network: boolean }) {
  return (
    <>
      <button
        className={s.launcher}
        popoverTarget="appearance"
        aria-label="Appearance"
        title="Appearance"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 3.5a8.5 8.5 0 0 0 0 17Z" fill="currentColor" />
        </svg>
      </button>
      <div
        id="appearance"
        popover="auto"
        className={s.appearance}
        role="group"
        aria-label="Appearance"
      >
        <fieldset>
          <legend>Theme</legend>
          {themes.map((name) => (
            <button
              key={name}
              aria-pressed={name === theme}
              onClick={() => choose(name + '/' + layouts[design])}
            >
              {name}
            </button>
          ))}
        </fieldset>
        {network && (
          <fieldset>
            <legend>Network layout</legend>
            {layouts.map((name, i) => (
              <button
                key={name}
                aria-pressed={i === design}
                onClick={() => choose(theme + '/' + name)}
              >
                {name}
              </button>
            ))}
          </fieldset>
        )}
      </div>
    </>
  );
}
