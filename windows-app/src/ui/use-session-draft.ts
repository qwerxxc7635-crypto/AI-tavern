import { useCallback, useState } from 'react';

const PREFIX = 'ember-tavern.draft.';

/**
 * Text input state that survives leaving and re-opening a page within the same
 * app session (checking the character sheet mid-sentence, say). It is a
 * convenience only: storage failures fall back to plain in-memory state, and
 * setting the value to '' (after a successful submit) forgets the draft.
 * A null key disables persistence.
 */
export function useSessionDraft(key: string | null): readonly [string, (value: string) => void] {
  const storageKey = key === null ? null : `${PREFIX}${key}`;
  const [state, setState] = useState(() => ({ storageKey, value: read(storageKey) }));
  // A different save or NPC on the same mounted page gets its own draft.
  const current = state.storageKey === storageKey ? state : { storageKey, value: read(storageKey) };
  if (current !== state) setState(current);

  const update = useCallback(
    (value: string) => {
      setState({ storageKey, value });
      if (storageKey === null) return;
      try {
        if (value === '') window.sessionStorage.removeItem(storageKey);
        else window.sessionStorage.setItem(storageKey, value);
      } catch {
        // Session storage is optional; the draft stays in memory.
      }
    },
    [storageKey],
  );
  return [current.value, update] as const;
}

function read(storageKey: string | null): string {
  if (storageKey === null) return '';
  try {
    return window.sessionStorage.getItem(storageKey) ?? '';
  } catch {
    return '';
  }
}
