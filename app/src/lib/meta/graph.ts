import "server-only";

/** Pemanggil Graph API Meta (WhatsApp Cloud API & Marketing API). */

const version = () => process.env.META_GRAPH_VERSION || "v27.0";

type GraphErrorBody = { error?: { message?: string; error_user_title?: string; error_user_msg?: string; code?: number } };

export async function graph<T>(
  path: string,
  opts: {
    token: string;
    json?: unknown;
    form?: Record<string, string>;
    query?: Record<string, string>;
  },
): Promise<T> {
  const url = new URL(`https://graph.facebook.com/${version()}/${path}`);
  for (const [key, value] of Object.entries(opts.query ?? {})) url.searchParams.set(key, value);
  const headers: Record<string, string> = { Authorization: `Bearer ${opts.token}` };
  let body: string | URLSearchParams | undefined;
  if (opts.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.json);
  } else if (opts.form) {
    body = new URLSearchParams(opts.form);
  }
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    headers,
    body,
    signal: AbortSignal.timeout(60_000),
  });
  const data = (await res.json().catch(() => ({}))) as T & GraphErrorBody;
  if (!res.ok || data.error) {
    const e = data.error ?? {};
    const detail = [e.error_user_title, e.error_user_msg ?? e.message].filter(Boolean).join(": ");
    throw new Error(`Meta API${e.code ? ` (${e.code})` : ""}: ${detail || `HTTP ${res.status}`}`);
  }
  return data;
}
