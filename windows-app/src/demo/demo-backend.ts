/**
 * Browser demo backend.
 *
 * Lets designers and players preview the interface with `pnpm demo` without
 * Rust, Tauri, SQLite or a model API. It answers the Tauri `invoke` bridge with
 * a fixed, hand-written sample campaign. Nothing here is used by the desktop
 * build: `index.html` never loads this module.
 */
import {
  createNpcLodProfile,
  createTavernPopulationContext,
  createTavernPopulationMember,
  createTavernPopulationSnapshot,
  createTavernPopulationState,
} from '@ember-tavern/contracts';
import { questStructureSignature } from '@ember-tavern/ai-core';

const AT = '2026-11-20T08:00:00.000Z';
export const DEMO_CAMPAIGN_ID = 'campaign-demo-ashport';
const CHARACTER_ID = 'character-demo-shen';
const TAVERN_ID = 'tavern-demo-lantern';
const LOCATION_ID = 'location-demo-ashport';

const npcs = [
  {
    id: 'npc-demo-owner',
    residency: 'OWNER',
    name: '伊莉拉·文',
    identity: '灯笼酒馆老板',
    appearance: '袖口沾着面粉，耳后别着一支铜笔。',
    personality: '精明、护短，记得每一笔赊账。',
    currentMood: '警觉',
    currentStatus: 'ACTIVE',
    visitReason: null,
  },
  {
    id: 'npc-demo-tomas',
    residency: 'RESIDENT',
    name: '托马斯·里德',
    identity: '码头领航员',
    appearance: '晒黑的脸上有一道旧疤。',
    personality: '嗓门大，心却细。',
    currentMood: '忧虑',
    currentStatus: 'ACTIVE',
    visitReason: null,
  },
  {
    id: 'npc-demo-nessa',
    residency: 'RESIDENT',
    name: '奈莎·维尔',
    identity: '流浪抄写员',
    appearance: '墨水染黑了指尖。',
    personality: '安静，喜欢在别人说话时记笔记。',
    currentMood: '好奇',
    currentStatus: 'ACTIVE',
    visitReason: null,
  },
  {
    id: 'npc-demo-sera',
    residency: 'TEMPORARY_VISITOR',
    name: '瑟拉·霍尔特',
    identity: '雨夜信使',
    appearance: '斗篷还在滴水。',
    personality: '急躁，但守口如瓶。',
    currentMood: '焦急',
    currentStatus: 'ACTIVE',
    visitReason: '等待退潮后穿过堤道。',
  },
] as const;

const clocks = [
  { name: '灯塔熄灭', current: 2 },
  { name: '酒馆地窖的蓝光', current: 1 },
  { name: '港口封锁', current: 3 },
].map(({ name, current }, index) => ({
  id: `clock-demo-${index + 1}`,
  name,
  current,
  max: 6,
  stages: [
    { at: 2, title: '迹象浮现' },
    { at: 4, title: '局势升级' },
    { at: 6, title: '局势爆发' },
  ],
}));

const world = {
  name: '灰港',
  currentRegion: '灰港下城',
  summary: '一座被风暴与雾气包围的港口城市，灯塔是唯一的航标。',
  coreConflict: '灯塔正在熄灭，没人知道原因。',
  technologyLevel: '中世纪晚期',
  powerRules: ['魔法会留下余温。'],
};

