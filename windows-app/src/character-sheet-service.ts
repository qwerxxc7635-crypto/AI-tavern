import { campaignId, type CharacterRuleState } from '@ember-tavern/contracts';

import { tauriRulesEngineGateway, type RulesEngineGateway } from './rules-engine-service.js';
import {
  universalCharacterCreationService,
  type UniversalCharacterCreationSnapshot,
} from './universal-character-creation-service.js';

type CharacterProfile = NonNullable<UniversalCharacterCreationSnapshot['session']>['draft'];

export interface CharacterSheet {
  readonly profile: CharacterProfile;
  readonly confirmedAt: string | null;
  /** Live rules state; `null` when the rules ledger could not be read. */
  readonly rules: CharacterRuleState | null;
}

export type CharacterSheetResult =
  | { readonly status: 'READY'; readonly sheet: CharacterSheet }
  | { readonly status: 'NOT_CREATED'; readonly campaignState: string };

export interface CharacterSheetService {
  load(campaignIdValue: string): Promise<CharacterSheetResult>;
}

interface CharacterSheetSources {
  readonly creation: Pick<typeof universalCharacterCreationService, 'load'>;
  readonly rules: Pick<RulesEngineGateway, 'load'>;
}

/**
 * Reads the confirmed character profile and, when available, the live rules
 * ledger (HP, statuses, money, skills). Both come from SQLite; nothing here
 * writes game facts.
 */
export function createCharacterSheetService(
  sources: CharacterSheetSources = {
    creation: universalCharacterCreationService,
    rules: tauriRulesEngineGateway,
  },
): CharacterSheetService {
  return {
    async load(campaignIdValue) {
      campaignId(campaignIdValue);
      const snapshot = await sources.creation.load(campaignIdValue);
      const session = snapshot.session;
      if (session === null || session.status !== 'CONFIRMED') {
        return { status: 'NOT_CREATED', campaignState: snapshot.campaignState };
      }
      // The rules ledger is optional for display: a character confirmed before
      // the rules engine existed still has a readable profile.
      const rules: CharacterRuleState | null = await sources.rules
        .load(session.draft.id)
        .catch(() => null);
      return {
        status: 'READY',
        sheet: { profile: session.draft, confirmedAt: session.confirmedAt, rules },
      };
    },
  };
}

export const windowsCharacterSheetService = createCharacterSheetService();
