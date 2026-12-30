import { commerceEnabled } from "../../../lib/release-controls.mjs";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
export async function POST(request) {
  if (!commerceEnabled()) return NextResponse.json({error:"Bestellungen sind vorübergehend nicht verfügbar."}, {status:503});
  try {
    const body=await request.json();
    const text=(key,max)=>typeof body[key]==="string"?body[key].trim().slice(0,max):"";
    const name=text("customer_name",150), email=text("customer_email",254), display=text("display_name",150);
    if(!name||!display||!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({error:"Ungültige Eingaben."},{status:400});
    const {error}=await supabase.from("card_orders").insert({
      customer_name:name,customer_email:email,display_name:display,
      bio:text("bio",2000)||null,instagram:text("instagram",200)||null,whatsapp:text("whatsapp",100)||null,
      website:text("website",300)||null,card_style:text("card_style",60)||"classic-black",
      note:text("note",2000)||null,status:"neu"
    });
    if(error) throw error;
    return NextResponse.json({success:true});
  } catch {return NextResponse.json({error:"Bestellung konnte nicht gespeichert werden."},{status:500});}
}
