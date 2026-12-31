import { Fragment, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight, Loader2, RefreshCw, Search, Server, TriangleAlert, X } from "lucide-react";
import { api, type Bot, type InstanceInfo } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { openExternalLink } from "@/lib/app-links";
import { writeComputerPanelView } from "@/lib/computer-panel-view";
import { requestPanelPage } from "@/lib/page-open";
import { cn } from "@/lib/cn";
import { imeComposing } from "@/lib/send-key";
import { ToolPageHeader } from "./ToolPageShell";
import { glassPopupFrameStyle } from "@/lib/glass-popup";
import { activeLocale, intlLocale, t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { readCachedInventory } from "@/lib/connected-apps-cache";
import { connectorStatusMemory, ownAppsPossible, preloadConnectedApps, rememberConnectorStatus } from "@/lib/connected-apps";
import { reserveConnectionPage, type PendingAuthorization } from "@/lib/connector-oauth";
import { mcpSignInLink } from "@/lib/mcp-sign-in";
import { pollConnector } from "@/lib/connector-poll";
import { connectorConnect } from "@/lib/product-events";
import { managedConnectorUnavailableReason } from "../../shared/connector-availability";
import { isConnectorToolGrantShape } from "@/lib/connector-grants";
import {
  accountAliasTaken,
  connectedInventoryCopy,
  hasActiveConnection,
  requiresAccountAlias,
  type ConnectorAccount,
  type ConnectorInventoryPhase,
  type ConnectorStatus,
} from "@/lib/connector-status";
import { SidebarPopoverMenu } from "./SidebarPopoverMenu";
import { appCategoryLabel, CATEGORY_SECTION_SIZE, catalogCategory, catalogSections, connectorDescription, curateVietnamCatalog, inCategory, isVietnamAppConnected, listedConnection, noteVietnamBrowserSite, rankCategories, readConnectedVietnamSites, removeVietnamBrowserSite, VIETNAM_BROWSER_APPS, VN_BROWSER_SITES_EVENT, withConnectedCards, type VietnamBrowserApp } from "@/lib/app-catalog";
import { McpServersPanel } from "./McpServersPanel";
import { ComposioDashboardBanner } from "./ComposioDashboardBanner";
import { composioAppName } from "./keys/ComposioUsers";
import { HOSTED_MCP_APPS, mcpServerConnected, ownMcpServer, PARTNER_APPS, type HostedApp, type HostedConnections, type HostedMcpAppId } from "@/lib/hosted-mcp-apps";
import { isRemoteMcpListing, type McpServerListing } from "./mcp-draft";
import { useSuggestedApps } from "@/lib/app-suggestions";
import { matchesCatalogSearch, SUGGESTED_SECTION_SIZE } from "../../shared/app-suggestions";
import { TelegramConnection, useTelegram } from "./TelegramConnection";
import { EmailCard } from "./EmailCard";
import { ICloudCalendarCard } from "./ICloudCalendarCard";
import { TwoCaptchaCard } from "./TwoCaptchaCard";
import { PostizCard } from "./PostizCard";
import { GOOGLE_CARD_SEARCH, GoogleCard } from "./GoogleCard";
import { POSTIZ_CATALOG_CARD, POSTIZ_SEARCH } from "@/lib/postiz";
import { X_CARD_SEARCH, XCard } from "./XCard";
import { GITHUB_CARD_CATEGORIES, GITHUB_CARD_SEARCH, GithubAppCard } from "./github/GithubAppCard";
import { useGithubConnected, useGithubShown } from "@/lib/github-sign-in";
import { mergeCompleteConnectorStatus, mergeCurrentConnectorStatus, onlyLatestConnectorResponses } from "@/lib/connector-status-merge";
import { openBotSettings } from "./bot-panel/panel-link";
import { openKeySettings } from "./keys/key-focus";
import { lacksAdminScope } from "@/lib/admin-scope";
import { SavedKeysReset } from "./SavedKeysReset";
import { botAppScope } from "@/lib/bot-app-access";
import { AppGrantPrompt, botsForApps, useAppGrants } from "./AppGrantPrompt";
import { ConfirmDialog } from "./ConfirmDialog";
import { ServiceIcon, type ToolkitCard } from "./ServiceIcon"; import { AppsSection } from "./AppsSection";
import { AppTile, tileStanding, useTileActions, type ConnectWhom } from "./AppTile";
import { useAppTileWindow } from "./app-tile-window";
import { appCatalogMemory, loadAppCatalog, onAppCatalog, type AppCatalog, type CatalogPagination, type ConnectorSetup } from "@/lib/app-catalog-cache";
export { type ToolkitCard } from "./ServiceIcon";

export { preloadConnectedApps, type ConnectorInventory } from "@/lib/connected-apps";

const connectedOnlyCard = (slug: string): ToolkitCard => ({ slug, label: composioAppName(slug), blurb: "", logo: null, domain: null });

export function disconnectAccountConfirmation(service: string, account: { id: string; alias?: string }) {
  const identity = account.alias ? `“${account.alias}” (${account.id})` : `“${account.id}”`;
  return t("connectors.disconnectConfirm", { identity, service });
}

export function botsWithLimitedServiceTools(bots: Bot[], instances: InstanceInfo[], slug: string): Bot[] {
  return bots.filter((bot) => {
    if (bot.hidden || bot.composio === false) return false;
    if (!instances.find((instance) => instance.instanceId === bot.modelSelection.instanceId)
      ?.capabilities?.composioMcp) return false;
    const record: unknown = bot.connectorTools;
    if (!record || typeof record !== "object" || Array.isArray(record)) return false;
    const grant = (record as Record<string, unknown>)[slug];
    if (grant === undefined) return true;
    return !isConnectorToolGrantShape(grant) || grant.tools !== "*";
  });
}

/** Whether a hosted app's card shows: it matches the search, and the filter is All, or Connected and it isn't known to be
 * disconnected (unknown while its servers load). */
export function hostedShown(app: HostedApp, search: string, filter: AppsFilter, connected: HostedConnections | null): boolean {
  if (activeLocale() === "vi" && app.id !== "composio-connect" && connected?.[app.id] !== true) return false;
  const matches = !search || `${app.label} ${app.keywords} ${t(app.description)}`.toLowerCase().includes(search.toLowerCase().trim());
  return matches && (filter === "all" || (filter === "connected" && connected?.[app.id] !== false));
}

export type { CatalogPagination, ConnectorSetup } from "@/lib/app-catalog-cache";

export function connectorSetupNotice(state: {
  configured: boolean;
  stale: boolean;
  setup: ConnectorSetup | undefined;
  remoteClient: boolean;
}): { key: LocaleKey; tone: "info" | "warning" } | null {
  if (state.configured || state.stale) return null;
  if (state.setup === "needs-setup") {
    return { key: state.remoteClient ? "connectors.setupNeededRemote" : "connectors.setupNeeded", tone: "info" };
  }
  return { key: state.setup === "service-retrying" ? "connectors.serviceRetrying" : "connectors.notConfigured", tone: "warning" };
}

export type AppsFilter = "all" | "connected" | "mcp";

export const APPS_PREVIEW_COUNT = 48;

export { USED_BY_AVATAR_SIZE } from "./AppTile";

const NO_BOTS: readonly Bot[] = [];
/** A config frame brings the policy as a new object each time; the tiles get the one they have while it says the same. */
const sameJson = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function botsUsingService(bots: Bot[], instances: InstanceInfo[], slug: string): Bot[] {
  return botsForApps(bots, instances).filter((bot) => botAppScope(bot, slug) !== null);
}

/** The page keeps the pop-up's column on a wide window; the padding takes the rest, so the scrollbar stays at the edge. */
const PAGE_COLUMN = "sm:px-[max(1.75rem,calc((100%_-_724px)/2))]";

/** `paged`: drawn as a page filling its host (the window's card) instead of a pop-up over the window. */
export function PluginsPanel({ paged = false }: { paged?: boolean } = {}) {
  const surface = useStoreSelector((state) => state.pluginsSurface);
  const bots = useStoreSelector((state) => state.bots);
  const selectedId = useStoreSelector((state) => state.selectedId);
  const instances = useStoreSelector((state) => state.instances);
  const policy = useStoreSelector((state) => state.config?.managedPolicy, sameJson);
  const teamName = useStoreSelector((state) => state.config?.team?.name ?? null);
  const forYou = useStoreSelector((state) => Boolean(state.config?.composio?.personal && !state.config.composio.personal.held && !state.config.composio.personal.choose));
  const dispatch = useStoreDispatch();
  const remoteClient = window.ogb?.remoteClient?.active === true;
  const dialogRef = useRef<HTMLDivElement>(null);
  const [cards, setCards] = useState<ToolkitCard[] | null>(() => appCatalogMemory()?.cards ?? null);
  const [source, setSource] = useState<"api" | "curated">(() => appCatalogMemory()?.source ?? "curated");
  const [pagination, setPagination] = useState<CatalogPagination | null>(() => appCatalogMemory()?.pagination ?? null);
  const [configured, setConfigured] = useState(() => appCatalogMemory()?.configured ?? false);
  const [mode, setMode] = useState<AppCatalog["mode"]>(() => appCatalogMemory()?.mode ?? "unavailable");
  const [setup, setSetup] = useState<ConnectorSetup | undefined>(() => appCatalogMemory()?.setup);
  const [status, setStatus] = useState<Record<string, ConnectorStatus>>(
    () => connectorStatusMemory()?.services ?? readCachedInventory()?.services ?? {},
  );
  const [stale, setStale] = useState(
    connectorStatusMemory()?.authoritative === false,
  );
  const [pendingUrls, setPendingUrls] = useState<Record<string, PendingAuthorization>>({});
  const [aliasSlug, setAliasSlug] = useState<string | null>(null);
  const [aliasDraft, setAliasDraft] = useState("");
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [inventoryPhase, setInventoryPhase] = useState<ConnectorInventoryPhase>(
    connectorStatusMemory() === null ? "loading" : "ready",
  );
  const [error, setError] = useState<string | { key: LocaleKey } | null>(null);
  const [typed, setSearch] = useState("");
  const [tab, setTab] = useState<"marketplace" | "connected">("marketplace");
  const [showAllApps, setShowAllApps] = useState(false);
  const [hostedConnected, setHostedConnected] = useState<HostedConnections | null>(null);
  const [cardsRefresh, setCardsRefresh] = useState(0);
  const [category, setCategory] = useState<string | null>(null);
  // Appended after the older state so tests that seed state by call order keep their indices.
  const [xConnected, setXConnected] = useState<boolean | null>(null);
  const [postizConnected, setPostizConnected] = useState<boolean | null>(null);
  const [emailConnected, setEmailConnected] = useState<boolean | null>(null);
  const [googleConnected, setGoogleConnected] = useState<boolean | null>(null);
  const [mcpServers, setMcpServers] = useState<McpServerListing[]>([]);
  const githubSignedIn = useGithubConnected(); const githubShown = useGithubShown();

  const disconnectingRef = useRef<{ slug: string; label: string; account: ConnectorAccount } | null>(null);
  const polls = useRef(new Map<string, () => void>());
  const statusGenerations = useRef(new Map<string, number>());
  const latestStatusRequests = useRef(new Map<string, number>());
  const opening = useRef<ReturnType<typeof reserveConnectionPage> | null>(null);
  const reconnecting = useRef(new Set<string>());

  /** A connection that finished or failed since a request no newer than this one no longer needs its sign-in page. */
  const forgetSettledUrls = (services: Record<string, ConnectorStatus>, requestGenerations: ReadonlyMap<string, number>) => {
    const settled = Object.entries(services).filter(([slug, state]) => (statusGenerations.current.get(slug) ?? 0) === (requestGenerations.get(slug) ?? 0)
      && ((state.connected && !state.pending) || /^(expired|failed)$/i.test(state.status ?? ""))).map(([slug]) => slug);
    if (settled.length) setPendingUrls((current) => settled.some((slug) => current[slug]) ? Object.fromEntries(Object.entries(current).filter(([slug]) => !settled.includes(slug))) : current);
  };
  const refreshStatus = useCallback((slugs: string[]): Promise<Record<string, ConnectorStatus>> => {
    if (!slugs.length) return Promise.resolve({});
    const requestGenerations = new Map(slugs.map((slug) => [slug, statusGenerations.current.get(slug) ?? 0]));
    const requestIds = new Map(slugs.map((slug) => {
      const requestId = (latestStatusRequests.current.get(slug) ?? 0) + 1;
      latestStatusRequests.current.set(slug, requestId);
      return [slug, requestId];
    }));
    return api(`/api/connectors?services=${slugs.join(",")}`)
      .then((r) => {
        const services = onlyLatestConnectorResponses(
          r.services ?? {},
          latestStatusRequests.current,
          requestIds,
        );
        // A one-service poll must not erase other apps' state, and a request older than Connect must not erase the
        // newer INITIATED state.
        setStatus((current) => mergeCurrentConnectorStatus(
          current,
          services,
          statusGenerations.current,
          requestGenerations,
        ));
        forgetSettledUrls(services, requestGenerations);
        return services;
      })
      .catch(() => ({}));
  }, []);

  const refreshConnectedStatus = useCallback((force = false): Promise<Record<string, ConnectorStatus>> => {
    const requestGenerations = new Map(statusGenerations.current);
    setRefreshing(true);
    return preloadConnectedApps(force)
      .then(({ services, authoritative, refused }) => {
        setStale(!authoritative);
        if (refused) setError({ key: "connectors.adminOnly" });
        setStatus((current) => mergeCompleteConnectorStatus(
          current,
          services,
          statusGenerations.current,
          requestGenerations,
          authoritative,
        ));
        forgetSettledUrls(services, requestGenerations);
        return services;
      })
      .finally(() => setRefreshing(false));
  }, []);

  const loadConnectionInventory = useCallback((force = false) => {
    const hadCachedInventory = connectorStatusMemory() !== null;
    if (!hadCachedInventory) setInventoryPhase("loading");
    setError(null);
    return refreshConnectedStatus(force)
      .then((services) => {
        setInventoryPhase("ready");
        return services;
      })
      .catch((cause) => {
        if (!hadCachedInventory) setInventoryPhase("error");
        setError(cause instanceof Error ? cause.message : String(cause));
        return {};
      });
  }, [refreshConnectedStatus]);

  useEffect(() => () => {
    opening.current?.cancel();
    opening.current = null;
    for (const stop of polls.current.values()) stop();
    polls.current.clear();
  }, []);
  const appGrants = useAppGrants({ status, emailConnected, inventoryReady: inventoryPhase === "ready" && !stale });

  useEffect(() => {
    if (inventoryPhase !== "ready") return;
    rememberConnectorStatus(status, !stale);
  }, [inventoryPhase, stale, status]);

  useEffect(() => {
    let alive = true;
    void loadConnectionInventory();
    const stop = onAppCatalog((r) => {
      setCards(curateVietnamCatalog(r.cards));
      setSource(r.source);
      setPagination(r.pagination);
      setConfigured(r.configured);
      setMode(r.mode);
      setSetup(r.setup);
      setSignedInDomains((prev) => [...new Set([...prev, ...readConnectedVietnamSites()])]);
      setVnBrowserReady(true);
    });
    loadAppCatalog().catch((e) => {
      if (!alive) return;
      setCards((current) => current ?? []);
      setVnBrowserReady(true);
      setError(lacksAdminScope(e) ? { key: "connectors.adminOnly" } : e.message);
    });
    const activeBot = (bots ?? []).find((b) => b.id === selectedId && !b.hidden)
      ?? (bots ?? []).find((b) => !b.hidden);
    const syncVnSites = () => setSignedInDomains((prev) => [...new Set([...prev, ...readConnectedVietnamSites()])]);
    syncVnSites();
    api("/api/vietnam-payments").then((res) => { if (alive && res && typeof res === "object") setVnPayments(res); }).catch(() => {});
    api("/api/apizalo").then((res) => {
      if (alive && res && typeof res === "object") {
        setApiZalo(res);
        setApiZaloWebhookUrl(typeof res.webhookUrl === "string" ? res.webhookUrl : "");
        setApiZaloPollEnabled(res.pollingEnabled !== false);
      }
    }).catch(() => {});
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener(VN_BROWSER_SITES_EVENT, syncVnSites);
    }
    if (activeBot) {
      api(`/api/browser-sites?bot=${encodeURIComponent(activeBot.id)}`)
        .then((res: { sites?: Array<{ site?: string }> }) => {
          if (!alive) return;
          const domains = (res.sites ?? [])
            .map((entry) => (typeof entry.site === "string" ? entry.site.toLowerCase() : ""))
            .filter(Boolean);
          setSignedInDomains([...new Set([...readConnectedVietnamSites(), ...domains])]);
        })
        .catch(() => {});
    }
    return () => {
      alive = false;
      stop();
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener(VN_BROWSER_SITES_EVENT, syncVnSites);
      }
    };
  }, [loadConnectionInventory]);

  useEffect(() => {
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((element) => element.getClientRects().length > 0);

    const controls = focusable();
    (controls.find((element) => element.matches("input")) ?? controls[0] ?? dialog)?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (disconnectingRef.current || imeComposing(event)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        dispatch({ type: "togglePlugins", open: false });
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const items = focusable();
      if (items.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0];
      const last = items.at(-1)!;
      if (!items.some((element) => element === document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      returnFocus?.focus();
    };
  }, [dispatch]);

  const { suggestions, picking, pick } = useSuggestedApps(cards !== null && configured && inventoryPhase === "ready", `${cardsRefresh}:${Object.keys(status).filter((slug) => status[slug]?.connected).sort().join()}`);
  const [disconnecting, setDisconnecting] = useState<{ slug: string; label: string; account: ConnectorAccount } | null>(null); disconnectingRef.current = disconnecting;
  const [vnBrowserReady, setVnBrowserReady] = useState(false);
  const [signedInDomains, setSignedInDomains] = useState<string[]>([]);
  const [vnPayments, setVnPayments] = useState<{
    vietqr?: { connected?: boolean; accountLabel?: string; accounts?: Array<{ id: string; bankId: string; accountNo: string; accountName: string; accountLabel: string; qrPreviewUrl: string }> };
    sepay?: { connected?: boolean; accountLabel?: string };
  } | null>(null);
  const [vnFormSlug, setVnFormSlug] = useState<string | null>(null);
  const [vnBusySlug, setVnBusySlug] = useState<string | null>(null);
  const [vnFormError, setVnFormError] = useState<string | null>(null);
  const [vietQrBankId, setVietQrBankId] = useState("MB");
  const [vietQrAccountNo, setVietQrAccountNo] = useState("");
  const [vietQrAccountName, setVietQrAccountName] = useState("");
  const [sePayToken, setSePayToken] = useState("");
  const [whom, setWhom] = useState<ConnectWhom>("me");
  // After the older state, which tests seed by call order. Where each partner's card goes in Suggested.
  const [suggestedSlots, setSuggestedSlots] = useState<Partial<Record<HostedMcpAppId, HTMLElement | null>>>({});
  const suggestedSlotRefs = useMemo(() => Object.fromEntries(PARTNER_APPS.map((app) => [app.id, (slot: HTMLElement | null) =>
    setSuggestedSlots((slots) => (slots[app.id] ?? null) === slot ? slots : { ...slots, [app.id]: slot })])) as Partial<Record<HostedMcpAppId, (slot: HTMLElement | null) => void>>, []);
  // Last of the state, so tests that seed state by call order keep their indices.
  const [icloudConnected, setICloudConnected] = useState<boolean | null>(null);
  const [apiZalo, setApiZalo] = useState<{
    connected: boolean;
    baseUrl?: string;
    apiKeyMasked?: string;
    webhookUrl?: string;
    webhookReceiverPath?: string;
    pollingEnabled?: boolean;
    pollIntervalMs?: number;
    lastPollAt?: number | null;
    lastError?: string | null;
    lastIncomingCount?: number;
    accounts?: Array<{ id: string; name: string; phone: string; isOnline: boolean }>;
  } | null>(null);
  const [apiZaloKey, setApiZaloKey] = useState("");
  const [apiZaloWebhookUrl, setApiZaloWebhookUrl] = useState("");
  const [apiZaloPollEnabled, setApiZaloPollEnabled] = useState(true);
  const [apiZaloNotice, setApiZaloNotice] = useState<string | null>(null);

  const [twoCaptchaConnected, setTwoCaptchaConnected] = useState<boolean | null>(null);
  const openConnectUrl = async (url: string) => {
    if (opening.current) return;
    const launch = reserveConnectionPage();
    opening.current = launch;
    try {
      if (!await launch.open(url) && opening.current === launch) {
        setError({ key: "connectors.popupBlockedContinue" });
      }
    } finally {
      launch.cancel();
      if (opening.current === launch) opening.current = null;
    }
  };

  const startPolling = (slug: string, before: ConnectorStatus | undefined, firstConnection: boolean) => {
    polls.current.get(slug)?.();
    const stop = pollConnector(before, () => refreshStatus([slug]).then((services) => services[slug]), (result) => {
      if (polls.current.get(slug) === stop) polls.current.delete(slug);
      connectorConnect(slug, result);
      if (result === "connected" && firstConnection) appGrants.appConnected(slug, cards?.find((card) => card.slug === slug)?.label ?? slug);
    });
    polls.current.set(slug, stop);
  };

  /** A first connection from this app's open form, on a Team Cloud where it can be the admin's own: who it is for. */
  const whomFor = (slug: string) => teamName !== null && ownAppsPossible() && aliasSlug === slug && !hasActiveConnection(status[slug]) && !status[slug]?.accounts?.length;
  const connect = async (slug: string, alias?: string, replacing?: ConnectorAccount) => {
    if (busySlug || opening.current) return;
    const launch = reserveConnectionPage();
    opening.current = launch;
    statusGenerations.current.set(slug, (statusGenerations.current.get(slug) ?? 0) + 1);
    setBusySlug(slug);
    setError(null);
    if (replacing) reconnecting.current.add(slug);
    const firstConnection = !reconnecting.current.has(slug) && !hasActiveConnection(status[slug]);
    try {
      const createdAt = Date.now();
      if (replacing) await api(`/api/connectors/${slug}/accounts/${encodeURIComponent(replacing.id)}`, { method: "DELETE" });
      if (whomFor(slug)) await api("/api/team/connection-scopes", { method: "PUT", body: JSON.stringify({ kind: "app", id: slug, scope: whom === "me" ? "person" : "team" }) });
      const request: RequestInit = { method: "POST" };
      if (alias) request.body = JSON.stringify({ alias });
      const result = await api(`/api/connectors/${slug}/authorize`, request);
      if (opening.current !== launch) return;
      const url = mcpSignInLink(typeof result.url === "string" ? result.url : null);
      if (!url) throw new Error(t("connectors.invalidAuthorizationUrl"));
      setPendingUrls((current) => ({ ...current, [slug]: { url, createdAt } }));
      setStatus((current) => ({
        ...current,
        [slug]: {
          ...current[slug],
          connected: current[slug]?.connected ?? false,
          pending: true,
          status: "INITIATED",
        },
      }));
      setAliasSlug(null);
      setAliasDraft("");
      startPolling(slug, status[slug], firstConnection);
      if (!await launch.open(url) && opening.current === launch) {
        setError({ key: "connectors.popupBlockedContinue" });
      }
    } catch (e) {
      if (opening.current !== launch) return;
      const message = e instanceof Error ? e.message : String(e);
      if (requiresAccountAlias(message)) {
        setAliasSlug(slug);
        setAliasDraft("");
        setError({ key: "connectors.aliasNeeded" });
        void refreshStatus([slug]);
      } else {
        setError(accountAliasTaken(message) ? { key: "connectors.aliasTaken" } : message);
      }
    } finally {
      launch.cancel();
      if (opening.current === launch) {
        opening.current = null;
        setBusySlug(null);
      }
    }
  };

  const disconnectAccount = (slug: string, accountId: string) => {
    setBusySlug(slug);
    api(`/api/connectors/${slug}/accounts/${encodeURIComponent(accountId)}`, { method: "DELETE" })
      .then(() => refreshStatus([slug]))
      .catch((e) => setError(e.message))
      .finally(() => setBusySlug(null));
  };

  const telegram = useTelegram(surface !== "mcp", cardsRefresh);
  const search = useDeferredValue(typed);
  const shownCards = useMemo(() => cards ? withConnectedCards(cards, status, connectedOnlyCard) : null, [cards, status]);
  const matching = useMemo(() => (shownCards ?? []).filter((c) => (!managedConnectorUnavailableReason(mode, c.slug) || listedConnection(status[c.slug]))
    && matchesCatalogSearch(`${c.label} ${c.slug} ${connectorDescription(c)} ${(c.categories ?? []).join(" ")}`, search)), [shownCards, mode, status, search]);
  const isConnected = useCallback((slug: string) => listedConnection(status[slug]), [status]);
  const filter: AppsFilter = surface === "mcp" ? "mcp" : tab === "connected" ? "connected" : "all";
  const searching = search.trim().length > 0;
  /** A search covers the whole catalog, whichever view it was typed in. */
  const listing: AppsFilter = searching && filter === "connected" ? "all" : filter;
  const shownHosted = new Set(HOSTED_MCP_APPS.filter((app) => hostedShown(app, search, listing, hostedConnected)).map((app) => app.id));
  const showEmail = (!search || `email mail imap smtp mailbox ${t("email.description")}`.toLowerCase().includes(search.toLowerCase().trim())) && (listing === "all" || (listing === "connected" && emailConnected !== false));
  const showICloud = matchesCatalogSearch(`iCloud Apple calendar CalDAV ${t("icloudCalendar.title")} ${t("icloudCalendar.description")}`, search) && (listing === "all" || (listing === "connected" && icloudConnected !== false));
  const showX = (!search || `${X_CARD_SEARCH} ${t("apps.x.description")}`.toLowerCase().includes(search.toLowerCase().trim())) && (listing === "all" || (listing === "connected" && xConnected !== false));
  const showGithub = githubShown && (!search || `${GITHUB_CARD_SEARCH} ${t("githubSignIn.pitch")}`.toLowerCase().includes(search.toLowerCase().trim())) && (listing === "all" || (listing === "connected" && githubSignedIn === true));
  const showGoogle = (!search || `${GOOGLE_CARD_SEARCH} ${t("google.description")}`.toLowerCase().includes(search.toLowerCase().trim())) && (listing === "all" || (listing === "connected" && googleConnected !== false));
  const showPostiz = (!search || `${POSTIZ_SEARCH} ${t("postiz.description")}`.toLowerCase().includes(search.toLowerCase().trim())) && (listing === "all" || (listing === "connected" && postizConnected !== false));
  const activeApp = useCallback((slug: string) => hasActiveConnection(status[slug]), [status]);
  const signedOut = useMemo(() => listing === "connected" ? matching.filter((card) => isConnected(card.slug) && !activeApp(card.slug)) : [], [listing, matching, isConnected, activeApp]);
  const visible = useMemo(() => (listing === "connected" ? matching.filter((card) => activeApp(card.slug)) : matching)
    .map((card, index) => ({ card, index }))
    .sort((a, b) => Number(isConnected(b.card.slug)) - Number(isConnected(a.card.slug)) || a.index - b.index)
    .map(({ card }) => card), [listing, matching, isConnected, activeApp]);
  const isVnAppConnected = (app: VietnamBrowserApp) => (app.slug === "vn-vietqr" && Boolean(vnPayments?.vietqr?.connected)) || (app.slug === "vn-sepay" && Boolean(vnPayments?.sepay?.connected)) || (app.slug === "vn-apizalo" && Boolean(apiZalo?.connected)) || isVietnamAppConnected(app, signedInDomains);
  const matchingVietnamApps = vnBrowserReady ? VIETNAM_BROWSER_APPS.filter((app) => (listing === "connected" ? isVnAppConnected(app) : true) && (category === null || (app.categories ?? []).includes(category)) && (!search || `${app.label} ${app.slug} ${app.blurb} ${app.domain}`.toLowerCase().includes(search.toLowerCase().trim()))) : [];
  const connectedVnApps = vnBrowserReady ? VIETNAM_BROWSER_APPS.filter((app) => isVnAppConnected(app)) : [];
  const connectedVnCount = connectedVnApps.length;
  const connectedHosted = HOSTED_MCP_APPS.filter((app) => hostedConnected?.[app.id]);
  const ownServers = mcpServers.filter((server) => ownMcpServer(server));
  const ownServerShown = (server: McpServerListing) => matchesCatalogSearch(`${server.name} ${isRemoteMcpListing(server) ? server.url : [server.command, ...server.args].join(" ")}`, search);
  const connectedCount = Object.values(status).filter(hasActiveConnection).length + connectedHosted.length + ownServers.filter(mcpServerConnected).length + Number(emailConnected === true) + Number(githubSignedIn === true) + Number(xConnected === true) + Number(postizConnected === true) + Number(googleConnected === true) + Number(icloudConnected === true) + Number(telegram.status?.state === "connected") + Number(twoCaptchaConnected === true) + connectedVnCount;
  const connectedEmptyCopy = connectedInventoryCopy(inventoryPhase);
  const close = () => dispatch({ type: "togglePlugins", open: false });
  const appName = (slug: string) => cards?.find((card) => card.slug === slug)?.label ?? composioAppName(slug);
  const messaging = category === "omb-messaging" && filter === "all" && !searching;
  const showTelegram = telegram.status && (listing === "all" || (listing === "connected" && telegram.status.state === "connected"))
    && (!category || searching || messaging) && matchesCatalogSearch("Telegram MausBot messaging " + t("telegram.section") + " " + t("telegram.description"), search);
  const setupNotice = messaging || (showTelegram && (searching || listing === "connected")) ? null : connectorSetupNotice({ configured, stale, setup, remoteClient });
  const chooseFilter = (next: AppsFilter) => {
    setCategory(null);
    if (next === "mcp") {
      dispatch({ type: "togglePlugins", open: true, surface: "mcp" });
      return;
    }
    setTab(next === "connected" ? "connected" : "marketplace");
    if (surface !== "apps") dispatch({ type: "togglePlugins", open: true, surface: "apps" });
  };

  /** Each hosted card with a category, under the catalog's own name for it. */
  const hostedCategories = useMemo(() => new Map<HostedMcpAppId, string>(HOSTED_MCP_APPS.flatMap((app) => "category" in app ? [[app.id, catalogCategory(cards ?? [], app.category)] as const] : [])), [cards]);
  /** The categories an app of OpenMausBot's own lives in, each counted once. */
  const ownCategories = useMemo(() => [...new Set([...POSTIZ_CATALOG_CARD.categories, ...hostedCategories.values()])], [hostedCategories]);
  const ranked = useMemo(() => rankCategories([...(cards ?? []), ...ownCategories.map((name) => ({ slug: `own:${name}`, categories: [name] }))], undefined, ownCategories), [cards, ownCategories]);
  const moreCategories = ranked.more;
  const categoryInMore = category !== null && moreCategories.includes(category);
  const inCategoryView = filter === "all" && category !== null && !searching;
  const twoCaptchaHere = !inCategoryView && (listing === "all" || (listing === "connected" && twoCaptchaConnected === true)) && matchesCatalogSearch("2Captcha 2captcha.com captcha " + t("twoCaptcha.description"), search);
  const postizHere = showPostiz && (!inCategoryView || inCategory(POSTIZ_CATALOG_CARD, category));
  const hostedHere = (id: HostedMcpAppId) => shownHosted.has(id) && (!inCategoryView || hostedCategories.get(id) === category);
  const githubHere = showGithub && (!inCategoryView || inCategory({ slug: "github", categories: GITHUB_CARD_CATEGORIES }, category));
  const nativeCardsShown = showTelegram || (!inCategoryView && (shownHosted.size > 0 || showEmail || showICloud || showX || showGoogle)) || HOSTED_MCP_APPS.some((app) => hostedHere(app.id)) || twoCaptchaHere || postizHere || githubHere || (filter === "connected" && ownServers.some((server) => server.enabled && ownServerShown(server)));
  const categoryCards = useMemo(() => inCategoryView ? visible.filter((card) => inCategory(card, category)) : visible, [inCategoryView, visible, category]);
  const sectioned = filter === "all" && !searching && category === null;
  const sections = useMemo(() => sectioned ? catalogSections(visible, activeApp, ranked.inline) : [], [sectioned, visible, activeApp, ranked]);
  const allSection = sections.find((section) => section.kind === "all");
  /** In the sectioned view the GitHub sign-in row sits just before the GitHub app's tile, in that tile's section. */
  const githubBeside = (section: (typeof sections)[number]) => showGithub && section.kind !== "all" && (section.kind === "category" || githubSignedIn === true)
    && section.cards.slice(0, CATEGORY_SECTION_SIZE).some((card) => card.slug === "github");
  const githubSectioned = sections.some(githubBeside);
  const allCards = sectioned ? allSection?.cards ?? [] : categoryCards;
  const allCapped = sectioned && !showAllApps && allCards.length > APPS_PREVIEW_COUNT;
  const allShown = allCapped ? allCards.slice(0, APPS_PREVIEW_COUNT) : allCards;
  const connectedCards: ToolkitCard[] = [...connectedVnApps, ...(cards ?? []).filter((card) => hasActiveConnection(status[card.slug]))];
  const botLists = useMemo(() => {
    const cached = (find: (slug: string) => Bot[]) => {
      const found = new Map<string, Bot[]>();
      return (slug: string) => found.get(slug) ?? found.set(slug, find(slug)).get(slug)!;
    };
    return { usedBy: cached((slug) => botsUsingService(bots, instances, slug)), limited: cached((slug) => botsWithLimitedServiceTools(bots, instances, slug)) };
  }, [bots, instances]);
  const tileActions = useTileActions({
    connect: (slug, alias, replacing) => void connect(slug, alias, replacing),
    openUrl: (url) => { setError(null); void openConnectUrl(url).catch((e) => setError(e.message)); },
    toggleAlias: (slug) => { setAliasSlug((current) => current === slug ? null : slug); setAliasDraft(""); setWhom("me"); },
    chooseWhom: setWhom,
    setAliasDraft,
    aliasRequired: () => setError({ key: "connectors.aliasRequired" }),
    changeBots: appGrants.change,
    disconnect: setDisconnecting,
    openBotApps: (botId) => { close(); openBotSettings(dispatch, "access", { botId, page: "apps" }); },
  });
  const tileWindow = useAppTileWindow(allShown, filter !== "mcp" && allShown.length > APPS_PREVIEW_COUNT, aliasSlug);
  const pickCategory = (next: string | null) => {
    setCategory(next);
    setTab("marketplace");
    if (surface !== "apps") dispatch({ type: "togglePlugins", open: true, surface: "apps" });
  };
  const listTitle = searching
    ? t("connectors.section.results")
    : filter === "connected"
      ? t("connectors.section.yours")
      : category ? appCategoryLabel(category) : (sections.length > 1 ? t("apps.section.all") : t("connectors.section.available"));
  const pill = "inline-flex h-7 shrink-0 items-center justify-center gap-2 rounded-full px-3 text-[13px] font-medium leading-5 transition-colors";
  const pillTone = (selected: boolean) => selected
    ? "bg-ink text-app"
    : "bg-control/70 text-ink-secondary hover:bg-raised-hover hover:text-ink";

  return (
    <div
      className={paged ? "absolute inset-0 z-40 flex flex-col bg-app" : "glass-popup-frame"}
      style={paged ? undefined : glassPopupFrameStyle()}
      onMouseDown={(event) => event.target === event.currentTarget && close()}
    >
      {/* A sibling, not the parent: a backdrop-filter on an ancestor would stop the pop-up's own glass from seeing the app behind it. */}
      {!paged && <div aria-hidden="true" className="glass-scrim pointer-events-none absolute inset-0" />}
      <div
        ref={dialogRef}
        data-tour="apps-panel"
        role="dialog" data-look="dialog"
        aria-modal="true"
        aria-labelledby="plugins-title"
        tabIndex={-1}
        onKeyDown={(event) => { if (imeComposing(event.nativeEvent) && event.key === "Escape") event.stopPropagation(); }}
        className={cn("relative flex flex-col overflow-hidden", paged ? "min-h-0 flex-1" : "glass-surface glass-popup animate-pop-in max-w-[780px] rounded-2xl")}
      >
        {paged && <ToolPageHeader backLabel={t("connectors.closeAria")} onBack={close}><span aria-hidden="true" className="text-[17px] font-semibold leading-6 text-ink">{t("apps.title")}</span></ToolPageHeader>}
        <header className={cn("flex flex-col gap-4 px-5 pb-4 pt-5 sm:px-7 sm:pt-6", paged && PAGE_COLUMN)}>
          <div>
          <div className="flex items-center justify-between gap-3">
            <h2 id="plugins-title" className={paged ? "sr-only" : "shrink-0 whitespace-nowrap text-[20px] font-semibold leading-7 tracking-[-0.01em] text-ink"}>{t("apps.title")}</h2>
            {paged && <p className="min-w-0 text-[13px] leading-5 text-ink-secondary">{t("apps.subtitle")}</p>}
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                data-apps-filter="connected"
                aria-pressed={filter === "connected"}
                onClick={() => chooseFilter(filter === "connected" ? "all" : "connected")}
                className={cn(
                  "inline-flex h-8 items-center gap-2 rounded-full ps-1.5 pe-2 text-[13px] font-medium leading-5 transition-colors",
                  filter === "connected" ? "bg-raised text-ink" : "text-ink-secondary hover:bg-raised/60 hover:text-ink",
                )}
              >
                {connectedCards.length > 0 && (
                  <span aria-hidden="true" className="flex -space-x-1.5 max-[419px]:hidden rtl:space-x-reverse">
                    {connectedCards.slice(0, 4).map((card) => (
                      <span key={card.slug} className="flex size-5 items-center justify-center overflow-hidden rounded-md bg-menu ring-2 ring-menu">
                        <ServiceIcon card={card} className="size-5 rounded-md" />
                      </span>
                    ))}
                  </span>
                )}
                <span className="whitespace-nowrap">
                  {connectedCount > 0 ? t("apps.connectedCount", { count: connectedCount }) : t("apps.filter.connected")}
                </span>
                <ChevronRight size={14} aria-hidden="true" className="shrink-0 rtl:-scale-x-100" />
              </button>
              <button
                onClick={() => { setCardsRefresh((value) => value + 1); void loadConnectionInventory(true); }}
                disabled={refreshing}
                className="flex size-8 items-center justify-center rounded-full text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-50"
                title={t("connectors.refreshTitle")}
                aria-label={t("connectors.refreshTitle")}
              >
                <RefreshCw size={16} className={cn(refreshing && "animate-spin")} />
              </button>
              {!paged && <button data-tour="apps-close"
                onClick={close}
                aria-label={t("connectors.closeAria")}
                className="flex size-8 items-center justify-center rounded-full text-ink-secondary hover:bg-raised hover:text-ink"
              >
                <X size={18} />
              </button>}
            </div>
          </div>
          {!paged && <p className="mt-0.5 text-[13px] leading-5 text-ink-secondary">{t("apps.subtitle")}</p>}
          </div>
          <div className="flex items-center gap-2">
            <label className="flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-control/70 px-3.5 focus-within:ring-1 focus-within:ring-accent">
              <Search size={15} className="shrink-0 text-ink-secondary" />
              <input
                value={typed}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("connectors.searchPlaceholder")}
                aria-label={t("connectors.searchPlaceholder")}
                className="min-w-0 flex-1 bg-transparent text-[14px] text-ink placeholder:text-ink-secondary focus:outline-none"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("apps.categoriesAria")}>
            <button
              type="button"
              data-apps-filter="all"
              aria-pressed={filter === "all" && category === null}
              onClick={() => { chooseFilter("all"); setCategory(null); }}
              className={cn(pill, pillTone(filter === "all" && category === null))}
            >
              {t("apps.filter.all")}
            </button>
            {telegram.status && (
              <button type="button" data-apps-category="messaging" aria-pressed={messaging}
                onClick={() => { setSearch(""); pickCategory(messaging ? null : "omb-messaging"); }}
                className={cn(pill, pillTone(messaging))}>
                {t("telegram.section")}
              </button>
            )}
            {ranked.inline.map((name) => (
              <button
                key={name}
                type="button"
                data-apps-category={name}
                aria-pressed={filter === "all" && category === name}
                onClick={() => pickCategory(category === name ? null : name)}
                className={cn(pill, pillTone(filter === "all" && category === name))}
              >
                {appCategoryLabel(name)}
              </button>
            ))}
            {moreCategories.length > 0 && (
              <SidebarPopoverMenu
                ariaLabel={t("apps.moreCategories")}
                items={moreCategories.map((name) => ({ key: name, label: appCategoryLabel(name), active: category === name, onSelect: () => pickCategory(name) }))}
                renderTrigger={({ open }) => (
                  <span className={cn(pill, pillTone(filter === "all" && categoryInMore), open && !categoryInMore && "bg-raised-hover text-ink")}>
                    {categoryInMore ? appCategoryLabel(category) : t("apps.more")}
                    <ChevronDown size={14} aria-hidden="true" />
                  </span>
                )}
              />
            )}
            <button
              type="button"
              data-apps-filter="mcp"
              aria-pressed={filter === "mcp"}
              onClick={() => chooseFilter(filter === "mcp" ? "all" : "mcp")}
              className={cn(pill, pillTone(filter === "mcp"))}
            >
              <Server size={14} aria-hidden="true" />
              {t("apps.filter.mcp")}
            </button>
          </div>
        </header>

        <div ref={tileWindow.scrollRef} className={cn("min-h-0 flex-1 overflow-y-auto px-5 pb-7 sm:px-7", paged && PAGE_COLUMN)}>
          {stale ? (
            <div className="mb-3 flex items-start gap-2 rounded-xl bg-warning/10 px-3 py-2 text-[13px] text-warning">
              <TriangleAlert size={14} className="mt-px shrink-0" />
              <span>
                {t("connectors.stale")}
                <SavedKeysReset />
              </span>
            </div>
          ) : (
            <SavedKeysReset notice />
          )}
          <ComposioDashboardBanner active={!messaging && configured && mode === "self-hosted" && !remoteClient && filter !== "mcp"} onSwitched={() => loadConnectionInventory(true)} nameOf={appName} />
          {setupNotice?.tone === "info" && filter !== "mcp" && connectedHosted.length === 0 ? (
            <section data-apps-setup="" aria-labelledby="apps-setup-title" className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-control/50 px-4 py-3.5">
              <div className="min-w-0 flex-1 basis-64">
                <h3 id="apps-setup-title" className="text-[14px] font-semibold text-ink">{t(showTelegram ? "telegram.more" : "connectors.setupTitle")}</h3>
                <p className="mt-0.5 text-[13px] text-ink-secondary">{t(setupNotice.key)}</p>
              </div>
              {!remoteClient && <button type="button" className="ui-button ui-button-primary shrink-0 rounded-full" onClick={() => { close(); dispatch(openKeySettings("composio")); }}>{t("connectors.openSettings")}</button>}
            </section>
          ) : setupNotice && filter !== "mcp" && (
            <div
              className={cn(
                "mb-3 rounded-xl px-4 py-3 text-[13px]",
                setupNotice.tone === "warning" ? "bg-warning/10 text-warning" : "bg-control/50 text-ink-secondary",
              )}
            >
              {connectedHosted.length > 0
                ? t("hostedMcp.otherAppsSetup", { services: new Intl.ListFormat(activeLocale(), { style: "long", type: "conjunction" }).format(connectedHosted.map((app) => app.label)) })
                : t(setupNotice.key)}{" "}
              <button
                className={cn(
                  "font-medium underline underline-offset-2",
                  setupNotice.tone === "info" && "text-ink",
                  remoteClient && "hidden",
                )}
                onClick={() => { close(); dispatch(openKeySettings("composio")); }}
              >
                {t("connectors.openSettings")}
              </button>
            </div>
          )}
          {configured && !remoteClient && source === "curated" && mode === "self-hosted" && filter !== "mcp" && (
            <div data-apps-featured className="mb-3 text-[12px] text-ink-secondary">{t("connectors.featuredUnread")}</div>
          )}
          {error && <div role="alert" className="mb-3 rounded-xl bg-danger/10 px-3 py-2 text-[12px] text-danger">{typeof error === "string" ? error : t(error.key)}</div>}

          {filter !== "mcp" && (
            <div data-apps-grid className="@container flex flex-col gap-7 pt-1">
              {matchingVietnamApps.length > 0 && (
                <AppsSection
                  key="vietnam-browser-apps"
                  id="apps-section-vietnam"
                  title="Ứng dụng Trọng tâm tại Việt Nam (Mở trực tiếp trên Chrome)"
                >
                  {matchingVietnamApps.map((app) => renderVietnamBrowserTile(app))}
                </AppsSection>
              )}
              {showTelegram && telegram.status && (
                <AppsSection id="apps-section-messaging" title={t("telegram.section")}>
                  <TelegramConnection status={telegram.status} update={telegram.update} openUrl={openConnectUrl} />
                </AppsSection>
              )}
              {!sections.some((section) => section.kind === "connected") && renderSuggested()}
              {sections.filter((section) => section.kind !== "all").map((section) => section.kind === "connected" ? (
                <Fragment key="connected">
                  <AppsSection
                    id="apps-section-connected"
                    title={t("apps.section.connected")}
                    viewAll={section.cards.length > CATEGORY_SECTION_SIZE ? { label: t("apps.viewAll"), onClick: () => chooseFilter("connected") } : undefined}
                  >
                    {section.cards.slice(0, CATEGORY_SECTION_SIZE).map((card) => githubBeside(section) && card.slug === "github" ? githubPair(card) : renderTile(card))}
                  </AppsSection>
                  {renderSuggested()}
                </Fragment>
              ) : (
                <AppsSection
                  key={section.category}
                  id={`apps-section-${section.category}`}
                  title={appCategoryLabel(section.category)}
                  viewAll={section.more ? { label: t("apps.viewAll"), onClick: () => pickCategory(section.category) } : undefined}
                >
                  {section.cards.map((card) => githubBeside(section) && card.slug === "github" ? githubPair(card) : renderTile(card))}
                </AppsSection>
              ))}
              <AppsSection
                hidden={messaging}
                id="apps-grid-title"
                gridRef={tileWindow.gridRef}
                title={listTitle}
                note={filter === "all" && !search && category === null && pagination
                  && (pagination.stalled || (pagination.totalItems !== undefined && pagination.items < pagination.totalItems))
                  ? `${pagination.totalItems !== undefined && pagination.items < pagination.totalItems
                    ? t("connectors.marketplace.partialCount", {
                      shown: pagination.items.toLocaleString(intlLocale()),
                      total: pagination.totalItems.toLocaleString(intlLocale()),
                    })
                    : t("connectors.marketplace.partialStalled")}${pagination.reason
                    ? ` — ${t("connectors.marketplace.partialReason", { reason: pagination.reason })}`
                    : ""}`
                  : undefined}
                viewAll={allCapped ? { label: t("apps.viewAll"), onClick: () => setShowAllApps(true) } : undefined}
                after={(
                  <>
                    {cards === null && (
                      <div className="flex items-center justify-center gap-2 py-24 text-[13px] text-ink-secondary">
                        <Loader2 size={14} className="animate-spin" /> {t("connectors.loadingCatalog")}
                      </div>
                    )}
                    {allCapped && (
                      <div className="mt-4 flex justify-center">
                        <button
                          type="button"
                          onClick={() => setShowAllApps(true)}
                          className={cn(pill, "bg-control/70 px-4 text-ink hover:bg-raised-hover")}
                        >
                          {t("apps.showAll", { count: allCards.length.toLocaleString(intlLocale()) })}
                        </button>
                      </div>
                    )}
                    {cards !== null && allShown.length === 0 && !nativeCardsShown && matchingVietnamApps.length === 0 && sections.length <= 1 && (
                      <div className="flex min-h-40 flex-col items-center justify-center text-center">
                        <div className="text-[14px] font-medium text-ink">
                          {listing === "connected" ? connectedEmptyCopy.title : t("connectors.noAppsFound")}
                        </div>
                        <div className="mt-1 text-[13px] text-ink-secondary">
                          {listing === "connected" ? connectedEmptyCopy.description : t("connectors.tryDifferentSearch")}
                        </div>
                        {filter === "connected" && inventoryPhase === "error" && (
                          <button
                            type="button"
                            disabled={refreshing}
                            onClick={() => void loadConnectionInventory(true)}
                            className={cn(pill, "mt-4 bg-raised text-ink hover:bg-raised-hover disabled:opacity-50")}
                          >
                            <RefreshCw size={14} className={cn(refreshing && "animate-spin")} />
                            {t("connectors.action.retry")}
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              >
                <McpServersPanel hostedCards={{ shown: hostedHere, suggested: suggestedSlots, onConnections: setHostedConnected, onServers: setMcpServers, ...(filter === "connected" ? { ownServers: { shown: ownServerShown, manage: () => chooseFilter("mcp") } } : {}) }} refreshKey={cardsRefresh} />
                <div data-native-card="github" className={githubHere && !githubSectioned ? "contents" : "hidden"}><GithubAppCard refreshKey={cardsRefresh} /></div>
                <div data-native-card="x" className={showX && !inCategoryView ? "contents" : "hidden"}><XCard refreshKey={cardsRefresh} onConnection={setXConnected} /></div>
                <div data-native-card="google" className={showGoogle && !inCategoryView ? "contents" : "hidden"}><GoogleCard refreshKey={cardsRefresh} onConnection={setGoogleConnected} onOpenEmail={() => { chooseFilter("all"); setSearch("email"); }} /></div>
                <div data-native-card="email" className={showEmail && !inCategoryView ? "contents" : "hidden"}><EmailCard refreshKey={cardsRefresh} onConnection={setEmailConnected} /></div>
                <div data-native-card="icloudcalendar" className={showICloud && !inCategoryView ? "contents" : "hidden"}><ICloudCalendarCard refreshKey={cardsRefresh} onConnection={setICloudConnected} /></div>
                <div data-native-card="two-captcha" className={twoCaptchaHere ? "contents" : "hidden"}><TwoCaptchaCard bots={bots} instances={instances} refreshKey={cardsRefresh} onConnection={setTwoCaptchaConnected} /></div>
                <div data-native-card="postiz" className={postizHere ? "contents" : "hidden"}><PostizCard refreshKey={cardsRefresh} onConnection={setPostizConnected} /></div>
                {tileWindow.render(renderTile)}
              </AppsSection>
              {signedOut.length > 0 && (
                <details data-apps-signed-out className="px-0">
                  <summary className="mb-1.5 min-h-7 cursor-pointer px-2 text-[14px] font-semibold leading-7 text-ink">{t("apps.section.signedOut", { count: signedOut.length })}</summary>
                  <div className="grid grid-cols-1 items-start gap-x-6 gap-y-1 @xl:grid-cols-2">{signedOut.map((card) => renderTile(card))}</div>
                </details>
              )}
            </div>
          )}

          {filter !== "connected" && category === null && (
            <div className={cn(filter === "all" && "mt-8 border-t border-hairline/30 pt-6", filter === "mcp" && "pt-1")}>
              <McpServersPanel embedded hideHosted={filter === "all"} />
            </div>
          )}
        </div>
        <ConfirmDialog open={disconnecting !== null} layer="z-[60]" tone="danger" title={t("connectors.disconnect")} confirmLabel={t("connectors.disconnect")}
          body={disconnecting ? `${disconnectAccountConfirmation(disconnecting.label, disconnecting.account)}${forYou ? ` ${t("connectors.disconnectForYou")}` : ""}` : ""} onCancel={() => setDisconnecting(null)}
          onConfirm={() => { if (disconnecting) disconnectAccount(disconnecting.slug, disconnecting.account.id); setDisconnecting(null); }} />
        {appGrants.changing && (
          <AppGrantPrompt
            key={appGrants.changing}
            app={cards?.find((card) => card.slug === appGrants.changing)?.label ?? appGrants.changing}
            slug={appGrants.changing}
            bots={appGrants.bots}
            onDone={appGrants.done}
            onDismiss={appGrants.dismiss}
          />
        )}
      </div>
    </div>
  );

  function renderVietnamBrowserTile(app: VietnamBrowserApp) {
    const signedIn = isVnAppConnected(app);
    const chromeSignedIn = isVietnamAppConnected(app, signedInDomains);
    const isPaymentApiApp = app.slug === "vn-vietqr" || app.slug === "vn-sepay";
    const isApiZaloApp = app.slug === "vn-apizalo";
    const apiConnected = app.slug === "vn-vietqr"
      ? Boolean(vnPayments?.vietqr?.connected)
      : app.slug === "vn-sepay"
        ? Boolean(vnPayments?.sepay?.connected)
        : isApiZaloApp
          ? Boolean(apiZalo?.connected)
          : false;
    const apiLabel = app.slug === "vn-vietqr"
      ? (vnPayments?.vietqr?.accountLabel ?? "VietQR NAPAS 247")
      : (vnPayments?.sepay?.accountLabel ?? "SePay API");
    const openInBotBrowser = () => {
      setSignedInDomains(noteVietnamBrowserSite(app.slug));
      const activeBot = (bots ?? []).find((b) => b.id === selectedId && !b.hidden)
        ?? (bots ?? []).find((b) => !b.hidden);
      close();
      if (activeBot) {
        writeComputerPanelView(activeBot.id, "browser");
        requestPanelPage(activeBot.id, app.url);
        dispatch({ type: "toggleComputer", open: true });
      } else {
        openExternalLink(app.url);
      }
    };
    return (
      <div
        key={app.slug}
        data-app-tile={app.slug}
        className="flex min-w-0 flex-col rounded-xl px-2 py-2 transition-colors hover:bg-raised/40"
      >
        <div className="flex items-center gap-3">
          <ServiceIcon card={app} className="size-10 shrink-0 rounded-[10px]" />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-[14px] font-semibold leading-5 text-ink">{app.label}</span>
              {signedIn && (
                <Check size={13} strokeWidth={2.5} className="shrink-0 text-success" aria-label={t("apps.connected")} />
              )}
            </div>
            <div className="truncate text-[13px] leading-[18px] text-ink-secondary" title={app.blurb}>
              {app.blurb}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {(app.slug === "vn-vietqr" || (app.slug === "vn-sepay" && !apiConnected) || isApiZaloApp) && (
              <button
                type="button"
                onClick={() => {
                  setVnFormError(null);
                  setApiZaloNotice(null);
                  const opening = vnFormSlug !== app.slug;
                  setVnFormSlug(opening ? app.slug : null);
                  if (opening && isApiZaloApp && !apiConnected) {
                    openExternalLink(apiZalo?.baseUrl || "https://apizalo.com");
                  }
                }}
                className="inline-flex h-7 shrink-0 items-center justify-center rounded-full bg-accent px-3 text-[13px] font-medium leading-5 text-accent-ink transition-opacity hover:opacity-90"
              >
                {vnFormSlug === app.slug
                  ? "Đóng"
                  : app.slug === "vn-vietqr" && apiConnected
                    ? "+ Thêm TK"
                    : isApiZaloApp && apiConnected
                      ? "Cấu hình"
                      : "Kết nối API"}
              </button>
            )}
            <button
              type="button"
              onClick={isApiZaloApp ? () => openExternalLink(apiZalo?.baseUrl || "https://apizalo.com") : openInBotBrowser}
              className="inline-flex h-7 min-w-[64px] shrink-0 items-center justify-center gap-2 rounded-full bg-control/80 px-3 text-[13px] font-medium leading-5 text-ink transition-colors hover:bg-raised-hover"
            >
              {isApiZaloApp ? "Mở apizalo.com" : isPaymentApiApp ? "Mở Chrome" : signedIn ? "Mở" : t("connectors.action.connect")}
            </button>
          </div>
        </div>
        {app.slug === "vn-vietqr" && apiConnected && (
          <div className="mt-1.5 space-y-0.5 ps-[52px]">
            {(Array.isArray(vnPayments?.vietqr?.accounts) && vnPayments.vietqr.accounts.length > 0
              ? vnPayments.vietqr.accounts
              : [{ id: "", accountLabel: apiLabel }]
            ).map((acc) => (
              <div key={acc.id || acc.accountLabel} className="flex min-w-0 items-center gap-2 text-[12px] leading-5">
                <Check size={12} className="shrink-0 text-success" />
                <span className="min-w-0 truncate text-ink" title={acc.accountLabel}>
                  {acc.accountLabel}
                  <span className="text-ink-secondary"> · active</span>
                </span>
                <button
                  type="button"
                  disabled={vnBusySlug === app.slug}
                  onClick={() => {
                    const endpoint = acc.id
                      ? `/api/vietnam-payments/vietqr/${encodeURIComponent(acc.id)}`
                      : "/api/vietnam-payments/vietqr";
                    setVnBusySlug(app.slug);
                    void api(endpoint, { method: "DELETE" })
                      .then((res) => setVnPayments(res))
                      .finally(() => setVnBusySlug(null));
                  }}
                  className="ms-auto shrink-0 rounded-full px-2 text-[12px] font-medium leading-5 text-ink-secondary transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-40"
                >
                  {t("connectors.disconnect")}
                </button>
              </div>
            ))}
          </div>
        )}
        {app.slug === "vn-sepay" && apiConnected && (
          <div className="ps-[52px]">
            <div className="mt-1.5 flex min-w-0 items-center gap-2 text-[12px] leading-5">
              <Check size={12} className="shrink-0 text-success" />
              <span className="min-w-0 truncate text-ink">
                {apiLabel}
                <span className="text-ink-secondary"> · active</span>
              </span>
              <button
                type="button"
                disabled={vnBusySlug === app.slug}
                onClick={() => {
                  setVnBusySlug(app.slug);
                  void api("/api/vietnam-payments/sepay", { method: "DELETE" })
                    .then((res) => setVnPayments(res))
                    .finally(() => setVnBusySlug(null));
                }}
                className="ms-auto shrink-0 rounded-full px-2 text-[12px] font-medium leading-5 text-ink-secondary transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-40"
              >
                {t("connectors.disconnect")}
              </button>
            </div>
          </div>
        )}
        {isApiZaloApp && apiConnected && (
          <div className="mt-1.5 space-y-1 ps-[52px] text-[12px] leading-5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Check size={12} className="shrink-0 text-success" />
              <span className="min-w-0 truncate text-ink">
                {apiZalo?.apiKeyMasked || "ApiZalo"}
                <span className="text-ink-secondary">
                  {" "}· {apiZalo?.accounts?.filter((acc) => acc.isOnline).length ?? 0}/{apiZalo?.accounts?.length ?? 0} nick online
                  {apiZalo?.pollingEnabled !== false ? " · Polling 60s" : " · Polling tắt"}
                </span>
              </span>
              <button
                type="button"
                disabled={vnBusySlug === app.slug}
                onClick={() => {
                  setVnBusySlug(app.slug);
                  setApiZaloNotice(null);
                  void api("/api/apizalo/poll", { method: "POST" })
                    .then((res) => {
                      if (res?.status) setApiZalo(res.status);
                      setApiZaloNotice(`Đã kiểm tra tin mới: +${Array.isArray(res?.added) ? res.added.length : 0} tin.`);
                    })
                    .catch((err) => setVnFormError(err?.message || "Không thể kiểm tra tin mới."))
                    .finally(() => setVnBusySlug(null));
                }}
                className="ms-auto shrink-0 rounded-full px-2 text-[12px] font-medium leading-5 text-accent transition-colors hover:bg-accent/10 disabled:opacity-40"
              >
                Kiểm tra tin
              </button>
              <button
                type="button"
                disabled={vnBusySlug === app.slug}
                onClick={() => {
                  setVnBusySlug(app.slug);
                  void api("/api/apizalo", { method: "DELETE" })
                    .then((res) => {
                      setApiZalo(res);
                      setApiZaloKey("");
                      setApiZaloWebhookUrl("");
                      setApiZaloNotice(null);
                    })
                    .finally(() => setVnBusySlug(null));
                }}
                className="shrink-0 rounded-full px-2 text-[12px] font-medium leading-5 text-ink-secondary transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-40"
              >
                {t("connectors.disconnect")}
              </button>
            </div>
            {apiZalo?.lastError && <div className="text-danger">{apiZalo.lastError}</div>}
            {apiZaloNotice && <div className="text-success">{apiZaloNotice}</div>}
          </div>
        )}
        {vnFormSlug === app.slug && (app.slug === "vn-vietqr" || isApiZaloApp || !apiConnected) && (
          <form
            className="mt-2 flex flex-col gap-2 ps-[52px]"
            onSubmit={(event) => {
              event.preventDefault();
              setVnFormError(null);
              setApiZaloNotice(null);
              setVnBusySlug(app.slug);
              const req = app.slug === "vn-vietqr"
                ? api("/api/vietnam-payments/vietqr", {
                    method: "POST",
                    body: JSON.stringify({
                      bankId: vietQrBankId,
                      accountNo: vietQrAccountNo,
                      accountName: vietQrAccountName,
                    }),
                  })
                : isApiZaloApp
                  ? (apiZaloKey.trim() || !apiConnected
                    ? api("/api/apizalo/connect", {
                        method: "POST",
                        body: JSON.stringify({
                          baseUrl: apiZalo?.baseUrl || "https://apizalo.com",
                          apiKey: apiZaloKey,
                          webhookUrl: apiZaloWebhookUrl,
                          pollingEnabled: apiZaloPollEnabled,
                        }),
                      })
                    : apiZaloWebhookUrl.trim() !== (apiZalo?.webhookUrl ?? "").trim()
                      ? api("/api/apizalo/webhook", {
                          method: "POST",
                          body: JSON.stringify({
                            webhookUrl: apiZaloWebhookUrl,
                            syncRemote: true,
                          }),
                        }).then(() => api("/api/apizalo/polling", {
                          method: "PATCH",
                          body: JSON.stringify({ enabled: apiZaloPollEnabled }),
                        }))
                      : api("/api/apizalo/polling", {
                          method: "PATCH",
                          body: JSON.stringify({ enabled: apiZaloPollEnabled }),
                        }))
                  : api("/api/vietnam-payments/sepay", {
                      method: "POST",
                      body: JSON.stringify({ apiToken: sePayToken }),
                    });
              void req
                .then((res) => {
                  if (isApiZaloApp) {
                    setApiZalo(res);
                    setApiZaloWebhookUrl(res.webhookUrl ?? "");
                    setApiZaloKey("");
                    setApiZaloNotice("Đã lưu cấu hình ApiZalo.");
                  } else {
                    setVnPayments(res);
                    setVietQrAccountNo("");
                    setSePayToken("");
                  }
                  setVnFormSlug(null);
                })
                .catch((err) => setVnFormError(err?.message || "Không thể kết nối."))
                .finally(() => setVnBusySlug(null));
            }}
          >
            {app.slug === "vn-vietqr" ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <select value={vietQrBankId} onChange={(e) => setVietQrBankId(e.target.value)} aria-label="Ngân hàng nhận QR" className="h-8 w-full rounded-lg bg-inset px-2.5 text-[12px] text-ink focus:outline-none focus:ring-1 focus:ring-accent sm:w-auto">
                  <option value="MB">MB - MBBank (Quân Đội)</option>
                  <option value="VCB">VCB - Vietcombank</option>
                  <option value="TCB">TCB - Techcombank</option>
                  <option value="ACB">ACB - Á Châu</option>
                  <option value="BIDV">BIDV - Đầu tư & PT</option>
                  <option value="ICB">ICB - VietinBank</option>
                  <option value="VBA">VBA - Agribank</option>
                  <option value="VPB">VPB - VPBank</option>
                  <option value="TPB">TPB - TPBank</option>
                  <option value="STB">STB - Sacombank</option>
                  <option value="VIB">VIB - Quốc Tế</option>
                  <option value="HDB">HDB - HDBank</option>
                  <option value="SHB">SHB - Sài Gòn Hà Nội</option>
                  <option value="MSB">MSB - Hàng Hải</option>
                  <option value="OCB">OCB - Phương Đông</option>
                  <option value="LPB">LPB - LPBank</option>
                  <option value="EIB">EIB - Eximbank</option>
                  <option value="SEAB">SEAB - SeABank</option>
                  <option value="NAB">NAB - Nam Á Bank</option>
                  <option value="ABB">ABB - ABBank</option>
                  <option value="BAB">BAB - Bắc Á Bank</option>
                  <option value="BVB">BVB - VietCapital (BVBank)</option>
                  <option value="PBVN">PBVN - Public Bank</option>
                  <option value="WVN">WVN - Woori Bank</option>
                  <option value="SHBVN">SHBVN - Shinhan Bank</option>
                  <option value="TIMO">TIMO - Ngân hàng số Timo</option>
                  <option value="CAKE">CAKE - Cake by VPBank</option>
                </select>
                <input
                  value={vietQrAccountNo}
                  onChange={(e) => setVietQrAccountNo(e.target.value)}
                  placeholder="Số tài khoản nhận QR"
                  className="h-8 min-w-[140px] flex-1 rounded-lg bg-inset px-2.5 text-[12px] text-ink placeholder:text-ink-secondary focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <input
                  value={vietQrAccountName}
                  onChange={(e) => setVietQrAccountName(e.target.value)}
                  placeholder="Tên chủ TK (IN HOA)"
                  className="h-8 min-w-[140px] flex-1 rounded-lg bg-inset px-2.5 text-[12px] text-ink placeholder:text-ink-secondary focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <button
                  type="submit"
                  disabled={vnBusySlug === app.slug || !vietQrBankId.trim() || !vietQrAccountNo.trim() || !vietQrAccountName.trim()}
                  className="inline-flex h-8 shrink-0 items-center rounded-lg bg-accent px-3 text-[12px] font-medium text-accent-ink disabled:opacity-40"
                >
                  {vnBusySlug === app.slug ? "Đang kiểm tra…" : "Xác thực & Lưu"}
                </button>
              </div>
            ) : isApiZaloApp ? (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="password"
                    value={apiZaloKey}
                    onChange={(e) => setApiZaloKey(e.target.value)}
                    placeholder={apiConnected ? "Để trống để giữ API Key cũ, hoặc dán key mới (za_...)" : "Dán ApiZalo API Key (za_...) lấy từ apizalo.com"}
                    className="h-8 min-w-[220px] flex-1 rounded-lg bg-inset px-2.5 text-[12px] text-ink placeholder:text-ink-secondary focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                  <button
                    type="submit"
                    disabled={vnBusySlug === app.slug || (!apiConnected && !apiZaloKey.trim())}
                    className="inline-flex h-8 shrink-0 items-center rounded-lg bg-accent px-3 text-[12px] font-medium text-accent-ink disabled:opacity-40"
                  >
                    {vnBusySlug === app.slug ? "Đang xác thực…" : "Lưu & Kết nối"}
                  </button>
                </div>
                <input
                  type="url"
                  value={apiZaloWebhookUrl}
                  onChange={(e) => setApiZaloWebhookUrl(e.target.value)}
                  placeholder="Webhook URL (tùy chọn, dùng khi có domain HTTPS hoặc tunnel)"
                  className="h-8 w-full rounded-lg bg-inset px-2.5 text-[12px] text-ink placeholder:text-ink-secondary focus:outline-none focus:ring-1 focus:ring-accent"
                />
                {apiZalo?.webhookReceiverPath && (
                  <div className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
                    <span className="truncate font-mono">Đường dẫn nhận postback: {apiZalo.webhookReceiverPath}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const origin = typeof window !== "undefined" ? window.location.origin : "";
                        void navigator.clipboard?.writeText(`${origin}${apiZalo.webhookReceiverPath}`);
                        setApiZaloNotice("Đã copy URL nhận webhook.");
                      }}
                      className="shrink-0 rounded px-1.5 py-0.5 text-accent hover:bg-accent/10"
                    >
                      Copy
                    </button>
                  </div>
                )}
                <label className="flex items-center gap-2 text-[12px] text-ink-secondary">
                  <input
                    type="checkbox"
                    checked={apiZaloPollEnabled}
                    onChange={(e) => setApiZaloPollEnabled(e.target.checked)}
                    className="size-3.5 accent-accent"
                  />
                  Tự động polling kiểm tra tin nhắn mới mỗi phút (60 giây) khi chạy app local/.exe
                </label>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <input
                  type="password"
                  value={sePayToken}
                  onChange={(e) => setSePayToken(e.target.value)}
                  placeholder="Dán SePay API Token (my.sepay.vn → Cấu hình Công ty → API Access)"
                  className="h-8 min-w-0 flex-1 rounded-lg bg-inset px-2.5 text-[12px] text-ink placeholder:text-ink-secondary focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <button
                  type="submit"
                  disabled={vnBusySlug === app.slug || !sePayToken.trim()}
                  className="inline-flex h-8 shrink-0 items-center rounded-lg bg-accent px-3 text-[12px] font-medium text-accent-ink disabled:opacity-40"
                >
                  {vnBusySlug === app.slug ? "Đang kiểm tra…" : "Xác thực Token"}
                </button>
              </div>
            )}
            {vnFormError && (
              <div className="text-[12px] text-danger">{vnFormError}</div>
            )}
          </form>
        )}
        {chromeSignedIn && (
          <div className="ps-[52px]">
            <div className="mt-1.5 flex min-w-0 items-center gap-2 text-[12px] leading-5">
              <Check size={12} className="shrink-0 text-success" />
              <span className="min-w-0 truncate text-ink">
                Chrome
                <span className="text-ink-secondary"> · active</span>
              </span>
              <button
                type="button"
                onClick={() => setSignedInDomains(removeVietnamBrowserSite(app))}
                className="ms-auto shrink-0 rounded-full px-2 text-[12px] font-medium leading-5 text-ink-secondary transition-colors hover:bg-danger/10 hover:text-danger"
              >
                {t("connectors.disconnect")}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  function renderSuggested() {
    /** The partners' cards go first, each sign-in shared with its card in the list. */
    const partners = PARTNER_APPS.filter((app) => shownHosted.has(app.id) && hostedConnected?.[app.id] !== true);
    const shown = suggestions.cards.filter((card) => !isConnected(card.slug)).slice(0, partners.length ? Math.max(0, SUGGESTED_SECTION_SIZE - partners.length) : undefined);
    if (!sectioned || shown.length === 0) return null;
    const action = suggestions.pick === "available"
      ? { label: t(picking ? "apps.suggested.picking" : "apps.suggested.show"), onClick: pick }
      : suggestions.pick === "needs-key" && !remoteClient
        ? { label: t("apps.suggested.addKey"), onClick: () => { close(); dispatch(openKeySettings("jev")); } }
        : undefined;
    return (
      <AppsSection id="apps-section-suggested" title={t("apps.section.suggested")} note={suggestions.pick === "picked" ? t("apps.suggested.picked") : undefined} viewAll={action}>
        {partners.map((app) => <div key={app.id} ref={suggestedSlotRefs[app.id]} data-suggested-partner={app.id} className="contents" />)}
        {shown.map((card) => renderTile(card))}
      </AppsSection>
    );
  }

  function githubPair(card: ToolkitCard) {
    return <Fragment key="github-pair"><div data-native-card="github" className="contents"><GithubAppCard /></div>{renderTile(card)}</Fragment>;
  }

  function renderTile(card: ToolkitCard) {
    const serviceStatus = status[card.slug];
    const standing = tileStanding(card, serviceStatus);
    return (
      <AppTile
        key={card.slug}
        card={card}
        serviceStatus={serviceStatus}
        pendingUrl={pendingUrls[card.slug]}
        aliasDraft={aliasSlug === card.slug ? aliasDraft : null}
        busy={busySlug === card.slug}
        configured={configured}
        inventoryPhase={inventoryPhase}
        mode={mode}
        policy={policy}
        usedBy={standing.connected || standing.included ? botLists.usedBy(card.slug) : NO_BOTS}
        limited={serviceStatus?.connected || standing.included ? botLists.limited(card.slug) : NO_BOTS}
        canChangeBots={appGrants.canChange}
        whom={aliasSlug === card.slug && whomFor(card.slug) ? { team: teamName!, choice: whom } : null}
        actions={tileActions}
      />
    );
  }
}
