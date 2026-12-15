"use client";

import { useSyncExternalStore } from "react";
import type { AgentId } from "./types";

export type DemoPlan = "free" | "pro";

export type DemoAccount = {
  plan: DemoPlan;
  email: string;
  label: string;
  name?: string;
  agency?: string;
  remember?: boolean;
};

export type StoredUser = {
  id: string;
  name: string;
  agency?: string;
  email: string;
  password: string;
  plan: DemoPlan;
  createdAt: string;
  preset?: boolean;
};

export type AuthActionResult =
  | { ok: true; account: DemoAccount }
  | { ok: false; code: "invalid_input" | "not_found" | "wrong_password" | "already_exists" | "preset_readonly"; error: string };

export const DEMO_DEFAULT_PASSWORD = "demo123";

export const DEMO_ACCOUNTS: Record<DemoPlan, DemoAccount> = {
  free: {
    plan: "free",
    email: "gratis@griyamatiq.demo",
    label: "Akun Gratis",
    name: "Bu Rina (Gratis)",
    agency: "Rina Properti",
    remember: true,
  },
  pro: {
    plan: "pro",
    email: "pro@griyamatiq.demo",
    label: "Akun Pro",
    name: "Bu Rina (Pro)",
    agency: "Rina Properti",
    remember: true,
  },
};

export const PRESET_USERS: StoredUser[] = [
  {
    id: "preset-pro",
    name: "Bu Rina (Demo Pro)",
    agency: "Rina Properti",
    email: DEMO_ACCOUNTS.pro.email,
    password: DEMO_DEFAULT_PASSWORD,
    plan: "pro",
    createdAt: "2026-01-01T00:00:00.000Z",
    preset: true,
  },
  {
    id: "preset-free",
    name: "Bu Rina (Demo Gratis)",
    agency: "Rina Properti",
    email: DEMO_ACCOUNTS.free.email,
    password: DEMO_DEFAULT_PASSWORD,
    plan: "free",
    createdAt: "2026-01-01T00:00:00.000Z",
    preset: true,
  },
];

export const FREE_AGENT_IDS: ReadonlySet<AgentId> = new Set<AgentId>(["desainer"]);

export function isAgentLocked(plan: DemoPlan, agentId: AgentId): boolean {
  return plan === "free" && !FREE_AGENT_IDS.has(agentId);
}

const STORAGE_KEY = "griyamatiq-demo-account";
const USERS_KEY = "griyamatiq-demo-users";
const AUTH_EVENT = "griyamatiq-demo-auth-change";

type AuthSnapshot = {
  hydrated: boolean;
  account: DemoAccount | null;
  users: StoredUser[];
};

const SERVER_SNAPSHOT: AuthSnapshot = { hydrated: false, account: null, users: PRESET_USERS };

let memorySessionRaw: string | null = null;
let memoryUsersRaw: string | null = null;
let cachedSessionRaw: string | null | undefined;
let cachedUsersRaw: string | null | undefined;
let cachedSnapshot: AuthSnapshot = { hydrated: true, account: null, users: PRESET_USERS };

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function passwordStrength(password: string): {
  score: 0 | 1 | 2 | 3;
  label: string;
  checks: { minLength: boolean; hasNumber: boolean; hasLetter: boolean; hasMixedOrSymbol: boolean };
} {
  const checks = {
    minLength: password.length >= 6,
    hasLetter: /[a-zA-Z]/.test(password),
    hasNumber: /\d/.test(password),
    hasMixedOrSymbol: (/[A-Z]/.test(password) && /[a-z]/.test(password)) || /[^a-zA-Z0-9]/.test(password),
  };
  if (!password) return { score: 0, label: "", checks };
  let points = 0;
  if (checks.minLength) points += 1;
  if (checks.hasLetter && checks.hasNumber) points += 1;
  if (password.length >= 8 && checks.hasMixedOrSymbol) points += 1;
  if (points <= 1) return { score: 1, label: "Lemah", checks };
  if (points === 2) return { score: 2, label: "Sedang", checks };
  return { score: 3, label: "Kuat", checks };
}

function readSessionRaw(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return memorySessionRaw;
  }
}

function readCustomUsersRaw(): string | null {
  try {
    return localStorage.getItem(USERS_KEY);
  } catch {
    return memoryUsersRaw;
  }
}

function parseAccount(raw: string | null): DemoAccount | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<DemoAccount>;
    if (parsed.plan !== "free" && parsed.plan !== "pro") return null;
    const preset = DEMO_ACCOUNTS[parsed.plan];
    return {
      plan: parsed.plan,
      email: typeof parsed.email === "string" && parsed.email.trim() ? parsed.email.trim() : preset.email,
      label: typeof parsed.label === "string" && parsed.label.trim() ? parsed.label.trim() : preset.label,
      ...(typeof parsed.name === "string" && parsed.name.trim() ? { name: parsed.name.trim() } : {}),
      ...(typeof parsed.agency === "string" && parsed.agency.trim() ? { agency: parsed.agency.trim() } : {}),
      remember: parsed.remember !== false,
    };
  } catch {
    return null;
  }
}