function tavernSnapshot() {
  return {
    campaignState: 'TAVERN',
    source: {
      playerCharacterId: CHARACTER_ID,
      locationId: LOCATION_ID,
      world,
      playerConcept: '守诺的流亡剑修',
      desiredPosition: null,
    },
    tavern: {
      id: TAVERN_ID,
      campaignId: DEMO_CAMPAIGN_ID,
      locationId: LOCATION_ID,
      name: '灯笼酒馆',
      position: '灰港十字路口',
      environment: '温暖的石砌大厅里混着盐与木烟的气味，壁炉噼啪作响。',
      specialRules: ['公共壁炉旁不得拔出武器。', '赊账超过三晚要用故事抵债。'],
      longTermProblem: '地窖下方每逢午夜就会出现蓝光。',
      ownerNpcId: 'npc-demo-owner',
      changes: [
        { id: 'change-demo-1', kind: 'TROPHY', description: '壁炉上方挂起了一枚风暴玻璃透镜。' },
      ],
      createdAt: AT,
      updatedAt: AT,
    },
    npcs,
    rumors: [
      {
        id: 'rumor-demo-1',
        claimId: 'claim-demo-1',
        statement: '昨夜有人看见地窖下方有光在移动。',
        sourceNpcId: 'npc-demo-tomas',
        sourceBasis: 'WITNESS',
      },
      {
        id: 'rumor-demo-2',
        claimId: 'claim-demo-2',
        statement: '商会正在高价收购旧隧道的地图。',
        sourceNpcId: 'npc-demo-nessa',
        sourceBasis: 'FACTION_MESSAGE',
      },
      {
        id: 'rumor-demo-3',
        claimId: 'claim-demo-3',
        statement: '有个信使独自穿过了涨潮的堤道。',
        sourceNpcId: 'npc-demo-sera',
        sourceBasis: 'HEARSAY',
      },
    ],
    clocks,
  };
}

function populationSnapshot() {
  const context = createTavernPopulationContext({
    campaignId: DEMO_CAMPAIGN_ID,
    tavernId: TAVERN_ID,
    worldUpdatedAt: AT,
    currentLocationId: LOCATION_ID,
    locationRevision: 1,
    clocks: [],
    activeFactions: [],
    recentEventIds: [],
    historyNpcIds: [],
  });
  const state = createTavernPopulationState({
    campaignId: DEMO_CAMPAIGN_ID,
    tavernId: TAVERN_ID,
    revision: 1,
    trigger: 'ENTERED',
    context,
    opportunities: [],
    emptyState: false,
    projectedAt: AT,
  });
  const members = npcs.map((npc) =>
    createTavernPopulationMember({
      npcId: npc.id,
      sourceKind: npc.residency === 'OWNER' ? 'OWNER' : 'ESTABLISHED',
      sourceId: TAVERN_ID,
      populationRole: npc.identity,
      presence: 'PRESENT',
      isImportant: npc.residency === 'OWNER',
      firstSeenAt: AT,
      lastSeenAt: AT,
      encounterCount: 1,
      profile: createNpcLodProfile({
        schemaVersion: 1,
        id: npc.id,
        campaignId: DEMO_CAMPAIGN_ID,
        constitutionRevision: 1,
        lod: 1,
        revision: 1,
        identityAnchor: `population:tavern:${npc.id}`,
        populationRole: npc.identity,
        name: npc.name,
        appearance: npc.appearance,
        currentBehavior: npc.personality,
        career: null,
        personality: null,
        goals: [],
        knowledgeFactIds: [],
        relationshipNpcIds: [],
        memoryIds: [],
        secretFactIds: [],
        questIds: [],
        itemIds: [],
        experienceEventIds: [],
        constitutionEvidence: {
          npcRules: 'NPC 只知道自己经历过的事。',
          society: '港口行会',
          technology: '中世纪晚期',
        },
        generationRecordId: 'generation-demo',
        createdAt: AT,
        updatedAt: AT,
      }),
    }),
  );
  return createTavernPopulationSnapshot({ state, members, cycles: [], focusHistory: [] });
}

function quest(id: string, title: string, summary: string, risk: string, publisher: number) {
  const npc = npcs[publisher] ?? npcs[0];
  return {
    id,
    publisherNpcId: npc.id,
    publisherName: npc.name,
    content: {
      title,
      summary,
      objective: '查明原因并带回证据。',
      failureCost: '船只会继续困在港内。',
    },
    status: 'AVAILABLE',
    revision: 1,
    statusSource: 'GENERATION',
    statusReason: '任务机会已经出现。',
    risk,
    recommendedAttributes: ['knowledge', 'agility'],
    expectedTurnsMin: 8,
    expectedTurnsMax: 12,
    rewardTier: 'NOTABLE',
    createdAt: AT,
    updatedAt: AT,
  };
}

