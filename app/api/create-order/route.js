import {retentionEnabled,albumRetention,mayWriteMedia} from "../../../lib/album-retention.mjs";
import { photoCommerceEnabled } from "../../../lib/release-controls.mjs";
import { NextResponse } from "next/server";
import {isPrintablePhoto} from "../../../lib/photo-order-selection.mjs";
import { createClient } from "@supabase/supabase-js";
import { getAccess, hasEventAccess } from "../../../lib/access-control.mjs";
import { getProductPrice, BASE_PRINT_OPTIONS, FRAME_OPTIONS } from "../../../lib/pricing";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function POST(request) {
  if (!photoCommerceEnabled()) return NextResponse.json({error:"Bestellungen sind vorübergehend nicht verfügbar."}, {status:503});
  try {
    const session = getAccess(request);

    if (!session) {
      return NextResponse.json(
        { error: "Nicht autorisiert." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const {
      eventId,
      customerName,
      customerEmail,
      customerPhone,
      street,
      postalCode,
      city,
      country,
      orderNote,
      expectedTotalCents,
      photoIds,
      printOption,
      frameOption,
      items,
    } = body || {};

    if (!eventId) {
      return NextResponse.json({ error: "Event fehlt." }, { status: 400 });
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

    if (!hasEventAccess(session, eventId)) return NextResponse.json({error:"Session passt nicht zu diesem Event."},{status:403});
    if(retentionEnabled()){
      const {data:event,error}=await supabase.from("events").select("setup_completed,retention_exempt,retention_expires_at").eq("id",eventId).maybeSingle();
      if(error||!event||!mayWriteMedia(albumRetention(event)))return NextResponse.json({error:"Album nicht für neue Bestellungen verfügbar."},{status:403});
    }
    const requested = Array.isArray(items) ? items : (Array.isArray(photoIds) ? photoIds.map(photoId=>({photoId,printOption,frameOption})) : []);
    if (!requested.length || requested.length>100) return NextResponse.json({error:"Bitte 1 bis 100 Bilder auswählen."},{status:400});
    const uniquePhotoIds = requested.map(i=>String(i.photoId));
    if(new Set(uniquePhotoIds).size!==requested.length) return NextResponse.json({error:"Foto doppelt ausgewählt."},{status:400});
    const options = new Map();
    for(const i of requested) {
      if(!Object.hasOwn(BASE_PRINT_OPTIONS,i.printOption)||!Object.hasOwn(FRAME_OPTIONS,i.frameOption)) return NextResponse.json({error:"Ungültige Produktauswahl."},{status:400});
      const price=getProductPrice(i.printOption,i.frameOption);
      if(!Number.isSafeInteger(price)||price<=0) return NextResponse.json({error:"Ungültiger Preis."},{status:400});
      options.set(String(i.photoId),{printOption:i.printOption,frameOption:i.frameOption,price});
    }
    const totalPrice=[...options.values()].reduce((sum,i)=>sum+i.price,0);
    if ((expectedTotalCents !== undefined || process.env.SNAPKEY_PAYMENT_MODE === "live") && expectedTotalCents !== totalPrice) return NextResponse.json({error:"Bestellpreis stimmt nicht überein. Bitte lade die Seite neu."},{status:409});
    const firstOption=[...options.values()][0];

    const { data: photoRows, error: photosError } = await supabase
      .from("photos")
      .select("id, event_id, file_name, file_path, caption")
      .eq("event_id", eventId)
      .in("id", uniquePhotoIds);

    if (photosError) {
      console.error("Fehler beim Laden der Fotos:", photosError);
      return NextResponse.json(
        { error: "Fotos konnten nicht geprüft werden." },
        { status: 500 }
      );
    }

    if (!photoRows || photoRows.length !== uniquePhotoIds.length) {
      return NextResponse.json(
        { error: "Ein oder mehrere Fotos gehören nicht zu diesem Event." },
        { status: 400 }
      );
    }

    if (photoRows.some(photo => !isPrintablePhoto(photo))) return NextResponse.json({error:"Videodateien können nicht als Fotoabzug bestellt werden."},{status:400});

    const { data: createdOrder, error: orderError } = await supabase
      .from("orders")
      .insert([
        {
          event_id: eventId,
          customer_name: customerName.trim(),
          customer_email: customerEmail.trim(),
          customer_phone: customerPhone?.trim() || null,
          street: street.trim(),
          postal_code: postalCode.trim(),
          city: city.trim(),
          country: country?.trim() || "Deutschland",
          note: orderNote?.trim() || null,
          print_option: firstOption.printOption,
          frame_option: firstOption.frameOption,
          item_count: uniquePhotoIds.length,
          total_price: totalPrice,
          payment_status: "pending",
          status: "neu",
          fulfillment_status: "not_started",
        },
      ])
      .select()
      .single();

    if (orderError) {
      console.error("Fehler beim Speichern der Bestellung:", orderError);
      return NextResponse.json(
        { error: "Bestellung konnte nicht gespeichert werden." },
        { status: 500 }
      );
    }

    const photoMap = new Map(
      photoRows.map((photo) => [String(photo.id), photo])
    );

    const orderItemsPayload = uniquePhotoIds.map((photoId) => {
      const photo = photoMap.get(String(photoId));

      if (!photo) {
        throw new Error(`Foto ${photoId} konnte nicht gefunden werden.`);
      }

      return {
        order_id: createdOrder.id,
        photo_id: photo.id,
        photo_url: null,
        photo_path: photo.file_path,
        photo_caption: photo.caption || photo.file_name || "Foto",
        print_option: options.get(String(photoId)).printOption,
        frame_option: options.get(String(photoId)).frameOption,
        unit_price: options.get(String(photoId)).price,
      };
    });

    const { error: itemsError } = await supabase
      .from("order_items")
      .insert(orderItemsPayload);

    if (itemsError) {
      console.error("Fehler beim Speichern der Bestellpositionen:", itemsError);

      await supabase.from("orders").delete().eq("id", createdOrder.id);

      return NextResponse.json(
        { error: "Bestellpositionen konnten nicht gespeichert werden." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      order: createdOrder,
    });
  } catch (error) {
    console.error("Fehler bei create-order API:", error);
    return NextResponse.json(
      { error: "Interner Serverfehler." },
      { status: 500 }
    );
  }
}