function parseCustomUsers(raw: string | null): StoredUser[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const presetEmails = new Set(PRESET_USERS.map((u) => normalizeEmail(u.email)));
    return parsed
      .filter(
        (u): u is StoredUser =>
          Boolean(u) &&
          typeof u.email === "string" &&
          typeof u.password === "string" &&
          typeof u.name === "string" &&
          (u.plan === "free" || u.plan === "pro") &&
          !presetEmails.has(normalizeEmail(u.email)),
      )
      .map((u) => ({
        id: typeof u.id === "string" && u.id ? u.id : `local-${normalizeEmail(u.email)}`,
        name: u.name.trim(),
        ...(typeof u.agency === "string" && u.agency.trim() ? { agency: u.agency.trim() } : {}),
        email: normalizeEmail(u.email),
        password: u.password,
        plan: u.plan,
        createdAt: typeof u.createdAt === "string" ? u.createdAt : new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

function notifyAuthChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_EVENT));
  }
}

function writeSession(account: DemoAccount | null, remember = true) {
  const serialized = account ? JSON.stringify({ ...account, remember }) : null;
  memorySessionRaw = serialized;
  try {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    if (serialized) {
      if (remember) localStorage.setItem(STORAGE_KEY, serialized);
      else sessionStorage.setItem(STORAGE_KEY, serialized);
    }
  } catch {
    // Tetap gunakan memorySessionRaw bila storage browser dibatasi.
  }
  notifyAuthChange();
}

function writeCustomUsers(users: StoredUser[]) {
  const customOnly = users.filter((u) => !u.preset);
  const serialized = JSON.stringify(customOnly);
  memoryUsersRaw = serialized;
  try {
    localStorage.setItem(USERS_KEY, serialized);
  } catch {
    // Tetap gunakan memoryUsersRaw bila localStorage dibatasi browser.
  }
  notifyAuthChange();
}

function allUsers(): StoredUser[] {
  return [...parseCustomUsers(readCustomUsersRaw()), ...PRESET_USERS];
}

function toDemoAccount(user: StoredUser, remember = true): DemoAccount {
  return {
    plan: user.plan,
    email: user.email,
    label: DEMO_ACCOUNTS[user.plan].label,
    name: user.name,
    ...(user.agency ? { agency: user.agency } : {}),
    remember,
  };
}

