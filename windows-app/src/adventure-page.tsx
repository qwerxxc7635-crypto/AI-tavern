import { useEffect, useReducer, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import {
  windowsAdventureService,
  type AdventureSnapshot,
  type AdventureTurnObserver,
  type WindowsAdventureService,
} from './adventure-service.js';
import {
  INITIAL_ADVENTURE_TURN_STATE,
  reduceAdventureTurnState,
  type AdventureTurnEvent,
  type AdventureTurnFailure,
  type AdventureTurnPhase,
} from './adventure-turn-state-machine.js';
import { windowsSettlementService, type WindowsSettlementService } from './settlement-service.js';
import { AIErrorNotice } from './ai-error-notice.js';
import { D20Animation } from './d20-animation.js';
import { playerText } from './localization/index.js';
import { APP_PATHS, campaignParentRoute, campaignRoute } from './navigation.js';
import { ActionComposer } from './ui/game-components.js';
import { useSessionDraft } from './ui/use-session-draft.js';
import { useStickToBottom } from './ui/use-stick-to-bottom.js';
import type { AdventureActionMode } from '@ember-tavern/contracts';

type AdventureActions = Pick<
  WindowsAdventureService,
  'load' | 'prepare' | 'start' | 'act' | 'rollCheck' | 'completeCheck'
>;

const ATTRIBUTE_LABELS = playerText.attributes;

const ACTION_MODES: readonly {
  readonly mode: AdventureActionMode;
  readonly label: string;
  readonly placeholder: string;
}[] = [
  { mode: 'ACTION', label: '行动', placeholder: '描述角色下一步要做什么…' },
  { mode: 'DIALOGUE', label: '对话', placeholder: '描述要和谁说什么，以及想达成什么…' },
  { mode: 'OBSERVE', label: '观察', placeholder: '描述角色要仔细观察什么…' },
];

export function AdventurePage({
  service = windowsAdventureService,
  settlementService = windowsSettlementService,
}: {
  readonly service?: AdventureActions;
  readonly settlementService?: Pick<WindowsSettlementService, 'settle'>;
}) {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const campaignId = search.get('campaignId');
  const questId = search.get('questId') ?? undefined;
  const [snapshot, setSnapshot] = useState<AdventureSnapshot | null>(null);
  const [action, setAction] = useSessionDraft(
    campaignId === null ? null : `adventure.${campaignId}`,
  );
  const [selectedActionId, setSelectedActionId] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<AdventureActionMode>('ACTION');
  const [busy, setBusy] = useState(false);
  const [turnState, dispatchTurn] = useReducer(
    reduceAdventureTurnState,
    INITIAL_ADVENTURE_TURN_STATE,
  );
  const turnStateRef = useRef(turnState);
  turnStateRef.current = turnState;
  const operationSequence = useRef(0);
  const turnInFlight = useRef(false);
  const diceInFlight = useRef(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [aiError, setAiError] = useState<unknown | null>(null);
  const [retryAction, setRetryAction] = useState<(() => void) | null>(null);
  const [readingSize, setReadingSize] = useReadingSize();
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const storyRef = useStickToBottom<HTMLDivElement>(
    `${snapshot?.turns.length ?? 0}:${turnState.phase}`,
  );

  useEffect(() => {
    if (campaignId === null) return;
    let active = true;
    let observedTurn = false;
    const operationId = ++operationSequence.current;
    const revision = turnStateRef.current.revision;
    const observer = turnObserver(
      operationId,
      revision,
      (event) => {
        if (active) dispatchTurn(event);
      },
      () => {
        observedTurn = true;
      },
    );
    void service
      .load(campaignId, questId, observer)
      .then((loaded) =>
        loaded.adventureId === null && questId !== undefined
          ? service.prepare(campaignId, questId)
          : loaded,
      )
      .then((loaded) => {
        if (!active) return;
        setSnapshot(loaded);
        if (observedTurn) {
          dispatchTurn({ type: 'NARRATION_STARTED', operationId, revision });
        } else {
          dispatchTurn({ type: 'RESTORED', phase: restoredTurnPhase(loaded) });
        }
      })
      .catch(() => {
        if (!active) return;
        if (observedTurn) {
          dispatchTurn({ type: 'FAILED', operationId, revision });
          setLoadError('已提交的行动仍保存在本地，但本次恢复未完成。');
        } else {
          setLoadError('冒险记录无法载入，本地存档没有被更改。');
        }
      });
    return () => {
      active = false;
    };
  }, [campaignId, loadAttempt, questId, service]);

  async function run(operation: () => Promise<AdventureSnapshot>) {
    if (busy) return;
    setBusy(true);
    setAiError(null);
    setRetryAction(null);
    try {
      setSnapshot(await operation());
      setAction('');
      setSelectedActionId(null);
    } catch (error) {
      setAiError(error);
      setRetryAction(() => () => void run(operation));
    } finally {
      setBusy(false);
    }
  }

  async function submitTurn(
    submittedCampaignId: string,
    submittedAdventureId: string,
    mode: AdventureActionMode,
    text: string,
  ) {
    if (turnInFlight.current) return;
    turnInFlight.current = true;
    const operationId = ++operationSequence.current;
    const revision = turnState.revision;
    dispatchTurn({ type: 'SUBMITTED', operationId });
    setAiError(null);
    setRetryAction(null);
    try {
      const observer = turnObserver(operationId, revision, dispatchTurn);
      const committed = await service.act(
        submittedCampaignId,
        submittedAdventureId,
        mode,
        text,
        observer,
      );
      setSnapshot(committed);
      setAction('');
      setSelectedActionId(null);
      dispatchTurn({ type: 'NARRATION_STARTED', operationId, revision });
    } catch (error) {
      dispatchTurn({ type: 'FAILED', operationId, revision });
      setAiError(error);
      setRetryAction(
        () => () => void submitTurn(submittedCampaignId, submittedAdventureId, mode, text),
      );
    } finally {
      turnInFlight.current = false;
    }
  }

  function draftChanged() {
    dispatchTurn({ type: 'DRAFT_CHANGED' });
    setAiError(null);
    setRetryAction(null);
  }

  async function rollDice(submittedCampaignId: string, submittedAdventureId: string) {
    if (diceInFlight.current) return;
    diceInFlight.current = true;
    setBusy(true);
    setAiError(null);
    setRetryAction(null);
    try {
      setSnapshot(await service.rollCheck(submittedCampaignId, submittedAdventureId));
    } catch (error) {
      setAiError(error);
      setRetryAction(() => () => void rollDice(submittedCampaignId, submittedAdventureId));
    } finally {
      diceInFlight.current = false;
      setBusy(false);
    }
  }

  async function finishDice(submittedCampaignId: string, submittedAdventureId: string) {
    if (diceInFlight.current) return;
    diceInFlight.current = true;
    setBusy(true);
    setAiError(null);
    setRetryAction(null);
    try {
      const completed = await service.completeCheck(submittedCampaignId, submittedAdventureId);
      setSnapshot(completed);
      setAction('');
      setSelectedActionId(null);
      dispatchTurn({ type: 'RESTORED', phase: restoredTurnPhase(completed) });
    } catch (error) {
      setAiError(error);
      setRetryAction(() => () => void finishDice(submittedCampaignId, submittedAdventureId));
    } finally {
      diceInFlight.current = false;
      setBusy(false);
    }
  }

  if (campaignId === null) {
    return <AdventureMessage title="冒险" detail="请先从任务告示选择一项已接受的委托。" />;
  }
  if (snapshot === null) {
    return loadError === null ? (
      <main className="adventure-page adventure-page--loading" aria-busy="true">
        <p className="eyebrow">{playerText.coreUi.preparingRoad}</p>
        <h1>正在整理冒险记录…</h1>
      </main>
    ) : (
      <main className="adventure-page adventure-preparation">
        <p className="eyebrow">恢复未完成</p>
        <h1>{loadError}</h1>
        <p>可以安全重试；系统会复用SQLite中的待处理回合，不会重复提交玩家行动。</p>
        <button
          className="primary-action"
          type="button"
          onClick={() => {
            setLoadError(null);
            setLoadAttempt((attempt) => attempt + 1);
          }}
        >
          重新载入并继续
        </button>
        <Link className="text-link" to={campaignRoute(APP_PATHS.recovery, campaignId)}>
          打开恢复中心
        </Link>
      </main>
    );
  }
  if (snapshot.adventureId === null || snapshot.state === null) {
    return <AdventureMessage title="当前没有可进入的冒险。" />;
  }
  const adventureId = snapshot.adventureId;
  if (snapshot.state === 'PREPARING') {
    return (
      <main className="adventure-page adventure-preparation">
        <p className="eyebrow">{playerText.coreUi.adventureReady}</p>
        <h1>{snapshot.quest.content.title}</h1>
        <p>{snapshot.quest.content.summary}</p>
        <dl>
          <div>
            <dt>任务目标</dt>
            <dd>{snapshot.quest.content.objective}</dd>
          </div>
          <div>
            <dt>角色</dt>
            <dd>
              {snapshot.player.name} · {snapshot.player.classDisplayName}
            </dd>
          </div>
        </dl>
        <button
          className="primary-action"
          type="button"
          disabled={busy}
          onClick={() => void run(() => service.start(campaignId, adventureId))}
        >
          {busy ? '正在启程…' : '开始冒险'}
        </button>
        {aiError === null ? null : (
          <AIErrorNotice error={aiError} onRetry={retryAction ?? undefined} />
        )}
      </main>
    );
  }

  const latestTurn = snapshot.turns.at(-1);
  const check = latestTurn?.checkRequest ?? null;
  const dice =
    [...snapshot.turns].reverse().find(({ diceResult }) => diceResult !== null)?.diceResult ?? null;
  const canAct = snapshot.state === 'SCENE';
  const turnBusy = ['submitted', 'generating', 'validating', 'resolving', 'committed'].includes(
    turnState.phase,
  );
  const actionDisabled = !canAct || busy || turnBusy;
  const discoveredClues = snapshot.clues.filter(
    ({ discoveredInTurnId }) => discoveredInTurnId !== null,
  );

  return (
    <main className="adventure-page adventure-page--play">
      <header className="adventure-header">
        <div className="adventure-header__title">
          <p className="eyebrow">{playerText.coreUi.adventureTurn(snapshot.currentTurnNumber)}</p>
          <h1>{snapshot.quest.content.title}</h1>
          <p className="adventure-header__objective">{snapshot.quest.content.objective}</p>
        </div>
        <div className="adventure-header__tools">
          <span className={`adventure-state adventure-state--${snapshot.state.toLowerCase()}`}>
            {stateLabel(snapshot.state)}
          </span>
          <ReadingSizeControl value={readingSize} onChange={setReadingSize} />
          <button
            type="button"
            className="adventure-ledger-toggle"
            aria-expanded={ledgerOpen}
            aria-controls="adventure-ledger"
            onClick={() => setLedgerOpen((open) => !open)}
          >
            旅途账本
          </button>
        </div>
      </header>

      <div className="adventure-columns">
        <section className="adventure-story" aria-label="剧情与行动">
          <div
            className="story-scroll"
            aria-live="polite"
            data-reading-size={readingSize}
            ref={storyRef}
          >
            <article className="story-turn story-turn--prologue">
              <p className="story-turn__label">序章</p>
              <div className="story-turn__text">
                <p>{snapshot.currentScene}</p>
              </div>
            </article>
            {snapshot.turns.map((turn) => (
              <article
                className="story-turn"
                key={turn.id}
                data-latest={turn.id === latestTurn?.id || undefined}
              >
                <p className="story-turn__action" data-mode={turn.actionMode}>
                  <span className="story-turn__mode">
                    第 {turn.turnNumber} 回合 · {actionModeLabel(turn.actionMode)}
                  </span>
                  <span>{turn.playerAction}</span>
                </p>
                {turn.diceResult === null ? null : (
                  <p
                    className="story-turn__roll"
                    data-result={turn.diceResult.result === 'SUCCESS' ? 'success' : 'failure'}
                  >
                    {turn.checkRequest === null
                      ? '检定'
                      : `${ATTRIBUTE_LABELS[turn.checkRequest.attribute]}检定`}{' '}
                    · D20 {turn.diceResult.raw} {formatModifier(turn.diceResult.modifier)} ={' '}
                    {turn.diceResult.total} / 难度 {turn.diceResult.dc} ·{' '}
                    <strong>{turn.diceResult.result === 'SUCCESS' ? '成功' : '失败'}</strong>
                  </p>
                )}
                <div className="story-turn__text">
                  {turn.sceneText.split(/\n+/u).map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
                </div>
              </article>
            ))}
            {turnBusy ? (
              <p className="story-pending" role="presentation">
                <span aria-hidden="true" />
                {turnPhaseLabel(turnState.phase, turnState.failure)}
              </p>
            ) : null}
          </div>

          <div className="adventure-dock">
            {snapshot.state === 'ENDING' ? (
              <div className="adventure-ending">
                <p className="eyebrow">{playerText.coreUi.adventureEnding}</p>
                <h2>冒险已抵达结局</h2>
                <p>本轮记录已保存。结算将原子更新任务、人物、奖励与世界状态。</p>
                <button
                  className="primary-action"
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const archive = await settlementService.settle(campaignId, snapshot);
                      navigate(campaignRoute(APP_PATHS.archives, archive.campaignId));
                      return snapshot;
                    })
                  }
                >
                  {busy ? '正在结算…' : '结算并查看档案'}
                </button>
              </div>
            ) : snapshot.state === 'RESOLVING' && dice !== null ? (
              <D20Animation
                result={dice}
                onRevealed={() => void finishDice(campaignId, adventureId)}
              />
            ) : check !== null && snapshot.state === 'CHECK_REQUIRED' ? (
              <div className="check-prompt">
                <div>
                  <p>
                    {ATTRIBUTE_LABELS[check.attribute]}检定 · 难度 {check.difficulty}
                  </p>
                  <span>{check.reason}</span>
                  <small className="check-prompt__odds">
                    基础成功率约{' '}
                    {baseSuccessChance(
                      snapshot.player.attributes[check.attribute],
                      check.difficulty,
                    )}
                    %（{ATTRIBUTE_LABELS[check.attribute]} +
                    {snapshot.player.attributes[check.attribute]}，未计装备与状态）
                  </small>
                </div>
                <button
                  className="primary-action"
                  type="button"
                  disabled={busy}
                  onClick={() => void rollDice(campaignId, adventureId)}
                >
                  {busy ? '骰子落下…' : '投掷 D20'}
                </button>
              </div>
            ) : (
              <div className="adventure-actions">
                <fieldset className="adventure-action-modes">
                  <legend>选择意图</legend>
                  {ACTION_MODES.map(({ mode, label }) => (
                    <label key={mode}>
                      <input
                        type="radio"
                        name="adventure-action-mode"
                        value={mode}
                        checked={actionMode === mode}
                        disabled={actionDisabled}
                        onChange={() => {
                          setActionMode(mode);
                          setSelectedActionId(null);
                          draftChanged();
                        }}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </fieldset>
                <ActionComposer
                  className="composer-compact"
                  fieldId="adventure-free-input"
                  label="自由输入"
                  description="可以忽略上方建议，直接描述角色想做、想说或想调查的内容。按住控制键或命令键，再按回车提交。"
                  value={action}
                  disabled={actionDisabled}
                  submitting={turnBusy}
                  suggestions={snapshot.suggestedActions.map((suggestion, index) => ({
                    id: `adventure-action-${index + 1}`,
                    label: suggestion,
                  }))}
                  selectedSuggestionId={selectedActionId}
                  submitLabel={`提交${actionModeLabel(actionMode)}`}
                  status={turnPhaseLabel(turnState.phase, turnState.failure)}
                  onChange={(value) => {
                    setAction(value);
                    setSelectedActionId(null);
                    draftChanged();
                  }}
                  onSuggestion={(suggestion) => {
                    setAction(suggestion.label);
                    setSelectedActionId(suggestion.id);
                    draftChanged();
                  }}
                  onSubmit={() => {
                    if (action.trim().length > 0) {
                      void submitTurn(campaignId, adventureId, actionMode, action.trim());
                    }
                  }}
                  placeholder={
                    ACTION_MODES.find(({ mode }) => mode === actionMode)?.placeholder ??
                    '描述角色下一步要做什么…'
                  }
                />
              </div>
            )}
            {aiError === null ? null : (
              <AIErrorNotice error={aiError} onRetry={retryAction ?? undefined} />
            )}
          </div>
        </section>

        <div
          id="adventure-ledger"
          className="adventure-sidebar"
          data-open={ledgerOpen || undefined}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setLedgerOpen(false);
          }}
        >
          <button
            type="button"
            className="adventure-ledger-close"
            onClick={() => setLedgerOpen(false)}
          >
            收起账本
          </button>
          <aside className="adventure-column adventure-character" aria-label="角色与目标">
            <section>
              <p className="eyebrow">{playerText.coreUi.character}</p>
              <h2>{snapshot.player.name}</h2>
              <p>{snapshot.player.classDisplayName}</p>
              <div className="attribute-grid">
                {Object.entries(snapshot.player.attributes).map(([name, value]) => (
                  <span key={name}>
                    <small>{ATTRIBUTE_LABELS[name as keyof typeof ATTRIBUTE_LABELS]}</small>
                    <strong>{value}</strong>
                  </span>
                ))}
              </div>
            </section>
            <section>
              <p className="eyebrow">{playerText.coreUi.objective}</p>
              <h3>{snapshot.quest.content.objective}</h3>
              <p>{snapshot.player.personalGoal}</p>
            </section>
            <section>
              <p className="eyebrow">{playerText.coreUi.worldClocks}</p>
              {snapshot.clocks.length === 0 ? (
                <p className="adventure-muted">暂无推进中的时钟</p>
              ) : (
                snapshot.clocks.map((clock) => (
                  <div
                    className="clock-row"
                    key={clock.id}
                    data-urgent={clock.current / clock.max >= 0.5 || undefined}
                  >
                    <span>{clock.name}</span>
                    <strong>
                      {clock.current}/{clock.max}
                    </strong>
                    <progress value={clock.current} max={clock.max} />
                  </div>
                ))
              )}
            </section>
          </aside>

          <aside className="adventure-column adventure-ledger" aria-label="物品线索与骰子">
            <section>
              <p className="eyebrow">{playerText.coreUi.items}</p>
              {snapshot.items.length === 0 ? (
                <p className="adventure-muted">行囊为空</p>
              ) : (
                snapshot.items.map((item) => (
                  <div className="ledger-entry" key={item.id}>
                    <strong>{item.content.name}</strong>
                    <span>{item.content.description}</span>
                  </div>
                ))
              )}
            </section>
            <section>
              <p className="eyebrow">{playerText.coreUi.clues}</p>
              {discoveredClues.length === 0 ? (
                <p className="adventure-muted">尚未发现线索</p>
              ) : (
                discoveredClues.map((clue) => (
                  <div className="ledger-entry" key={clue.id} data-core={clue.isCore || undefined}>
                    <strong>{clue.title}</strong>
                    <span>{clue.description}</span>
                  </div>
                ))
              )}
            </section>
            <section className="dice-ledger">
              <p className="eyebrow">{playerText.coreUi.lastRoll}</p>
              {dice === null ? (
                <p className="adventure-muted">等待检定</p>
              ) : (
                <>
                  <strong
                    className="dice-face"
                    data-result={dice.result === 'SUCCESS' ? 'success' : 'failure'}
                  >
                    {dice.raw}
                  </strong>
                  <span>
                    原始 {dice.raw} + 修正 {formatModifier(dice.modifier)} = 总计 {dice.total} /
                    难度 {dice.dc}
                  </span>
                  <em>{dice.result === 'SUCCESS' ? '成功' : '失败'}</em>
                </>
              )}
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}

/** Probability that D20 + attribute meets the difficulty, before equipment and statuses. */
export function baseSuccessChance(attribute: number, difficulty: number): number {
  const needed = difficulty - attribute;
  const faces = Math.min(20, Math.max(0, 21 - needed));
  return faces * 5;
}

type ReadingSize = 'md' | 'lg' | 'xl';
const READING_SIZES: readonly ReadingSize[] = ['md', 'lg', 'xl'];
const READING_SIZE_KEY = 'ember-tavern.reading-size';

function useReadingSize(): readonly [ReadingSize, (value: ReadingSize) => void] {
  const [value, setValue] = useState<ReadingSize>(() => {
    try {
      const stored = window.localStorage.getItem(READING_SIZE_KEY);
      return READING_SIZES.includes(stored as ReadingSize) ? (stored as ReadingSize) : 'md';
    } catch {
      return 'md';
    }
  });
  const update = (next: ReadingSize) => {
    setValue(next);
    try {
      window.localStorage.setItem(READING_SIZE_KEY, next);
    } catch {
      // Reading size is a per-device convenience; losing it is harmless.
    }
  };
  return [value, update] as const;
}

function ReadingSizeControl({
  value,
  onChange,
}: {
  readonly value: ReadingSize;
  readonly onChange: (value: ReadingSize) => void;
}) {
  const index = READING_SIZES.indexOf(value);
  return (
    <div className="reading-size" role="group" aria-label="正文字号">
      <button
        type="button"
        aria-label="缩小正文"
        disabled={index <= 0}
        onClick={() => onChange(READING_SIZES[index - 1] ?? value)}
      >
        A−
      </button>
      <button
        type="button"
        aria-label="放大正文"
        disabled={index >= READING_SIZES.length - 1}
        onClick={() => onChange(READING_SIZES[index + 1] ?? value)}
      >
        A+
      </button>
    </div>
  );
}

function actionModeLabel(mode: AdventureActionMode): string {
  return ACTION_MODES.find((entry) => entry.mode === mode)?.label ?? '行动';
}

function formatModifier(modifier: number): string {
  return modifier >= 0 ? `+${modifier}` : String(modifier);
}

function turnObserver(
  operationId: number,
  revision: number,
  dispatch: (event: AdventureTurnEvent) => void,
  onObserved: () => void = () => undefined,
): AdventureTurnObserver {
  return {
    onSubmitted: () => {
      onObserved();
      dispatch({ type: 'SUBMITTED', operationId });
    },
    onGenerationStarted: () => dispatch({ type: 'GENERATION_STARTED', operationId, revision }),
    onValidationStarted: () => dispatch({ type: 'VALIDATION_STARTED', operationId, revision }),
    onResolutionStarted: () => dispatch({ type: 'RESOLUTION_STARTED', operationId, revision }),
    onCommitted: () => dispatch({ type: 'COMMIT_SUCCEEDED', operationId, revision }),
  };
}

function restoredTurnPhase(
  snapshot: AdventureSnapshot,
): 'draft' | 'submitted' | 'resolving' | 'narrating' {
  if (snapshot.state === 'WAITING_FOR_PLAYER') return 'submitted';
  if (snapshot.state === 'RESOLVING') return 'resolving';
  if (
    snapshot.turns.length > 0 ||
    snapshot.state === 'CHECK_REQUIRED' ||
    snapshot.state === 'ENDING'
  ) {
    return 'narrating';
  }
  return 'draft';
}

function turnPhaseLabel(phase: AdventureTurnPhase, failure: AdventureTurnFailure | null): string {
  switch (phase) {
    case 'draft':
      return '可编辑本回合行动。';
    case 'submitted':
      return '正在提交并保存玩家行动…';
    case 'generating':
      return '正在生成下一段剧情…';
    case 'validating':
      return '正在验证剧情结构与规则…';
    case 'resolving':
      return '正在原子提交回合结果…';
    case 'committed':
      return '回合结果已写入本地存档。';
    case 'narrating':
      return '最新剧情已呈现，可以继续行动。';
    case 'failed':
      return failureLabel(failure);
  }
}

function failureLabel(failure: AdventureTurnFailure | null): string {
  switch (failure) {
    case 'generation_failed':
      return '剧情生成失败，原行动已保留，可重试或编辑。';
    case 'validation_failed':
      return '剧情验证失败，未写入回合结果，可重试或编辑。';
    case 'resolution_failed':
      return '回合提交失败，存档未留下部分结果，可重试。';
    case 'submission_failed':
    case null:
      return '行动提交失败，原文已保留，可重试或编辑。';
  }
}

function stateLabel(state: Exclude<AdventureSnapshot['state'], null>): string {
  switch (state) {
    case 'PREPARING':
      return '准备中';
    case 'SCENE':
      return '等待行动';
    case 'WAITING_FOR_PLAYER':
      return '生成剧情';
    case 'CHECK_REQUIRED':
      return '需要检定';
    case 'RESOLVING':
      return '结算检定';
    case 'ENDING':
      return '已抵达结局';
  }
}

function AdventureMessage({ title, detail }: { readonly title: string; readonly detail?: string }) {
  const [search] = useSearchParams();
  return (
    <main className="adventure-page adventure-preparation">
      <p className="eyebrow">{playerText.coreUi.adventureUnavailable}</p>
      <h1>{title}</h1>
      {detail === undefined ? null : <p>{detail}</p>}
      <Link className="text-link" to={campaignParentRoute(search, APP_PATHS.quests)}>
        {search.has('campaignId') ? '返回任务告示' : '返回存档首页'}
      </Link>
    </main>
  );
}