function questBoardSnapshot() {
  const quests = [
    quest(
      'quest-demo-beacon',
      '熄灭的灯塔',
      '灯塔的火焰一夜之间变成了冷蓝色，守塔人闭门不出。',
      'MODERATE',
      1,
    ),
    quest(
      'quest-demo-cellar',
      '地窖里的蓝光',
      '酒馆地窖深处传来敲击声，像是有人在墙后面回应。',
      'LOW',
      0,
    ),
    quest(
      'quest-demo-courier',
      '堤道上的信使',
      '一封盖着商会火漆的信件在涨潮前必须送达对岸。',
      'HIGH',
      3,
    ),
  ];
  return {
    campaignId: DEMO_CAMPAIGN_ID,
    campaignState: 'TAVERN',
    source: {
      tavernId: TAVERN_ID,
      tavernName: '灯笼酒馆',
      playerCharacterId: CHARACTER_ID,
      playerConcept: '守诺的流亡剑修',
      world,
      availableNpcs: [],
      recentQuestTitles: quests.map((entry) => entry.content.title),
      recentQuestStructures: quests.map((entry) =>
        questStructureSignature({
          risk: entry.risk as never,
          rewardTier: entry.rewardTier as never,
          expectedTurns: { min: entry.expectedTurnsMin, max: entry.expectedTurnsMax },
          recommendedAttributes: entry.recommendedAttributes as never,
        }),
      ),
    },
    quests,
    graph: { campaignId: DEMO_CAMPAIGN_ID, revision: 1, updatedAt: AT, edges: [], evaluations: [] },
  };
}

const turns = [
  {
    id: 'turn-demo-1',
    turnNumber: 1,
    playerAction: '绕到灯塔背面，寻找另一个入口。',
    actionMode: 'ACTION',
    sceneText:
      '雨水顺着石墙往下淌。你在灯塔背面找到一扇被藤蔓遮住的小门，门闩上结着一层薄霜——在这样潮湿的夜里，霜本不该出现。门缝里透出一线冷蓝色的光，像是有人在里面点了一盏不会发热的灯。',
    suggestedActions: [],
    checkRequest: null,
    diceResult: null,
    resolved: true,
  },
  {
    id: 'turn-demo-2',
    turnNumber: 2,
    playerAction: '仔细观察门闩上的霜纹。',
    actionMode: 'OBSERVE',
    sceneText:
      '霜纹并不杂乱。它们沿着门闩排成一圈细密的符文，最外圈有一处断口，像是被人用指甲刮开过。你想起伊莉拉提过，守塔人的女儿学过一点潮汐咒语。断口处还残留着一点余温。',
    suggestedActions: [],
    checkRequest: {
      attribute: 'knowledge',
      difficulty: 11,
      reason: '辨认这圈符文的用途。',
    },
    diceResult: {
      raw: 13,
      modifier: 2,
      total: 15,
      dc: 11,
      result: 'SUCCESS',
      attributeModifier: 2,
      equipmentModifier: 0,
      statusModifier: 0,
    },
    resolved: true,
  },
  {
    id: 'turn-demo-3',
    turnNumber: 3,
    playerAction: '“有人在里面吗？我是来帮忙的。”',
    actionMode: 'DIALOGUE',
    sceneText:
      '你的声音被风撕碎了一半。片刻之后，门后传来一声很轻的回应：“别碰那圈霜……它是锁，也是封印。”是个年轻女人的声音，带着压抑的颤抖。“灯不是坏了，是有东西在吃它的火。”',
    suggestedActions: [],
    checkRequest: null,
    diceResult: null,
    resolved: true,
  },
];