function subscribe(callback: () => void) {
  window.addEventListener(AUTH_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(AUTH_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getSnapshot(): AuthSnapshot {
  const sessionRaw = readSessionRaw();
  const usersRaw = readCustomUsersRaw();
  if (sessionRaw !== cachedSessionRaw || usersRaw !== cachedUsersRaw) {
    cachedSessionRaw = sessionRaw;
    cachedUsersRaw = usersRaw;
    cachedSnapshot = {
      hydrated: true,
      account: parseAccount(sessionRaw),
      users: [...parseCustomUsers(usersRaw), ...PRESET_USERS],
    };
  }
  return cachedSnapshot;
}

function getServerSnapshot(): AuthSnapshot {
  return SERVER_SNAPSHOT;
}

export function loginDemoAccount(account: DemoAccount) {
  writeSession(account, account.remember !== false);
}

export function loginQuickPlan(plan: DemoPlan) {
  loginDemoAccount(DEMO_ACCOUNTS[plan]);
}

export function authenticateUser(input: { email: string; password: string; remember?: boolean }): AuthActionResult {
  const email = normalizeEmail(input.email);
  const password = input.password;
  if (!email || !isValidEmail(email)) {
    return { ok: false, code: "invalid_input", error: "Masukkan alamat email yang valid." };
  }
  if (!password.trim()) {
    return { ok: false, code: "invalid_input", error: "Masukkan kata sandi Anda." };
  }

  const found = allUsers().find((u) => normalizeEmail(u.email) === email);
  if (!found) {
    return {
      ok: false,
      code: "not_found",
      error: "Email ini belum terdaftar di browser ini. Silakan daftar terlebih dahulu.",
    };
  }

  if (found.password !== password) {
    const hint = found.preset ? ` (kata sandi akun demo: ${DEMO_DEFAULT_PASSWORD})` : "";
    return {
      ok: false,
      code: "wrong_password",
      error: `Kata sandi tidak cocok${hint}.`,
    };
  }

  const account = toDemoAccount(found, input.remember !== false);
  writeSession(account, input.remember !== false);
  return { ok: true, account };
}

export function registerUser(input: {
  name: string;
  agency?: string;
  email: string;
  password: string;
  confirmPassword: string;
  plan: DemoPlan;
  acceptedTerms: boolean;
  remember?: boolean;
}): AuthActionResult {
  const name = input.name.trim();
  const agency = input.agency?.trim();
  const email = normalizeEmail(input.email);

  if (name.length < 2) {
    return { ok: false, code: "invalid_input", error: "Nama lengkap minimal 2 karakter." };
  }
  if (!isValidEmail(email)) {
    return { ok: false, code: "invalid_input", error: "Format alamat email belum valid." };
  }
  if (input.password.length < 6) {
    return { ok: false, code: "invalid_input", error: "Kata sandi minimal 6 karakter." };
  }
  if (input.password !== input.confirmPassword) {
    return { ok: false, code: "invalid_input", error: "Konfirmasi kata sandi tidak cocok." };
  }
  if (!input.acceptedTerms) {
    return { ok: false, code: "invalid_input", error: "Centang persetujuan penggunaan akun demo lokal terlebih dahulu." };
  }

  const exists = allUsers().some((u) => normalizeEmail(u.email) === email);
  if (exists) {
    return {
      ok: false,
      code: "already_exists",
      error: "Email sudah terdaftar. Silakan pindah ke tab Masuk.",
    };
  }

  const newUser: StoredUser = {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    ...(agency ? { agency } : {}),
    email,
    password: input.password,
    plan: input.plan,
    createdAt: new Date().toISOString(),
  };

  const customUsers = parseCustomUsers(readCustomUsersRaw());
  writeCustomUsers([newUser, ...customUsers]);

  const account = toDemoAccount(newUser, input.remember !== false);
  writeSession(account, input.remember !== false);
  return { ok: true, account };
}

export function resetLocalPassword(input: {
  email: string;
  newPassword: string;
  confirmPassword: string;
}): { ok: true; message: string } | { ok: false; code: "invalid_input" | "not_found" | "preset_readonly"; error: string } {
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) {
    return { ok: false, code: "invalid_input", error: "Masukkan alamat email yang valid." };
  }

  const preset = PRESET_USERS.find((u) => normalizeEmail(u.email) === email);
  if (preset) {
    return {
      ok: false,
      code: "preset_readonly",
      error: `Akun demo bawaan memakai kata sandi tetap "${DEMO_DEFAULT_PASSWORD}".`,
    };
  }

  const customUsers = parseCustomUsers(readCustomUsersRaw());
  const idx = customUsers.findIndex((u) => normalizeEmail(u.email) === email);
  if (idx === -1) {
    return { ok: false, code: "not_found", error: "Email tersebut belum terdaftar di browser ini." };
  }
  if (input.newPassword.length < 6) {
    return { ok: false, code: "invalid_input", error: "Kata sandi baru minimal 6 karakter." };
  }
  if (input.newPassword !== input.confirmPassword) {
    return { ok: false, code: "invalid_input", error: "Konfirmasi kata sandi baru tidak cocok." };
  }

  customUsers[idx] = { ...customUsers[idx], password: input.newPassword };
  writeCustomUsers(customUsers);
  return { ok: true, message: "Kata sandi berhasil diperbarui. Silakan masuk dengan sandi baru." };
}

export function deleteLocalUser(email: string) {
  const target = normalizeEmail(email);
  const customUsers = parseCustomUsers(readCustomUsersRaw());
  const next = customUsers.filter((u) => normalizeEmail(u.email) !== target);
  writeCustomUsers(next);
}

export function switchDemoPlan(plan: DemoPlan) {
  const current = parseAccount(readSessionRaw());
  if (!current) {
    loginDemoAccount(DEMO_ACCOUNTS[plan]);
    return;
  }

  const isPresetEmail =
    normalizeEmail(current.email) === normalizeEmail(DEMO_ACCOUNTS.free.email) ||
    normalizeEmail(current.email) === normalizeEmail(DEMO_ACCOUNTS.pro.email);

  if (isPresetEmail) {
    loginDemoAccount({ ...DEMO_ACCOUNTS[plan], remember: current.remember });
    return;
  }

  // Perbarui juga paket di daftar akun lokal agar pilihan paket tetap tersimpan saat login ulang.
  const customUsers = parseCustomUsers(readCustomUsersRaw());
  const idx = customUsers.findIndex((u) => normalizeEmail(u.email) === normalizeEmail(current.email));
  if (idx !== -1) {
    customUsers[idx] = { ...customUsers[idx], plan };
    writeCustomUsers(customUsers);
  }

  loginDemoAccount({
    ...current,
    plan,
    label: DEMO_ACCOUNTS[plan].label,
  });
}

export function logoutDemoAccount() {
  writeSession(null);
}

export function useDemoAccount() {
  const { hydrated, account, users } = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return {
    hydrated,
    account,
    users,
    login: loginDemoAccount,
    loginQuick: loginQuickPlan,
    switchPlan: switchDemoPlan,
    logout: logoutDemoAccount,
  };
}
