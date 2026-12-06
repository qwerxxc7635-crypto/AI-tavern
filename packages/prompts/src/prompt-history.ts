import { AI_TASKS, type AITask } from '@ember-tavern/ai-core';
import { promptVersion, type PromptVersion } from '@ember-tavern/contracts';

export interface PromptHistoryEntry {
  readonly task: AITask;
  readonly version: PromptVersion;
  readonly change: string;
}

const initial: readonly PromptHistoryEntry[] = AI_TASKS.map((task) =>
  Object.freeze({
    task,
    version: promptVersion(1),
    change: 'Initial v0.1 task prompt and structured-output contract.',
  }),
);

export const PROMPT_HISTORY: readonly PromptHistoryEntry[] = Object.freeze([
  ...initial,
  Object.freeze({
    task: 'GENERATE_WORLD',
    version: promptVersion(2),
    change: 'Generate a structured World Constitution before downstream world details.',
  }),
  Object.freeze({
    task: 'REFINE_WORLD',
    version: promptVersion(2),
    change: 'Keep revised world content consistent with the structured Constitution.',
  }),
  Object.freeze({
    task: 'GENERATE_CHARACTER_TRAITS',
    version: promptVersion(2),
    change: 'Generate six candidates so the player can choose exactly two.',
  }),
  Object.freeze({
    task: 'COMPLETE_CHARACTER_BACKGROUND',
    version: promptVersion(2),
    change: 'Generate narrative initial equipment while local rules retain mechanical authority.',
  }),
  Object.freeze({
    task: 'GENERATE_NPCS',
    version: promptVersion(2),
    change: 'Generate three attributed tavern rumors together with the initial NPC roster.',
  }),
  Object.freeze({
    task: 'SUMMARIZE_ADVENTURE',
    version: promptVersion(2),
    change:
      'Include locally validated settlement proposals, tavern consequences, and next directions.',
  }),
  Object.freeze({
    task: 'GENERATE_WORLD_EVENT',
    version: promptVersion(2),
    change: 'Build settlement world events from filtered clocks, factions, and recent events.',
  }),
  Object.freeze({
    task: 'GENERATE_ADVENTURE_TURN',
    version: promptVersion(2),
    change: 'Ground every turn in the persisted SceneFrame recovery and authority boundaries.',
  }),
  Object.freeze({
    task: 'GENERATE_ADVENTURE_TURN',
    version: promptVersion(3),
    change: 'Interpret explicit action, dialogue, and observation intent modes.',
  }),
  Object.freeze({
    task: 'GENERATE_ADVENTURE_TURN',
    version: promptVersion(4),
    change: 'Require 3-5 grounded and distinct suggestions for active scenes.',
  }),
  Object.freeze({
    task: 'RESOLVE_DICE_RESULT',
    version: promptVersion(2),
    change: 'Narrate only after raw, modifier, total, DC, and result are fixed locally.',
  }),
  Object.freeze({
    task: 'RESOLVE_DICE_RESULT',
    version: promptVersion(3),
    change: 'Restrict state proposals to native-commit-compatible FACT patches.',
  }),
  Object.freeze({
    task: 'NPC_REPLY',
    version: promptVersion(2),
    change: 'Consume only actor-scoped Truth and Claim knowledge projections.',
  }),
  Object.freeze({
    task: 'GENERATE_NPCS',
    version: promptVersion(3),
    change: 'Source each tavern rumor as a lightweight NPC Claim with basis and confidence.',
  }),
  Object.freeze({
    task: 'GENERATE_NPCS',
    version: promptVersion(4),
    change: 'Avoid repeated phrases and duplicate NPC identity/personality archetypes.',
  }),
  Object.freeze({
    task: 'NPC_REPLY',
    version: promptVersion(3),
    change: 'Reject substantial phrase repetition inside a generated reply.',
  }),
  Object.freeze({
    task: 'NPC_REPLY',
    version: promptVersion(4),
    change: 'Require 3-5 distinct optional Action Composer topics.',
  }),
  Object.freeze({
    task: 'NPC_REPLY',
    version: promptVersion(5),
    change: 'Consume explainably retrieved World Lore without broadening NPC knowledge authority.',
  }),
  Object.freeze({
    task: 'GENERATE_QUEST',
    version: promptVersion(2),
    change: 'Avoid recent quest structures and substantial repeated phrases.',
  }),
  Object.freeze({
    task: 'GENERATE_QUEST',
    version: promptVersion(3),
    change:
      'Ground dynamic sources in locked Constitution, visible facts, local provenance and adapter budget.',
  }),
  Object.freeze({
    task: 'GENERATE_QUEST',
    version: promptVersion(4),
    change: 'Tie every quest to the player-authored storyline through a concrete thread.',
  }),
  Object.freeze({
    task: 'GENERATE_ADVENTURE_TURN',
    version: promptVersion(5),
    change: 'Forbid reusing NPC catchphrases or sentences from recent turns.',
  }),
  Object.freeze({
    task: 'NPC_REPLY',
    version: promptVersion(6),
    change: 'Propose visible relationship feedback for concrete offers, threats and appeals.',
  }),
]);
