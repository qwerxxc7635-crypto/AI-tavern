/**
 * Real-model full-flow playtest.
 *
 * Drives the core loop (world → careers → character → tavern → NPCs → talk →
 * quests → adventure turns with D20 checks → settlement) against a real
 * OpenAI-compatible model, using the production prompts (`formatTaskPrompt`),
 * the production output validators (`validateAIOutput`) and one structural
 * repair attempt, like the desktop orchestrator. Each step feeds the validated
 * output of the previous ones forward, so the run shows whether a real model
 * can carry a whole session, and the transcript shows whether it is fun.
 *
 * Persistence is in memory: this exercises the AI contract, not the Rust store.
 *
 * Opt-in only. Required environment:
 *   EMBER_REAL_PLAYTEST_API_KEY   provider key (never written to disk by this test)
 *   EMBER_REAL_PLAYTEST_OUT       directory for transcript.md and run.json
 * Optional:
 *   EMBER_REAL_PLAYTEST_BASE_URL  default https://api.deepseek.com/
 *   EMBER_REAL_PLAYTEST_MODEL     default deepseek-flash
 *   EMBER_REAL_PLAYTEST_SCENARIO  scenario key (see SCENARIOS), default harbor
 */
import { randomInt } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';

import { describe, expect, test } from 'vitest';

import {
  questStructureSignature,
  validateAIOutput,
  withReasoningHeadroom,
  type AITask,
  type ModelCapabilities,
} from '@ember-tavern/ai-core';
import { isoTimestamp } from '@ember-tavern/contracts';

import { formatOutputRepairPrompt, formatTaskPrompt } from './provider-format.js';

const API_KEY = process.env['EMBER_REAL_PLAYTEST_API_KEY'];
const OUT_DIR = process.env['EMBER_REAL_PLAYTEST_OUT'];
const BASE_URL = process.env['EMBER_REAL_PLAYTEST_BASE_URL'] ?? 'https://api.deepseek.com/';
const MODEL = process.env['EMBER_REAL_PLAYTEST_MODEL'] ?? 'deepseek-flash';
const SCENARIO_KEY = process.env['EMBER_REAL_PLAYTEST_SCENARIO'] ?? 'harbor';

/** Output budgets mirror the desktop services that run each task. */
const MAX_OUTPUT_TOKENS: Readonly<Partial<Record<AITask, number>>> = {
  GENERATE_WORLD: 4_096,
  GENERATE_CAREER_POOL: 8_000,
  GENERATE_QUICK_CHARACTER: 8_000,
  GENERATE_TAVERN: 6_000,
  GENERATE_NPCS: 6_000,
  NPC_REPLY: 2_000,
  GENERATE_DIALOGUE_SUGGESTIONS: 800,
  GENERATE_QUEST: 4_000,
  GENERATE_ADVENTURE_PLAN: 8_000,
  GENERATE_ADVENTURE_TURN: 8_000,
  RESOLVE_DICE_RESULT: 8_000,
  SUMMARIZE_ADVENTURE: 8_000,
};

const CAPABILITIES: ModelCapabilities = {
  text: true,
  streaming: true,
  systemMessages: true,
  jsonMode: true,
  jsonSchema: false,
  toolCalling: false,
  reasoning: true,
  contextWindowTokens: 1_000_000,
  costStatus: 'PAID',
  checkedAt: isoTimestamp('2026-12-06T00:00:00.000Z'),
};

interface Scenario {
  readonly concept: string;
  readonly storyPreferences: readonly string[];
  /** The player's own plot, which a custom-story game must honour. */
  readonly playerPlot: string;
  readonly playerConcept: string;
  /** Free-form inputs by adventure turn number; other turns follow a suggestion. */
  readonly freeActions: Readonly<
    Record<number, { readonly mode: 'ACTION' | 'DIALOGUE' | 'OBSERVE'; readonly text: string }>
  >;
  readonly tavernTalk: readonly string[];
}

