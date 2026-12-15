"use client";

import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useDemoAccount } from "@/lib/office/demo-auth";
import type { OfficeState } from "@/lib/office/types";
import { Dashboard, type OfficeActions } from "./Dashboard";
import { LoginScreen } from "./LoginScreen";
import { Logo } from "./Logo";

type ApiResult = { ok: boolean; error?: string; leadId?: string };

function Splash({ text }: { text: string }) {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-50 p-6 dark:bg-slate-950">
      <div className="flex flex-col items-center gap-4">
        <Logo className="h-9" />
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <Loader2 className="size-4 animate-spin text-brand-600 dark:text-brand-400" />
          {text}
        </div>
      </div>
    </div>
  );
}

/** Menyambungkan tampilan ke "papan kerja" di server: menerima perubahan lewat SSE, mengirim aksi lewat POST. */
export function OfficeApp() {
  const { hydrated, account, users, login, switchPlan, logout } = useDemoAccount();
  const [state, setState] = useState<OfficeState>();
  const [connected, setConnected] = useState(true);
  const [error, setError] = useState<string>();

  // Tetap terhubung ke SSE walau pengguna keluar/ganti akun agar data dan polling Telegram tidak terganggu.
  useEffect(() => {
    const events = new EventSource("/api/office/stream");
    events.onmessage = (e) => {
      setState(JSON.parse(e.data) as OfficeState);
      setConnected(true);
    };
    events.onerror = () => setConnected(false);
    return () => events.close();
  }, []);

  const post = useCallback(async (body: object): Promise<ApiResult> => {
    try {
      const res = await fetch("/api/office", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as ApiResult;
      if (!data.ok) setError(data.error ?? "Terjadi kesalahan.");
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      return { ok: false, error: message };
    }
  }, []);

  const actions = useMemo<OfficeActions>(
    () => ({
      decide: (approvalId, approved, feedback) =>
        void post({ type: "decide", approvalId, approved, ...(feedback ? { feedback } : {}) }),
      chooseDesign: (option) => void post({ type: "design", option }),
      revise: async (text) => (await post({ type: "revise", text })).ok,
      submitListing: async (listing) => {
        await post({ type: "listing", listing });
      },
      sendChat: async ({ as, leadId, name, text }) => {
        const result = await post(as === "boss" ? { type: "boss", leadId, text } : { type: "buyer", leadId, name, text });
        return result.leadId;
      },
      skipDays: (days) => void post({ type: "skip", days }),
      makeReport: async () => {
        await post({ type: "report" });
      },
      reset: () => void post({ type: "reset" }),
    }),
    [post],
  );

  if (!hydrated) return <Splash text="Memuat Griyamatiq…" />;

  if (!account) {
    return (
      <LoginScreen
        onLogin={login}
        users={users}
        activeListingTitle={state?.listing?.title}
        activeLeadCount={state?.leads.length ?? 0}
        connected={connected}
      />
    );
  }

  if (!state) return <Splash text="Menyiapkan ruang kerja AI…" />;

  return (
    <Dashboard
      state={state}
      actions={actions}
      connected={connected}
      error={error}
      onDismissError={() => setError(undefined)}
      account={account}
      onSwitchPlan={switchPlan}
      onLogout={logout}
    />
  );
}
