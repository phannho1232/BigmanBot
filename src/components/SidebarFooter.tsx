import { Building2, ChevronDown, ChevronRight, FolderOpen, Rocket, Zap } from "lucide-react";
import { useRef, type ReactNode } from "react";

import { appVersion } from "@/lib/app-links";
import { hidesLocalPhoneApp } from "@/lib/app-links";
import { cn } from "@/lib/cn";
import { useCloudFilesReady } from "@/lib/cloud-files";
import { activeLocale, t } from "@/lib/i18n";
import type { SidebarDensity } from "@/lib/sidebar-preferences";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";

import { AccountMoveStatus, useAccountMoveLine } from "./AccountMove";
import { CloudRoomCard } from "./CloudRoomCard";
import { CloudUsageCard } from "./CloudUsageMeter";
import { endCloudHowTo, useWorkspacePlace, type WorkspacePlace } from "./DesktopWorkspaceSwitcher";
import { SidebarConnectApps } from "./SidebarConnectApps";
import { SidebarBottomButtons, SidebarFooterNav, useAutomationsNeedYou } from "./SidebarFooterNav";
import { phoneSettingsAction, SidebarPhoneButton } from "./SidebarPhoneButton";
import { SIMPLE_TOP_BUTTON } from "./SidebarSimpleTop";
import { StorageNotice } from "./StorageNotice";
import { SidebarProfileMenu, useSimpleAccount, type ArchivedBots } from "./SidebarProfileMenu";
import { UpdateIndicator } from "./UpdateIndicator";

export function SidebarVirtualOfficeButton() {
  const active = useStoreSelector((state) => state.activeView === "virtual-office" && !state.pluginsOpen);
  const dispatch = useStoreDispatch();
  const label = t("sidebar.nav.virtualOffice");
  return (
    <button
      type="button"
      data-tour="nav-virtual-office"
      data-sidebar-nav="virtual-office"
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={() => dispatch({ type: "showVirtualOffice" })}
      className={cn(SIMPLE_TOP_BUTTON, active && "bg-accent/15 text-accent")}
    >
      <Building2 size={18} strokeWidth={1.5} aria-hidden="true" />
    </button>
  );
}

export function useSimplePlace(): WorkspacePlace {
  const { cloudHome, howTo } = useStoreSelector((state) => ({ cloudHome: state.config?.cloudHome === true, howTo: state.cloudHowTo }), sameFields);
  const dispatch = useStoreDispatch();
  return useWorkspacePlace({ cloudHome, howTo, onMenuClosed: () => endCloudHowTo(dispatch) });
}

export function SidebarPlaceStatus({ place, className }: { place: WorkspacePlace; className?: string }) {
  if (place.error) return <p role="alert" className={cn("text-[12px] text-danger", className)}>{place.error}</p>;
  if (place.waking) return <p role="status" data-cloud-waking className={cn("text-[12px] text-ink-secondary", className)}>{place.waking}</p>;
  return null;
}

function SimpleSidebarFooter({ owner, archived }: { owner: string | null; archived?: ArchivedBots }) {
  const cloudHome = useStoreSelector((state) => state.config?.cloudHome === true);
  const place = useSimplePlace();
  const account = useSimpleAccount(place, owner, archived);
  const move = useAccountMoveLine(cloudHome);
  const footer = useRef<HTMLDivElement>(null);
  // The move's words open the account menu just below them, where the move's row is.
  const openAccount = () => footer.current?.querySelector("[data-sidebar-account]")?.closest("button")?.click();
  return (
    <div ref={footer} data-sidebar-footer="simple" className="px-4 pb-4 pt-2">
      <CloudRoomCard />
      <CloudUsageCard />
      <SidebarPlaceStatus place={place} className="mb-2 px-1" />
      <StorageNotice className="mb-2 px-1" />
      <AccountMoveStatus kind={move.kind} place={move.place} retry={move.retry} onOpen={openAccount} className="ps-1" />
      <div className="flex items-center gap-1 not-first:mt-2">
        <SidebarProfileMenu simple={account} />
        <SidebarQuietBar automationsNeedYou={account.automationsNeedYou} />
        <span className="select-none font-mono text-[10px] text-ink-tertiary/70" title={`Bigman Bot v${appVersion()}`}>
          v{appVersion()}
        </span>
      </div>
    </div>
  );
}

function QuietButton({ id, label, tour, active, attention = false, onClick, children }: {
  id: string; label: string; tour?: string; active: boolean; attention?: boolean; onClick: () => void; children: ReactNode;
}) {
  return (
    <button type="button" data-tour={tour} data-sidebar-quiet={id} aria-label={label} title={label} aria-current={active ? "page" : undefined} onClick={onClick}
      className={cn(SIMPLE_TOP_BUTTON, active && "bg-ink/[0.06] text-ink")}>
      {children}
      {attention && <span aria-hidden="true" className="absolute end-1.5 top-1.5 size-1.5 rounded-full bg-danger" />}
    </button>
  );
}

