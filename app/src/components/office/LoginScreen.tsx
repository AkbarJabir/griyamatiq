"use client";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  UserPlus,
} from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  authenticateUser,
  deleteLocalUser,
  DEMO_ACCOUNTS,
  DEMO_DEFAULT_PASSWORD,
  passwordStrength,
  registerUser,
  resetLocalPassword,
  type DemoAccount,
  type DemoPlan,
  type StoredUser,
} from "@/lib/office/demo-auth";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

const FREE_ACTIVE = ["Desainer Grafis"];
const PRO_ONLY = ["Editor Video", "Agen CS", "Agen Kualifikasi", "Agen Manajer"];

const WORKFLOW_STEPS = [
  { step: "01", title: "Brief & Brosur", desc: "Desainer membaca foto & info listing menjadi 2 pilihan brosur." },
  { step: "02", title: "Video Promosi", desc: "Editor Video menyusun klip, peta lokasi, dan narasi suara otomatis." },
  { step: "03", title: "CS & Kualifikasi", desc: "Balas calon pembeli via WhatsApp/Telegram lalu pilah prioritasnya." },
  { step: "04", title: "Laporan Manajer", desc: "Prioritas pembeli harian & masukan optimasi materi iklan." },
];

type AuthMode = "login" | "register" | "reset";

const inputBaseClass =
  "w-full rounded-lg border border-slate-200 bg-white py-2.5 text-[13px] text-slate-900 placeholder:text-slate-400 transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-brand-400 dark:focus:ring-brand-900";

