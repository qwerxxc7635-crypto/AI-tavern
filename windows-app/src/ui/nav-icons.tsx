import type { ReactNode } from 'react';

export type NavIconName = 'tavern' | 'quests' | 'adventure' | 'character' | 'archives' | 'my';

const PATHS: Readonly<Record<NavIconName, ReactNode>> = {
  // Hearth arch with a flame.
  tavern: (
    <>
      <path d="M4 20V10a8 8 0 0 1 16 0v10" />
      <path d="M2.5 20h19" />
      <path d="M12 17c-1.7 0-2.6-1.1-2.6-2.4 0-1.6 1.4-2.3 2.6-4.1 1.2 1.8 2.6 2.5 2.6 4.1 0 1.3-.9 2.4-2.6 2.4Z" />
    </>
  ),
  // Pinned notice.
  quests: (
    <>
      <path d="M6 3.5h12v17H6z" />
      <path d="M9 8h6M9 11.5h6M9 15h3.5" />
      <circle cx="12" cy="3.5" r="1.2" />
    </>
  ),
  // Compass.
  adventure: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8z" />
    </>
  ),
  // Bust.
  character: (
    <>
      <circle cx="12" cy="8" r="3.8" />
      <path d="M4.5 20.5c.8-4 3.7-6.2 7.5-6.2s6.7 2.2 7.5 6.2" />
    </>
  ),
  // Bound book.
  archives: (
    <>
      <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z" />
      <path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19" />
      <path d="M9 7.5h6" />
    </>
  ),
  // Gear.
  my: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
    </>
  ),
};

export function NavIcon({ name }: { readonly name: NavIconName }) {
  return (
    <svg
      className="nav-icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
