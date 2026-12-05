// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { ArchivesPage } from './archives-page.js';
import type { AdventureArchive } from './settlement-service.js';

afterEach(cleanup);

describe('ArchivesPage', () => {
  it('renders committed rewards, world facts, choices and tavern changes', async () => {
    render(
      <MemoryRouter initialEntries={['/archives?campaignId=campaign']}>
        <ArchivesPage service={{ list: async () => [archive] }} />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Beacon' })).toBeTruthy();
    expect(screen.getByText('Compass — Stormglass')).toBeTruthy();
    expect(screen.getByText('Road flooded')).toBeTruthy();
    expect(screen.getByText('Lens above hearth')).toBeTruthy();
    expect(screen.getByText(/D20 14/)).toBeTruthy();
    expect(screen.getByText(/Ilyra/)).toBeTruthy();
    expect(screen.getByText(/SUMMARIZE_ADVENTURE/)).toBeTruthy();
    expect(screen.getByText('成功', { selector: '.archive-card__outcome' })).toBeTruthy();
  });

  it('summarizes the ledger and filters by outcome and search text', async () => {
    const failed: AdventureArchive = {
      ...archive,
      adventureId: 'adventure-2',
      title: 'Fog Caravan',
      outcome: 'FAILURE',
      completedAt: '2026-08-02T00:00:00.000Z',
    };
    render(
      <MemoryRouter initialEntries={['/archives?campaignId=campaign']}>
        <ArchivesPage service={{ list: async () => [archive, failed] }} />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: 'Beacon' });
    expect(screen.getByText('50%')).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Fog Caravan',
      'Beacon',
    ]);

    fireEvent.click(screen.getByRole('button', { name: '失败' }));
    expect(screen.queryByRole('heading', { name: 'Beacon' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Fog Caravan' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '全部' }));
    fireEvent.change(screen.getByRole('searchbox', { name: '搜索档案' }), {
      target: { value: 'ilyra' },
    });
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
    fireEvent.change(screen.getByRole('searchbox', { name: '搜索档案' }), {
      target: { value: 'nothing-matches' },
    });
    expect(screen.getByText('没有符合条件的档案。')).toBeTruthy();
  });

  it('retries after a failed read', async () => {
    let calls = 0;
    render(
      <MemoryRouter initialEntries={['/archives?campaignId=campaign']}>
        <ArchivesPage
          service={{
            list: async () => {
              calls += 1;
              if (calls === 1) throw new Error('offline');
              return [];
            },
          }}
        />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: '重新读取' }));
    expect(await screen.findByText('尚无已结算冒险')).toBeTruthy();
  });
});
const archive: AdventureArchive = {
  campaignId: 'campaign',
  adventureId: 'adventure',
  title: 'Beacon',
  outcome: 'SUCCESS',
  summary: 'The beacon burns.',
  keyDecisions: ['Stayed'],
  unresolvedThreads: [],
  nextDirections: ['Rest'],
  diceResults: [
    {
      raw: 14,
      modifier: 2,
      total: 16,
      dc: 11,
      result: 'SUCCESS',
      attributeModifier: 2,
      equipmentModifier: 0,
      statusModifier: 0,
    },
  ],
  participantNpcs: [{ id: 'owner', name: 'Ilyra' }],
  unresolvedClues: [],
  tavernChange: { kind: 'TROPHY', description: 'Lens above hearth' },
  acquiredItems: [{ name: 'Compass', description: 'Stormglass' }],
  worldFacts: [{ statement: 'Road flooded', kind: 'DEVELOPING_FACT' }],
  generationUses: [{ task: 'SUMMARIZE_ADVENTURE', modelName: 'ember-fake-v1', promptVersion: 2 }],
  completedAt: '2026-08-01T00:00:00.000Z',
};
