"use client";

import { Activity, AlertTriangle } from "lucide-react";
import { useState } from "react";
import type { LogEntry } from "@/lib/office/types";
import { actorMeta, type ActorKey } from "./icons";

const ACTOR_FILTERS: ActorKey[] = ["desainer", "video", "cs", "kualifikasi", "manajer", "bos", "sistem"];

export function ActivityLog({ entries }: { entries: LogEntry[] }) {
  const [filter, setFilter] = useState<ActorKey | "all">("all");
  const reversed = [...entries].reverse();
  const visible = filter === "all" ? reversed : reversed.filter((e) => e.actor === filter);

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
            filter === "all"
              ? "bg-brand-700 text-white dark:bg-brand-500"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
        >
          Semua
          <span className={`tabular-nums ${filter === "all" ? "text-brand-200" : "text-slate-400 dark:text-slate-500"}`}>
            {entries.length}
          </span>
        </button>
        {ACTOR_FILTERS.map((actor) => {
          const count = entries.filter((e) => e.actor === actor).length;
          if (count === 0) return null;
          const meta = actorMeta[actor];
          const Icon = meta.Icon;
          const active = filter === actor;
          return (
            <button
              key={actor}
              type="button"
              onClick={() => setFilter(actor)}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
                active
                  ? "bg-brand-700 text-white dark:bg-brand-500"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className={`size-3.5 ${active ? "text-white" : meta.text}`} />
              {meta.label}
              <span className="tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {visible.length === 0 ? (
          <div className="grid h-64 place-items-center p-6 text-center">
            <div>
              <Activity className="mx-auto mb-2 size-6 text-slate-300 dark:text-slate-600" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Belum ada aktivitas tercatat. Setiap langkah agen akan tampil secara real-time di sini.
              </p>
            </div>
          </div>
        ) : (
          <ol className="divide-y divide-slate-100 dark:divide-slate-800">
            {visible.map((entry, i) => {
              const meta = actorMeta[entry.actor];
              const Icon = meta.Icon;
              const isError = entry.text.startsWith("Gagal:");

              return (
                <li
                  key={`${entry.at}-${i}`}
                  className="grid grid-cols-[3.25rem_8.5rem_1fr] items-start gap-3 px-4 py-2.5 text-xs leading-5 transition hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums dark:text-slate-500">{entry.at}</span>
                  <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                    <Icon className={`size-3.5 shrink-0 ${meta.text}`} />
                    <span className="truncate">{meta.label}</span>
                  </span>
                  <span
                    className={
                      isError
                        ? "inline-flex items-start gap-1.5 font-medium text-red-700 dark:text-red-400"
                        : "text-slate-700 dark:text-slate-300"
                    }
                  >
                    {isError && <AlertTriangle className="mt-[3px] size-3.5 shrink-0" />}
                    {entry.text}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
