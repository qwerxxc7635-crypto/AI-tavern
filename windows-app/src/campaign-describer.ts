import type { CampaignSummary } from './campaign-gateway.js';
import { windowsTavernService } from './tavern-service.js';
import { universalCharacterCreationService } from './universal-character-creation-service.js';

export interface CampaignDescription {
  /** Character name, when a character has been created. */
  readonly hero: string | null;
  /** World and tavern names, when the tavern exists. */
  readonly place: string | null;
}

export type CampaignDescriber = (
  campaign: Pick<CampaignSummary, 'id' | 'state'>,
) => Promise<CampaignDescription>;

const NO_DESCRIPTION: CampaignDescription = Object.freeze({ hero: null, place: null });
const STATES_WITH_TAVERN = new Set(['TAVERN', 'ADVENTURE', 'SETTLEMENT']);
const STATES_WITH_CHARACTER = new Set([
  'CREATING_CHARACTER',
  'GENERATING_TAVERN',
  ...STATES_WITH_TAVERN,
]);

/**
 * Reads the names a player recognises a save by. Every lookup is read-only and
 * optional: a save that cannot be described still lists with its short id.
 */
export const describeCampaign: CampaignDescriber = async (campaign) => {
  const [hero, place] = await Promise.all([
    STATES_WITH_CHARACTER.has(campaign.state) ? loadHeroName(campaign.id) : Promise.resolve(null),
    STATES_WITH_TAVERN.has(campaign.state)
      ? windowsTavernService
          .load(campaign.id)
          .then((snapshot) =>
            snapshot.tavern === null
              ? nonEmpty(snapshot.source.world.name)
              : `${snapshot.source.world.name} · ${snapshot.tavern.name}`,
          )
          .catch(() => null)
      : Promise.resolve(null),
  ]);
  return hero === null && place === null ? NO_DESCRIPTION : { hero, place };
};

export type HeroNameLoader = (campaignId: string) => Promise<string | null>;

/** The save's character name, or null when there is none yet or it cannot be read. */
export const loadHeroName: HeroNameLoader = (campaignId) =>
  universalCharacterCreationService
    .load(campaignId)
    .then((snapshot) => nonEmpty(snapshot.session?.draft.name))
    .catch(() => null);

function nonEmpty(value: string | undefined): string | null {
  return value === undefined || value.trim() === '' ? null : value;
}
