"use client";

import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  ChevronDown,
  Eye,
  EyeOff,
  FastForward,
  FileText,
  Home,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageCircle,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatRupiahShort } from "@/lib/format";
import { isAgentLocked, type DemoAccount, type DemoPlan } from "@/lib/office/demo-auth";
import type { AgentId, Approval, ListingInput, OfficeState } from "@/lib/office/types";
import { ActivityLog } from "./ActivityLog";
import { AgentRoom } from "./AgentRoom";
import { Leads, type SendChat } from "./Leads";
import { Logo } from "./Logo";
import { Office3DPanel } from "./Office3DPanel";
import { ThemeToggle } from "./ThemeToggle";
import { WorkOutput, type WorkTab } from "./WorkOutput";

export type OfficeActions = {
  decide: (approvalId: string, approved: boolean, feedback?: string) => void;
  chooseDesign: (option: number) => void;
  revise: (text: string) => Promise<boolean>;
  submitListing: (listing: ListingInput) => Promise<void>;
  sendChat: SendChat;
  skipDays: (days: number) => void;
  makeReport: () => Promise<void>;
  reset: () => void;
};

type Page = "kantor" | "materi" | "pembeli" | "log";

const HIDE_3D_KEY = "office-3d-hidden";

function readHide3D() {
  try {
    return localStorage.getItem(HIDE_3D_KEY) === "1";
  } catch {
    return false;
  }
}

/** Hapus akhiran "(Pro)"/"(Gratis)" agar tidak berulang dengan label paket di bawah nama. */
function cleanDisplayName(name: string): string {
  return name.replace(/\s*\((Demo\s+)?(Pro|Gratis)\)\s*$/i, "").trim() || name;
}