function adventureSnapshot() {
  return {
    campaignId: DEMO_CAMPAIGN_ID,
    campaignState: 'ADVENTURE',
    adventureId: 'adventure-demo-beacon',
    state: 'SCENE',
    currentTurnNumber: turns.length,
    planInput: {},
    player: {
      id: CHARACTER_ID,
      name: '沈烬',
      classDisplayName: '流亡剑修',
      personalGoal: '查清师门旧案。',
      attributes: { physique: 4, agility: 3, knowledge: 2, charisma: 1 },
    },
    quest: {
      id: 'quest-demo-beacon',
      publisherNpcId: 'npc-demo-tomas',
      relatedNpcIds: ['npc-demo-tomas'],
      risk: 'MODERATE',
      rewardTier: 'NOTABLE',
      recommendedAttributes: ['knowledge'],
      content: {
        title: '熄灭的灯塔',
        summary: '灯塔的火焰一夜之间变成了冷蓝色。',
        objective: '查明灯火异变的原因，并让灯塔重新亮起。',
      },
    },
    equipmentContext: {
      constitutionRevision: 1,
      equipmentRules: '装备遵循本地工艺。',
      technology: '中世纪晚期',
      economy: '渔业与沿海贸易',
    },
    clocks: [
      { id: 'clock-demo-storm', name: '风暴逼近', current: 3, max: 6 },
      { id: 'clock-demo-flame', name: '灯火被吞噬', current: 2, max: 4 },
    ],
    items: [
      {
        id: 'item-demo-rope',
        content: { name: '浸油的绳索', description: '足够从塔顶垂到礁石。' },
      },
      {
        id: 'item-demo-compass',
        content: { name: '风暴罗盘', description: '指针总朝向雷声的方向。' },
      },
    ],
    clues: [
      {
        id: 'clue-demo-frost',
        title: '门闩上的霜纹',
        description: '一圈潮汐符文，最外圈被人刮开。',
        isCore: true,
        discoveredInTurnId: 'turn-demo-2',
      },
      {
        id: 'clue-demo-hidden',
        title: '未发现的线索',
        description: '不应出现在界面上。',
        isCore: false,
        discoveredInTurnId: null,
      },
    ],
    turns,
    currentScene: '雨夜。灯塔的光变成了冷蓝色。',
    sceneFrame: null,
    suggestedActions: [
      '隔着门询问她被困了多久。',
      '用剑尖小心挑开霜纹的断口。',
      '先爬上外墙，从塔顶窗户观察灯室。',
    ],
    turnGenerationContext: null,
    diceGenerationInput: null,
  };
}

function npcDialogueSnapshot(npcId: string) {
  const npc = npcs.find((entry) => entry.id === npcId) ?? npcs[0];
  return {
    campaignId: DEMO_CAMPAIGN_ID,
    conversationId: `conversation-${npc.id}`,
    npc: {
      id: npc.id,
      name: npc.name,
      identity: npc.identity,
      appearance: npc.appearance,
      personality: npc.personality,
      currentMood: npc.currentMood,
    },
    relationship: { trust: 2, closeness: 1, awe: 0, obligation: 1 },
    messages: [
      message('msg-demo-1', 1, 'PLAYER', '老板，地窖里那道蓝光，你见过几次了？'),
      message(
        'msg-demo-2',
        2,
        'NPC',
        '（她把抹布搭在肩上，压低声音）三次。每次都是午夜，每次都在灯塔变暗之后。我不让客人下去——上一个下去的人，回来后再也不肯碰火。',
      ),
      message('msg-demo-3', 3, 'PLAYER', '我可以替你下去看看。'),
      message(
        'msg-demo-4',
        4,
        'NPC',
        '你倒是爽快。先把今晚的酒钱付了，再谈下不下去的事。还有——别一个人去。',
      ),
    ],
    suggestedTopics: ['上一个下地窖的人', '灯塔守塔人的女儿', '商会收购隧道地图的事'],
    generationContext: {},
    timeline: null,
  };
}

function message(id: string, sequenceNumber: number, role: 'PLAYER' | 'NPC', content: string) {
  return { id, sequenceNumber, role, content, createdAt: AT };
}

