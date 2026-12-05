import { afterEach, describe, expect, it, vi } from 'vitest';

import { describeCampaign } from './campaign-describer.js';
import { windowsTavernService } from './tavern-service.js';
import { universalCharacterCreationService } from './universal-character-creation-service.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('describeCampaign', () => {
  it('reads the hero name and the world and tavern names for a tavern save', async () => {
    vi.spyOn(universalCharacterCreationService, 'load').mockResolvedValue({
      session: { draft: { name: '沈烬' } },
    } as never);
    vi.spyOn(windowsTavernService, 'load').mockResolvedValue({
      source: { world: { name: '灰港' } },
      tavern: { name: '灯笼酒馆' },
    } as never);

    await expect(describeCampaign({ id: 'campaign-a', state: 'TAVERN' })).resolves.toEqual({
      hero: '沈烬',
      place: '灰港 · 灯笼酒馆',
    });
  });

  it('does not query anything for a save that is still building its world', async () => {
    const creation = vi.spyOn(universalCharacterCreationService, 'load');
    const tavern = vi.spyOn(windowsTavernService, 'load');

    await expect(
      describeCampaign({ id: 'campaign-b', state: 'CREATING_WORLD' } as never),
    ).resolves.toEqual({ hero: null, place: null });
    expect(creation).not.toHaveBeenCalled();
    expect(tavern).not.toHaveBeenCalled();
  });

  it('treats unreadable saves as undescribed instead of failing the list', async () => {
    vi.spyOn(universalCharacterCreationService, 'load').mockRejectedValue(new Error('locked'));
    vi.spyOn(windowsTavernService, 'load').mockRejectedValue(new Error('locked'));

    await expect(describeCampaign({ id: 'campaign-c', state: 'ADVENTURE' })).resolves.toEqual({
      hero: null,
      place: null,
    });
  });
});
