import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';

import { loadHeroName, type HeroNameLoader } from './campaign-describer.js';
import { playerText } from './localization/index.js';
import {
  APP_PATHS,
  campaignRoute,
  readRouteContext,
  type RouteContextKey,
  shortCampaignId,
} from './navigation.js';
import { NavIcon } from './ui/nav-icons.js';
import { AppErrorBoundary } from './ui-states.js';

const SaveHomePage = lazy(() =>
  import('./save-home-page.js').then(({ SaveHomePage: page }) => ({ default: page })),
);
const WorldCreationPage = lazy(() =>
  import('./world-creation-page.js').then(({ WorldCreationPage: page }) => ({ default: page })),
);
const CharacterCreationPage = lazy(() =>
  import('./universal-character-creation-page.js').then(({ CharacterCreationPage: page }) => ({
    default: page,
  })),
);
const TavernPage = lazy(() =>
  import('./tavern-page.js').then(({ TavernPage: page }) => ({ default: page })),
);
const NpcDialoguePage = lazy(() =>
  import('./npc-dialogue-page.js').then(({ NpcDialoguePage: page }) => ({ default: page })),
);
const QuestsPage = lazy(() =>
  import('./quest-board-page.js').then(({ QuestBoardPage: page }) => ({ default: page })),
);
const AdventurePage = lazy(() =>
  import('./adventure-page.js').then(({ AdventurePage: page }) => ({ default: page })),
);
const CharacterPage = lazy(() =>
  import('./character-sheet-page.js').then(({ CharacterSheetPage: page }) => ({ default: page })),
);
const ArchivesPage = lazy(() =>
  import('./archives-page.js').then(({ ArchivesPage: page }) => ({ default: page })),
);
const SettingsPage = lazy(() =>
  import('./model-settings-page.js').then(({ ModelSettingsPage: page }) => ({ default: page })),
);
const MyPage = lazy(() => import('./my-page.js').then(({ MyPage: page }) => ({ default: page })));
const RecoveryPage = lazy(() =>
  import('./recovery-page.js').then(({ RecoveryPage: page }) => ({ default: page })),
);

export const WINDOWS_NAVIGATION = [
  { path: APP_PATHS.tavern, label: playerText.navigation.tavern, icon: 'tavern' },
  { path: APP_PATHS.quests, label: playerText.navigation.quests, icon: 'quests' },
  { path: APP_PATHS.adventure, label: playerText.navigation.adventure, icon: 'adventure' },
  { path: APP_PATHS.character, label: playerText.navigation.character, icon: 'character' },
  { path: APP_PATHS.archives, label: playerText.navigation.archives, icon: 'archives' },
  { path: APP_PATHS.my, label: playerText.navigation.my, icon: 'my' },
] as const;

function navigationDestination(path: string, campaignId: string | null): string {
  if (path === APP_PATHS.my) {
    return campaignId === null ? APP_PATHS.my : campaignRoute(APP_PATHS.my, campaignId);
  }
  return campaignId === null ? APP_PATHS.saves : campaignRoute(path, campaignId);
}

export function AppRoutes() {
  return (
    <Routes>
      <Route index element={<Navigate to={APP_PATHS.saves} replace />} />
      <Route
        path="saves"
        element={
          <AppErrorBoundary>
            <Suspense fallback={<AppLoading />}>
              <SaveHomePage />
            </Suspense>
          </AppErrorBoundary>
        }
      />
      <Route element={<RequiredRouteContext required={['campaignId']} />}>
        <Route path="recovery" element={<StandalonePage page={<RecoveryPage />} />} />
        <Route path="world" element={<StandalonePage page={<WorldCreationPage />} />} />
        <Route
          path="character/create"
          element={<StandalonePage page={<CharacterCreationPage />} />}
        />
      </Route>
      <Route element={<AppShell />}>
        <Route element={<RequiredRouteContext required={['campaignId']} />}>
          <Route path="tavern" element={<TavernPage />} />
          <Route path="quests" element={<QuestsPage />} />
          <Route path="adventure" element={<AdventurePage />} />
          <Route path="character" element={<CharacterPage />} />
          <Route path="archives" element={<ArchivesPage />} />
        </Route>
        <Route element={<RequiredRouteContext required={['campaignId', 'npcId']} />}>
          <Route path="npc" element={<NpcDialoguePage />} />
        </Route>
        <Route path="my" element={<MyPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<RouteNotFound />} />
      </Route>
    </Routes>
  );
}

