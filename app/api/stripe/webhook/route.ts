import {deliverPaymentReceipt} from "../../../../lib/payment-receipt.mjs";
import {retentionEnabled} from "../../../../lib/album-retention.mjs";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { stripe } from "../../../../lib/stripe";

export const runtime = "nodejs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: Request) {
  const body = await req.text();
  const signature = req.headers.get("stripe-signature");

  if (!signature) {
    return new NextResponse("Keine Stripe-Signatur", { status: 400 });
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err: any) {
    console.error("Webhook Fehler:", err.message);
    return new NextResponse(`Webhook Error: ${err.message}`, {
      status: 400,
    });
  }

  // Verify that the event belongs to the same payment environment as the
  // server's own restricted Stripe key. Sandbox data must never change a
  // live order, even if a signing secret was mistakenly configured.
  const key = process.env.STRIPE_SECRET_KEY || "";
  const configuredMode = process.env.SNAPKEY_PAYMENT_MODE;
  const expectedMode = configuredMode === "live" && /^(sk|rk)_live_/.test(key) ? true :
    configuredMode === "test" && /^(sk|rk)_test_/.test(key) ? false : null;
  if (expectedMode === null || event.livemode !== expectedMode) {
    return new NextResponse("Falscher Stripe-Zahlungsmodus", { status: 400 });
  }

  try {
    if (event.type === "checkout.session.completed" ||
        event.type === "checkout.session.async_payment_succeeded" ||
        event.type === "checkout.session.async_payment_failed") {
      const session = event.data.object as Stripe.Checkout.Session;

      // An async payment may complete Checkout before funds are confirmed.
      // Failed or unpaid attempts must never activate the album or queue prints.
      if (event.type === "checkout.session.async_payment_failed") {
        return NextResponse.json({ received: true, failed: true });
      }
      if (session.payment_status !== "paid") {
        return NextResponse.json({ received: true, skipped: true });
      }

      const snapkeyOrderId = session.metadata?.snapkey_order_id;
      const orderId = session.metadata?.order_id;
      const extensionId = session.metadata?.album_extension_id;
      if ([snapkeyOrderId,orderId,extensionId].filter(Boolean).length!==1) {
        return new NextResponse("Mehrdeutige Bestellung", {status:400});
      }
      if(extensionId){
        if(!retentionEnabled())return new NextResponse("Albumverlängerungen nicht aktiv",{status:503});
        if(session.currency!=="eur" || session.amount_total!==499 || !session.metadata?.event_id || session.metadata?.order_type!=="album_extension")return new NextResponse("Verlängerung stimmt nicht mit Bestellung überein",{status:400});
        const {data:expiresAt,error}=await supabase.rpc("snapkey_apply_album_extension",{p_id:extensionId,p_event_id:session.metadata.event_id,p_session:session.id});
        if(error)return new NextResponse("Verlängerung konnte nicht verbucht werden",{status:500});
        if(expectedMode){
          const {data:eventData,error:eventError}=await supabase.from("events").select("creator_email").eq("id",session.metadata.event_id).maybeSingle();
          if(eventError||!eventData||!await deliverPaymentReceipt(supabase,{kind:"extension",order:{id:extensionId},session,event:eventData,expiresAt,items:[]}))return new NextResponse("Bestätigung ausstehend",{status:500});
        }
        return NextResponse.json({received:true,type:"album_extension"});
      }

      if (snapkeyOrderId) {
        const { data: snapkeyOrder, error: snapkeyOrderError } = await supabase
          .from("snapkey_orders")
          .select("*")
          .eq("id", snapkeyOrderId)
          .single();

        if (snapkeyOrderError || !snapkeyOrder) {
          console.error("Snapkey Order nicht gefunden:", snapkeyOrderError);
          return new NextResponse("Snapkey Order nicht gefunden", {
            status: 404,
          });
        }

        if (session.currency !== "eur" || session.amount_total !== Number(snapkeyOrder.total_price) ||
            session.metadata?.event_id !== String(snapkeyOrder.event_id) ||
            session.id !== snapkeyOrder.stripe_checkout_session_id) {
          return new NextResponse("Zahlung stimmt nicht mit Bestellung überein", {status:400});
        }
        if (snapkeyOrder.payment_status !== "paid") {
          const { data: paidOrder, error: snapkeyUpdateError } = await supabase.from("snapkey_orders").update({
            payment_status:"paid", stripe_checkout_session_id:session.id,
          }).eq("id",snapkeyOrderId)
            .eq("stripe_checkout_session_id",session.id)
            .eq("payment_status",snapkeyOrder.payment_status)
            .select("id").maybeSingle();
          if(snapkeyUpdateError) return new NextResponse("Snapkey DB Update Fehler",{status:500});
          if(!paidOrder) {
            const {data:current} = await supabase.from("snapkey_orders")
              .select("payment_status,stripe_checkout_session_id").eq("id",snapkeyOrderId).maybeSingle();
            if(current?.payment_status !== "paid" || current?.stripe_checkout_session_id !== session.id)
              return new NextResponse("Bestellung hat sich geändert",{status:409});
          }
        }

        const { error: eventUpdateError } = retentionEnabled()
          ? await supabase.rpc("snapkey_activate_album_retention",{p_event_id:snapkeyOrder.event_id})
          : await supabase.from("events").update({setup_completed:true}).eq("id",snapkeyOrder.event_id);

        if (eventUpdateError) {
          console.error("Fehler beim Freischalten des Events:", eventUpdateError);
          return new NextResponse("Event konnte nicht freigeschaltet werden", {
            status: 500,
          });
        }

        if(expectedMode){
          const {data:eventData,error:eventError}=await supabase.from("events").select("retention_expires_at").eq("id",snapkeyOrder.event_id).maybeSingle();
          if(eventError||!eventData||!await deliverPaymentReceipt(supabase,{kind:"snapkey",order:snapkeyOrder,session,event:eventData,expiresAt:eventData.retention_expires_at,items:[]}))return new NextResponse("Bestätigung ausstehend",{status:500});
        }
        return NextResponse.json({ received: true, type: "snapkey" });
      }

      if (orderId) {
        const { data: order, error: orderError } = await supabase
          .from("orders")
          .select("*")
          .eq("id", orderId)
          .single();

        if (orderError || !order) {
          console.error("Order nicht gefunden:", orderError);
          return new NextResponse("Order nicht gefunden", { status: 404 });
        }

        if(session.currency!=="eur" || session.amount_total!==Number(order.total_price) ||
          session.metadata?.event_id!==String(order.event_id) || session.id!==order.stripe_checkout_session_id) {
          return new NextResponse("Zahlung stimmt nicht mit Bestellung überein",{status:400});
        }
        if(order.payment_status==="paid"&&!expectedMode)return NextResponse.json({received:true,skipped:true});

        if(order.payment_status!=="paid"){
        const { error: updateError } = await supabase
          .from("orders")
          .update({
            payment_status: "paid",
            paid_at: new Date().toISOString(),
            fulfillment_status: "waiting_for_batch",
            fulfillment_error: null,
            stripe_payment_intent_id:
              typeof session.payment_intent === "string"
                ? session.payment_intent
                : null,
          })
          .eq("id", orderId)
          .eq("stripe_checkout_session_id", session.id)
          .eq("payment_status", order.payment_status);

        if (updateError) {
          console.error("Fehler beim Updaten der Bestellung:", updateError);
          return new NextResponse("DB Update Fehler", { status: 500 });
        }

        }
        if(expectedMode){
          const {data:items,error:itemsError}=await supabase.from("order_items").select("print_option,frame_option,unit_price").eq("order_id",orderId).order("created_at",{ascending:true});
          if(itemsError||!items?.length||!await deliverPaymentReceipt(supabase,{kind:"photo",order,session,items,event:null,expiresAt:null}))return new NextResponse("Bestätigung ausstehend",{status:500});
        }
        return NextResponse.json({ received: true, type: "photo" });
      }

      console.error("Weder order_id noch snapkey_order_id in Metadata gefunden");
      return new NextResponse("Keine passende Bestell-ID in Metadata", {
        status: 400,
      });
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("Webhook Verarbeitung Fehler:", err);
    return new NextResponse("Webhook Verarbeitung fehlgeschlagen", {
      status: 500,
    });
  }
}
