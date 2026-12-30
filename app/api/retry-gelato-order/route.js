import { fulfillmentEnabled } from "../../../lib/release-controls.mjs";
import { isGlobalAdmin } from "../../../lib/access-control.mjs";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createGelatoOrder } from "../../../lib/gelato";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function POST(req) {
  if (!fulfillmentEnabled()) return NextResponse.json({error:"Bestellungen sind vorübergehend nicht verfügbar."}, {status:503});
  if (!isGlobalAdmin(req)) return NextResponse.json({error:"Nicht autorisiert"}, {status:401});
  try {
    const body = await req.json();
    const { orderId } = body;

    if (!orderId) {
      return NextResponse.json(
        { error: "orderId fehlt" },
        { status: 400 }
      );
    }

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .single();

    if (orderError || !order) {
      return NextResponse.json(
        { error: "Order nicht gefunden" },
        { status: 404 }
      );
    }

    if (order.payment_status !== "paid" || order.fulfillment_status !== "failed") return NextResponse.json({error:"Nur bezahlte fehlgeschlagene Bestellungen"}, {status:409});

    const { data: items, error: itemsError } = await supabase
      .from("order_items")
      .select("*")
      .eq("order_id", orderId);

    if (itemsError || !items) {
      return NextResponse.json(
        { error: "Order Items nicht gefunden" },
        { status: 500 }
      );
    }

    try {
      const gelatoOrder = await createGelatoOrder(order, items);

      await supabase
        .from("orders")
        .update({
          fulfillment_status: "submitted",
          gelato_order_id: gelatoOrder.id,
          gelato_status: gelatoOrder.status || "created",
          partner_name: "gelato",
          fulfillment_error: null,
        })
        .eq("id", orderId);

      return NextResponse.json({
        success: true,
        gelatoOrderId: gelatoOrder.id,
      });
    } catch (error) {
      console.error("Retry Gelato Fehler:", error);

      await supabase
        .from("orders")
        .update({
          fulfillment_status: "failed",
          fulfillment_error: String(error?.message || error),
        })
        .eq("id", orderId);

      return NextResponse.json(
        {
          error: "Gelato Retry fehlgeschlagen",
          details: String(error?.message || error),
        },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error("Retry API Fehler:", error);

    return NextResponse.json(
      { error: "Interner Fehler" },
      { status: 500 }
    );
  }
}