export function AppShell({
  heroNameLoader = loadHeroName,
}: { readonly heroNameLoader?: HeroNameLoader } = {}) {
  const location = useLocation();
  const routeContext = readRouteContext(new URLSearchParams(location.search), []);
  const current =
    WINDOWS_NAVIGATION.find(({ path }) => path === location.pathname) ??
    (location.pathname === APP_PATHS.npc
      ? { label: playerText.navigation.npcDialogue }
      : location.pathname === APP_PATHS.settings
        ? { label: playerText.navigation.modelSettings }
        : undefined);
  const campaignId = routeContext.ok ? (routeContext.context.campaignId ?? null) : null;
  const breadcrumbs = breadcrumbsFor(location.pathname, campaignId);
  useNavigationShortcuts(campaignId);
  const heroName = useHeroName(campaignId, heroNameLoader);

  return (
    <div className="app-frame">
      <a
        className="skip-link"
        href="#app-main"
        onClick={(event) => {
          event.preventDefault();
          document.querySelector<HTMLElement>('#app-main')?.focus();
        }}
      >
        跳到主要内容
      </a>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">
            <span />
          </span>
          <div>
            <p>{playerText.common.brandName}</p>
            <span>{playerText.common.brandSubtitle}</span>
          </div>
        </div>
        <nav className="navigation" aria-label={playerText.navigation.ariaLabel}>
          {WINDOWS_NAVIGATION.map(({ path, label, icon }, index) => (
            <NavLink
              key={path}
              to={navigationDestination(path, campaignId)}
              aria-keyshortcuts={`Alt+${index + 1}`}
            >
              <span className="navigation__marker" aria-hidden="true">
                <NavIcon name={icon} />
              </span>
              <span className="navigation__label">{label}</span>
              <kbd className="navigation__shortcut" aria-hidden="true">
                {index + 1}
              </kbd>
            </NavLink>
          ))}
        </nav>
        <p className="sidebar__status">
          <span aria-hidden="true" />
          {playerText.common.localOffline}
        </p>
      </aside>

      <div className="workspace">
        <header className="titlebar">
          <div>
            <nav className="breadcrumbs" aria-label="当前位置">
              {breadcrumbs.map((breadcrumb, index) => (
                <span key={breadcrumb.path ?? breadcrumb.label}>
                  {index === 0 ? null : <span aria-hidden="true">/</span>}
                  {breadcrumb.path === undefined ? (
                    <span aria-current="page">{breadcrumb.label}</span>
                  ) : (
                    <Link to={breadcrumb.path}>{breadcrumb.label}</Link>
                  )}
                </span>
              ))}
            </nav>
            <p className="titlebar__title">{current?.label ?? playerText.titlebar.unknownRoute}</p>
          </div>
          {campaignId === null ? (
            <p className="titlebar__mode">{playerText.titlebar.localSession}</p>
          ) : (
            <Link className="titlebar__mode titlebar__switch" to={APP_PATHS.saves}>
              <span>{heroName ?? playerText.titlebar.campaign(shortCampaignId(campaignId))}</span>
              <small>切换存档</small>
            </Link>
          )}
        </header>
        <div id="app-main" className="workspace__main" tabIndex={-1}>
          <AppErrorBoundary key={location.pathname}>
            <Suspense fallback={<AppLoading />}>
              <Outlet />
            </Suspense>
          </AppErrorBoundary>
        </div>
      </div>
    </div>
  );
}

/** Alt+1…6 jumps between the main sections, mirroring the sidebar order. */
function useNavigationShortcuts(campaignId: string | null) {
  const navigate = useNavigate();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const index = Number.parseInt(event.key, 10) - 1;
      const entry = Number.isInteger(index) ? WINDOWS_NAVIGATION[index] : undefined;
      if (entry === undefined) return;
      event.preventDefault();
      void navigate(navigationDestination(entry.path, campaignId));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [campaignId, navigate]);
}

