import { useEffect, useRef, useState } from 'react';

const NEAR_BOTTOM_PX = 48;

/**
 * Keeps a scrolling log pinned to its newest entry, the way chat and story
 * feeds behave. New content (a change in `revision`) always scrolls to the end;
 * layout changes (a composer growing, fonts loading) only do so while the
 * reader has not scrolled up to re-read earlier text.
 *
 * Returns a callback ref so the log may mount after a loading state.
 */
export function useStickToBottom<T extends HTMLElement>(
  revision: unknown,
): (element: T | null) => void {
  const [element, setElement] = useState<T | null>(null);
  const pinned = useRef(true);

  useEffect(() => {
    if (element === null) return undefined;
    const onScroll = () => {
      pinned.current =
        element.scrollHeight - element.scrollTop - element.clientHeight <= NEAR_BOTTOM_PX;
    };
    element.addEventListener('scroll', onScroll, { passive: true });
    if (typeof ResizeObserver === 'undefined') {
      return () => element.removeEventListener('scroll', onScroll);
    }
    const observer = new ResizeObserver(() => {
      if (pinned.current) scrollToEnd(element);
    });
    observer.observe(element);
    for (const child of Array.from(element.children)) observer.observe(child);
    return () => {
      element.removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, [element, revision]);

  useEffect(() => {
    if (element === null) return;
    pinned.current = true;
    scrollToEnd(element);
  }, [element, revision]);

  return setElement;
}

function scrollToEnd(element: HTMLElement): void {
  element.scrollTo?.({ top: element.scrollHeight });
}
