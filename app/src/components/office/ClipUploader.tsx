"use client";

import { AlertTriangle, CheckCircle2, Film, Loader2, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { CLIP_CHUNK_BYTES } from "@/lib/office/types";

type Item = {
  key: string;
  name: string;
  size: number;
  status: "antre" | "mengunggah" | "memproses" | "selesai" | "gagal";
  /** 0–1, hanya saat mengunggah */
  progress: number;
  clip?: { id: string; seconds: number; strip: string };
  error?: string;
};

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;

/** UUID v4. `crypto.randomUUID` hanya ada di HTTPS/localhost, jadi ada cadangan untuk akses lewat IP jaringan. */
const uuid = (): string =>
  crypto.randomUUID?.() ??
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16),
  );

async function post<T>(url: string, body: BodyInit, json = false): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": json ? "application/json" : "application/octet-stream" },
    body,
  });
  const data = (await res.json()) as T & { ok: boolean; error?: string };
  if (!data.ok) throw new Error(data.error ?? "Gagal mengunggah.");
  return data;
}

/**
 * Unggah video mentah: dikirim per potongan 8 MB, lalu server mengonversinya ke 720p dan membuat cuplikan untuk AI.
 * Diunggah satu per satu agar laptop & jaringan tidak kewalahan.
 */
export function ClipUploader({
  onChange,
  onBusyChange,
}: {
  onChange: (clipIds: string[]) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const queue = useRef<{ key: string; file: File }[]>([]);
  const working = useRef(false);

  const update = (key: string, patch: Partial<Item>) =>
    setItems((list) => list.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  useEffect(() => {
    onChange(items.filter((it) => it.status === "selesai" && it.clip).map((it) => it.clip!.id));
    onBusyChange(items.some((it) => it.status === "antre" || it.status === "mengunggah" || it.status === "memproses"));
  }, [items, onChange, onBusyChange]);

  async function work() {
    if (working.current) return;
    working.current = true;
    for (let next = queue.current.shift(); next; next = queue.current.shift()) {
      const { key, file } = next;
      const id = uuid();
      try {
        update(key, { status: "mengunggah", progress: 0 });
        for (let offset = 0; offset < file.size; offset += CLIP_CHUNK_BYTES) {
          await post(`/api/office/clip/upload?id=${id}&offset=${offset}`, file.slice(offset, offset + CLIP_CHUNK_BYTES));
          update(key, { progress: Math.min(1, (offset + CLIP_CHUNK_BYTES) / file.size) });
        }
        update(key, { status: "memproses" });
        const { clip } = await post<{ clip: Item["clip"] }>(
          "/api/office/clip/finish",
          JSON.stringify({ id, name: file.name }),
          true,
        );
        update(key, { status: "selesai", clip });
      } catch (err) {
        update(key, { status: "gagal", error: err instanceof Error ? err.message : String(err) });
      }
    }
    working.current = false;
  }

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    const added = files.map((file) => ({ key: uuid(), file }));
    setItems((list) => [
      ...list,
      ...added.map(({ key, file }) => ({ key, name: file.name, size: file.size, status: "antre" as const, progress: 0 })),
    ]);
    queue.current.push(...added);
    void work();
  }

  function remove(key: string) {
    queue.current = queue.current.filter((q) => q.key !== key);
    setItems((list) => list.filter((it) => it.key !== key));
  }

  return (
    <div>
      <span className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">Video Mentah (opsional)</span>
      {items.length > 0 && (
        <ul className="mb-2 space-y-1.5">
          {items.map((it) => (
            <li
              key={it.key}
              className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-xs dark:border-slate-800 dark:bg-slate-800"
            >
              <div className="relative h-10 w-16 shrink-0 overflow-hidden rounded-md bg-slate-200 dark:bg-slate-700">
                {it.clip ? (
                  // eslint-disable-next-line @next/next/no-img-element -- strip cuplikan dari server
                  <img src={it.clip.strip} alt="" className="absolute inset-0 size-full object-cover" />
                ) : (
                  <Film className="absolute inset-0 m-auto size-4 text-slate-400 dark:text-slate-500" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-slate-800 dark:text-slate-200">{it.name}</div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {it.status === "selesai" && (
                    <>
                      <CheckCircle2 className="size-3 text-emerald-600 dark:text-emerald-400" />
                      <span>{it.clip!.seconds.toFixed(1)} detik · siap dipakai</span>
                    </>
                  )}
                  {it.status === "antre" && <span>Menunggu giliran · {mb(it.size)}</span>}
                  {it.status === "mengunggah" && (
                    <>
                      <Loader2 className="size-3 animate-spin text-brand-600 dark:text-brand-400" />
                      <span>Mengunggah {Math.round(it.progress * 100)}% dari {mb(it.size)}</span>
                    </>
                  )}
                  {it.status === "memproses" && (
                    <>
                      <Loader2 className="size-3 animate-spin text-brand-600 dark:text-brand-400" />
                      <span>Memproses video (konversi 720p)…</span>
                    </>
                  )}
                  {it.status === "gagal" && (
                    <span className="flex items-center gap-1 text-red-600 dark:text-red-400">
                      <AlertTriangle className="size-3 shrink-0" />
                      <span className="truncate">{it.error}</span>
                    </span>
                  )}
                </div>
                {it.status === "mengunggah" && (
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className="h-full rounded-full bg-brand-600 transition-all dark:bg-brand-500"
                      style={{ width: `${Math.max(3, it.progress * 100)}%` }}
                    />
                  </div>
                )}
              </div>
              {it.status !== "mengunggah" && it.status !== "memproses" && (
                <button
                  type="button"
                  onClick={() => remove(it.key)}
                  title="Hapus klip"
                  className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-slate-400 transition hover:bg-slate-200 hover:text-red-600 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-red-400"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-500 transition hover:border-brand-500 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-brand-500 dark:hover:text-brand-400">
        <Upload className="size-3.5" />
        <span>Unggah klip video (boleh banyak sekaligus)</span>
        <input type="file" accept="video/*" multiple className="hidden" onChange={onPick} />
      </label>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
        Saran: beberapa klip pendek, satu klip per ruangan (tampak depan, ruang tamu, dapur, kamar). Tanpa unggahan,
        Editor Video memakai klip contoh.
      </p>
    </div>
  );
}
