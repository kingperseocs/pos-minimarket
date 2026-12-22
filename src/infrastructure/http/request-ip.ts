import { headers } from "next/headers";

// The client's IP for the request being handled: the first hop of
// x-forwarded-for (set by the proxy in front of the app), else x-real-ip.
// Null outside a request (scripts, background jobs) or when unknown.
export async function requestIp(): Promise<string | null> {
  try {
    const list = await headers();
    const forwarded = list.get("x-forwarded-for")?.split(",")[0]?.trim();
    return forwarded || list.get("x-real-ip")?.trim() || null;
  } catch {
    return null;
  }
}
