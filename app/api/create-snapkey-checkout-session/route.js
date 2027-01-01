import {retentionEnabled,albumRetention,mayWriteMedia} from "../../../lib/album-retention.mjs";
import { commerceEnabled } from "../../../lib/release-controls.mjs";
import { getAccess, hasEventAccess } from "../../../lib/access-control.mjs";
import { NextResponse } from "next/server";
import { stripe } from "../../../lib/stripe";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

import { storedSnapkeyQuote, snapkeyCheckoutLineItems } from "../../../lib/snapkey-pricing.mjs";

export async function POST(req) {
  if (!commerceEnabled()) return NextResponse.json({error:"Bestellungen sind vorübergehend nicht verfügbar."}, {status:503});
  try {
    const access = getAccess(req);
    if (!access) return NextResponse.json({error:"Nicht autorisiert"}, {status:401});
    const { orderId } = await req.json();

    if (!orderId) {
      return NextResponse.json({ error: "orderId fehlt" }, { status: 400 });
    }

    const { data: order, error: orderError } = await supabase
      .from("snapkey_orders")
      .select("*")
      .eq("id", orderId)
      .single();

    if (orderError || !order) {
      return NextResponse.json(
        { error: "Bestellung nicht gefunden" },
        { status: 404 }
      );
    }

    if (!hasEventAccess(access, order.event_id, true)) return NextResponse.json({error:"Nicht autorisiert"}, {status:403});

    if(retentionEnabled()){
      const {data:event,error}=await supabase.from("events").select("setup_completed,retention_exempt,retention_expires_at").eq("id",order.event_id).maybeSingle();
      if(error||!event||(event.setup_completed&&!mayWriteMedia(albumRetention(event))))return NextResponse.json({error:"Album nicht für neue Bestellungen verfügbar."},{status:403});
    }
    if (order.payment_status === "paid") {
      return NextResponse.json(
        { error: "Bestellung wurde bereits bezahlt" },
        { status: 400 }
      );
    }
    const price=storedSnapkeyQuote(order);
    if(!price)return NextResponse.json({error:"Bestellpreis stimmt nicht überein. Bitte Bestellung neu vorbereiten."},{status:409});
    const previousSession = order.stripe_checkout_session_id;
    if (previousSession) {
      const existing = await stripe.checkout.sessions.retrieve(previousSession);
      if (existing.status === "open" && existing.url && existing.payment_status !== "paid") {
        return NextResponse.json({ url: existing.url });
      }
      // Never create a competing Checkout while an earlier payment may settle.
      if (existing.status !== "expired" || existing.payment_status !== "unpaid") {
        return NextResponse.json({error:"Eine Zahlung wird bereits verarbeitet oder wurde abgeschlossen."},{status:409});
      }
    }


    const line_items = snapkeyCheckoutLineItems(price,{designVariant:order.design_variant,deliveryTerms:order.delivery_terms});
const { data: eventData, error: eventError } = await supabase
  .from("events")
  .select("slug")
  .eq("id", order.event_id)
  .single();

if (eventError || !eventData?.slug) {
  console.error("Event-Slug konnte nicht geladen werden:", eventError);
  return NextResponse.json(
    { error: "Event-Link konnte nicht erstellt werden" },
    { status: 500 }
  );
}
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items,
     success_url: `${process.env.NEXT_PUBLIC_APP_URL}/checkout/success?event=${encodeURIComponent(eventData.slug)}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/checkout/cancel?event=${eventData.slug}`,
      customer_email: order.customer_email || undefined,
      metadata: {
        snapkey_order_id: String(order.id),
        event_id: String(order.event_id),
        order_type: "snapkey",
      },
    }, {idempotencyKey:"snapkey-checkout-"+String(order.id)+(previousSession ? "-after-"+previousSession : "")});

    const update = supabase
      .from("snapkey_orders")
      .update({ stripe_checkout_session_id: session.id })
      .eq("id", order.id)
      .eq("payment_status", order.payment_status);
    const { data: saved, error: updateError } = await (previousSession
      ? update.eq("stripe_checkout_session_id", previousSession)
      : update.is("stripe_checkout_session_id", null))
      .select("stripe_checkout_session_id").maybeSingle();

    if (updateError) {
      console.error("Fehler beim Speichern der Stripe Session ID:", updateError);
      return NextResponse.json(
        { error: "Stripe Session konnte nicht gespeichert werden" },
        { status: 500 }
      );
    }

    if (saved?.stripe_checkout_session_id !== session.id) {
      // Concurrent calls may have persisted the same Stripe idempotent result.
      const { data: current } = await supabase.from("snapkey_orders")
        .select("stripe_checkout_session_id,payment_status").eq("id",order.id).maybeSingle();
      if (current?.stripe_checkout_session_id !== session.id || current?.payment_status === "paid") {
        return NextResponse.json({error:"Die Zahlung konnte nicht eindeutig zugeordnet werden."},{status:409});
      }
    }
    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error("create-snapkey-checkout-session Fehler:", err);
    return NextResponse.json({ error: "Server Fehler" }, { status: 500 });
  }
}
