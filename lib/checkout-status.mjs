import { hasEventAccess } from "./access-control.mjs";
import { openAlbumCode } from "./album-codes.mjs";

// A Checkout URL alone is not proof of payment. Only the server-recorded
// matching payment may show success, and only to a member of its event.
export async function confirmedCheckout(db, access, sessionId, slug, extension=false) {
  if (!access || typeof sessionId !== "string" ||
      !/^cs_(?:test|live)_[A-Za-z0-9_]{1,250}$/.test(sessionId)) return null;
  if(extension){
    if(typeof slug!=="string"||!slug)return null;
    const {data:order,error}=await db.from("album_extensions").select("event_id,status,expires_after").eq("stripe_checkout_session_id",sessionId).maybeSingle();
    if(error||order?.status!=="paid"||!hasEventAccess(access,order.event_id,true))return null;
    const {data:event,error:eventError}=await db.from("events").select("slug,retention_expires_at").eq("id",order.event_id).maybeSingle();
    if(eventError||event?.slug!==slug)return null;
    return {type:"extension",expiresAt:order.expires_after};
  }
  if (typeof slug === "string" && slug) {
    const { data: order, error } = await db.from("snapkey_orders")
      .select("event_id,payment_status").eq("stripe_checkout_session_id",sessionId).maybeSingle();
    if (error || order?.payment_status !== "paid" || !hasEventAccess(access,order.event_id,true)) return null;
    const {data: event, error: eventError} = await db.from("events")
      .select("id,slug,setup_completed,access_password").eq("id",order.event_id).maybeSingle();
    if (eventError || event?.slug !== slug || !event.setup_completed) return null;
    return { type:"album", guestCode:openAlbumCode(event.access_password,event.slug,"guest") };
  }
  const { data: order, error } = await db.from("orders")
    .select("event_id,payment_status").eq("stripe_checkout_session_id",sessionId).maybeSingle();
  if (error || order?.payment_status !== "paid" || !hasEventAccess(access,order.event_id)) return null;
  return {type:"photo"};
}