const characterDraft = {
  kind: 'UNIVERSAL_CHARACTER_DRAFT',
  schemaVersion: 1,
  id: CHARACTER_ID,
  campaignId: DEMO_CAMPAIGN_ID,
  name: '沈烬',
  nickname: '灰狐',
  gender: '男',
  age: 22,
  identity: '被逐出宗门的年轻剑修',
  ancestry: '人族',
  birthplace: '赤霞山脚',
  socialClass: '寒门',
  faith: null,
  appearance: '旧青袍上留着烧灼痕迹，左手缠着褪色的布条，眉眼间总有几分倦意。',
  personality: '克制、守诺，但对不公极其固执。说话不多，喝酒时会突然大笑。',
  values: ['承诺', '公正'],
  goals: ['查清师门旧案', '找回失落的剑谱'],
  fears: ['再次牵连无辜'],
  secrets: ['曾私放被追捕的妖灵'],
  family: ['养父仍住在山脚村落'],
  education: ['赤霞剑宗外门'],
  importantPeople: ['养父沈伯'],
  enemies: ['戒律堂执事'],
  experiences: ['在禁林中救下一只妖灵'],
  concept: '守诺的流亡剑修，背着一桩不属于自己的罪名，在酒馆之间寻找真相。',
  storyPreferences: ['调查'],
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
  proficiencies: ['长剑', '轻甲'],
  abilities: ['听风辨位'],
  languages: ['通用语', '古灵语'],
  wealth: 0,
  equipmentIds: [],
  reputations: [],
  relationships: [],
  traits: [
    { id: 'trait-demo-promise', name: '一诺千金', description: '答应的事会尽力做到。' },
    { id: 'trait-demo-justice', name: '执拗公正', description: '面对不公时很难退让。' },
  ],
  statuses: [],
  legacyBackground: {
    birthplace: '赤霞山脚',
    formativeExperience: '因私放妖灵被逐出师门。',
    adventureMotivation: '寻找旧案证据。',
    secret: '妖灵仍会通过梦境联系他。',
    importantPerson: '养父沈伯',
    tavernArrivalReason: '追踪一封匿名信。',
  },
  extensions: [],
};

function archive(index: number, title: string, outcome: string, day: string) {
  const dice = (raw: number, modifier: number, dc: number) => ({
    raw,
    modifier,
    total: raw + modifier,
    dc,
    result: raw + modifier >= dc ? 'SUCCESS' : 'FAILURE',
    attributeModifier: modifier,
    equipmentModifier: 0,
    statusModifier: 0,
  });
  return {
    campaignId: DEMO_CAMPAIGN_ID,
    adventureId: `adventure-demo-archive-${index}`,
    title,
    outcome,
    summary: '雨夜的港口里，旅人与陌生人结下约定，真相只揭开了一半。',
    keyDecisions: ['选择相信守塔人', '把罗盘留给了渔夫'],
    unresolvedThreads: [],
    nextDirections: ['追查北岸的走私船'],
    diceResults: [dice(14, 2, 11), dice(6, 1, 14), dice(18, 2, 17)],
    participantNpcs: [
      { id: 'npc-demo-owner', name: '伊莉拉·文' },
      { id: 'npc-demo-tomas', name: '托马斯·里德' },
    ],
    unresolvedClues: [
      {
        id: `clue-archive-${index}`,
        title: '蓝色微光',
        description: '地窖下方每逢午夜就会出现蓝光。',
      },
    ],
    tavernChange: { kind: 'TROPHY', description: '壁炉上方挂起了一枚风暴玻璃透镜。' },
    acquiredItems: [{ name: '风暴罗盘', description: '指针总朝向雷声的方向。' }],
    worldFacts: [{ statement: '北岸道路被洪水冲毁', kind: 'DEVELOPING_FACT' }],
    generationUses: [{ task: 'SUMMARIZE_ADVENTURE', modelName: 'demo-model', promptVersion: 2 }],
    completedAt: `2026-11-${day}T10:00:00.000Z`,
  };
}

const modelSettings = {
  profiles: [
    {
      id: 'demo-model-profile',
      providerId: 'demo-provider',
      presetKey: 'custom',
      providerDisplayName: '演示服务商',
      baseUrl: 'https://example.invalid/v1/',
      endpointFingerprint: null,
      hasCredential: false,
      modelName: 'demo-model',
      modelDisplayName: '演示模型',
      capabilities: {
        text: true,
        streaming: true,
        systemMessages: true,
        jsonMode: true,
        jsonSchema: true,
        toolCalling: false,
        reasoning: false,
        contextWindowTokens: 64000,
        costStatus: 'UNKNOWN',
        checkedAt: AT,
      },
      capabilitySource: 'PROVIDER_RESPONSE',
      probeFingerprint: null,
    },
  ],
  defaultModelProfileId: 'demo-model-profile',
  fallbackModelProfileId: null,
  pendingCredentialCleanupCount: 0,
};

