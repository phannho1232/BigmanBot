import { track } from "@/lib/analytics";
import { useStoreDispatch } from "@/state/store-select";
import { t } from "@/lib/i18n";
import { imeComposing } from "@/lib/send-key";
import { addTemplate } from "@/lib/template-add";
import { addImport, previewImport } from "@/lib/template-share";
import { templateDetailsOf } from "@/lib/template-details";
import { orgCardAction, orgPackagePreview, type OrgLibraryListing, type OrgLibraryPackage } from "@/lib/org-library";
import type { PackageDocument } from "../../shared/package-format";
import type { TemplateDetails } from "../../shared/share-card";
import type { Routine } from "@/lib/routines";
import { api, type Bot, type Group } from "@/state/store";
import { ArrowLeft, Check, ExternalLink, Loader2, Lock, LogOut, Plus, Search, UserCheck, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { catalogCopy, catalogFolderLink, catalogMatches, type TeamCatalog, type TeamCatalogEntry } from "@/lib/team-catalog";
import { openExternalLink } from "@/lib/app-links";
import {
  BIGMAN_WEB_ORIGIN,
  fetchTemplatePayload,
  openWebAuthOrTemplateCheckout,
  signOutTemplateMarketplace,
  useRemoteTemplateMarketplace,
  type RemoteTemplateCatalogEntry,
} from "@/lib/template-store";

import type { MascotBodyId } from "../../shared/mascot-bodies";
import type { MausColor } from "../../shared/wire";
import { BotAvatar } from "./Avatar";
import { ReadyBotGallery } from "./ReadyBotGallery";
import { TeamCatalogCard } from "./TeamCatalogCard";
import { OrgLibraryTab } from "./TeamLibraryPanelOrg";
import { plainTemplateText, TemplateDetailsBody } from "./TemplateCard";

export interface TeamImportResult {
  name: string;
  members: number;
  presets?: number;
  connections?: number;
}

const BUILTIN_SLUG_ALIASES: Record<string, string> = {
  "marketing-100x": "100x-marketing",
  "inbox-followup": "inbox-follow-up",
};

function toUpstreamTeamSlug(id: string): string {
  const clean = id.replace(/^dept-/, "");
  return BUILTIN_SLUG_ALIASES[clean] ?? clean;
}

function synthesizeFallbackDepartmentPackage(
  entry: RemoteTemplateCatalogEntry,
  soul?: string
): Record<string, unknown> {
  const safeId =
    entry.id
      .toLowerCase()
      .replace(/^dept-/, "")
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^[^a-z0-9]+|-+$/g, "") || "department";
  return {
    format: "openmaus.package",
    version: 2,
    package: {
      id: safeId,
      release: "1.0.0",
      name: entry.name.slice(0, 100),
      tagline: (entry.title || entry.description || entry.name).slice(0, 160),
      summary: (entry.description || entry.title || entry.name).slice(0, 2000),
      category: entry.category || "work",
      author: { name: "Bigman Bot", url: "https://bigmanbot.com" },
      license: "Proprietary",
      outcomes: entry.tryAsking.length > 0 ? entry.tryAsking.slice(0, 8) : [entry.description || entry.name],
      setupMinutes: entry.setupMinutes || 3,
      requirements: { apps: [], capabilities: [] },
      team: {
        name: entry.name.slice(0, 60),
        brief: (soul || entry.description || "").trim(),
        leader: "truong-phong",
      },
      agents: [
        {
          key: "truong-phong",
          name: "Trưởng phòng Điều phối",
          title: "Trưởng phòng & Điều phối viên",
          description: entry.description || entry.title || "Điều phối công việc phòng ban",
          soul: soul || entry.description || "Bạn là Trưởng phòng Điều phối.",
          appearance: { color: entry.look.color || "purple", mascotBody: "star" },
        },
        {
          key: "chuyen-vien",
          name: "Chuyên viên Thực thi",
          title: "Chuyên viên Chuyên môn",
          description: "Thực thi các hạng mục chuyên sâu trong phòng ban",
          soul: soul || entry.description || "Bạn là Chuyên viên Thực thi.",
          appearance: { color: "blue", mascotBody: "star" },
        },
      ],
      rooms: [
        {
          key: `${safeId.slice(0, 40)}-room`,
          name: `Phòng họp ${entry.name.slice(0, 70)}`,
          members: ["truong-phong", "chuyen-vien"],
          defaultResponder: { kind: "agent", agent: "truong-phong" },
        },
      ],
    },
  };
}

