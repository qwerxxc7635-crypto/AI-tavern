import { useCallback, useEffect, useState } from 'react';

export type AsyncResource<T> =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly value: T }
  | { readonly status: 'failed'; readonly error: unknown };

/**
 * Loads read-only page data, ignores results that arrive after unmount or
 * after the loader changed, and exposes `reload` for retry buttons.
 * Pass `null` when the page has nothing to load yet (e.g. a missing route id).
 * The loader should be memoised by the caller (`useCallback`).
 */
export function useAsyncResource<T>(
  loader: (() => Promise<T>) | null,
): readonly [AsyncResource<T>, () => void] {
  const [attempt, setAttempt] = useState(0);
  const [resource, setResource] = useState<AsyncResource<T>>(
    loader === null ? { status: 'idle' } : { status: 'loading' },
  );

  useEffect(() => {
    if (loader === null) {
      setResource({ status: 'idle' });
      return;
    }
    let active = true;
    setResource({ status: 'loading' });
    loader().then(
      (value) => {
        if (active) setResource({ status: 'ready', value });
      },
      (error: unknown) => {
        if (active) setResource({ status: 'failed', error });
      },
    );
    return () => {
      active = false;
    };
  }, [loader, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return [resource, reload] as const;
}
