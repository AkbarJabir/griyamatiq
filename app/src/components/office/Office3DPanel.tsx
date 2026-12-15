"use client";

import { Loader2 } from "lucide-react";
import dynamic from "next/dynamic";
import type { DemoPlan } from "@/lib/office/demo-auth";
import type { Agent, AgentId, LogEntry } from "@/lib/office/types";

const Office3D = dynamic(() => import("./Office3D").then((m) => m.Office3D), {
  ssr: false,
  loading: () => (
    <div className="grid h-full min-h-[380px] place-items-center rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <span className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <Loader2 className="size-4 animate-spin text-brand-600 dark:text-brand-400" />
        Memuat kantor 3D…
      </span>
    </div>
  ),
});

export function Office3DPanel({
  agents,
  plan,
  log,
  selectedId,
  onSelect,
  showInfoCard = false,
  className = "h-[400px] lg:h-full",
}: {
  agents: Agent[];
  plan: DemoPlan;
  log: LogEntry[];
  selectedId?: AgentId;
  onSelect?: (id?: AgentId) => void;
  showInfoCard?: boolean;
  className?: string;
}) {
  return (
    <Office3D
      agents={agents}
      plan={plan}
      log={log}
      selectedId={selectedId}
      onSelect={onSelect}
      showInfoCard={showInfoCard}
      className={className}
    />
  );
}