class DemoUnavailable extends Error {}

function readOnly(): never {
  throw JSON.stringify({
    code: 'PROVIDER_UNAVAILABLE',
    message: '演示模式只展示示例存档，不会调用模型或写入存档。',
  });
}

export function demoInvoke(command: string, args: Record<string, unknown> = {}): unknown {
  switch (command) {
    case 'campaign_list':
      return demoCampaigns();
    case 'tavern_get':
      return tavernSnapshot();
    case 'tavern_population_get':
    case 'tavern_population_project':
    case 'tavern_population_focus':
      return populationSnapshot();
    case 'quest_board_get':
      return questBoardSnapshot();
    case 'adventure_get':
      return adventureSnapshot();
    case 'npc_dialogue_get':
      return npcDialogueSnapshot(String(args['npcId'] ?? ''));
    case 'campaign_continue':
      return demoCampaigns().find(({ id }) => id === args['id']) ?? failDemo('演示存档不存在。');
    case 'universal_character_creation_get':
      if (args['id'] === DEMO_FOREST_CAMPAIGN_ID) {
        // The second demo save is still at character creation and has no session yet.
        return {
          campaignId: DEMO_FOREST_CAMPAIGN_ID,
          campaignState: 'CREATING_CHARACTER',
          constitution: {},
          constitutionRevision: 1,
          extensionDefinitions: [],
          careerPool: null,
          session: null,
        };
      }
      return {
        campaignId: DEMO_CAMPAIGN_ID,
        campaignState: 'TAVERN',
        constitution: {},
        constitutionRevision: 1,
        extensionDefinitions: [],
        careerPool: null,
        session: {
          kind: 'CHARACTER_CREATION_SESSION',
          schemaVersion: 1,
          id: 'session-demo',
          campaignId: DEMO_CAMPAIGN_ID,
          characterId: CHARACTER_ID,
          constitutionRevision: 1,
          mode: 'ADVANCED',
          status: 'CONFIRMED',
          conceptInput: null,
          draft: characterDraft,
          lockedFields: [],
          generationRecordId: null,
          revision: 5,
          createdAt: AT,
          updatedAt: AT,
          cancelledAt: null,
          confirmedAt: AT,
        },
      };
    case 'rules_state_get':
      return {
        schemaVersion: 1,
        campaignId: DEMO_CAMPAIGN_ID,
        playerCharacterId: CHARACTER_ID,
        baseAttributes: characterDraft.attributes,
        skills: [
          { key: '剑术', value: 2 },
          { key: '追踪', value: 1 },
        ],
        hitPoints: { current: 9, max: 14 },
        statuses: [
          {
            id: 'status-demo-wound',
            kind: 'DEBUFF',
            label: '轻伤',
            attributeModifiers: { agility: -1 },
            expiresAtGameMinute: null,
          },
          {
            id: 'status-demo-wine',
            kind: 'BUFF',
            label: '酒意微醺',
            attributeModifiers: { charisma: 1 },
            expiresAtGameMinute: 3000,
          },
        ],
        equippedItemIds: [],
        money: 37,
        gameTimeMinutes: 2950,
        traitModifiers: [],
        resources: [],
        revision: 3,
        updatedAt: AT,
      };
    case 'adventure_archives_get':
      return [
        archive(1, '雾中的商队', 'FAILURE', '25'),
        archive(2, '码头的沉默', 'PARTIAL_SUCCESS', '23'),
        archive(3, '最后一班渡船', 'SUCCESS', '21'),
      ];
    case 'model_settings_get':
      return modelSettings;
    case 'randomness_settings_get':
      return { profile: 'BALANCED', customTemperature: null, temperature: 0.7 };
    case 'prompt_manager_get':
      return { schemaVersion: 1, revision: 0, activePresetId: null, presets: [] };
    case 'dialogue_suggestions_prepare':
      return dialogueSuggestions(args['command']);
    case 'plugin:app|version':
      return '0.3.0';
    case 'npc_timeline_get':
      return null;
    case 'plugin:event|listen':
      return 1;
    case 'plugin:event|unlisten':
    case 'ai_stream_cancel':
      return null;
    default:
      console.info(`[demo] 未覆盖的命令：${command}`);
      if (command.endsWith('_get')) throw new DemoUnavailable(`演示数据未覆盖 ${command}`);
      return readOnly();
  }
}