/** Simple's foot beside the account: Apps, Automations and Files (Published apps until files are ready), then an update. */
export function SidebarQuietBar({ automationsNeedYou, vertical = false }: { automationsNeedYou: boolean; vertical?: boolean }) {
  const activeView = useStoreSelector((state) => state.activeView);
  const dispatch = useStoreDispatch();
  const filesReady = useCloudFilesReady();
  return (
    <nav aria-label={t("sidebar.tools")} data-sidebar-quiet-bar="" className={cn("flex items-center gap-1", vertical ? "flex-col" : "min-w-0 flex-1")}>
      <SidebarConnectApps />
      <QuietButton id="automations" tour="nav-automations" label={automationsNeedYou ? `${t("sidebar.nav.automations")} · ${t("sidebar.account.automationsNeedYou")}` : t("sidebar.nav.automations")} active={activeView === "routines"} attention={automationsNeedYou} onClick={() => dispatch({ type: "showRoutines", view: "list" })}>
        <Zap size={16} aria-hidden="true" />
      </QuietButton>
      {filesReady ? (
        <QuietButton id="files" label={t("sidebar.nav.files")} active={activeView === "files"} onClick={() => dispatch({ type: "showFiles" })}>
          <FolderOpen size={16} aria-hidden="true" />
        </QuietButton>
      ) : (
        <QuietButton id="published-apps" label={t("sidebar.nav.publishedApps")} active={activeView === "published-apps"} onClick={() => dispatch({ type: "showPublishedApps" })}>
          <Rocket size={16} aria-hidden="true" />
        </QuietButton>
      )}
      <SidebarVirtualOfficeButton />
      <div className={vertical ? "contents" : "ms-auto flex"}><UpdateIndicator /></div>
    </nav>
  );
}

function ToolsFoldButton({ collapsed, alert, onToggle }: { collapsed: boolean; alert: boolean; onToggle?: () => void }) {
  if (!onToggle) return null;
  const label = t(collapsed ? "sidebar.section.expand" : "sidebar.section.collapse", { name: t("sidebar.tools") });
  const Chevron = collapsed ? ChevronRight : ChevronDown;
  return (
    <button
      type="button"
      data-sidebar-tools-fold=""
      data-tour={collapsed ? "tools" : undefined}
      aria-expanded={!collapsed}
      aria-label={label}
      title={label}
      onClick={onToggle}
      className="relative mx-auto flex size-[46px] shrink-0 items-center justify-center rounded-xl text-ink-secondary hover:bg-raised hover:text-ink"
    >
      <Chevron size={18} aria-hidden="true" />
      {alert && <span data-testid="section-alert" aria-hidden="true" className="absolute end-2 top-2 size-2 rounded-full bg-danger" />}
    </button>
  );
}

export function SidebarFooter({ density, simple = false, owner = null, archived, toolsCollapsed, onToggleTools }: {
  density: SidebarDensity;
  simple?: boolean;
  owner?: string | null;
  archived?: ArchivedBots;
  toolsCollapsed: boolean;
  onToggleTools?: () => void;
}) {
  const dispatch = useStoreDispatch();
  const automationsNeedYou = useAutomationsNeedYou();
  if (simple) return <SimpleSidebarFooter owner={owner} archived={archived} />;
  const icons = density === "icons";
  const toolsOpen = !icons || !toolsCollapsed;
  return (
    <div className={cn("pb-3 pt-2", icons ? "flex flex-col items-center gap-1 px-2" : "px-3")}>
      {icons && <ToolsFoldButton collapsed={toolsCollapsed} alert={toolsCollapsed && automationsNeedYou} onToggle={onToggleTools} />}
      {toolsOpen && <SidebarFooterNav density={density} collapsed={toolsCollapsed} onToggleCollapsed={onToggleTools} />}
      {icons ? (
        <>
          {!hidesLocalPhoneApp(activeLocale()) && <SidebarPhoneButton density={density} onOpen={() => dispatch(phoneSettingsAction())} />}
          <div className="flex flex-col items-center justify-center gap-1">
            <UpdateIndicator />
            <SidebarProfileMenu iconOnly />
          </div>
        </>
      ) : (
        <>
          <CloudRoomCard />
          <CloudUsageCard />
          <StorageNotice className="px-2" />
          <div className="flex items-center gap-1 not-first:mt-3">
            <div className="min-w-0 flex-1">
              <SidebarProfileMenu />
            </div>
            <SidebarBottomButtons />
          </div>
        </>
      )}
    </div>
  );
}