const SCENARIOS: Readonly<Record<string, Scenario>> = {
  harbor: {
    concept: '潮湿的港口城邦，灯塔守护航路，海底沉睡着古老的潮汐神。低魔、蒸汽初兴。',
    storyPreferences: ['悬疑调查', '人情与背叛', '航海冒险', '寻找失踪的亲人'],
    playerPlot:
      '我的主线：主角的双胞胎妹妹三年前随一艘走私船失踪，最近有人在港口见过她戴着潮汐教团的面具。',
    playerConcept: '被除名的前海关缉私员，擅长察言观色，想找回失踪的双胞胎妹妹',
    freeActions: {
      1: { mode: 'OBSERVE', text: '我先不急着行动，仔细观察周围有没有潮汐教团的面具或记号。' },
      3: {
        mode: 'DIALOGUE',
        text: '我拿出妹妹的旧发簪给在场的人看：“三年前，你们见过戴这个的姑娘吗？”',
      },
      5: { mode: 'ACTION', text: '我掀翻桌子制造混乱，趁机溜进后面锁着的储藏室。' },
      7: {
        mode: 'ACTION',
        text: '我放弃原来的计划，改为跟踪那个最可疑的人，看他会去见谁。',
      },
    },
    tavernTalk: [
      '老板，最近港口有什么怪事吗？',
      '我在找一个人，三年前失踪的，可能和潮汐教团有关。',
      '如果我帮你解决麻烦，你能替我打听消息吗？',
    ],
  },
};

interface CallRecord {
  readonly step: string;
  readonly task: AITask;
  readonly ok: boolean;
  readonly repaired: boolean;
  readonly latencyMs: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly reasoningTokens: number;
  readonly finishReason: string;
  readonly error: string | null;
  readonly repairReason: string | null;
}

class PlaytestLog {
  public readonly calls: CallRecord[] = [];
  public readonly transcript: string[] = [];
  public readonly findings: string[] = [];

  public section(title: string): void {
    this.transcript.push(`\n## ${title}\n`);
  }

  public line(text: string): void {
    this.transcript.push(text);
  }

  public finding(text: string): void {
    this.findings.push(text);
    this.transcript.push(`> ⚠️ ${text}`);
  }
}

interface ProviderResult {
  readonly content: string;
  readonly finishReason: string;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly reasoningTokens: number;
}