function StandalonePage({ page }: { readonly page: ReactNode }) {
  return (
    <AppErrorBoundary>
      <Suspense fallback={<AppLoading />}>{page}</Suspense>
    </AppErrorBoundary>
  );
}

export function RequiredRouteContext({
  required,
}: {
  readonly required: readonly RouteContextKey[];
}) {
  const [search] = useSearchParams();
  const result = readRouteContext(search, required);
  if (result.ok) return <Outlet />;
  const entity = result.key === 'campaignId' ? '存档' : result.key === 'npcId' ? 'NPC' : '任务';
  return (
    <main className="system-state" role="alert">
      <p className="eyebrow">无法定位页面</p>
      <h1>{result.reason === 'MISSING' ? `链接缺少${entity}信息。` : `${entity}链接无效。`}</h1>
      <p>游戏事实没有被修改。请从存档首页重新进入。</p>
      <Link className="text-link" to={APP_PATHS.saves}>
        返回存档首页
      </Link>
    </main>
  );
}

export function AppLoading() {
  return (
    <main className="system-state" aria-live="polite" aria-busy="true">
      <span className="loading-glyph" aria-hidden="true" />
      <p className="eyebrow">{playerText.loading.eyebrow}</p>
      <h1>{playerText.loading.title}</h1>
      <p>{playerText.loading.description}</p>
    </main>
  );
}

function RouteNotFound() {
  const [search] = useSearchParams();
  const context = readRouteContext(search, []);
  const destination =
    context.ok && context.context.campaignId !== undefined
      ? campaignRoute(APP_PATHS.tavern, context.context.campaignId)
      : APP_PATHS.saves;
  return (
    <main className="system-state">
      <p className="eyebrow">{playerText.routeUnavailable.eyebrow}</p>
      <h1>{playerText.routeUnavailable.title}</h1>
      <p>{playerText.routeUnavailable.description}</p>
      <NavLink className="text-link" to={destination}>
        {destination === APP_PATHS.saves ? '返回存档首页' : playerText.common.backToTavern}
      </NavLink>
    </main>
  );
}

interface Breadcrumb {
  readonly label: string;
  readonly path?: string;
}

function breadcrumbsFor(pathname: string, campaignId: string | null): readonly Breadcrumb[] {
  const withCampaign = (path: string) =>
    campaignId === null ? APP_PATHS.saves : campaignRoute(path, campaignId);
  if (pathname === APP_PATHS.npc) {
    return [
      { label: playerText.navigation.tavern, path: withCampaign(APP_PATHS.tavern) },
      { label: playerText.navigation.npcDialogue },
    ];
  }
  if (pathname === APP_PATHS.adventure) {
    return [
      { label: playerText.navigation.quests, path: withCampaign(APP_PATHS.quests) },
      { label: playerText.navigation.adventure },
    ];
  }
  if (pathname === APP_PATHS.settings) {
    return [
      { label: playerText.navigation.my, path: navigationDestination(APP_PATHS.my, campaignId) },
      { label: playerText.navigation.modelSettings },
    ];
  }
  const current = WINDOWS_NAVIGATION.find(({ path }) => path === pathname);
  return [{ label: current?.label ?? playerText.titlebar.unknownRoute }];
}

/**
 * The titlebar names the save by its hero once one exists. The lookup is
 * read-only and best-effort: until it resolves (or if it fails) the short id shows.
 */
function useHeroName(campaignId: string | null, load: HeroNameLoader): string | null {
  const [hero, setHero] = useState<{ readonly id: string; readonly name: string | null } | null>(
    null,
  );
  useEffect(() => {
    if (campaignId === null) return undefined;
    let active = true;
    load(campaignId)
      .then((name) => {
        if (active) setHero({ id: campaignId, name });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [campaignId, load]);
  return hero !== null && hero.id === campaignId ? hero.name : null;
}
