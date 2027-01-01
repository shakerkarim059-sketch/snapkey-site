import { signToken } from "./access-control.mjs";
import { albumRetention, albumSessionSeconds } from "./album-retention.mjs";

// A session is issued only after the caller has verified the album credentials
// or has successfully created a new event using their own admin code.
export function setEventSession(response, event, role, now = Date.now()) {
  const maxAge = albumSessionSeconds(albumRetention(event, now), role, now);
  if (!maxAge || event?.id == null || typeof event.slug !== "string" || !event.slug) return false;
  const token = signToken({ eventId: event.id, slug: event.slug, role, exp: now + maxAge * 1000 });
  response.cookies.set("event_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
  response.headers.set("Cache-Control", "no-store");
  return true;
}
