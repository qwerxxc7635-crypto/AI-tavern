import { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { playerText } from './localization/index.js';
import { APP_PATHS, campaignRoute } from './navigation.js';
import {
  windowsSettlementService,
  type AdventureArchive,
  type WindowsSettlementService,
} from './settlement-service.js';
import { Button, EmptyState, ErrorState, Skeleton } from './ui/primitives.js';
import { useAsyncResource } from './use-async-resource.js';

type Outcome = AdventureArchive['outcome'];
type OutcomeFilter = Outcome | 'ALL';

const OUTCOME_LABELS: Readonly<Record<Outcome, string>> = {
  SUCCESS: '成功',
  PARTIAL_SUCCESS: '部分成功',
  FAILURE: '失败',
};
const FILTERS: readonly { readonly id: OutcomeFilter; readonly label: string }[] = [
  { id: 'ALL', label: '全部' },
  { id: 'SUCCESS', label: OUTCOME_LABELS.SUCCESS },
  { id: 'PARTIAL_SUCCESS', label: OUTCOME_LABELS.PARTIAL_SUCCESS },
  { id: 'FAILURE', label: OUTCOME_LABELS.FAILURE },
];

export function ArchivesPage({
  service = windowsSettlementService,
}: {
  readonly service?: Pick<WindowsSettlementService, 'list'>;
}) {
  const [search] = useSearchParams();
  const id = search.get('campaignId');
  const loader = useCallback(() => service.list(id ?? ''), [id, service]);
  const [resource, reload] = useAsyncResource(id === null ? null : loader);

  if (id === null || resource.status === 'idle') {
    return (
      <main className="archive-page">
        <EmptyState title="尚未选择存档" description="请先从存档首页进入一段旅程。" />
      </main>
    );
  }
  if (resource.status === 'loading') {
    return (
      <main className="archive-page" aria-busy="true">
        <Skeleton label="正在翻阅档案…" lines={5} />
      </main>
    );
  }
  if (resource.status === 'failed') {
    return (
      <main className="archive-page">
        <ErrorState
          title="档案读取失败"
          description="本地存档没有被修改。可以稍后重试。"
          action={
            <Button variant="secondary" onClick={reload}>
              重新读取
            </Button>
          }
        />
      </main>
    );
  }
  return <ArchiveLedger archives={resource.value} campaignId={id} />;
}

function ArchiveLedger({
  archives,
  campaignId,
}: {
  readonly archives: readonly AdventureArchive[];
  readonly campaignId: string;
}) {
  const [filter, setFilter] = useState<OutcomeFilter>('ALL');
  const [query, setQuery] = useState('');
  const ordered = useMemo(
    () => [...archives].sort((a, b) => b.completedAt.localeCompare(a.completedAt)),
    [archives],
  );
  const stats = useMemo(() => summarize(archives), [archives]);
  const needle = query.trim().toLowerCase();
  const visible = ordered.filter(
    (archive) =>
      (filter === 'ALL' || archive.outcome === filter) &&
      (needle === '' || searchableText(archive).includes(needle)),
  );

  return (
    <main className="archive-page">
      <header className="archive-page__header">
        <div>
          <p className="eyebrow">{playerText.coreUi.storyArchive}</p>
          <h1>冒险档案</h1>
          <p>全部内容来自已提交的本地存档事实。</p>
        </div>
        <Link className="text-link" to={campaignRoute(APP_PATHS.tavern, campaignId)}>
          {playerText.common.backToTavern}
        </Link>
      </header>

      {archives.length === 0 ? (
        <EmptyState
          title="尚无已结算冒险"
          description="在任务告示接下委托并完成结算后，旅途会被记录在这里。"
          action={
            <Link
              className="ui-button ui-button--primary"
              to={campaignRoute(APP_PATHS.quests, campaignId)}
            >
              <span>查看任务告示</span>
            </Link>
          }
        />
      ) : (
        <>
          <dl className="archive-stats" aria-label="档案统计">
            <div>
              <dt>已完成冒险</dt>
              <dd>{stats.total}</dd>
            </div>
            <div>
              <dt>成功率</dt>
              <dd>{stats.successRate}%</dd>
            </div>
            <div>
              <dt>掷骰次数</dt>
              <dd>{stats.rolls}</dd>
            </div>
            <div>
              <dt>检定通过</dt>
              <dd>{stats.rolls === 0 ? '—' : `${stats.passedRolls}/${stats.rolls}`}</dd>
            </div>
            <div>
              <dt>获得物品</dt>
              <dd>{stats.items}</dd>
            </div>
          </dl>

          <div className="archive-toolbar">
            <div className="archive-filters" role="group" aria-label="按结局筛选">
              {FILTERS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className="archive-filter"
                  aria-pressed={filter === entry.id}
                  onClick={() => setFilter(entry.id)}
                >
                  {entry.label}
                </button>
              ))}
            </div>
            <input
              className="archive-search"
              type="search"
              placeholder="搜索标题、NPC、线索…"
              aria-label="搜索档案"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>

          {visible.length === 0 ? (
            <p className="archive-empty">没有符合条件的档案。</p>
          ) : (
            <ol className="archive-timeline">
              {visible.map((archive, index) => (
                <li key={archive.adventureId}>
                  <ArchiveCard archive={archive} defaultOpen={index === 0} />
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </main>
  );
}

function ArchiveCard({
  archive: a,
  defaultOpen,
}: {
  readonly archive: AdventureArchive;
  readonly defaultOpen: boolean;
}) {
  return (
    <article className="archive-card" data-outcome={a.outcome}>
      <header>
        <p className="eyebrow">
          <span className="archive-card__outcome">{OUTCOME_LABELS[a.outcome]}</span>
          {formatDate(a.completedAt)}
        </p>
        <h2>{a.title}</h2>
        <p>{a.summary}</p>
      </header>
      <details className="archive-card__details" open={defaultOpen}>
        <summary>展开旅途细节</summary>
        <div className="archive-card__grid">
          <ArchiveList title="关键选择" items={a.keyDecisions} />
          <section>
            <h3>骰子记录</h3>
            {a.diceResults.length === 0 ? (
              <p>本次冒险没有检定。</p>
            ) : (
              <ul className="archive-dice">
                {a.diceResults.map((roll, index) => (
                  <li
                    key={`${a.adventureId}-roll-${index}`}
                    data-result={roll.result === 'SUCCESS' ? 'success' : 'failure'}
                  >
                    {`D20 ${roll.raw} ${roll.modifier >= 0 ? `+${roll.modifier}` : roll.modifier} = ${roll.total}`}
                    <small>
                      {`难度 ${roll.dc} · ${roll.result === 'SUCCESS' ? '成功' : '失败'}`}
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h3>参与 NPC</h3>
            <p>
              {a.participantNpcs.length === 0
                ? '无'
                : a.participantNpcs.map((npc) => npc.name).join('、')}
            </p>
          </section>
          <section>
            <h3>未解决线索</h3>
            {a.unresolvedClues.length === 0 ? (
              <p>无</p>
            ) : (
              <ul>
                {a.unresolvedClues.map((clue) => (
                  <li key={clue.id}>
                    {clue.title} — {clue.description}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h3>酒馆变化</h3>
            <p>{a.tavernChange.description}</p>
          </section>
          <section>
            <h3>奖励与世界事实</h3>
            <ul>
              {a.acquiredItems.map((x) => (
                <li key={x.name}>
                  {x.name} — {x.description}
                </li>
              ))}
              {a.worldFacts.map((x) => (
                <li key={x.statement}>{x.statement}</li>
              ))}
            </ul>
          </section>
          <ArchiveList title="后续方向" items={a.nextDirections} />
          <section className="archive-card__meta">
            <h3>生成记录</h3>
            <ul>
              {a.generationUses.map((use) => (
                <li key={use.task}>
                  {use.task} · {use.modelName} · Prompt v{use.promptVersion}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </details>
    </article>
  );
}

function ArchiveList({
  title,
  items,
}: {
  readonly title: string;
  readonly items: readonly string[];
}) {
  return (
    <section>
      <h3>{title}</h3>
      {items.length === 0 ? (
        <p>无</p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function summarize(archives: readonly AdventureArchive[]) {
  const total = archives.length;
  const successes = archives.filter((a) => a.outcome === 'SUCCESS').length;
  const rolls = archives.reduce((sum, a) => sum + a.diceResults.length, 0);
  const passedRolls = archives.reduce(
    (sum, a) => sum + a.diceResults.filter((roll) => roll.result === 'SUCCESS').length,
    0,
  );
  const items = archives.reduce((sum, a) => sum + a.acquiredItems.length, 0);
  return {
    total,
    successRate: total === 0 ? 0 : Math.round((successes / total) * 100),
    rolls,
    passedRolls,
    items,
  };
}

function searchableText(a: AdventureArchive): string {
  return [
    a.title,
    a.summary,
    ...a.keyDecisions,
    ...a.participantNpcs.map((npc) => npc.name),
    ...a.unresolvedClues.map((clue) => `${clue.title} ${clue.description}`),
    ...a.acquiredItems.map((item) => item.name),
  ]
    .join('\n')
    .toLowerCase();
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('zh-CN');
}
