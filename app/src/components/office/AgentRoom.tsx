"use client";

import { ArrowRight, Check, Lock, Plus, X } from "lucide-react";
import { useState } from "react";
import { isAgentLocked, type DemoPlan } from "@/lib/office/demo-auth";
import type { Agent, AgentId, AgentStatus, Approval, LogEntry } from "@/lib/office/types";
import { actorMeta } from "./icons";

const statusStyle: Record<AgentStatus, { label: string; dot: string; text: string }> = {
  working: { label: "Bekerja", dot: "bg-blue-500 animate-pulse", text: "text-blue-700 dark:text-blue-300" },
  online: { label: "Online", dot: "bg-emerald-500", text: "text-emerald-700 dark:text-emerald-400" },
  done: { label: "Selesai", dot: "bg-emerald-500", text: "text-slate-500 dark:text-slate-400" },
  idle: { label: "Menunggu", dot: "bg-slate-300 dark:bg-slate-600", text: "text-slate-400 dark:text-slate-500" },
  needs_approval: { label: "Perlu persetujuan", dot: "bg-amber-500", text: "text-amber-700 dark:text-amber-400" },
};

export function ApprovalCard({
  approval,
  onDecide,
  onInspect,
  inspectLabel,
}: {
  approval: Approval;
  onDecide?: (id: string, approved: boolean, feedback?: string) => void;
  onInspect?: () => void;
  inspectLabel?: string;
}) {
  const [feedback, setFeedback] = useState("");
  const meta = actorMeta[approval.from];
  const Icon = meta.Icon;
  const canRevise = approval.kind === "brosur" || approval.kind === "video";
  const note = feedback.trim();

  return (
    <div className="rounded-xl border border-l-4 border-slate-200 border-l-amber-500 bg-white p-3.5 dark:border-slate-700 dark:border-l-amber-500 dark:bg-slate-900">
      <div className="flex items-start gap-3">
        <div className={`grid size-8 shrink-0 place-items-center rounded-lg ${meta.iconBox}`}>
          <Icon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">{approval.title}</div>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{approval.text}</p>

          {canRevise && (
            <input
              type="text"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              maxLength={300}
              placeholder="Catatan revisi (opsional), mis. warna lebih cerah"
              aria-label="Catatan revisi (opsional)"
              className="mt-2.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-100 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400"
            />
          )}

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onDecide?.(approval.id, true)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-brand-700 px-3 text-xs font-semibold text-white transition hover:bg-brand-800 dark:bg-brand-500 dark:text-white dark:hover:bg-brand-600"
            >
              <Check className="size-3.5" />
              Setujui
            </button>
            <button
              type="button"
              onClick={() => {
                onDecide?.(approval.id, false, canRevise ? note || undefined : undefined);
                setFeedback("");
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <X className="size-3.5" />
              {canRevise && note ? "Tolak & revisi" : "Tolak"}
            </button>
            {onInspect && inspectLabel && (
              <button
                type="button"
                onClick={onInspect}
                className="ml-auto inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-medium text-brand-700 transition hover:bg-slate-100 dark:text-brand-400 dark:hover:bg-slate-800"
              >
                {inspectLabel}
                <ArrowRight className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AgentCard({
  agent,
  locked = false,
  selected = false,
  onSelect,
}: {
  agent: Agent;
  locked?: boolean;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const meta = actorMeta[agent.id];
  const Icon = meta.Icon;
  const style = statusStyle[agent.status];

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`relative flex w-full cursor-pointer flex-col justify-between overflow-hidden rounded-xl border bg-white p-3.5 text-left transition dark:bg-slate-900 ${
        selected
          ? "border-accent ring-1 ring-accent"
          : "border-slate-200 hover:border-brand-500 dark:border-slate-800 dark:hover:border-brand-400"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div
          className={`grid size-8 shrink-0 place-items-center rounded-lg ${
            locked ? "bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500" : meta.iconBox
          }`}
        >
          <Icon className="size-4" />
        </div>
        {locked ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
            <Lock className="size-3" />
            Pro
          </span>
        ) : (
          <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${style.text}`}>
            <span className={`size-1.5 rounded-full ${style.dot}`} />
            {agent.status === "working" ? `${agent.progress ?? 0}%` : style.label}
          </span>
        )}
      </div>

      <div className="mt-2.5 min-w-0">
        <div
          className={`truncate text-[13px] font-semibold ${
            locked ? "text-slate-500 dark:text-slate-400" : "text-slate-900 dark:text-slate-100"
          }`}
        >
          {agent.name}
        </div>
        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
          {locked ? "Aktif di Paket Pro" : agent.task}
        </p>
      </div>

      {!locked && agent.status === "working" && (
        <div className="absolute inset-x-0 bottom-0 h-1 bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full bg-brand-600 transition-all duration-500 dark:bg-brand-400"
            style={{ width: `${agent.progress ?? 30}%` }}
          />
        </div>
      )}
    </button>
  );
}

export function AgentRoom({
  agents,
  approvals,
  log = [],
  onDecide,
  plan = "pro",
  selectedAgentId,
  onSelectAgent,
  onInspectApproval,
  hasListing = true,
  onStartListing,
}: {
  agents: Agent[];
  approvals: Approval[];
  log?: LogEntry[];
  onDecide?: (id: string, approved: boolean, feedback?: string) => void;
  plan?: DemoPlan;
  selectedAgentId?: AgentId;
  onSelectAgent?: (id?: AgentId) => void;
  onInspectApproval?: (approval: Approval) => void;
  hasListing?: boolean;
  onStartListing?: () => void;
}) {
  const unlockedAgents = agents.filter((a) => !isAgentLocked(plan, a.id));
  const activeCount = unlockedAgents.filter((a) => a.status !== "idle").length;
  const visibleApprovals = approvals.filter((a) => !isAgentLocked(plan, a.from));
  const selectedAgent = agents.find((a) => a.id === selectedAgentId);
  const selectedLocked = selectedAgent ? isAgentLocked(plan, selectedAgent.id) : false;
  const selectedActivity = selectedAgent
    ? log.filter((entry) => entry.actor === selectedAgent.id).slice(-3).reverse()
    : [];

  const inspectLabelOf = (approval: Approval) =>
    approval.kind === "brosur" ? "Lihat brosur" : approval.kind === "video" ? "Lihat video" : undefined;

  return (
    <div className="space-y-4">
      {!hasListing && onStartListing && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">Belum ada listing aktif</div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Masukkan data properti terlebih dahulu agar para agen AI mulai bekerja membuat brosur, video, dan melayani pembeli.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartListing}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-brand-700 px-4 text-xs font-semibold text-white transition hover:bg-brand-800 dark:bg-brand-500 dark:hover:bg-brand-600"
          >
            <Plus className="size-4" />
            Buat Listing Baru
          </button>
        </div>
      )}

      {visibleApprovals.length > 0 && (
        <section aria-label="Perlu keputusan Anda" className="space-y-2.5">
          <div className="flex items-center gap-2 px-0.5">
            <span className="size-2 rounded-full bg-amber-500" />
            <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-200">Perlu keputusan Anda</h2>
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
              {visibleApprovals.length}
            </span>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {visibleApprovals.map((approval) => (
              <ApprovalCard
                key={approval.id}
                approval={approval}
                onDecide={onDecide}
                onInspect={onInspectApproval && inspectLabelOf(approval) ? () => onInspectApproval(approval) : undefined}
                inspectLabel={inspectLabelOf(approval)}
              />
            ))}
          </div>
        </section>
      )}

      <section aria-label="Tim Agen" className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-200">Tim Agen</h2>
          <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            {plan === "free" ? `${unlockedAgents.length}/${agents.length} aktif` : `${activeCount}/${agents.length} aktif`}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          {agents.map((agent) => {
            const isSelected = agent.id === selectedAgentId;
            return (
              <AgentCard
                key={agent.id}
                agent={agent}
                locked={isAgentLocked(plan, agent.id)}
                selected={isSelected}
                onSelect={() => onSelectAgent?.(isSelected ? undefined : agent.id)}
              />
            );
          })}
        </div>

        {selectedAgent && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{selectedAgent.name}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">· {selectedAgent.role}</span>
                  {!selectedLocked && (
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${statusStyle[selectedAgent.status].text}`}>
                      <span className={`size-1.5 rounded-full ${statusStyle[selectedAgent.status].dot}`} />
                      {statusStyle[selectedAgent.status].label}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {selectedLocked ? "Upgrade ke Paket Pro untuk mengaktifkan agen ini." : selectedAgent.task}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectAgent?.(undefined)}
                aria-label="Tutup detail agen"
                className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="size-4" />
              </button>
            </div>

            {!selectedLocked && selectedActivity.length > 0 && (
              <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                <div className="mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">Aktivitas terbaru</div>
                <ul className="space-y-1">
                  {selectedActivity.map((entry, i) => (
                    <li key={`${entry.at}-${i}`} className="flex gap-2.5 text-xs leading-snug">
                      <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                        {entry.at}
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">{entry.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
