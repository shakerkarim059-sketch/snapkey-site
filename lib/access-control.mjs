import { createHmac, timingSafeEqual } from "node:crypto";

export function signToken(payload, secret = process.env.SESSION_SECRET) {
  if (!secret) throw new Error("Missing session secret");
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return encoded + "." + createHmac("sha256", secret).update(encoded).digest("base64url");
}

export function verifyToken(token, secret = process.env.SESSION_SECRET, now = Date.now()) {
  if (!secret || typeof token !== "string" || token.length > 4096) return null;
  const [encoded, signature, extra] = token.split(".");
  if (!encoded || !signature || extra !== undefined) return null;
  const expected = createHmac("sha256", secret).update(encoded).digest("base64url");
  const actual = Buffer.from(signature);
  const target = Buffer.from(expected);
  if (actual.length !== target.length || !timingSafeEqual(actual, target)) return null;
  try {
    const data = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    return data && Number.isFinite(data.exp) && data.exp > now ? data : null;
  } catch { return null; }
}

export function getAccess(request) {
  const admin = verifyToken(request.cookies.get("admin_session")?.value);
  if (admin?.role === "super_admin") return { role: "super_admin" };
  const event = verifyToken(request.cookies.get("event_session")?.value);
  if (event && ["guest", "admin"].includes(event.role) && event.eventId != null && typeof event.slug === "string") {
    return event;
  }
  return null;
}
export function hasEventAccess(access, eventId, adminOnly = false) {
  if (!access || eventId == null) return false;
  if (access.role === "super_admin") return true;
  return String(access.eventId) === String(eventId) && (access.role === "admin" || (!adminOnly && access.role === "guest"));
}
export function isGlobalAdmin(request) { return getAccess(request)?.role === "super_admin"; }