async function callProvider(
  messages: readonly { readonly role: string; readonly content: string }[],
  maxTokens: number,
  temperature: number,
): Promise<ProviderResult> {
  const response = await fetch(new URL('chat/completions', BASE_URL), {
    method: 'POST',
    headers: {
      authorization: `Bearer ${API_KEY ?? ''}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL,
      messages: messages.map(({ role, content }) => ({ role: role.toLowerCase(), content })),
      response_format: { type: 'json_object' },
      max_tokens: maxTokens,
      temperature,
    }),
    signal: AbortSignal.timeout(300_000),
  });
  const body = (await response.json()) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${JSON.stringify(body).slice(0, 400)}`);
  }
  const choice = (body['choices'] as Record<string, unknown>[])[0] ?? {};
  const message = (choice['message'] ?? {}) as Record<string, unknown>;
  const usage = (body['usage'] ?? {}) as Record<string, unknown>;
  const details = (usage['completion_tokens_details'] ?? {}) as Record<string, unknown>;
  return {
    content: typeof message['content'] === 'string' ? message['content'] : '',
    finishReason: String(choice['finish_reason'] ?? 'unknown'),
    promptTokens: Number(usage['prompt_tokens'] ?? 0),
    completionTokens: Number(usage['completion_tokens'] ?? 0),
    reasoningTokens: Number(details['reasoning_tokens'] ?? 0),
  };
}

/** One production-shaped task call: format, generate, validate, at most one repair. */
async function runTask<T>(
  log: PlaytestLog,
  step: string,
  task: AITask,
  input: unknown,
  temperature = 0.8,
): Promise<T | null> {
  const maxTokens = withReasoningHeadroom(MAX_OUTPUT_TOKENS[task] ?? 4_000, MODEL, true);
  const started = performance.now();
  let tokens = { prompt: 0, completion: 0, reasoning: 0 };
  let finishReason = 'unknown';
  let repaired = false;
  let repairReason: string | null = null;
  const record = (ok: boolean, error: string | null) => {
    log.calls.push({
      step,
      task,
      ok,
      repaired,
      latencyMs: Math.round(performance.now() - started),
      promptTokens: tokens.prompt,
      completionTokens: tokens.completion,
      reasoningTokens: tokens.reasoning,
      finishReason,
      error,
      repairReason,
    });
    process.stdout.write(
      `[playtest] ${step} ${task} ${ok ? 'OK' : 'FAIL'}${repaired ? ' (repaired)' : ''} ` +
        `${Math.round(performance.now() - started)}ms ${error ?? ''}\n`,
    );
  };
  try {
    const prompt = formatTaskPrompt(task, input, CAPABILITIES);
    let result = await callProvider(prompt.messages, maxTokens, temperature);
    tokens = {
      prompt: result.promptTokens,
      completion: result.completionTokens,
      reasoning: result.reasoningTokens,
    };
    finishReason = result.finishReason;
    if (result.finishReason === 'length') {
      record(false, `RESPONSE_TRUNCATED (reasoning ${result.reasoningTokens} tokens)`);
      return null;
    }
    let validated = validateAIOutput(task, result.content);
    if (!validated.ok) {
      repaired = true;
      repairReason = validated.error.issues
        .slice(0, 3)
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('; ');
      const repair = formatOutputRepairPrompt(
        task,
        input,
        result.content,
        validated.error,
        CAPABILITIES,
      );
      result = await callProvider(repair.messages, maxTokens, 0.2);
      tokens = {
        prompt: tokens.prompt + result.promptTokens,
        completion: tokens.completion + result.completionTokens,
        reasoning: tokens.reasoning + result.reasoningTokens,
      };
      finishReason = result.finishReason;
      validated = validateAIOutput(task, result.content);
    }
    if (!validated.ok) {
      const issues = validated.error.issues
        .slice(0, 3)
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('; ');
      record(false, `${validated.error.code} ${issues}`);
      return null;
    }
    record(true, null);
    return validated.validatedOutput as T;
  } catch (error) {
    record(false, error instanceof Error ? error.message : String(error));
    return null;
  }
}

// ---- Output shapes used to chain steps (validated by the production schemas). ----

interface WorldOutput {
  readonly constitution: Record<string, unknown> & { readonly taboos: readonly string[] };
  readonly name: string;
  readonly currentRegion: string;
  readonly summary: string;
  readonly coreConflict: string;
  readonly technologyLevel: string;
  readonly powerRules: readonly string[];
  readonly storyHooks: readonly string[];
  readonly narrativeStyle: string;
}
interface CareerOutput {
  readonly careers: readonly {
    readonly id: string;
    readonly name: string;
    readonly rarity: 'COMMON' | 'UNCOMMON' | 'RARE' | 'SPECIAL';
    readonly role: string;
    readonly requirements: readonly string[];
    readonly legacyArchetype: 'WARRIOR' | 'ROGUE' | 'SCHOLAR' | 'DIPLOMAT';
  }[];
}
type Attribute = 'physique' | 'agility' | 'knowledge' | 'charisma';
interface CharacterOutput {
  readonly name: string;
  readonly identity: string;
  readonly personality: string;
  readonly goals: readonly string[];
  readonly career: { readonly displayName: string };
  readonly attributePriority: readonly Attribute[];
  readonly traits: readonly { readonly name: string; readonly description: string }[];
}
interface NpcCard {
  readonly name: string;
  readonly identity: string;
  readonly appearance: string;
  readonly personality: string;
  readonly goal: string;
  readonly secret: string;
  readonly speechStyle: string;
  readonly currentMood: string;
}
interface TavernOutput {
  readonly name: string;
  readonly position: string;
  readonly environment: string;
  readonly longTermProblem: string;
  readonly owner: NpcCard;
}
interface NpcsOutput {
  readonly npcs: readonly (NpcCard & { readonly visitReason: string | null })[];
  readonly rumors: readonly { readonly statement: string; readonly sourceNpcName: string }[];
}
interface NpcReplyOutput {
  readonly reply: string;
  readonly mood: string;
  readonly suggestedTopics: readonly string[];
  readonly relationshipProposal: Record<string, number | null | undefined>;
}
interface QuestOutput {
  readonly content: {
    readonly title: string;
    readonly summary: string;
    readonly objective: string;
    readonly failureCost: string;
  };
  readonly risk: 'LOW' | 'MODERATE' | 'HIGH' | 'EXTREME';
  readonly recommendedAttributes: readonly Attribute[];
  readonly expectedTurns: { readonly min: number; readonly max: number };
  readonly rewardTier: 'BASIC' | 'NOTABLE' | 'RARE' | 'LEGENDARY';
}
interface PlanOutput {
  readonly objective: string;
  readonly risk: QuestOutput['risk'];
  readonly expectedTurns: { readonly min: number; readonly max: number };
  readonly coreScenes: readonly string[];
  readonly necessaryClues: readonly { readonly title: string; readonly isCore: boolean }[];
  readonly majorObstacles: readonly string[];
  readonly possibleEndings: readonly string[];
  readonly failureCost: string;
}
interface TurnOutput {
  readonly sceneText: string;
  readonly suggestedActions: readonly { readonly text: string }[];
  readonly checkRequest: {
    readonly attribute: Attribute;
    readonly difficulty: 8 | 11 | 14 | 17;
    readonly reason: string;
  } | null;
  readonly discoveredClues: readonly string[];
  readonly adventureState: 'SCENE' | 'WAITING_FOR_PLAYER' | 'CHECK_REQUIRED' | 'ENDING';
}
interface DiceOutput {
  readonly narration: string;
  readonly consequence: string;
}
interface SummaryOutput {
  readonly summary: string;
  readonly keyDecisions: readonly string[];
  readonly unresolvedThreads: readonly string[];
  readonly nextDirections: readonly string[];
  readonly tavernChange: { readonly kind: string; readonly description: string };
}

const ATTRIBUTE_NAMES: Readonly<Record<Attribute, string>> = {
  physique: '体魄',
  agility: '敏捷',
  knowledge: '知识',
  charisma: '魅力',
};

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** Longest substring (≥ 12 chars) shared by two texts, a cheap repetition signal. */
function sharedPhrase(a: string, b: string): string | null {
  for (let length = Math.min(40, a.length); length >= 12; length -= 1) {
    for (let start = 0; start + length <= a.length; start += 1) {
      const phrase = a.slice(start, start + length);
      if (b.includes(phrase)) return phrase;
    }
  }
  return null;
}

async function playSession(log: PlaytestLog, scenario: Scenario): Promise<void> {
  const contentBoundaries = {
    allowHorror: true,
    allowPermanentDeath: false,
    allowRomance: true,
    allowBetrayal: true,
    excludedContent: [],
  };

  // 1. World. The player's plot can only travel through concept/preferences today.
  log.section('1 世界生成');
  const world = await runTask<WorldOutput>(log, 'world', 'GENERATE_WORLD', {
    concept: `${scenario.concept}\n${scenario.playerPlot}`,
    storyPreferences: scenario.storyPreferences,
    contentBoundaries,
  });
  if (world === null) return;
  log.line(`**${world.name}**（${world.currentRegion}）— ${world.summary}`);
  log.line(`核心冲突：${world.coreConflict}`);
  log.line(`故事钩子：${world.storyHooks.join(' / ')}`);
  const plotEchoed = [world.summary, world.coreConflict, ...world.storyHooks].some((text) =>
    /妹妹|双胞胎|失踪|潮汐教团/u.test(text),
  );
  if (!plotEchoed) log.finding('世界生成没有吸收玩家自定义的主线（妹妹失踪/潮汐教团）。');
  const worldBrief = {
    name: world.name,
    currentRegion: world.currentRegion,
    summary: world.summary,
    coreConflict: world.coreConflict,
    technologyLevel: world.technologyLevel,
    powerRules: world.powerRules.slice(0, 30),
  };

  // 2. Careers, then a quick character from the player's concept.
  log.section('2 职业池与角色');
  const careers = await runTask<CareerOutput>(log, 'careers', 'GENERATE_CAREER_POOL', {
    schemaVersion: 1,
    context: {
      worldId: 'world-playtest',
      constitutionRevision: 1,
      contextSummary: clip(JSON.stringify(world.constitution), 4_000),
    },
    generationMode: 'INITIAL',
    requestedCount: 6,
    requestedRarities: ['COMMON', 'COMMON', 'UNCOMMON', 'UNCOMMON', 'RARE', 'SPECIAL'],
    existingCareerIds: [],
    existingCareerNames: [],
  });
  if (careers === null) return;
  log.line(`职业：${careers.careers.map((c) => `${c.name}(${c.rarity})`).join('、')}`);
  const character = await runTask<CharacterOutput>(log, 'character', 'GENERATE_QUICK_CHARACTER', {
    concept: scenario.playerConcept,
    storyPreferences: scenario.storyPreferences,
    contentBoundaries,
    constitution: world.constitution,
    extensionDefinitions: [],
    careerPool: careers.careers.map((career) => ({
      id: career.id,
      name: career.name,
      rarity: career.rarity,
      role: career.role,
      requirements: career.requirements,
      legacyArchetype: career.legacyArchetype,
    })),
  });
  if (character === null) return;
  const scores = [4, 3, 2, 1];
  const attributes = Object.fromEntries(
    character.attributePriority.map((attribute, index) => [attribute, scores[index] ?? 1]),
  ) as Record<Attribute, number>;
  log.line(
    `**${character.name}** · ${character.career.displayName} · ${character.identity}\n` +
      `属性：${Object.entries(attributes)
        .map(([key, value]) => `${ATTRIBUTE_NAMES[key as Attribute]}${value}`)
        .join(' ')}；特质：${character.traits.map((t) => t.name).join('、')}`,
  );
  if (!character.goals.some((goal) => /妹妹|双胞胎|姐|失踪/u.test(goal))) {
    log.finding('快速角色的目标没有体现玩家设定（寻找失踪的双胞胎妹妹）。');
  }

  // 3. Tavern and patrons.
  log.section('3 酒馆与人物');
  const tavern = await runTask<TavernOutput>(log, 'tavern', 'GENERATE_TAVERN', {
    world: worldBrief,
    playerConcept: scenario.playerConcept,
    desiredPosition: null,
  });
  if (tavern === null) return;
  log.line(`**${tavern.name}**（${tavern.position}）— ${tavern.environment}`);
  log.line(
    `长期问题：${tavern.longTermProblem}；老板：${tavern.owner.name}（${tavern.owner.identity}）`,
  );
  const npcs = await runTask<NpcsOutput>(log, 'npcs', 'GENERATE_NPCS', {
    world: worldBrief,
    tavern: {
      name: tavern.name,
      position: tavern.position,
      environment: tavern.environment,
      longTermProblem: tavern.longTermProblem,
    },
    existingNpcNames: [tavern.owner.name],
    existingNpcArchetypes: [tavern.owner.identity],
    requestedCount: 3,
  });
  if (npcs === null) return;
  for (const npc of npcs.npcs) log.line(`- ${npc.name}（${npc.identity}）：${npc.goal}`);
  for (const rumor of npcs.rumors) log.line(`- 传闻（${rumor.sourceNpcName}）：${rumor.statement}`);
  const cast = [tavern.owner, ...npcs.npcs].map((npc, index) => ({
    id: `npc-${index + 1}`,
    name: npc.name,
    identity: npc.identity,
    personality: npc.personality,
    goal: npc.goal,
    currentMood: npc.currentMood,
  }));

  // 4. Talk to the owner, the AI-tavern half of the game.
  log.section(`4 与${tavern.owner.name}交谈`);
  const recentMessages: { role: 'PLAYER' | 'NPC'; content: string }[] = [];
  const relationship = { trust: 0, closeness: 0, awe: 0, obligation: 0 };
  for (const playerMessage of scenario.tavernTalk) {
    const reply = await runTask<NpcReplyOutput>(log, 'npc-reply', 'NPC_REPLY', {
      worldSummary: world.summary,
      currentRegion: world.currentRegion,
      relevantLore: [],
      npc: {
        id: 'npc-1',
        name: tavern.owner.name,
        identity: tavern.owner.identity,
        personality: tavern.owner.personality,
        goal: tavern.owner.goal,
        currentMood: tavern.owner.currentMood,
        appearance: tavern.owner.appearance,
        secret: tavern.owner.secret,
        speechStyle: tavern.owner.speechStyle,
        currentStatus: 'ACTIVE',
      },
      relationship,
      knowledge: [],
      recentMessages: recentMessages.slice(-12),
      longTermMemories: [],
      playerMessage,
    });
    log.line(`**你**：${playerMessage}`);
    if (reply === null) continue;
    log.line(`**${tavern.owner.name}**（${reply.mood}）：${reply.reply}`);
    log.line(`  建议话题：${reply.suggestedTopics.join(' / ')}`);
    recentMessages.push({ role: 'PLAYER', content: playerMessage });
    recentMessages.push({ role: 'NPC', content: reply.reply });
    for (const key of ['trust', 'closeness', 'awe', 'obligation'] as const) {
      const delta = reply.relationshipProposal[key];
      if (typeof delta === 'number') {
        relationship[key] = Math.max(-5, Math.min(5, relationship[key] + delta));
      }
    }
  }
  log.line(`关系变化：${JSON.stringify(relationship)}`);
  const suggestions = await runTask<{ suggestions: readonly { text: string }[] }>(
    log,
    'dialogue-suggestions',
    'GENERATE_DIALOGUE_SUGGESTIONS',
    {
      scopeKind: 'NPC_DIALOGUE',
      scopeId: 'npc-1',
      world: { summary: world.summary, currentRegion: world.currentRegion },
      player: {
        name: character.name,
        concept: scenario.playerConcept,
        personalGoal: character.goals[0] ?? scenario.playerPlot,
      },
      participants: [
        {
          id: 'npc-1',
          name: tavern.owner.name,
          identity: tavern.owner.identity,
          status: 'ACTIVE',
        },
      ],
      relationship,
      recentMessages: recentMessages.map(({ role, content }) => ({
        role,
        speakerNpcId: role === 'NPC' ? 'npc-1' : null,
        content,
      })),
      openQuests: [],
    },
  );
  if (suggestions !== null) {
    log.line(`对话建议：${suggestions.suggestions.map((s) => s.text).join(' / ')}`);
  }

  // 5. Two quests from the board; the second must not repeat the first's structure.
  log.section('5 任务告示');
  const quests: QuestOutput[] = [];
  for (const publisher of cast.slice(0, 2)) {
    const quest = await runTask<QuestOutput>(log, 'quest', 'GENERATE_QUEST', {
      world: worldBrief,
      tavernName: tavern.name,
      publisher,
      availableNpcs: cast,
      playerConcept: scenario.playerConcept,
      recentQuestTitles: quests.map((q) => q.content.title),
      recentQuestStructures: quests.map((q) => questStructureSignature(q)),
    });
    if (quest === null) continue;
    quests.push(quest);
    log.line(
      `- 《${quest.content.title}》（${publisher.name}，风险 ${quest.risk}，推荐 ${quest.recommendedAttributes
        .map((a) => ATTRIBUTE_NAMES[a])
        .join('/')}）：${quest.content.summary}`,
    );
  }
  const quest = quests[0];
  if (quest === undefined) return;
  if (
    !quests.some((q) => /妹妹|双胞胎|教团|失踪/u.test(`${q.content.title}${q.content.summary}`))
  ) {
    log.finding('任务告示与玩家主线无关：两份委托都没有接上“失踪的妹妹/潮汐教团”。');
  }

  // 6. Adventure plan and turns.
  log.section(`6 冒险：${quest.content.title}`);
  const plan = await runTask<PlanOutput>(log, 'plan', 'GENERATE_ADVENTURE_PLAN', {
    world: worldBrief,
    quest: {
      id: 'quest-1',
      content: quest.content,
      risk: quest.risk,
      expectedTurns: quest.expectedTurns,
    },
    playerSummary: `${character.name}，${character.career.displayName}。${character.identity}。目标：${character.goals.join('；')}`,
    relevantFacts: [scenario.playerPlot, ...npcs.rumors.map((r) => r.statement)].slice(0, 30),
  });
  if (plan === null) return;
  log.line(
    `计划：${plan.coreScenes.length} 个核心场景，预计 ${plan.expectedTurns.min}–${plan.expectedTurns.max} 回合`,
  );
  log.line(`结局可能：${plan.possibleEndings.join(' / ')}`);

  const clampTurns = (n: number) => Math.min(12, Math.max(8, n));
  const expectedTurns = {
    min: clampTurns(plan.expectedTurns.min),
    max: clampTurns(Math.max(plan.expectedTurns.min, plan.expectedTurns.max)),
  };
  let currentScene = `${quest.content.summary}\n${plan.coreScenes[0] ?? ''}`;
  const recentTurns: string[] = [];
  const clues: string[] = [];
  const turnTexts: string[] = [];
  let checks = 0;
  let successes = 0;
  let ended = false;
  let suggestion: string | null = null;
  const turnLimit = expectedTurns.max + 2;
  for (let turn = 1; turn <= turnLimit && !ended; turn += 1) {
    const scripted = scenario.freeActions[turn];
    const mode = scripted?.mode ?? 'ACTION';
    const action: string = scripted?.text ?? suggestion ?? '我按计划继续推进调查。';
    const output: TurnOutput | null = await runTask<TurnOutput>(
      log,
      `turn-${turn}`,
      'GENERATE_ADVENTURE_TURN',
      {
        adventureId: 'adventure-1',
        worldRules: world.powerRules.slice(0, 30),
        playerCharacter: {
          id: 'character-1',
          name: character.name,
          concept: scenario.playerConcept,
          classDisplayName: character.career.displayName,
          attributes,
          traits: character.traits.slice(0, 2),
          personalGoal: character.goals[0] ?? scenario.playerPlot,
        },
        quest: {
          id: 'quest-1',
          content: quest.content,
          status: 'ACTIVE',
          risk: quest.risk,
          rewardTier: quest.rewardTier,
        },
        adventurePlan: {
          objective: plan.objective,
          risk: plan.risk,
          expectedTurns,
          coreScenes: plan.coreScenes,
          necessaryClues: plan.necessaryClues.map((clue) => clue.title),
          majorObstacles: plan.majorObstacles,
          possibleEndings: plan.possibleEndings,
          failureCost: plan.failureCost,
        },
        currentTurnNumber: turn - 1,
        currentScene: clip(currentScene, 4_000),
        sceneFrame: {
          sceneId: 'scene-1',
          location: clip(plan.coreScenes[0] ?? tavern.position, 200),
          participants: [character.name, ...cast.slice(0, 3).map((npc) => npc.name)],
          pressure: [],
          affordances: [],
          pendingConsequences: [],
          returnPoint: {
            eventId: 'event-quest-accepted',
            summary: clip(quest.content.summary, 400),
          },
          revision: turn,
        },
        longTermSummary: null,
        recentTurns: recentTurns.slice(-8),
        discoveredClues: clues.slice(-30),
        relatedNpcs: cast.slice(0, 12),
        knownFacts: [],
        npcKnowledge: [],
        playerActionMode: mode,
        playerAction: action,
      },
    );
    log.line(
      `\n**第 ${turn} 回合 · ${mode}${scripted === undefined ? '（采纳建议）' : '（自由输入）'}**：${action}`,
    );
    if (output === null) {
      log.finding(`第 ${turn} 回合生成失败，玩家会卡在这一步。`);
      break;
    }
    log.line(output.sceneText);
    const previous = turnTexts.at(-1);
    if (previous !== undefined) {
      const phrase = sharedPhrase(output.sceneText, previous);
      if (phrase !== null) log.finding(`第 ${turn} 回合与上一回合重复句段：“${phrase}”`);
    }
    turnTexts.push(output.sceneText);
    clues.push(...output.discoveredClues);
    if (output.discoveredClues.length > 0)
      log.line(`🔎 线索：${output.discoveredClues.join('、')}`);
    log.line(`建议：${output.suggestedActions.map((s) => s.text).join(' / ') || '（无）'}`);
    let narration = output.sceneText;
    if (output.checkRequest !== null) {
      checks += 1;
      const { attribute, difficulty, reason } = output.checkRequest;
      const raw = randomInt(1, 21);
      const modifier = attributes[attribute] ?? 1;
      const total = raw + modifier;
      const result = total >= difficulty ? 'SUCCESS' : 'FAILURE';
      if (result === 'SUCCESS') successes += 1;
      log.line(
        `🎲 ${ATTRIBUTE_NAMES[attribute]}检定（难度 ${difficulty}，${reason}）：D20 ${raw} + ${modifier} = ${total} → ${result === 'SUCCESS' ? '成功' : '失败'}`,
      );
      const dice = await runTask<DiceOutput>(log, `dice-${turn}`, 'RESOLVE_DICE_RESULT', {
        scene: clip(output.sceneText, 4_000),
        action: action,
        attribute,
        raw,
        modifier,
        total,
        dc: difficulty,
        result,
      });
      if (dice !== null) {
        log.line(`${dice.narration}\n后果：${dice.consequence}`);
        narration = `${output.sceneText}\n${dice.narration}`;
        if (
          result === 'FAILURE' &&
          !/失败|未能|没能|落空|失手|被发现|代价|受伤/u.test(`${dice.narration}${dice.consequence}`)
        ) {
          log.finding(`第 ${turn} 回合检定失败，但叙述看不出失败后果。`);
        }
      }
    }
    recentTurns.push(clip(`玩家（${mode}）：${action}\n叙事：${narration}`, 1_200));
    currentScene = narration;
    suggestion =
      output.suggestedActions[turn % Math.max(1, output.suggestedActions.length)]?.text ?? null;
    if (output.adventureState === 'ENDING') ended = true;
  }
  log.line(
    `\n回合数 ${turnTexts.length}，检定 ${checks} 次（成功 ${successes}），线索 ${clues.length} 条，${ended ? '抵达结局' : '未抵达结局'}`,
  );
  if (!ended)
    log.finding(
      `冒险在 ${turnLimit} 回合内没有进入结局（计划 ${expectedTurns.min}–${expectedTurns.max} 回合）。`,
    );
  if (checks === 0) log.finding('整段冒险没有任何检定，CRPG 的骰子机制没有被用上。');
  const freeTurns = Object.keys(scenario.freeActions).length;
  if (turnTexts.length >= 6 && checks > turnTexts.length * 0.8) {
    log.finding(`检定过于频繁：${turnTexts.length} 回合里 ${checks} 次。`);
  }
  void freeTurns;

  // 7. Settlement.
  log.section('7 结算');
  const ending = !ended
    ? 'PARTIAL_SUCCESS'
    : successes >= checks / 2
      ? 'SUCCESS'
      : 'PARTIAL_SUCCESS';
  const summary = await runTask<SummaryOutput>(log, 'summary', 'SUMMARIZE_ADVENTURE', {
    questTitle: quest.content.title,
    turnSummaries: recentTurns.slice(-9).map((entry) => clip(entry, 4_000)),
    ending,
    discoveredClues: clues.slice(0, 30),
    relatedNpcs: cast.slice(0, 12).map(({ id, name, currentMood }) => ({ id, name, currentMood })),
  });
  if (summary !== null) {
    log.line(summary.summary);
    log.line(`关键选择：${summary.keyDecisions.join(' / ')}`);
    log.line(`未解之谜：${summary.unresolvedThreads.join(' / ')}`);
    log.line(`后续方向：${summary.nextDirections.join(' / ')}`);
    log.line(`酒馆变化（${summary.tavernChange.kind}）：${summary.tavernChange.description}`);
    if (
      !/妹妹|双胞胎|教团|面具/u.test(
        `${summary.unresolvedThreads.join('')}${summary.nextDirections.join('')}`,
      )
    ) {
      log.finding('结算的“后续方向”没有把玩家主线（妹妹/潮汐教团）带到下一段旅程。');
    }
  }
}

function report(log: PlaytestLog, totalMs: number): string {
  const ok = log.calls.filter((call) => call.ok).length;
  const repaired = log.calls.filter((call) => call.repaired && call.ok).length;
  const byTask = new Map<string, CallRecord[]>();
  for (const call of log.calls) byTask.set(call.task, [...(byTask.get(call.task) ?? []), call]);
  const rows = [...byTask.entries()].map(([task, calls]) => {
    const latencies = calls.map((call) => call.latencyMs).sort((a, b) => a - b);
    const median = latencies[Math.floor(latencies.length / 2)] ?? 0;
    const reasoning = Math.round(
      calls.reduce((sum, call) => sum + call.reasoningTokens, 0) / calls.length,
    );
    const completion = Math.round(
      calls.reduce((sum, call) => sum + call.completionTokens, 0) / calls.length,
    );
    return `| ${task} | ${calls.length} | ${calls.filter((c) => c.ok).length} | ${calls.filter((c) => c.repaired).length} | ${(median / 1000).toFixed(1)}s | ${completion} | ${reasoning} |`;
  });
  return [
    `# 真实模型全流程试玩（${MODEL}，场景 ${SCENARIO_KEY}）`,
    '',
    `- 调用 ${log.calls.length} 次，成功 ${ok}（其中经结构修复 ${repaired}），失败 ${log.calls.length - ok}`,
    `- 总耗时 ${(totalMs / 60_000).toFixed(1)} 分钟`,
    '',
    '| 任务 | 调用 | 成功 | 触发修复 | 中位耗时 | 平均输出 tokens | 平均推理 tokens |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
    '## 自动发现的问题',
    ...(log.findings.length === 0 ? ['- 无'] : log.findings.map((finding) => `- ${finding}`)),
    '',
    '## 失败调用',
    ...log.calls.filter((c) => !c.ok).map((c) => `- ${c.step} ${c.task}：${c.error ?? ''}`),
    '',
    '## 触发结构修复的原因',
    ...log.calls
      .filter((c) => c.repairReason !== null)
      .map((c) => `- ${c.step} ${c.task}：${c.repairReason ?? ''}`),
    '',
    '# 试玩记录',
    ...log.transcript,
  ].join('\n');
}

describe('real-model full-flow playtest', () => {
  test('scenario fixtures cover the custom-plot checks', () => {
    for (const scenario of Object.values(SCENARIOS)) {
      expect(scenario.playerPlot.length).toBeGreaterThan(0);
      expect(Object.keys(scenario.freeActions).length).toBeGreaterThanOrEqual(3);
    }
  });

  test.runIf(API_KEY !== undefined && OUT_DIR !== undefined)(
    'plays one session end to end against a real model',
    async () => {
      const scenario = SCENARIOS[SCENARIO_KEY];
      if (scenario === undefined) throw new Error(`Unknown scenario ${SCENARIO_KEY}`);
      const log = new PlaytestLog();
      const started = performance.now();
      try {
        await playSession(log, scenario);
      } finally {
        const outDir = OUT_DIR ?? '.';
        await mkdir(outDir, { recursive: true });
        await writeFile(join(outDir, 'transcript.md'), report(log, performance.now() - started));
        await writeFile(
          join(outDir, 'run.json'),
          JSON.stringify(
            { model: MODEL, scenario: SCENARIO_KEY, calls: log.calls, findings: log.findings },
            null,
            2,
          ),
        );
      }
      expect(log.calls.length).toBeGreaterThan(0);
    },
    3_600_000,
  );
});
