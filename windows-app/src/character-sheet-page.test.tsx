// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { CharacterRuleState } from '@ember-tavern/contracts';

import { CharacterSheetPage, formatGameTime } from './character-sheet-page.js';
import {
  createCharacterSheetService,
  type CharacterSheet,
  type CharacterSheetService,
} from './character-sheet-service.js';

afterEach(cleanup);

const campaign = 'campaign-sheet';

describe('CharacterSheetPage', () => {
  it('renders the confirmed profile together with live rules state', async () => {
    renderPage({ load: async () => ({ status: 'READY', sheet: sheet() }) });

    expect(await screen.findByRole('heading', { name: /沈烬/ })).toBeTruthy();
    expect(screen.getByText('流亡剑修 · 被逐出宗门的年轻剑修')).toBeTruthy();
    expect(screen.getByText('9 / 14')).toBeTruthy();
    expect(screen.getByText('37')).toBeTruthy();
    expect(screen.getByText('第3天 01:10')).toBeTruthy();
    expect(screen.getByText('轻伤')).toBeTruthy();
    expect(screen.getByText('-1')).toBeTruthy();
    expect(screen.getByText('剑术 +2')).toBeTruthy();
    expect(screen.getByText('一诺千金')).toBeTruthy();
    expect(screen.getByText('秘密（点击揭开）')).toBeTruthy();
  });

  it('falls back to creation data when the rules ledger is unavailable', async () => {
    renderPage({ load: async () => ({ status: 'READY', sheet: { ...sheet(), rules: null } }) });

    expect(await screen.findByText(/实时规则状态暂不可用/)).toBeTruthy();
    expect(screen.getByText('—', { selector: '.vital--hp strong' })).toBeTruthy();
  });

  it('offers to continue creation when no character is confirmed yet', async () => {
    renderPage({
      load: async () => ({ status: 'NOT_CREATED', campaignState: 'CREATING_CHARACTER' }),
    });

    const link = await screen.findByRole('link', { name: '继续创建' });
    expect(link.getAttribute('href')).toBe(`/character/create?campaignId=${campaign}`);
  });

  it('shows a retryable error and reloads on demand', async () => {
    const load = vi
      .fn<CharacterSheetService['load']>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ status: 'READY', sheet: sheet() });
    renderPage({ load });

    fireEvent.click(await screen.findByRole('button', { name: '重新读取' }));
    expect(await screen.findByRole('heading', { name: /沈烬/ })).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('createCharacterSheetService', () => {
  it('reports NOT_CREATED until the creation session is confirmed', async () => {
    const service = createCharacterSheetService({
      creation: {
        load: async () => ({ campaignState: 'CREATING_CHARACTER', session: null }) as never,
      },
      rules: { load: vi.fn() },
    });
    await expect(service.load(campaign)).resolves.toEqual({
      status: 'NOT_CREATED',
      campaignState: 'CREATING_CHARACTER',
    });
  });

  it('keeps the profile readable when rules state cannot be loaded', async () => {
    const { profile, confirmedAt } = sheet();
    const service = createCharacterSheetService({
      creation: {
        load: async () =>
          ({
            campaignState: 'TAVERN',
            session: { status: 'CONFIRMED', draft: profile, confirmedAt },
          }) as never,
      },
      rules: { load: async () => Promise.reject(new Error('missing ledger')) },
    });
    const result = await service.load(campaign);
    expect(result).toMatchObject({ status: 'READY', sheet: { rules: null, profile } });
  });
});

describe('formatGameTime', () => {
  it('formats in-world minutes as day and clock time', () => {
    expect(formatGameTime(0)).toBe('第1天 00:00');
    expect(formatGameTime(2950)).toBe('第3天 01:10');
  });
});

function renderPage(service: CharacterSheetService) {
  return render(
    <MemoryRouter initialEntries={[`/character?campaignId=${campaign}`]}>
      <CharacterSheetPage service={service} />
    </MemoryRouter>,
  );
}

function sheet(): CharacterSheet {
  const rules = {
    schemaVersion: 1,
    campaignId: campaign,
    playerCharacterId: 'character-sheet',
    baseAttributes: { physique: 4, agility: 3, knowledge: 2, charisma: 1 },
    skills: [{ key: '剑术', value: 2 }],
    hitPoints: { current: 9, max: 14 },
    statuses: [
      {
        id: 'wound',
        kind: 'DEBUFF',
        label: '轻伤',
        attributeModifiers: { agility: -1 },
        expiresAtGameMinute: null,
      },
    ],
    equippedItemIds: [],
    money: 37,
    gameTimeMinutes: 2950,
    traitModifiers: [],
    resources: [],
    revision: 3,
    updatedAt: '2026-11-20T08:00:00.000Z',
  } as unknown as CharacterRuleState;
  return {
    confirmedAt: '2026-11-20T08:00:00.000Z',
    rules,
    profile: {
      kind: 'UNIVERSAL_CHARACTER_DRAFT',
      schemaVersion: 1,
      id: 'character-sheet',
      campaignId: campaign,
      name: '沈烬',
      nickname: '灰狐',
      gender: null,
      age: 22,
      identity: '被逐出宗门的年轻剑修',
      ancestry: null,
      birthplace: '赤霞山脚',
      socialClass: null,
      faith: null,
      appearance: '旧青袍上留着烧灼痕迹。',
      personality: '克制、守诺。',
      values: ['承诺'],
      goals: ['查清师门旧案'],
      fears: [],
      secrets: ['曾私放被追捕的妖灵'],
      family: [],
      education: [],
      importantPeople: [],
      enemies: [],
      experiences: [],
      concept: '守诺的流亡剑修',
      storyPreferences: [],
      contentBoundaries: {
        allowHorror: true,
        allowPermanentDeath: false,
        allowRomance: true,
        allowBetrayal: true,
        excludedContent: [],
      },
      career: { id: null, displayName: '流亡剑修', legacyArchetype: 'WARRIOR' },
      attributes: { physique: 4, agility: 3, knowledge: 2, charisma: 1 },
      derivedAttributes: [],
      skills: [],
      proficiencies: ['长剑'],
      abilities: [],
      languages: ['通用语'],
      wealth: 0,
      equipmentIds: [],
      reputations: [],
      relationships: [],
      traits: [{ id: 'trait-promise', name: '一诺千金', description: '答应的事会尽力做到。' }],
      statuses: [],
      legacyBackground: {
        birthplace: '赤霞山脚',
        formativeExperience: '',
        adventureMotivation: '',
        secret: '',
        importantPerson: '',
        tavernArrivalReason: '',
      },
      extensions: [],
    } as unknown as CharacterSheet['profile'],
  };
}