/** What the preview is of: a community template folder (added through Import, as its link), an older community team
 * (its file, added as a file) or a package from the organization's library. */
type Pending =
  | { details: TemplateDetails; link: string; manifest?: undefined; org?: undefined }
  | { details: TemplateDetails; manifest: unknown; link?: undefined; org?: undefined }
  | { details: TemplateDetails; manifest?: undefined; link?: undefined; org: OrgLibraryPackage };

const TEAM_AVATAR_COLORS: readonly MausColor[] = ["orange", "blue", "green", "purple", "coral", "teal", "yellow", "pink"];
const TEAM_AVATAR_BODIES: readonly MascotBodyId[] = ["star", "shield", "hexagon", "diamond", "capsule", "squircle"];

function DepartmentAvatarCluster({ seed = "team", count = 4, primaryColor }: { seed?: string; count?: number; primaryColor?: MausColor }) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  const shown = Math.max(2, Math.min(4, count));
  const items = Array.from({ length: shown }, (_, i) => {
    const color = i === 0 && primaryColor
      ? primaryColor
      : TEAM_AVATAR_COLORS[(hash + i * 3) % TEAM_AVATAR_COLORS.length]!;
    const body = TEAM_AVATAR_BODIES[(hash + i) % TEAM_AVATAR_BODIES.length]!;
    return { color, body, name: `${seed}-${i}` };
  });
  return (
    <div className="grid size-11 shrink-0 grid-cols-2 place-items-center gap-0.5 rounded-xl border border-hairline/40 bg-ink/[0.04] p-1">
      {items.map((bot, idx) => (
        <div key={bot.name} className={shown === 2 ? "col-span-1 row-span-2 flex items-center" : idx === 2 && shown === 3 ? "col-span-2 flex justify-center" : ""}>
          <BotAvatar bot={{ color: bot.color, mascotBody: bot.body, name: bot.name }} size={shown === 2 ? 19 : 16} animated={false} />
        </div>
      ))}
    </div>
  );
}

/** Templates: one gallery of ready-made bots, the organization's library and the community teams. Import and Share
 * live elsewhere ("+" → Import…, a department's Share). */
