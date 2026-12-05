import { useCallback, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import type { CharacterRuleState, JsonValue, RuleStatus } from '@ember-tavern/contracts';

import {
  windowsCharacterSheetService,
  type CharacterSheet,
  type CharacterSheetService,
} from './character-sheet-service.js';
import { playerText } from './localization/index.js';
import { APP_PATHS, campaignRoute, pathForCampaignState } from './navigation.js';
import { Button, EmptyState, ErrorState, Skeleton } from './ui/primitives.js';
import { useAsyncResource } from './use-async-resource.js';

const ATTRIBUTE_ORDER = ['physique', 'agility', 'knowledge', 'charisma'] as const;
const ATTRIBUTE_MAX = 5;
const STATUS_TONE: Readonly<Record<RuleStatus['kind'], string>> = {
  BUFF: 'positive',
  DEBUFF: 'danger',
  NEUTRAL: 'neutral',
};

export function CharacterSheetPage({
  service = windowsCharacterSheetService,
}: {
  readonly service?: CharacterSheetService;
}) {
  const [search] = useSearchParams();
  const id = search.get('campaignId');
  const loader = useCallback(() => service.load(id ?? ''), [id, service]);
  const [resource, reload] = useAsyncResource(id === null ? null : loader);

  if (id === null || resource.status === 'idle') {
    return (
      <main className="character-sheet character-sheet--state">
        <EmptyState title="尚未选择存档" description="请先从存档首页进入一段旅程。" />
      </main>
    );
  }
  if (resource.status === 'loading') {
    return (
      <main className="character-sheet character-sheet--state" aria-busy="true">
        <Skeleton label={playerText.coreUi.readingCharacterSheet} lines={6} />
      </main>
    );
  }
  if (resource.status === 'failed') {
    return (
      <main className="character-sheet character-sheet--state">
        <ErrorState
          title="角色卡读取失败"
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
  const result = resource.value;
  if (result.status === 'NOT_CREATED') {
    return (
      <main className="character-sheet character-sheet--state">
        <EmptyState
          title="这段旅程还没有旅人"
          description="完成世界与角色创建后，角色卡会在这里展开。"
          action={
            <Link
              className="ui-button ui-button--primary"
              to={campaignRoute(pathForCampaignState(result.campaignState), id)}
            >
              <span>继续创建</span>
            </Link>
          }
        />
      </main>
    );
  }
  return <CharacterSheetView sheet={result.sheet} campaignId={id} />;
}

export function CharacterSheetView({
  sheet,
  campaignId,
}: {
  readonly sheet: CharacterSheet;
  readonly campaignId: string;
}) {
  const { profile, rules } = sheet;
  const identityFacts = [
    ['性别', profile.gender],
    ['年龄', profile.age === null ? null : `${profile.age} 岁`],
    ['族裔', profile.ancestry],
    ['出身', profile.birthplace],
    ['阶层', profile.socialClass],
    ['信仰', profile.faith],
  ].filter((entry): entry is [string, string] => entry[1] !== null && entry[1] !== '');
  const skills =
    rules !== null && rules.skills.length > 0
      ? rules.skills.map((skill) => `${skill.key} ${formatSigned(skill.value)}`)
      : profile.skills;

  return (
    <main className="character-sheet">
      <header className="character-hero">
        <span className="character-hero__sigil" aria-hidden="true">
          {profile.name.slice(0, 1) || '?'}
        </span>
        <div className="character-hero__copy">
          <p className="eyebrow">{playerText.coreUi.characterFolio}</p>
          <h1>
            {profile.name}
            {profile.nickname === null || profile.nickname === '' ? null : (
              <small>「{profile.nickname}」</small>
            )}
          </h1>
          <p className="character-hero__role">
            {[profile.career.displayName, profile.identity].filter(Boolean).join(' · ')}
          </p>
          {profile.concept === '' ? null : (
            <blockquote className="character-hero__concept">{profile.concept}</blockquote>
          )}
          {identityFacts.length === 0 ? null : (
            <dl className="character-facts">
              {identityFacts.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </header>

      <Vitals rules={rules} wealth={profile.wealth} />

      <div className="character-sheet__grid">
        <SheetSection title="属性" eyebrow="基础能力">
          <ul className="attribute-meters">
            {ATTRIBUTE_ORDER.map((key) => {
              const base = rules?.baseAttributes[key] ?? profile.attributes[key];
              const modifier = statusModifier(rules, key);
              return (
                <li key={key}>
                  <span className="attribute-meters__label">{playerText.attributes[key]}</span>
                  <span className="attribute-meters__pips" aria-hidden="true">
                    {Array.from({ length: ATTRIBUTE_MAX }, (_, index) => (
                      <i key={index} data-filled={index < base || undefined} />
                    ))}
                  </span>
                  <strong>
                    {base}
                    {modifier === 0 ? null : (
                      <em data-tone={modifier > 0 ? 'positive' : 'danger'}>
                        {formatSigned(modifier)}
                      </em>
                    )}
                  </strong>
                </li>
              );
            })}
          </ul>
          {profile.derivedAttributes.length === 0 ? null : (
            <dl className="character-facts character-facts--compact">
              {profile.derivedAttributes.map((entry) => (
                <div key={entry.key}>
                  <dt>{entry.key}</dt>
                  <dd>{entry.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </SheetSection>

        <SheetSection title="状态" eyebrow="此刻的身体与心境">
          {rules === null ? (
            <p className="character-sheet__muted">实时规则状态暂不可用，显示的是创建时的数据。</p>
          ) : rules.statuses.length === 0 && profile.statuses.length === 0 ? (
            <p className="character-sheet__muted">身上没有持续效果。</p>
          ) : null}
          <ul className="sheet-chips">
            {(rules?.statuses ?? []).map((status) => (
              <li key={status.id} data-tone={STATUS_TONE[status.kind]}>
                {status.label}
              </li>
            ))}
            {rules === null
              ? profile.statuses.map((status) => <li key={status}>{status}</li>)
              : null}
          </ul>
        </SheetSection>

        <SheetSection title="特质" eyebrow="与众不同之处" className="character-sheet__wide">
          {profile.traits.length === 0 ? (
            <p className="character-sheet__muted">尚未记录特质。</p>
          ) : (
            <ul className="sheet-traits">
              {profile.traits.map((trait) => (
                <li key={trait.id}>
                  <strong>{trait.name}</strong>
                  <p>{trait.description}</p>
                </li>
              ))}
            </ul>
          )}
        </SheetSection>

        <SheetSection title="技艺" eyebrow="会做的事">
          <ChipGroup label="技能" items={skills} />
          <ChipGroup label="熟练" items={profile.proficiencies} />
          <ChipGroup label="能力" items={profile.abilities} />
          <ChipGroup label="语言" items={profile.languages} />
        </SheetSection>

        <SheetSection title="外貌与性格" eyebrow="旁人眼中的你">
          <TextBlock label="外貌" text={profile.appearance} />
          <TextBlock label="性格" text={profile.personality} />
        </SheetSection>

        <SheetSection title="心之所向" eyebrow="信念、目标与恐惧" className="character-sheet__wide">
          <div className="sheet-lists">
            <ListBlock label="信念" items={profile.values} />
            <ListBlock label="目标" items={profile.goals} />
            <ListBlock label="恐惧" items={profile.fears} />
            <ListBlock label="经历" items={profile.experiences} />
          </div>
          {profile.secrets.length === 0 ? null : (
            <details className="sheet-secret">
              <summary>秘密（点击揭开）</summary>
              <ul>
                {profile.secrets.map((secret) => (
                  <li key={secret}>{secret}</li>
                ))}
              </ul>
            </details>
          )}
        </SheetSection>

        <SheetSection title="羁绊" eyebrow="家人、故人与宿敌" className="character-sheet__wide">
          <div className="sheet-lists">
            <ListBlock label="家庭" items={profile.family} />
            <ListBlock label="重要的人" items={profile.importantPeople} />
            <ListBlock label="敌人" items={profile.enemies} />
            <ListBlock label="教育" items={profile.education} />
          </div>
          {profile.relationships.length === 0 && profile.reputations.length === 0 ? null : (
            <ul className="sheet-relations">
              {profile.relationships.map((relation) => (
                <li key={`relation-${relation.entityId}`}>
                  <small>{relation.kind}</small>
                  <span>{relation.summary}</span>
                </li>
              ))}
              {profile.reputations.map((reputation) => (
                <li key={`reputation-${reputation.entityId}`}>
                  <small>声望 {formatSigned(reputation.score)}</small>
                  <span>{reputation.summary}</span>
                </li>
              ))}
            </ul>
          )}
        </SheetSection>

        {profile.extensions.map((extension) => (
          <SheetSection
            key={extension.namespace}
            title={extension.namespace}
            eyebrow="世界专属设定"
            className="character-sheet__wide"
          >
            <dl className="character-facts character-facts--compact">
              {Object.entries(extension.values).map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{formatJson(value)}</dd>
                </div>
              ))}
            </dl>
          </SheetSection>
        ))}
      </div>

      <footer className="character-sheet__footer">
        <span>
          {sheet.confirmedAt === null
            ? '角色数据来自本地存档'
            : `${formatDate(sheet.confirmedAt)} 立卡 · 数据来自本地存档`}
        </span>
        <Link className="text-link" to={campaignRoute(APP_PATHS.tavern, campaignId)}>
          {playerText.common.backToTavern}
        </Link>
      </footer>
    </main>
  );
}

function Vitals({
  rules,
  wealth,
}: {
  readonly rules: CharacterRuleState | null;
  readonly wealth: number;
}) {
  const hp = rules?.hitPoints;
  const ratio = hp === undefined ? null : hp.current / hp.max;
  return (
    <section className="character-vitals" aria-label="生命与资源">
      <div className="vital vital--hp" data-tone={ratio === null ? 'neutral' : hpTone(ratio)}>
        <span className="vital__label">生命</span>
        <strong>{hp === undefined ? '—' : `${hp.current} / ${hp.max}`}</strong>
        <span className="vital__bar" aria-hidden="true">
          <i style={{ width: `${Math.round((ratio ?? 0) * 100)}%` }} />
        </span>
      </div>
      <div className="vital">
        <span className="vital__label">钱袋</span>
        <strong>{rules?.money ?? wealth}</strong>
        <span className="vital__hint">枚</span>
      </div>
      <div className="vital">
        <span className="vital__label">世界时间</span>
        <strong>{rules === null ? '—' : formatGameTime(rules.gameTimeMinutes)}</strong>
      </div>
      {(rules?.resources ?? []).map((resource) => (
        <div className="vital" key={resource.key}>
          <span className="vital__label">{resource.key}</span>
          <strong>
            {resource.current} / {resource.max}
          </strong>
          <span className="vital__bar" aria-hidden="true">
            <i
              style={{
                width: `${resource.max <= 0 ? 0 : Math.round((resource.current / resource.max) * 100)}%`,
              }}
            />
          </span>
        </div>
      ))}
    </section>
  );
}

function SheetSection({
  title,
  eyebrow,
  className,
  children,
}: {
  readonly title: string;
  readonly eyebrow: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <section className={['sheet-section', className].filter(Boolean).join(' ')}>
      <p className="eyebrow">{eyebrow}</p>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function ChipGroup({
  label,
  items,
}: {
  readonly label: string;
  readonly items: readonly string[];
}) {
  if (items.length === 0) return null;
  return (
    <div className="sheet-chip-group">
      <h3>{label}</h3>
      <ul className="sheet-chips">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function ListBlock({
  label,
  items,
}: {
  readonly label: string;
  readonly items: readonly string[];
}) {
  if (items.length === 0) return null;
  return (
    <div className="sheet-list">
      <h3>{label}</h3>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function TextBlock({ label, text }: { readonly label: string; readonly text: string }) {
  if (text.trim() === '') return null;
  return (
    <div className="sheet-text">
      <h3>{label}</h3>
      <p>{text}</p>
    </div>
  );
}

function statusModifier(
  rules: CharacterRuleState | null,
  key: (typeof ATTRIBUTE_ORDER)[number],
): number {
  if (rules === null) return 0;
  return rules.statuses.reduce((sum, status) => sum + (status.attributeModifiers[key] ?? 0), 0);
}

function hpTone(ratio: number): 'positive' | 'warning' | 'danger' {
  if (ratio > 0.6) return 'positive';
  if (ratio > 0.3) return 'warning';
  return 'danger';
}

export function formatGameTime(minutes: number): string {
  const safe = Math.max(0, Math.floor(minutes));
  const day = Math.floor(safe / 1440) + 1;
  const hour = Math.floor((safe % 1440) / 60);
  const minute = safe % 60;
  return `第${day}天 ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('zh-CN');
}

function formatJson(value: JsonValue): string {
  if (value === null) return '—';
  if (typeof value === 'boolean') return value ? '是' : '否';
  if (Array.isArray(value)) return value.map((entry) => formatJson(entry)).join('、');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
