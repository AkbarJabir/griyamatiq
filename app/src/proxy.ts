import { NextResponse, type NextRequest } from "next/server";

/**
 * Kunci dashboard dengan Basic Auth bila OFFICE_PASSWORD diisi, supaya aman saat server dibuka ke internet
 * (ngrok/hosting) untuk webhook WhatsApp. Webhook sendiri diamankan dengan tanda tangan Meta.
 */
export function proxy(request: NextRequest) {
  const password = process.env.OFFICE_PASSWORD;
  if (!password) return NextResponse.next();
  const header = request.headers.get("authorization") ?? "";
  let given = "";
  try {
    if (header.startsWith("Basic ")) given = atob(header.slice(6)).split(":").slice(1).join(":");
  } catch {
    // Header rusak = dianggap belum login.
  }
  if (sameText(given, password)) return NextResponse.next();
  return new NextResponse("Butuh login", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Kantor AI", charset="UTF-8"' },
  });
}

function sameText(a: string, b: string) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export const config = {
  matcher: ["/((?!api/whatsapp/webhook|_next/static|_next/image|favicon.ico).*)"],
};
