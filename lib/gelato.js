import { fulfillmentEnabled } from "./release-controls.mjs";
import { createClient } from "@supabase/supabase-js";
import { getGelatoUid } from "./pricing";

export async function createGelatoOrder(order, items) {
  if (!fulfillmentEnabled()) throw new Error("Druckbestellungen sind deaktiviert.");
  const apiKey = process.env.GELATO_API_KEY;

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
  const gelatoItems = await Promise.all(items.map(async (item, index) => {
    const {data:signed,error:signError}=await supabase.storage.from("photos").createSignedUrl(item.photo_path,60*60*24);
    if(signError||!signed?.signedUrl) throw new Error("Bild konnte nicht für die Druckbestellung freigegeben werden.");
    const gelatoUid = getGelatoUid(item.print_option, item.frame_option);

    if (!gelatoUid) {
      throw new Error(
        `Keine Gelato UID für Größe "${item.print_option}" und Rahmen "${item.frame_option}" gefunden.`
      );
    }

    return {
      itemReferenceId: String(item.id || index + 1),
      productUid: gelatoUid,
      files: [
        {
          type: "default",
          url: signed.signedUrl,
        },
      ],
      quantity: 1,
    };
  }));

  const batchId = `batch-${Date.now()}`;

  const payload = {
    orderType: "order",
    orderReferenceId: batchId,
    customerReferenceId: batchId,
    currency: "EUR",
    items: gelatoItems,
    shippingAddress: {
      firstName: process.env.BATCH_SHIP_NAME || "Snapkey",
      lastName: "",
      addressLine1: process.env.BATCH_SHIP_STREET || "",
      city: process.env.BATCH_SHIP_CITY || "",
      postCode: process.env.BATCH_SHIP_POSTCODE || "",
      country: process.env.BATCH_SHIP_COUNTRY || "DE",
      email: process.env.BATCH_SHIP_EMAIL || "",
    },
  };

  const response = await fetch("https://order.gelatoapis.com/v4/orders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": apiKey,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();

  if (!response.ok) {
    console.error("Gelato Fehler:", data);
    throw new Error(JSON.stringify(data));
  }

  return data;
}