/** Installs the demo bridge where `@tauri-apps/api` looks for Tauri. */
export function installDemoBackend(target: Window = window): void {
  (target as unknown as { __TAURI_INTERNALS__: unknown }).__TAURI_INTERNALS__ = {
    invoke: async (command: string, args?: Record<string, unknown>) => {
      await new Promise((resolve) => setTimeout(resolve, 120));
      return demoInvoke(command, args);
    },
    transformCallback: () => 0,
    metadata: { currentWindow: { label: 'demo' }, currentWebview: { label: 'demo' } },
  };
  (
    target as unknown as { __TAURI_EVENT_PLUGIN_INTERNALS__: unknown }
  ).__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => undefined };
}

const DEMO_TOPICS: Readonly<Record<string, readonly string[]>> = {
  NPC_DIALOGUE: [
    '灯塔熄灭的那晚，你看见了什么？',
    '守塔人的女儿是个怎样的人？',
    '如果我把灯点亮，码头会怎么谢我？',
  ],
  TAVERN_SCENE: ['举杯：“今晚的酒我请。”', '向众人打听北礁的潮汐。', '问问吟游诗人最近唱的新歌。'],
};

/** Returns a cached suggestion set so the composer shows clickable topics without a model. */
function dialogueSuggestions(command: unknown) {
  const record = (command ?? {}) as Record<string, unknown>;
  const scopeKind = record['scopeKind'] === 'TAVERN_SCENE' ? 'TAVERN_SCENE' : 'NPC_DIALOGUE';
  const scopeId = typeof record['scopeId'] === 'string' ? record['scopeId'] : 'scope-demo';
  const participant = (id: string, name: string) => ({
    id,
    name,
    identity: '酒馆常客',
    status: 'ACTIVE' as const,
  });
  return {
    input: {
      scopeKind,
      scopeId,
      world: { summary: '潮湿的港口世界，灯塔守护着航路。', currentRegion: '灰港' },
      player: { name: '沈烬', concept: '守诺的流亡剑修', personalGoal: '查清师门旧案。' },
      participants:
        scopeKind === 'NPC_DIALOGUE'
          ? [participant(scopeId, '托马斯·里德')]
          : [participant('npc-demo-tomas', '托马斯·里德'), participant('npc-demo-nessa', '奈莎')],
      relationship:
        scopeKind === 'NPC_DIALOGUE' ? { trust: 2, closeness: 1, awe: 0, obligation: 1 } : null,
      recentMessages: [],
      openQuests: [],
    },
    contextDigest: 'd'.repeat(64),
    cached: {
      cacheId: `dialogue-suggestion-cache-demo-${scopeId}`,
      campaignId: DEMO_CAMPAIGN_ID,
      scopeKind,
      scopeId,
      contextDigest: 'd'.repeat(64),
      suggestions: (DEMO_TOPICS[scopeKind] ?? []).map((text, index) => ({
        id: `demo-topic-${index + 1}`,
        text,
        addressedNpcId: null,
      })),
      source: 'CACHE',
      createdAt: AT,
    },
  };
}

const DEMO_FOREST_CAMPAIGN_ID = 'campaign-demo-forest';

function demoCampaigns() {
  return [
    {
      id: DEMO_CAMPAIGN_ID,
      state: 'TAVERN',
      createdAt: AT,
      updatedAt: '2026-11-25T21:40:00.000Z',
    },
    { id: DEMO_FOREST_CAMPAIGN_ID, state: 'CREATING_CHARACTER', createdAt: AT, updatedAt: AT },
  ];
}

function failDemo(message: string): never {
  throw JSON.stringify({ code: 'NOT_FOUND', message });
}