export function TeamLibraryPanel({
  onClose,
  onImported,
  returnFocusRef,
}: {
  onClose: () => void;
  onImported: (result: TeamImportResult) => void;
  returnFocusRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const dispatch = useStoreDispatch();
  const dialogRef = useRef<HTMLDivElement>(null);
  const galleryErrorRef = useRef<HTMLDivElement>(null);
  const [catalog, setCatalog] = useState<TeamCatalog | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [importing, setImporting] = useState(false);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | "bot" | "department">("all");
  const [priceFilter, setPriceFilter] = useState<"all" | "paid" | "free" | "owned">("all");
  const [error, setError] = useState("");
  const [nestedDialog, setNestedDialog] = useState(false);
  const [orgListing, setOrgListing] = useState<OrgLibraryListing | null>(null);
  const [orgBusy, setOrgBusy] = useState<string | null>(null);
  const [orgNotice, setOrgNotice] = useState("");
  const [orgError, setOrgError] = useState("");
  const { departmentEntries, unlockedIds, activeEmail, reload: reloadMarketplace } = useRemoteTemplateMarketplace();

  const loadRemoteDepartment = async (entry: RemoteTemplateCatalogEntry) => {
    const isUnlocked = !entry.isPaid || unlockedIds.has(entry.id);
    if (!isUnlocked) {
      await openWebAuthOrTemplateCheckout({
        buyTemplateId: entry.id,
        onCompleted: () => void reloadMarketplace(),
      });
      return;
    }
    setBusySlug(entry.id);
    setError("");
    try {
      const payload = await fetchTemplatePayload(entry.id);
      let manifest: unknown = payload?.packageManifest ?? null;
      if (!manifest) {
        const cleanSlug = toUpstreamTeamSlug(entry.id);
        const isBuiltinSlug = (catalog?.teams ?? []).some((team) => team.slug === cleanSlug);
        if (isBuiltinSlug) {
          manifest = await api(`/api/team-library/teams/${cleanSlug}`);
        } else {
          manifest = synthesizeFallbackDepartmentPackage(entry, payload?.soul);
        }
      }
      setPending({
        details: templateDetailsOf(manifest),
        manifest,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusySlug(null);
    }
  };

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError("");
    try {
      // SAFETY: this endpoint is owned by the app and returns TeamCatalog.
      setCatalog((await api("/api/team-library/catalog")) as TeamCatalog);
    } catch (cause) {
      setCatalogError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // A failed Add shows its message above the cards, out of view when the card was further down.
  useEffect(() => {
    if (error) galleryErrorRef.current?.scrollIntoView({ block: "nearest" });
  }, [error]);

  const loadOrgLibrary = useCallback(async () => {
    try {
      // SAFETY: this endpoint is owned by the app and returns OrgLibraryListing.
      setOrgListing((await api("/api/org-library")) as OrgLibraryListing);
    } catch {
      setOrgListing({ organization: null, packages: [] });
    }
  }, []);

  useEffect(() => {
    void loadOrgLibrary();
  }, [loadOrgLibrary]);

  useEffect(() => {
    dialogRef.current?.focus();
    return () => returnFocusRef.current?.focus();
  }, [returnFocusRef]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (nestedDialog || imeComposing(event)) return;
      if (event.key === "Escape" && !importing) {
        event.preventDefault();
        event.stopPropagation();
        if (pending) setPending(null);
        else onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = dialogRef.current;
      const items = Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((item) => !item.closest("[hidden]"));
      if (!dialog || items.length === 0) return;
      const first = items[0]!;
      const last = items.at(-1)!;
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [importing, onClose, pending, nestedDialog]);

  const loadLibraryTeam = async (entry: TeamCatalogEntry) => {
    setBusySlug(entry.slug);
    setError("");
    try {
      // A folder goes through Import, which adds a one-bot template without making it a department.
      const link = catalog ? catalogFolderLink(catalog.repositoryUrl, entry) : null;
      if (link) {
        setPending({ details: await previewImport({ url: link }), link });
        return;
      }
      const manifest: unknown = await api(`/api/team-library/teams/${entry.slug}`);
      setPending({ details: templateDetailsOf(manifest), manifest });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusySlug(null);
    }
  };

  const importTeam = async (from: { manifest: unknown } | { link: string }, name: string) => {
    setImporting(true);
    setError("");
    try {
      let added: { bots: unknown[] }, connections = 0, presets = 0;
      if ("link" in from) {
        const response = await addImport({ url: from.link }, dispatch);
        added = response;
        connections = response.appsToConnect ?? 0;
      } else {
        const response = await addTemplate(from.manifest, dispatch);
        added = response;
        connections = response.connections?.length ?? 0;
        presets = response.presets?.length ?? 0;
      }
      track("team_imported", { members: added.bots.length, source: "library", mode: "add", format: "package" });
      onImported({
        name,
        members: added.bots.length,
        ...(connections ? { connections } : {}),
        ...(presets ? { presets } : {}),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setImporting(false);
    }
  };

  const loadOrgDetails = async (entry: OrgLibraryPackage) => {
    setOrgBusy(entry.packageId);
    setOrgError("");
    try {
      // SAFETY: this endpoint is owned by the app and returns the verified release.
      const preview = (await api(`/api/org-library/packages/${entry.packageId}`)) as { document: PackageDocument };
      setPending({ details: orgPackagePreview(preview.document), org: entry });
      setError("");
    } catch (cause) {
      setOrgError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setOrgBusy(null);
    }
  };

  const addOrgPackage = async (entry: OrgLibraryPackage) => {
    setOrgBusy(entry.packageId);
    setImporting(true);
    setOrgError("");
    setOrgNotice("");
    setError("");
    try {
      // SAFETY: this endpoint is owned by the app and returns the added records.
      const response = (await api("/api/org-library/add", {
        method: "POST",
        body: JSON.stringify({ packageId: entry.packageId }),
      })) as { alreadyAdded: boolean; bots?: Bot[]; groups?: Group[]; routines?: Routine[]; connections?: unknown[] };
      for (const bot of response.bots ?? []) dispatch({ type: "botAdded", bot });
      for (const group of response.groups ?? []) dispatch({ type: "groupPatched", group });
      for (const routine of response.routines ?? []) dispatch({ type: "routinePatched", routine });
      const first = response.bots?.find((bot) => !bot.hidden);
      track("team_imported", { members: response.bots?.length ?? 0, source: "organization", mode: "add", format: "package" });
      if (first) {
        dispatch({ type: "select", id: first.id });
        onImported({
          name: entry.name,
          members: response.bots!.length,
          ...(response.connections?.length ? { connections: response.connections.length } : {}),
        });
        return;
      }
      setPending(null);
      if (!response.alreadyAdded) setOrgNotice(t("orgLibrary.addedSkills", { name: entry.name }));
      await loadOrgLibrary();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      if (pending?.org) setError(message);
      else setOrgError(message);
      await loadOrgLibrary();
    } finally {
      setOrgBusy(null);
      setImporting(false);
    }
  };

  const normalizedSearch = search.trim().toLowerCase();
  const builtinTeamSlugs = new Set((catalog?.teams ?? []).map((t) => t.slug));
  const remoteDepartmentSlugs = new Set(
    departmentEntries.flatMap((entry) => [
      entry.id,
      entry.id.replace(/^dept-/, ""),
      toUpstreamTeamSlug(entry.id),
    ])
  );
  const hasSeededBuiltinDepts =
    departmentEntries.filter((d) => builtinTeamSlugs.has(toUpstreamTeamSlug(d.id))).length >= 3;
  const visibleTeams = hasSeededBuiltinDepts || priceFilter === "paid" || priceFilter === "owned" || kindFilter === "bot"
    ? []
    : (catalog?.teams ?? []).filter(
        (entry) =>
          !entry.folder &&
          !entry.author &&
          (!entry.avatars || entry.avatars.length === 0) &&
          !remoteDepartmentSlugs.has(entry.slug) &&
          (!normalizedSearch || catalogMatches(entry, normalizedSearch))
      );
  const visibleRemoteDepartments = kindFilter === "bot"
    ? []
    : departmentEntries
        .filter(
          (entry) =>
            (priceFilter === "all" ||
              (priceFilter === "paid"
                ? entry.isPaid
                : priceFilter === "owned"
                  ? unlockedIds.has(entry.id)
                  : !entry.isPaid)) &&
            (!normalizedSearch ||
              `${entry.name} ${entry.title} ${entry.description} ${entry.apps.join(" ")}`
                .toLowerCase()
                .includes(normalizedSearch))
        )
        .sort((a, b) => Number(Boolean(b.isPaid)) - Number(Boolean(a.isPaid)) || a.sortOrder - b.sortOrder);
  const primary = "flex shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-5 py-2.5 text-[14px] font-medium text-accent-ink hover:bg-accent/90 disabled:opacity-60";

  return createPortal(
    // Dim only: a full-window backdrop blur is redrawn every frame without a GPU and keeps the page laggy while it is open.
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 sm:p-6"
      onMouseDown={(event) => event.target === event.currentTarget && !importing && onClose()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="team-library-title"
        tabIndex={-1}
        onKeyDown={(event) => { if (imeComposing(event.nativeEvent) && event.key === "Escape") event.stopPropagation(); }}
        className="animate-pop-in flex h-[min(780px,calc(100dvh-2rem))] w-full max-w-[1040px] flex-col overflow-hidden rounded-2xl border border-hairline/50 bg-panel shadow-2xl shadow-black/50 outline-none"
      >
        <header className="flex items-start justify-between gap-4 px-6 pb-3 pt-6 sm:px-8 sm:pt-7">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {pending && (
                <button
                  onClick={() => { setPending(null); setError(""); }}
                  disabled={importing}
                  className="rounded-lg p-1.5 text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-50"
                  aria-label={t("templates.back")}
                >
                  <ArrowLeft size={18} />
                </button>
              )}
              <h2 id="team-library-title" className="truncate text-[20px] font-semibold tracking-[-0.01em] text-ink">
                {pending ? pending.details.name : t("templates.title")}
              </h2>
            </div>
            {!pending && <p className="mt-1 text-[13px] text-ink-secondary">{t("templates.subtitle")}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!pending && (
              activeEmail ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void openExternalLink(`${BIGMAN_WEB_ORIGIN}/templates`)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-raised px-3 py-1.5 text-[12px] font-medium text-ink-secondary hover:bg-raised-hover hover:text-ink"
                    title="Mở kho Mẫu Bot của bạn trên bigmanbot.com"
                  >
                    <UserCheck size={14} className="text-success" />
                    <span className="max-w-[180px] truncate">{activeEmail}</span>
                    <ExternalLink size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutTemplateMarketplace()}
                    className="inline-flex items-center gap-1 rounded-full bg-raised px-2.5 py-1.5 text-[12px] font-medium text-ink-secondary hover:bg-danger/10 hover:text-danger"
                    title="Đăng xuất tài khoản Bigman Bot"
                  >
                    <LogOut size={13} />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void openWebAuthOrTemplateCheckout({ onCompleted: () => void reloadMarketplace() })}
                  className="inline-flex items-center gap-1.5 rounded-full bg-raised px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-raised-hover"
                >
                  <span>Đăng nhập Bigman Bot</span>
                  <ExternalLink size={12} />
                </button>
              )
            )}
            <button
              onClick={onClose}
              disabled={importing}
              className="rounded-lg p-2 text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-50"
              aria-label={t("templates.close")}
            >
              <X size={21} />
            </button>
          </div>
        </header>

        {pending ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-4 sm:px-8">
              <div className="max-w-2xl"><TemplateDetailsBody details={pending.details} /></div>
              {error && <div role="alert" className="mt-4 rounded-lg bg-danger/10 px-3 py-2 text-[13px] text-danger">{error}</div>}
            </div>
            <footer className="flex items-center justify-end gap-3 border-t border-hairline/35 px-6 py-4 sm:px-8">
              {pending.org ? (
                orgCardAction(pending.org) === "add" ? (
                  <button onClick={() => void addOrgPackage(pending.org!)} disabled={importing} aria-label={t("orgLibrary.addAria", { name: pending.org.name })} className={primary}>
                    {importing && <Loader2 size={15} className="animate-spin" />}
                    {importing ? t("orgLibrary.adding") : t("orgLibrary.add")}
                  </button>
                ) : (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-raised px-4 py-2 text-[13px] text-ink-secondary">
                    <Check size={14} className="text-success" />{t("orgLibrary.added")}
                  </span>
                )
              ) : (
                <button onClick={() => void importTeam(pending.link ? { link: pending.link } : { manifest: pending.manifest }, pending.details.name)} disabled={importing} className={primary}>
                  {importing && <Loader2 size={15} className="animate-spin" />}
                  {importing ? t("templates.importing") : t("templates.addTeam")}
                </button>
              )}
            </footer>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 px-6 pb-2 pt-3 sm:px-8">
              <label className="flex h-9 w-full items-center gap-2.5 rounded-lg bg-inset px-3 sm:w-[280px]">
                <Search size={16} className="shrink-0 text-ink-secondary" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t("templates.search")}
                  aria-label={t("templates.search")}
                  className="min-w-0 flex-1 bg-transparent text-[13px] text-ink placeholder:text-ink-tertiary focus:outline-none"
                />
              </label>
              <div className="flex flex-wrap items-center gap-1 rounded-full bg-raised/70 p-0.5" role="group" aria-label={t("templates.filterKind")}>
                {([
                  ["all", t("templates.filterKindAll")],
                  ["bot", t("templates.filterKindBot")],
                  ["department", t("templates.filterKindDepartment")],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={kindFilter === value}
                    onClick={() => setKindFilter(value)}
                    className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${kindFilter === value ? "bg-ink text-panel" : "text-ink-secondary hover:text-ink"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1 rounded-full bg-raised/70 p-0.5" role="group" aria-label={t("templates.filterPrice")}>
                {([
                  ["all", t("templates.filterPriceAll")],
                  ["paid", t("templates.filterPricePaid")],
                  ["free", t("templates.filterPriceFree")],
                  ["owned", t("templates.filterPriceOwned")],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={priceFilter === value}
                    onClick={() => setPriceFilter(value)}
                    className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${priceFilter === value ? "bg-ink text-panel" : "text-ink-secondary hover:text-ink"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div data-template-gallery className="min-h-0 flex-1 overflow-y-auto px-6 pb-7 pt-4 sm:px-8">
              {orgListing?.organization && (
                <section className="mb-8" aria-label={t("orgLibrary.tab", { name: orgListing.organization.name })}>
                  <div className="mb-2 text-[12px] font-medium text-ink-tertiary">{t("orgLibrary.tab", { name: orgListing.organization.name })}</div>
                  <OrgLibraryTab
                    listing={orgListing as OrgLibraryListing & { organization: { id: string; name: string } }}
                    busy={orgBusy}
                    notice={orgNotice}
                    error={orgError}
                    onAdd={(entry) => void addOrgPackage(entry)}
                    onDetails={(entry) => void loadOrgDetails(entry)}
                  />
                </section>
              )}
              {kindFilter !== "department" && (
                <ReadyBotGallery search={search} priceFilter={priceFilter} onDialog={setNestedDialog} onAdded={onClose} />
              )}
              {kindFilter !== "bot" && (
              <>
              <div className="mb-3 text-[12px] font-medium text-ink-tertiary">
                {search ? t("templates.searchResults") : t("templates.communityTemplates")}
              </div>
              {error && <div ref={galleryErrorRef} role="alert" className="mb-3 rounded-lg bg-danger/10 px-3 py-2 text-[13px] text-danger">{error}</div>}
              {catalogLoading && (
                <div className="flex items-center justify-center gap-2 py-24 text-[13px] text-ink-secondary">
                  <Loader2 size={16} className="animate-spin" /> {t("templates.loading")}
                </div>
              )}
              {!catalogLoading && catalogError && (
                <div className="rounded-xl bg-danger/10 p-4 text-[13px] text-danger">
                  <p>{catalogError}</p>
                  <button onClick={() => void loadCatalog()} className="mt-3 rounded-full bg-raised px-3.5 py-2 text-ink hover:bg-raised-hover">{t("common.tryAgain")}</button>
                </div>
              )}
              {(!catalogLoading && (catalog || visibleRemoteDepartments.length > 0)) && (
                <div className="grid grid-cols-1 gap-x-10 md:grid-cols-2">
                  {visibleRemoteDepartments.map((entry) => {
                    const isUnlocked = !entry.isPaid || unlockedIds.has(entry.id);
                    return (
                      <article key={entry.id} className="flex min-h-[104px] items-center gap-3 border-b border-hairline/35 px-1 py-4">
                        <DepartmentAvatarCluster seed={entry.id} count={entry.membersCount} primaryColor={entry.look?.color} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <h3 className="truncate text-[13px] font-medium text-ink">{entry.name}</h3>
                            {entry.isPaid && (
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  isUnlocked
                                    ? "bg-success/15 text-success"
                                    : "bg-accent/15 text-accent-text"
                                }`}
                              >
                                {isUnlocked ? t("templates.ownedBadge") : `${entry.priceVnd.toLocaleString("vi-VN")}đ`}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-[13px] text-ink-secondary">{plainTemplateText(entry.description)}</p>
                          <p className="mt-1 truncate text-[12px] text-ink-tertiary">
                            {entry.membersCount === 1 ? t("template.botsOne") : t("template.botsMany", { count: entry.membersCount })} · {entry.skillsCount === 1 ? t("template.skillsOne") : t("template.skillsMany", { count: entry.skillsCount })}
                            {entry.apps.length > 0 && ` · ${entry.apps.join(", ")}`}
                            {entry.setupMinutes && ` · ${t("templates.minutes", { count: entry.setupMinutes })}`}
                          </p>
                        </div>
                        <button
                          onClick={() => void loadRemoteDepartment(entry)}
                          disabled={busySlug !== null}
                          className={`flex min-w-[72px] items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] disabled:opacity-40 ${
                            isUnlocked
                              ? "bg-raised text-ink hover:bg-raised-hover"
                              : "bg-accent font-medium text-accent-ink hover:bg-accent/90"
                          }`}
                        >
                          {busySlug === entry.id ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : !isUnlocked ? (
                            <Lock size={13} />
                          ) : null}
                          {busySlug === entry.id
                            ? t("templates.loadingShort")
                            : isUnlocked
                            ? t("common.add")
                            : t("templates.buyTemplate")}
                        </button>
                      </article>
                    );
                  })}
                  {visibleTeams.map((entry) => {
                    if (entry.avatars && entry.avatars.length > 0) {
                      return <TeamCatalogCard key={entry.slug} entry={entry} busy={busySlug === entry.slug} disabled={busySlug !== null} onAdd={() => void loadLibraryTeam(entry)} />;
                    }
                    const copy = catalogCopy(entry);
                    return (
                      <article key={entry.slug} className="flex min-h-[104px] items-center gap-3 border-b border-hairline/35 px-1 py-4">
                        <DepartmentAvatarCluster seed={entry.slug} count={entry.members} />
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-[13px] font-medium text-ink">{copy.name}</h3>
                          <p className="mt-0.5 truncate text-[13px] text-ink-secondary">{copy.outcome ?? copy.summary}</p>
                          <p className="mt-1 truncate text-[12px] text-ink-tertiary">
                            {entry.members === 1 ? t("template.botsOne") : t("template.botsMany", { count: entry.members })}
                            {entry.skills.length > 0 && ` · ${entry.skills.length === 1 ? t("template.skillsOne") : t("template.skillsMany", { count: entry.skills.length })}`}
                            {entry.requires.apps.length > 0 && ` · ${entry.requires.apps.join(", ")}`}
                            {entry.setupMinutes && ` · ${t("templates.minutes", { count: entry.setupMinutes })}`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void loadLibraryTeam(entry)}
                          disabled={busySlug !== null}
                          aria-label={busySlug === entry.slug ? undefined : t("orgLibrary.addAria", { name: copy.name })}
                          className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-raised px-3 text-[13px] font-medium text-ink hover:bg-raised-hover disabled:opacity-40"
                        >
                          {busySlug === entry.slug ? <Loader2 size={14} aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <Plus size={14} aria-hidden="true" />}
                          {busySlug === entry.slug ? t("templates.loadingShort") : t("common.add")}
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}
              {!catalogLoading && catalog && visibleTeams.length === 0 && visibleRemoteDepartments.length === 0 && (
                <div className="flex min-h-56 flex-col items-center justify-center text-center">
                  <div className="text-[13px] font-medium text-ink">{t("templates.noneFound")}</div>
                  <div className="mt-1 text-[13px] text-ink-secondary">{t("templates.tryDifferentSearch")}</div>
                </div>
              )}
              </>
              )}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
