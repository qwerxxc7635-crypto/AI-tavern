// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useSessionDraft } from './use-session-draft.js';

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

let setter: ((value: string) => void) | undefined;

function Probe({ draftKey }: { readonly draftKey: string | null }) {
  const [value, setValue] = useSessionDraft(draftKey);
  setter = setValue;
  return <output>{value === '' ? '（空）' : value}</output>;
}

describe('useSessionDraft', () => {
  it('restores a draft after the page is left and reopened', () => {
    const first = render(<Probe draftKey="adventure.campaign-a" />);
    act(() => setter?.('潜入地窖'));
    first.unmount();

    render(<Probe draftKey="adventure.campaign-a" />);
    expect(screen.getByText('潜入地窖')).toBeTruthy();
  });

  it('keeps drafts apart per key and forgets a submitted draft', () => {
    const view = render(<Probe draftKey="npc.campaign-a.npc-1" />);
    act(() => setter?.('你好'));
    view.rerender(<Probe draftKey="npc.campaign-a.npc-2" />);
    expect(screen.getByText('（空）')).toBeTruthy();

    view.rerender(<Probe draftKey="npc.campaign-a.npc-1" />);
    expect(screen.getByText('你好')).toBeTruthy();
    act(() => setter?.(''));
    expect(window.sessionStorage.getItem('ember-tavern.draft.npc.campaign-a.npc-1')).toBeNull();
  });

  it('works in memory when persistence is disabled', () => {
    render(<Probe draftKey={null} />);
    act(() => setter?.('临时'));
    expect(screen.getByText('临时')).toBeTruthy();
    expect(window.sessionStorage.length).toBe(0);
  });
});