function MenuItem({
  icon,
  children,
  onClick,
  danger,
}: {
  icon: ReactNode;
  children: ReactNode;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition ${
        danger
          ? "text-red-600 hover:bg-slate-100 dark:text-red-400 dark:hover:bg-slate-800"
          : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
      }`}
    >
      <span className="shrink-0">{icon}</span>
      <span>{children}</span>
    </button>
  );
}

function AccountMenu({
  bossName,
  account,
  plan,
  onSwitchPlan,
  onLogout,
  onReset,
}: {
  bossName: string;
  account?: DemoAccount;
  plan: DemoPlan;
  onSwitchPlan?: (plan: DemoPlan) => void;
  onLogout?: () => void;
  onReset?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const nextPlan: DemoPlan = plan === "pro" ? "free" : "pro";
  const displayName = cleanDisplayName(account?.name || bossName);
  const initials = displayName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const run = (fn?: () => void) => () => {
    setOpen(false);
    fn?.();
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-9 cursor-pointer items-center gap-2 rounded-lg pr-2 pl-1 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-brand-700 text-[11px] font-semibold text-white dark:bg-brand-500">
          {initials}
        </span>
        <span className="hidden leading-tight sm:block">
          <span className="block max-w-28 truncate text-[13px] font-medium text-slate-900 dark:text-slate-100">
            {displayName}
          </span>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
            {plan === "pro" ? "Paket Pro" : "Paket Gratis"}
          </span>
        </span>
        <ChevronDown className={`size-3.5 shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="px-2.5 pt-1.5 pb-2">
            <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">{displayName}</div>
            {account?.agency && (
              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">{account.agency}</div>
            )}
            <div className="truncate text-xs text-slate-500 dark:text-slate-400">
              {plan === "pro" ? "Paket Pro" : "Paket Gratis"}
              {account && ` · ${account.email}`}
            </div>
          </div>
          <div className="my-1 h-px bg-slate-100 dark:bg-slate-800" />
          {onSwitchPlan && (
            <MenuItem icon={<ArrowLeftRight className="size-4" />} onClick={run(() => onSwitchPlan(nextPlan))}>
              Beralih ke Paket {nextPlan === "pro" ? "Pro" : "Gratis"}
            </MenuItem>
          )}
          {onLogout && (
            <MenuItem icon={<LogOut className="size-4" />} onClick={run(onLogout)}>
              Keluar
            </MenuItem>
          )}
          {onReset && (
            <>
              <div className="my-1 h-px bg-slate-100 dark:bg-slate-800" />
              <MenuItem icon={<RotateCcw className="size-4" />} onClick={run(onReset)} danger>
                Reset demo
              </MenuItem>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ChannelLink({ icon, label, title, href }: { icon: ReactNode; label: string; title: string; href?: string }) {
  const className =
    "inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700";
  const body = (
    <>
      <span className="text-brand-600 dark:text-brand-400">{icon}</span>
      <span>{label}</span>
    </>
  );
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" title={title} className={className}>
      {body}
    </a>
  ) : (
    <span title={title} className={className}>
      {body}
    </span>
  );
}

export function Dashboard({
  state,
  actions,
  connected = true,
  error,
  onDismissError,
  account,
  onSwitchPlan,
  onLogout,
}: {
  state: OfficeState;
  actions?: OfficeActions;
  connected?: boolean;
  error?: string;
  onDismissError?: () => void;
  account?: DemoAccount;
  onSwitchPlan?: (plan: DemoPlan) => void;
  onLogout?: () => void;
}) {
  const [page, setPage] = useState<Page>("kantor");
  const [workTab, setWorkTab] = useState<WorkTab>("brosur");
  const [selectedLeadId, setSelectedLeadId] = useState<string>();
  const [selectedAgentId, setSelectedAgentId] = useState<AgentId>();
  const [composingNewLead, setComposingNewLead] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [hide3D, setHide3D] = useState(readHide3D);

  const { listing } = state;
  const plan: DemoPlan = account?.plan ?? "pro";
  const isFree = plan === "free";
  const switchToPro = onSwitchPlan ? () => onSwitchPlan("pro") : undefined;

  const unlockedAgents = state.agents.filter((a) => !isAgentLocked(plan, a.id));
  const activeAgentCount = unlockedAgents.filter((a) => a.status !== "idle").length;
  const workingAgentCount = unlockedAgents.filter((a) => a.status === "working").length;
  const visibleApprovals = state.approvals.filter((a) => !isAgentLocked(plan, a.from));
  const hasDraftWork =
    state.brochure?.status === "draft" || (!isFree && state.video?.status === "draft");
  const urgentLeadsCount = !isFree
    ? state.leads.filter((l) => l.needsHuman || l.label === "panas").length
    : 0;
  const canChat = Boolean(
    listing &&
      state.brochure?.status === "approved" &&
      (listing.clips.length === 0 || state.video?.status === "approved"),
  );

  const reset =
    actions && listing
      ? () => {
          if (window.confirm("Mulai ulang demo? Semua data kantor akan dihapus.")) {
            actions.reset();
            setSelectedAgentId(undefined);
            setSelectedLeadId(undefined);
            setComposingNewLead(false);
          }
        }
      : undefined;

  function toggle3D() {
    const next = !hide3D;
    setHide3D(next);
    try {
      localStorage.setItem(HIDE_3D_KEY, next ? "1" : "0");
    } catch {}
  }

  function openPage(next: Page) {
    setPage(next);
    setMobileNavOpen(false);
  }

  function inspectApproval(approval: Approval) {
    if (approval.kind === "brosur") setWorkTab("brosur");
    else if (approval.kind === "video") setWorkTab("video");
    openPage("materi");
  }

  function openLeadChat(leadId: string) {
    setComposingNewLead(false);
    setSelectedLeadId(leadId);
    openPage("pembeli");
  }

  const navItems: {
    id: Page;
    label: string;
    icon: LucideIcon;
    badge?: (active: boolean) => ReactNode;
  }[] = [
    {
      id: "kantor",
      label: "Kantor",
      icon: Building2,
      badge: () =>
        visibleApprovals.length > 0 ? (
          <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
            {visibleApprovals.length}
          </span>
        ) : workingAgentCount > 0 ? (
          <span className="size-2 animate-pulse rounded-full bg-blue-500" title="Agen sedang bekerja" />
        ) : undefined,
    },
    {
      id: "materi",
      label: listing ? "Hasil Kerja" : "Listing Baru",
      icon: listing ? FileText : Home,
      badge: () =>
        hasDraftWork ? (
          <span className="size-2 rounded-full bg-amber-500" title="Ada draf menunggu persetujuan" />
        ) : undefined,
    },
    {
      id: "pembeli",
      label: "Calon Pembeli",
      icon: MessageSquare,
      badge: (active) =>
        isFree ? (
          <Lock className={`size-3.5 ${active ? "text-brand-200" : "text-slate-400 dark:text-slate-500"}`} />
        ) : urgentLeadsCount > 0 ? (
          <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
            {urgentLeadsCount}
          </span>
        ) : state.leads.length > 0 ? (
          <span
            className={`text-[11px] font-medium tabular-nums ${
              active ? "text-brand-200" : "text-slate-400 dark:text-slate-500"
            }`}
          >
            {state.leads.length}
          </span>
        ) : undefined,
    },
    {
      id: "log",
      label: "Log Aktivitas",
      icon: Activity,
      badge: (active) =>
        state.log.length > 0 ? (
          <span
            className={`text-[11px] font-medium tabular-nums ${
              active ? "text-brand-200" : "text-slate-400 dark:text-slate-500"
            }`}
          >
            {state.log.length}
          </span>
        ) : undefined,
    },
  ];

  const pageHeader: Record<Page, { title: string; subtitle: string }> = {
    kantor: {
      title: "Kantor Virtual",
      subtitle:
        visibleApprovals.length > 0
          ? `${activeAgentCount} dari ${state.agents.length} agen aktif · ${visibleApprovals.length} perlu keputusan Anda`
          : `${activeAgentCount} dari ${state.agents.length} agen aktif`,
    },
    materi: {
      title: listing ? "Hasil Kerja" : "Listing Baru",
      subtitle: listing
        ? `${listing.title} · ${listing.location}`
        : "Tempel info properti dan unggah foto untuk mulai",
    },
    pembeli: {
      title: "Calon Pembeli",
      subtitle: isFree
        ? "Tersedia pada Paket Pro"
        : state.leads.length > 0
          ? `${state.leads.length} percakapan${urgentLeadsCount > 0 ? ` · ${urgentLeadsCount} perlu perhatian` : ""}`
          : "Belum ada percakapan masuk",
    },
    log: {
      title: "Log Aktivitas",
      subtitle: `${state.log.length} catatan aktivitas agen`,
    },
  };

  const hasChannels =
    state.integrations.whatsapp || Boolean(state.integrations.telegramBot) || state.integrations.metaAds;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
        <Logo className="h-7" />
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Tutup menu"
          className="grid size-8 cursor-pointer place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Ringkasan listing aktif */}
      {listing && (
        <div className="p-3">
          <button
            type="button"
            onClick={() => openPage("materi")}
            className="w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-brand-400 dark:border-slate-800 dark:bg-slate-800 dark:hover:border-brand-500"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Listing aktif</div>
            <div className="mt-0.5 truncate text-[13px] font-semibold text-slate-900 dark:text-slate-100">
              {listing.title}
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex min-w-0 items-center gap-1 truncate text-slate-500 dark:text-slate-400">
                <MapPin className="size-3 shrink-0 text-brand-600 dark:text-brand-400" />
                <span className="truncate">{listing.location}</span>
              </span>
              {listing.price && (
                <span className="shrink-0 font-semibold text-brand-700 tabular-nums dark:text-brand-400">
                  {formatRupiahShort(listing.price)}
                </span>
              )}
            </div>
          </button>
        </div>
      )}

      {/* Menu navigasi utama & kanal aktif */}
      <div className={`flex-1 overflow-y-auto px-3 ${listing ? "py-1" : "py-3"}`}>
        <nav aria-label="Menu utama" className="space-y-1">
          {navItems.map(({ id, label, icon: Icon, badge }) => {
            const active = page === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => openPage(id)}
                aria-current={active ? "page" : undefined}
                className={`flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-[13px] font-medium transition ${
                  active
                    ? "bg-brand-700 text-white dark:bg-brand-500"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                }`}
              >
                <Icon className={`size-4 shrink-0 ${active ? "text-white" : "text-slate-400 dark:text-slate-500"}`} />
                <span className="flex-1 truncate text-left">{label}</span>
                {badge?.(active)}
              </button>
            );
          })}
        </nav>

        <div className="mt-5 space-y-2 border-t border-slate-100 px-1 pt-4 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs">
            <span
              title={connected ? "Tersambung ke server kantor" : "Koneksi terputus, menyambung ulang"}
              className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300"
            >
              {connected ? (
                <span className="size-2 rounded-full bg-brand-500" />
              ) : (
                <Loader2 className="size-3.5 animate-spin text-amber-500" />
              )}
              {connected ? "Kantor online" : "Menyambung…"}
            </span>
          </div>

          {hasChannels && (
            <div className="flex flex-wrap gap-1.5">
              {state.integrations.telegramBot && (
                <ChannelLink
                  icon={<Send className="size-3" />}
                  label="Telegram · QR"
                  title={`@${state.integrations.telegramBot} · buka QR untuk chat`}
                  href="/api/office/telegram"
                />
              )}
              {state.integrations.whatsapp && (
                <ChannelLink
                  icon={<MessageCircle className="size-3" />}
                  label="WhatsApp"
                  title="WhatsApp tersambung"
                />
              )}
              {state.integrations.metaAds && (
                <ChannelLink
                  icon={<Megaphone className="size-3" />}
                  label={state.metaAds?.status === "active" ? "Iklan tayang" : "Meta Ads"}
                  title="Kampanye Meta Ads"
                  href={state.metaAds?.url}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 transition-colors lg:h-screen lg:overflow-hidden dark:bg-slate-950 dark:text-slate-100">
      {/* Sidebar desktop */}
      <aside className="hidden w-56 shrink-0 border-r border-slate-200 lg:block dark:border-slate-800">
        {sidebarContent}
      </aside>

      {/* Sidebar mobile */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 bg-white lg:hidden dark:bg-slate-900">
          {sidebarContent}
        </div>
      )}

      {/* Area kerja utama */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 lg:px-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu"
              className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="size-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {pageHeader[page].title}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block dark:text-slate-400">
                {pageHeader[page].subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {page === "kantor" && (
              <button
                type="button"
                onClick={toggle3D}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {hide3D ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                <span>{hide3D ? "Tampilkan 3D" : "Sembunyikan 3D"}</span>
              </button>
            )}

            {page === "pembeli" && !isFree && canChat && actions?.sendChat && (
              <>
                {actions.skipDays && state.leads.length > 0 && (
                  <button
                    type="button"
                    onClick={() => actions.skipDays(3)}
                    title="Simulasi waktu berjalan 3 hari untuk melihat follow-up otomatis"
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium whitespace-nowrap text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <FastForward className="size-3.5" />
                    <span>
                      +3 hari{state.dayOffset > 0 ? ` (H+${state.dayOffset})` : ""}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setComposingNewLead(true)}
                  title="Ketik chat sebagai pembeli baru"
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-brand-700 px-3 text-xs font-semibold whitespace-nowrap text-white transition hover:bg-brand-800 dark:bg-brand-500 dark:hover:bg-brand-600"
                >
                  <Plus className="size-3.5" />
                  <span>Chat baru</span>
                </button>
              </>
            )}

            {(page === "kantor" || (page === "pembeli" && !isFree && canChat && actions?.sendChat)) && (
              <div className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-800" />
            )}
            <ThemeToggle />
            <AccountMenu
              bossName={state.bossName}
              account={account}
              plan={plan}
              onSwitchPlan={onSwitchPlan}
              onLogout={onLogout}
              onReset={reset}
            />
          </div>
        </header>

        {error && (
          <div className="shrink-0 bg-red-600 text-white dark:bg-red-700">
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs lg:px-6">
              <span className="flex items-center gap-2 font-medium">
                <AlertTriangle className="size-4 shrink-0" />
                <span>{error}</span>
              </span>
              <button
                type="button"
                onClick={onDismissError}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 font-medium transition hover:bg-red-700 dark:hover:bg-red-800"
              >
                <X className="size-3.5" />
                <span>Tutup</span>
              </button>
            </div>
          </div>
        )}

        <main
          className={`min-h-0 flex-1 p-4 lg:p-5 ${
            page === "materi" || page === "kantor" ? "overflow-y-auto" : "lg:overflow-hidden"
          }`}
        >
          {page === "kantor" && (
            <div className="space-y-5 pb-4">
              <AgentRoom
                agents={state.agents}
                approvals={state.approvals}
                log={state.log}
                onDecide={actions?.decide}
                plan={plan}
                selectedAgentId={selectedAgentId}
                onSelectAgent={setSelectedAgentId}
                onInspectApproval={inspectApproval}
                hasListing={Boolean(listing)}
                onStartListing={() => openPage("materi")}
              />
              {!hide3D && (
                <Office3DPanel
                  agents={state.agents}
                  plan={plan}
                  log={state.log}
                  selectedId={selectedAgentId}
                  onSelect={setSelectedAgentId}
                  showInfoCard={false}
                  className="h-[440px] lg:h-[540px] xl:h-[600px]"
                />
              )}
            </div>
          )}

          {page === "materi" && (
            <div className="mx-auto max-w-6xl pb-6">
              <WorkOutput
                listing={listing}
                brief={state.brief}
                brochure={state.brochure}
                video={state.video}
                report={state.report}
                approvals={state.approvals}
                onDecide={actions?.decide}
                canReport={state.leads.length > 0}
                onMakeReport={actions?.makeReport}
                onChooseDesign={actions?.chooseDesign}
                onRevise={actions?.revise}
                onSelectLead={openLeadChat}
                onSubmitListing={actions?.submitListing}
                activeTab={workTab}
                onTabChange={setWorkTab}
                plan={plan}
                onSwitchToPro={switchToPro}
              />
            </div>
          )}

          {page === "pembeli" && (
            <Leads
              leads={state.leads}
              notifications={state.notifications}
              bossName={state.bossName}
              selectedId={selectedLeadId}
              onSelect={setSelectedLeadId}
              onSend={actions?.sendChat}
              dayOffset={state.dayOffset}
              canChat={canChat}
              composingNew={composingNewLead}
              onComposingChange={setComposingNewLead}
              locked={isFree}
              onSwitchToPro={switchToPro}
              reports={state.reports ?? (state.report ? [state.report] : [])}
              reportHour={state.reportHour}
              managerAgent={state.agents.find((a) => a.id === "manajer")}
              onMakeReport={actions?.makeReport}
            />
          )}

          {page === "log" && <ActivityLog entries={state.log} />}
        </main>
      </div>
    </div>
  );
}
