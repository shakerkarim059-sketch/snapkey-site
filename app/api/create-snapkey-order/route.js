import {DESIGN_BUCKET,MAX_DESIGN_BYTES,inspectDesignReference,designPath} from "../../../lib/design-reference.mjs";
import {retentionEnabled,albumRetention,mayWriteMedia} from "../../../lib/album-retention.mjs";
import { commerceEnabled } from "../../../lib/release-controls.mjs";
import { isGlobalAdmin } from "../../../lib/access-control.mjs";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

import { SNAPKEY_TYPES as KEY_TYPES, snapkeyPrice } from "../../../lib/snapkey-pricing.mjs";

function verifySession(token) {
  const secret = process.env.SESSION_SECRET;
  if (!token || !secret) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payload, signature] = parts;

  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");

  if (signature !== expectedSignature) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data?.exp || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

export async function POST(request) {
  if (!commerceEnabled()) return NextResponse.json({error:"Bestellungen sind vorübergehend nicht verfügbar."}, {status:503});
  try {
    const admin = isGlobalAdmin(request);

    const token = request.cookies.get("event_session")?.value;
    const session = verifySession(token);

    if (!admin && !session) {
      return NextResponse.json(
        { error: "Nicht autorisiert." },
        { status: 401 }
      );
    }

    let body, reference=null;
    const multipart=request.headers?.get("content-type")?.startsWith("multipart/form-data");
    if(multipart){
      const length=Number(request.headers.get("content-length")||0);
      if(length>MAX_DESIGN_BYTES+64*1024)return NextResponse.json({error:"Referenzbild maximal 2 MB."},{status:413});
      const form=await request.formData();
      body=JSON.parse(String(form.get("order")||"{}"));
      reference=form.get("reference");
    }else body=await request.json();

    const {
      eventId,
      keyType,
      quantity,
      expectedTotalCents,
      designVariant,
      customerName,
      customerEmail,
      customerPhone,
      street,
      postalCode,
      city,
      country,
      orderNote,
    } = body || {};

    if (!eventId) {
      return NextResponse.json({ error: "Event fehlt." }, { status: 400 });
    }

    if (!admin && (session.role !== "admin" || String(session.eventId) !== String(eventId))) {
      return NextResponse.json(
        { error: "Session passt nicht zu diesem Event." },
        { status: 403 }
      );
    }

    if(retentionEnabled()){
      const {data:event,error}=await supabase.from("events").select("setup_completed,retention_exempt,retention_expires_at").eq("id",eventId).maybeSingle();
      if(error||!event||(event.setup_completed&&!mayWriteMedia(albumRetention(event))))return NextResponse.json({error:"Album nicht für neue Bestellungen verfügbar."},{status:403});
    }
    if (!keyType || !Object.hasOwn(KEY_TYPES,keyType)) {
      return NextResponse.json(
        { error: "Ungültiger Snapkey-Typ." },
        { status: 400 }
      );
    }

    const parsedQuantity = Number(quantity);

    if (!Number.isInteger(parsedQuantity) || parsedQuantity <= 0 || parsedQuantity > 10000) {
      return NextResponse.json(
        { error: "Ungültige Menge." },
        { status: 400 }
      );
    }

    if (!customerName?.trim()) {
      return NextResponse.json(
        { error: "Bitte deinen Namen eingeben." },
        { status: 400 }
      );
    }

    if (!customerEmail?.trim()) {
      return NextResponse.json(
        { error: "Bitte deine E-Mail eingeben." },
        { status: 400 }
      );
    }

    if (!street?.trim() || !postalCode?.trim() || !city?.trim()) {
      return NextResponse.json(
        { error: "Bitte die vollständige Adresse eingeben." },
        { status: 400 }
      );
    }

    const quote=snapkeyPrice(keyType,parsedQuantity);
    if(!quote)return NextResponse.json({error:"Versandpreis ist nicht verfügbar."},{status:503});
    if(process.env.SNAPKEY_PAYMENT_MODE==="live"&&country?.trim().toLowerCase()!=="deutschland")return NextResponse.json({error:"Lieferung derzeit nur innerhalb Deutschlands."},{status:400});
    const {unit:unitPrice,total:totalPrice,shipping}=quote;
    if ((expectedTotalCents !== undefined || process.env.SNAPKEY_PAYMENT_MODE === "live") && expectedTotalCents !== totalPrice) {
      return NextResponse.json({error:"Bestellpreis stimmt nicht überein. Bitte lade die Seite neu."},{status:409});
    }

    let referencePath=null,referenceId=null;
    if(reference){
      if(typeof designVariant!=="string"||!designVariant.startsWith("Eigenes Design"))return NextResponse.json({error:"Eigenes Design wählen."},{status:400});
      const inspected=await inspectDesignReference(reference);
      if(!inspected)return NextResponse.json({error:"Bitte ein gültiges JPG-, PNG- oder WebP-Bild bis 2 MB wählen."},{status:400});
      referenceId=crypto.randomUUID();
      referencePath=designPath(eventId,referenceId,inspected.extension);
      if(!referencePath)return NextResponse.json({error:"Ungültiges Event."},{status:400});
      const {error}=await supabase.storage.from(DESIGN_BUCKET).upload(referencePath,inspected.bytes,{contentType:inspected.type,upsert:false});
      if(error)return NextResponse.json({error:"Referenzbild konnte nicht gespeichert werden. Es wurde keine Bestellung ausgelöst."},{status:500});
    }
    const { data: createdOrder, error: orderError } = await supabase
      .from("snapkey_orders")
      .insert([
        {
          ...(referencePath?{id:referenceId,design_reference_path:referencePath}:{}),
          event_id: eventId,
          customer_name: customerName.trim(),
          customer_email: customerEmail.trim(),
          customer_phone: customerPhone?.trim() || null,
          street: street.trim(),
          postal_code: postalCode.trim(),
          city: city.trim(),
          country: country?.trim() || "Deutschland",
          note: orderNote?.trim() || null,
          key_type: keyType,
          design_variant: designVariant || null,
          quantity: parsedQuantity,
          unit_price: unitPrice,
          total_price: totalPrice,
          ...(shipping>0?{shipping_cents:shipping,delivery_terms:process.env.SNAPKEY_DE_DELIVERY_TERMS||null}:{}),
          payment_status: "pending",
          status: "neu",
          fulfillment_status: "not_started",
        },
      ])
      .select()
      .single();

    if (orderError) {
      if(referencePath)await supabase.storage.from(DESIGN_BUCKET).remove([referencePath]);
      console.error("Fehler beim Speichern der Snapkey-Bestellung:", orderError);
      return NextResponse.json(
        {
          error: "Snapkey-Bestellung konnte nicht gespeichert werden.",
          details: orderError.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      order: {id:createdOrder.id,total_price:createdOrder.total_price},
    });
  } catch (error) {
    console.error("Fehler bei create-snapkey-order API:", error);
    return NextResponse.json(
      { error: "Interner Serverfehler." },
      { status: 500 }
    );
  }
}