export function LoginScreen({
  onLogin,
  users,
  activeListingTitle,
  activeLeadCount = 0,
  connected = true,
}: {
  onLogin: (account: DemoAccount) => void;
  users: StoredUser[];
  activeListingTitle?: string;
  activeLeadCount?: number;
  connected?: boolean;
}) {
  const [mode, setMode] = useState<AuthMode>("login");

  // State form Masuk
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loginError, setLoginError] = useState<{ code: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // State form Daftar
  const [regName, setRegName] = useState("");
  const [regAgency, setRegAgency] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirm, setRegConfirm] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regPlan, setRegPlan] = useState<DemoPlan>("pro");
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [regError, setRegError] = useState<{ code: string; message: string } | null>(null);

  // State form Reset Sandi Lokal
  const [resetEmail, setResetEmail] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const regStrength = passwordStrength(regPassword);
  const resetStrength = passwordStrength(resetPassword);
  const confirmMismatch = Boolean(regConfirm) && regPassword !== regConfirm;
  const resetMismatch = Boolean(resetConfirm) && resetPassword !== resetConfirm;

  function switchMode(next: AuthMode) {
    setMode(next);
    setLoginError(null);
    setRegError(null);
    setResetError(null);
    if (next !== "login") setNotice(null);
  }

  function quickLogin(plan: DemoPlan) {
    setLoginError(null);
    onLogin({ ...DEMO_ACCOUNTS[plan], remember: rememberMe });
  }

  function fillLoginFromUser(user: StoredUser) {
    setMode("login");
    setLoginEmail(user.email);
    setLoginPassword(user.password);
    setLoginError(null);
    setNotice(`Kredensial ${user.name} diisi. Klik tombol Masuk untuk melanjutkan.`);
  }

  function submitLogin(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    const result = authenticateUser({
      email: loginEmail,
      password: loginPassword,
      remember: rememberMe,
    });
    if (!result.ok) {
      setLoginError({ code: result.code, message: result.error });
      return;
    }
    setLoginError(null);
    onLogin(result.account);
  }

  function submitRegister(e: FormEvent) {
    e.preventDefault();
    const result = registerUser({
      name: regName,
      agency: regAgency,
      email: regEmail,
      password: regPassword,
      confirmPassword: regConfirm,
      plan: regPlan,
      acceptedTerms,
      remember: rememberMe,
    });
    if (!result.ok) {
      setRegError({ code: result.code, message: result.error });
      return;
    }
    setRegError(null);
    onLogin(result.account);
  }

  function submitReset(e: FormEvent) {
    e.preventDefault();
    const result = resetLocalPassword({
      email: resetEmail,
      newPassword: resetPassword,
      confirmPassword: resetConfirm,
    });
    if (!result.ok) {
      setResetError(result.error);
      return;
    }
    setResetError(null);
    setLoginEmail(resetEmail.trim().toLowerCase());
    setLoginPassword("");
    setResetPassword("");
    setResetConfirm("");
    setNotice(result.message);
    setMode("login");
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-5 py-6 sm:px-6 lg:py-8">
        <header className="flex items-center justify-between gap-4">
          <Logo className="h-8" />
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600 sm:inline-flex dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <span className={`size-2 rounded-full ${connected ? "bg-brand-500" : "bg-amber-500 animate-pulse"}`} />
              {connected ? "Server kantor online" : "Menyambung server…"}
            </span>
            <ThemeToggle />
          </div>
        </header>

        <div className="my-auto grid items-start gap-8 py-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-10">
          {/* Kolom kiri: Informasi produk, status sesi aktif, dan tombol masuk cepat paket */}
          <div className="space-y-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-brand-400">
                <Sparkles className="size-3.5" />
                Kantor Virtual AI · Pemasaran Properti
              </span>
              <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                Kelola pemasaran listing bersama lima agen AI
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                Masuk dengan akun terdaftar, daftar akun baru di browser ini, atau coba langsung lewat akses cepat Paket
                Gratis dan Paket Pro.
              </p>
            </div>

            {activeListingTitle && (
              <div className="flex items-start gap-3 rounded-xl border border-l-4 border-slate-200 border-l-brand-600 bg-white px-4 py-3 text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:border-l-brand-500 dark:bg-slate-900 dark:text-slate-200">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-600 dark:text-brand-400" />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Sesi kantor sedang berjalan: {activeListingTitle}
                  </div>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                    {activeLeadCount > 0 ? `${activeLeadCount} percakapan pembeli aktif. ` : ""}
                    Masuk, daftar, atau berganti akun tidak menghapus data listing, brosur, video, chat, maupun polling
                    Telegram.
                  </p>
                </div>
              </div>
            )}

            <div>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                  Masuk Cepat Demo (1 Klik)
                </h2>
                <span className="text-[11px] text-slate-400 dark:text-slate-500">Bandingkan akses Gratis vs Pro</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <PlanCard
                  name="Gratis"
                  note="1 dari 5 agen"
                  description="Cocok untuk mencoba pembuatan brief kreatif dan brosur otomatis."
                  agents={[
                    ...FREE_ACTIVE.map((n) => ({ name: n, on: true })),
                    ...PRO_ONLY.map((n) => ({ name: n, on: false })),
                  ]}
                  action="Masuk Paket Gratis"
                  onClick={() => quickLogin("free")}
                />
                <PlanCard
                  featured
                  name="Pro"
                  note="Semua 5 agen"
                  description="Akses penuh brosur, video promosi, CS, kualifikasi, hingga laporan manajer."
                  agents={[...FREE_ACTIVE, ...PRO_ONLY].map((n) => ({ name: n, on: true }))}
                  action="Masuk Paket Pro"
                  onClick={() => quickLogin("pro")}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                  Alur Kerja di Dalam Kantor
                </h2>
                <span className="text-[11px] text-slate-400 dark:text-slate-500">Otomatis & real-time</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {WORKFLOW_STEPS.map((item) => (
                  <div
                    key={item.step}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-brand-600 dark:text-brand-400">
                        {item.step}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{item.title}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Kolom kanan: Kartu autentikasi tersusun ke bawah (Masuk / Daftar / Reset Sandi) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            {mode !== "reset" ? (
              <div
                role="tablist"
                aria-label="Pilihan autentikasi"
                className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "login"}
                  onClick={() => switchMode("login")}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                    mode === "login"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <KeyRound className="size-3.5" />
                  Masuk
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "register"}
                  onClick={() => switchMode("register")}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                    mode === "register"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <UserPlus className="size-3.5" />
                  Daftar Akun
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => switchMode("login")}
                className="mb-4 inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <ArrowLeft className="size-3.5" />
                Kembali ke halaman Masuk
              </button>
            )}

            {mode === "login" && (
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Masuk ke akun Anda</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Gunakan akun demo bawaan atau akun yang sudah Anda daftarkan di browser ini.
                </p>

                {notice && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-l-4 border-slate-200 border-l-emerald-600 bg-white px-3 py-2.5 text-xs text-slate-700 dark:border-slate-700 dark:border-l-emerald-500 dark:bg-slate-800 dark:text-slate-200">
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{notice}</span>
                  </div>
                )}

                {loginError && (
                  <div className="mt-4 rounded-xl border border-l-4 border-slate-200 border-l-red-600 bg-white px-3 py-2.5 text-xs text-red-700 dark:border-slate-700 dark:border-l-red-500 dark:bg-slate-800 dark:text-red-300">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                      <span>{loginError.message}</span>
                    </div>
                    {loginError.code === "not_found" && (
                      <button
                        type="button"
                        onClick={() => {
                          setRegEmail(loginEmail.trim());
                          switchMode("register");
                        }}
                        className="mt-2 inline-flex cursor-pointer items-center gap-1 font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-800 dark:text-brand-300"
                      >
                        Daftar akun dengan email ini
                        <ArrowRight className="size-3" />
                      </button>
                    )}
                  </div>
                )}

                <form onSubmit={submitLogin} className="mt-5 space-y-4">
                  <FieldLabel label="Alamat Email" htmlFor="login-email">
                    <div className="relative">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="login-email"
                        type="email"
                        value={loginEmail}
                        onChange={(e) => {
                          setLoginEmail(e.target.value);
                          if (loginError) setLoginError(null);
                        }}
                        placeholder="nama@properti.id"
                        autoComplete="username"
                        className={`${inputBaseClass} pr-3 pl-9`}
                      />
                    </div>
                  </FieldLabel>

                  <FieldLabel label="Kata Sandi" htmlFor="login-password">
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="login-password"
                        type={showLoginPassword ? "text" : "password"}
                        value={loginPassword}
                        onChange={(e) => {
                          setLoginPassword(e.target.value);
                          if (loginError) setLoginError(null);
                        }}
                        placeholder="Masukkan kata sandi"
                        autoComplete="current-password"
                        className={`${inputBaseClass} pr-10 pl-9`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((v) => !v)}
                        aria-label={showLoginPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showLoginPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </FieldLabel>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label className="flex cursor-pointer items-center gap-2 text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="size-3.5 rounded border-slate-300 accent-brand-700"
                      />
                      <span>Ingat saya di browser ini</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(loginEmail.trim());
                        switchMode("reset");
                      }}
                      className="cursor-pointer font-medium text-brand-700 hover:underline dark:text-brand-400"
                    >
                      Lupa kata sandi?
                    </button>
                  </div>

                  <button
                    type="submit"
                    className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 text-[13px] font-semibold text-white transition hover:bg-brand-800 dark:bg-brand-500 dark:hover:bg-brand-600"
                  >
                    Masuk ke Kantor Virtual
                    <ArrowRight className="size-4" />
                  </button>
                </form>

                {/* Daftar akun tersimpan lokal & preset untuk memudahkan pengisian cepat */}
                <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                      Akun Tersimpan ({users.length})
                    </span>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      Sandi demo: <code className="font-mono text-slate-600 dark:text-slate-300">{DEMO_DEFAULT_PASSWORD}</code>
                    </span>
                  </div>

                  <ul className="max-h-48 space-y-2 overflow-y-auto pr-0.5">
                    {users.map((user) => (
                      <li
                        key={user.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800"
                      >
                        <button
                          type="button"
                          onClick={() => fillLoginFromUser(user)}
                          className="min-w-0 flex-1 cursor-pointer text-left"
                          title="Klik untuk mengisi email & kata sandi ke form"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                              {user.name}
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                                user.plan === "pro"
                                  ? "bg-brand-700 text-white dark:bg-brand-500"
                                  : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                              }`}
                            >
                              {user.plan === "pro" ? "Pro" : "Gratis"}
                            </span>
                          </div>
                          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {user.email}
                            {user.agency ? ` · ${user.agency}` : ""}
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => fillLoginFromUser(user)}
                            className="cursor-pointer rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            Isi
                          </button>
                          {!user.preset && (
                            <button
                              type="button"
                              onClick={() => deleteLocalUser(user.email)}
                              aria-label={`Hapus akun ${user.email}`}
                              title="Hapus akun lokal ini"
                              className="cursor-pointer rounded-md p-1 text-slate-400 transition hover:bg-slate-200 hover:text-red-600 dark:hover:bg-slate-700 dark:hover:text-red-400"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  Belum punya akun?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("register")}
                    className="cursor-pointer font-semibold text-brand-700 hover:underline dark:text-brand-400"
                  >
                    Daftar sekarang
                  </button>
                </p>
              </div>
            )}

            {mode === "register" && (
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Buat akun kantor baru</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Akun disimpan secara lokal di browser ini untuk keperluan demo tanpa database.
                </p>

                {regError && (
                  <div className="mt-4 rounded-xl border border-l-4 border-slate-200 border-l-red-600 bg-white px-3 py-2.5 text-xs text-red-700 dark:border-slate-700 dark:border-l-red-500 dark:bg-slate-800 dark:text-red-300">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                      <span>{regError.message}</span>
                    </div>
                    {regError.code === "already_exists" && (
                      <button
                        type="button"
                        onClick={() => {
                          setLoginEmail(regEmail.trim());
                          switchMode("login");
                        }}
                        className="mt-2 inline-flex cursor-pointer items-center gap-1 font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-800 dark:text-brand-300"
                      >
                        Pindah ke tab Masuk
                        <ArrowRight className="size-3" />
                      </button>
                    )}
                  </div>
                )}

                <form onSubmit={submitRegister} className="mt-5 space-y-3.5">
                  <FieldLabel label="Nama Lengkap" htmlFor="reg-name">
                    <div className="relative">
                      <User className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="reg-name"
                        type="text"
                        value={regName}
                        onChange={(e) => {
                          setRegName(e.target.value);
                          if (regError) setRegError(null);
                        }}
                        placeholder="Mis. Andi Pratama"
                        autoComplete="name"
                        className={`${inputBaseClass} pr-3 pl-9`}
                      />
                    </div>
                  </FieldLabel>

                  <FieldLabel label="Nama Kantor / Agensi (opsional)" htmlFor="reg-agency">
                    <div className="relative">
                      <Building2 className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="reg-agency"
                        type="text"
                        value={regAgency}
                        onChange={(e) => setRegAgency(e.target.value)}
                        placeholder="Mis. Griya Mandiri Properti"
                        autoComplete="organization"
                        className={`${inputBaseClass} pr-3 pl-9`}
                      />
                    </div>
                  </FieldLabel>

                  <FieldLabel label="Alamat Email" htmlFor="reg-email">
                    <div className="relative">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="reg-email"
                        type="email"
                        value={regEmail}
                        onChange={(e) => {
                          setRegEmail(e.target.value);
                          if (regError) setRegError(null);
                        }}
                        placeholder="andi@properti.id"
                        autoComplete="email"
                        className={`${inputBaseClass} pr-3 pl-9`}
                      />
                    </div>
                  </FieldLabel>

                  <FieldLabel label="Kata Sandi" htmlFor="reg-password">
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="reg-password"
                        type={showRegPassword ? "text" : "password"}
                        value={regPassword}
                        onChange={(e) => {
                          setRegPassword(e.target.value);
                          if (regError) setRegError(null);
                        }}
                        placeholder="Minimal 6 karakter"
                        autoComplete="new-password"
                        className={`${inputBaseClass} pr-10 pl-9`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((v) => !v)}
                        aria-label={showRegPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showRegPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                    {regPassword && <PasswordStrengthMeter strength={regStrength} />}
                  </FieldLabel>

                  <FieldLabel label="Konfirmasi Kata Sandi" htmlFor="reg-confirm">
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="reg-confirm"
                        type={showRegPassword ? "text" : "password"}
                        value={regConfirm}
                        onChange={(e) => {
                          setRegConfirm(e.target.value);
                          if (regError) setRegError(null);
                        }}
                        placeholder="Ulangi kata sandi"
                        autoComplete="new-password"
                        className={`${inputBaseClass} pr-3 pl-9 ${
                          confirmMismatch ? "border-red-400 focus:border-red-500 focus:ring-red-100" : ""
                        }`}
                      />
                    </div>
                    {regConfirm && (
                      <p
                        className={`mt-1 text-[11px] ${
                          confirmMismatch ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {confirmMismatch ? "Konfirmasi kata sandi belum cocok." : "Kata sandi cocok."}
                      </p>
                    )}
                  </FieldLabel>

                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Pilih Paket Awal
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {(["free", "pro"] as const).map((plan) => {
                        const selected = regPlan === plan;
                        return (
                          <button
                            key={plan}
                            type="button"
                            onClick={() => setRegPlan(plan)}
                            className={`flex cursor-pointer flex-col items-start rounded-xl border p-3 text-left transition ${
                              selected
                                ? "border-brand-600 bg-slate-50 ring-1 ring-brand-600 dark:border-brand-400 dark:bg-slate-800 dark:ring-brand-400"
                                : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
                            }`}
                          >
                            <div className="flex w-full items-center justify-between">
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-white">
                                {plan === "pro" && <Crown className="size-3.5 text-amber-500" />}
                                Paket {plan === "pro" ? "Pro" : "Gratis"}
                              </span>
                              <span
                                className={`grid size-4 place-items-center rounded-full border ${
                                  selected
                                    ? "border-brand-600 bg-brand-600 text-white"
                                    : "border-slate-300 dark:border-slate-600"
                                }`}
                              >
                                {selected && <Check className="size-2.5" />}
                              </span>
                            </div>
                            <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                              {plan === "pro" ? "5 agen AI aktif penuh" : "1 agen (Desainer Grafis)"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-start gap-2 pt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => {
                        setAcceptedTerms(e.target.checked);
                        if (regError) setRegError(null);
                      }}
                      className="mt-0.5 size-3.5 rounded border-slate-300 accent-brand-700"
                    />
                    <span>Saya memahami akun ini disimpan secara lokal di browser untuk simulasi demo Griyamatiq.</span>
                  </label>

                  <button
                    type="submit"
                    className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 text-[13px] font-semibold text-white transition hover:bg-brand-800 dark:bg-brand-500 dark:hover:bg-brand-600"
                  >
                    Buat Akun & Masuk
                    <ArrowRight className="size-4" />
                  </button>
                </form>

                <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  Sudah punya akun?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className="cursor-pointer font-semibold text-brand-700 hover:underline dark:text-brand-400"
                  >
                    Masuk di sini
                  </button>
                </p>
              </div>
            )}

            {mode === "reset" && (
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Atur ulang kata sandi</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Masukkan email akun lokal yang terdaftar di browser ini untuk membuat kata sandi baru.
                </p>

                {resetError && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-l-4 border-slate-200 border-l-red-600 bg-white px-3 py-2.5 text-xs text-red-700 dark:border-slate-700 dark:border-l-red-500 dark:bg-slate-800 dark:text-red-300">
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                    <span>{resetError}</span>
                  </div>
                )}

                <form onSubmit={submitReset} className="mt-5 space-y-4">
                  <FieldLabel label="Email Terdaftar" htmlFor="reset-email">
                    <div className="relative">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="reset-email"
                        type="email"
                        value={resetEmail}
                        onChange={(e) => {
                          setResetEmail(e.target.value);
                          if (resetError) setResetError(null);
                        }}
                        placeholder="andi@properti.id"
                        autoComplete="email"
                        className={`${inputBaseClass} pr-3 pl-9`}
                      />
                    </div>
                  </FieldLabel>

                  <FieldLabel label="Kata Sandi Baru" htmlFor="reset-password">
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="reset-password"
                        type={showResetPassword ? "text" : "password"}
                        value={resetPassword}
                        onChange={(e) => {
                          setResetPassword(e.target.value);
                          if (resetError) setResetError(null);
                        }}
                        placeholder="Minimal 6 karakter"
                        autoComplete="new-password"
                        className={`${inputBaseClass} pr-10 pl-9`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetPassword((v) => !v)}
                        aria-label={showResetPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showResetPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                    {resetPassword && <PasswordStrengthMeter strength={resetStrength} />}
                  </FieldLabel>

                  <FieldLabel label="Konfirmasi Kata Sandi Baru" htmlFor="reset-confirm">
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="reset-confirm"
                        type={showResetPassword ? "text" : "password"}
                        value={resetConfirm}
                        onChange={(e) => {
                          setResetConfirm(e.target.value);
                          if (resetError) setResetError(null);
                        }}
                        placeholder="Ulangi kata sandi baru"
                        autoComplete="new-password"
                        className={`${inputBaseClass} pr-3 pl-9 ${
                          resetMismatch ? "border-red-400 focus:border-red-500 focus:ring-red-100" : ""
                        }`}
                      />
                    </div>
                  </FieldLabel>

                  <button
                    type="submit"
                    className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 text-[13px] font-semibold text-white transition hover:bg-brand-800 dark:bg-brand-500 dark:hover:bg-brand-600"
                  >
                    Simpan Kata Sandi Baru
                    <ArrowRight className="size-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function FieldLabel({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-xs font-medium text-slate-700 dark:text-slate-300">
        {label}
      </label>
      {children}
    </div>
  );
}

function PasswordStrengthMeter({ strength }: { strength: ReturnType<typeof passwordStrength> }) {
  const barTone =
    strength.score === 1
      ? "bg-red-500"
      : strength.score === 2
        ? "bg-amber-500"
        : "bg-emerald-500";
  const textTone =
    strength.score === 1
      ? "text-red-600 dark:text-red-400"
      : strength.score === 2
        ? "text-amber-600 dark:text-amber-400"
        : "text-emerald-600 dark:text-emerald-400";

  return (
    <div className="mt-1.5 space-y-1">
      <div className="flex items-center gap-1.5">
        <div className="grid flex-1 grid-cols-3 gap-1">
          {[1, 2, 3].map((level) => (
            <span
              key={level}
              className={`h-1 rounded-full transition ${
                strength.score >= level ? barTone : "bg-slate-200 dark:bg-slate-700"
              }`}
            />
          ))}
        </div>
        <span className={`text-[11px] font-medium ${textTone}`}>{strength.label}</span>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-400 dark:text-slate-500">
        <span className={strength.checks.minLength ? "text-emerald-600 dark:text-emerald-400" : ""}>
          {strength.checks.minLength ? "✓" : "•"} Min. 6 karakter
        </span>
        <span
          className={
            strength.checks.hasLetter && strength.checks.hasNumber ? "text-emerald-600 dark:text-emerald-400" : ""
          }
        >
          {strength.checks.hasLetter && strength.checks.hasNumber ? "✓" : "•"} Huruf & angka
        </span>
      </div>
    </div>
  );
}

function PlanCard({
  name,
  note,
  description,
  agents,
  action,
  onClick,
  featured = false,
}: {
  name: string;
  note: string;
  description: string;
  agents: { name: string; on: boolean }[];
  action: string;
  onClick: () => void;
  featured?: boolean;
}) {
  return (
    <div
      className={`flex flex-col rounded-2xl border bg-white p-4 dark:bg-slate-900 ${
        featured ? "border-brand-600 ring-1 ring-brand-100 dark:border-brand-500 dark:ring-brand-900" : "border-slate-200 dark:border-slate-800"
      }`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
          {featured && <Crown className="size-4 text-amber-500" />}
          Paket {name}
        </h3>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">{note}</span>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{description}</p>

      <ul className="mt-3.5 mb-4 space-y-1.5 text-xs">
        {agents.map((a) => (
          <li
            key={a.name}
            className={`flex items-center gap-2 ${a.on ? "text-slate-700 dark:text-slate-200" : "text-slate-400 dark:text-slate-500"}`}
          >
            {a.on ? (
              <Check className="size-3.5 shrink-0 text-brand-600 dark:text-brand-400" />
            ) : (
              <Lock className="size-3.5 shrink-0" />
            )}
            <span>{a.name}</span>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={onClick}
        className={`mt-auto inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
          featured
            ? "bg-brand-700 text-white hover:bg-brand-800 dark:bg-brand-500 dark:text-white dark:hover:bg-brand-600"
            : "border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
        }`}
      >
        {action}
        <ArrowRight className="size-3.5" />
      </button>
    </div>
  );
}
