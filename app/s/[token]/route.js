import {createClient} from "@supabase/supabase-js";
import {NextResponse} from "next/server";
import {eventIdFromToken,eventGalleryPath,eventNfcUrl} from "../../../lib/event-link.mjs";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"};
const unavailable=()=>new Response("Dieses Album ist nicht verfügbar.",{status:404,headers});
export async function GET(request,{params}){
 const {token}=await params,id=eventIdFromToken(token);
 if(!id)return unavailable();
 try{
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
  const {data,error}=await db.from("events").select("slug").eq("id",id).maybeSingle();
  if(error)return new Response("Album derzeit nicht erreichbar.",{status:503,headers});
  const path=eventGalleryPath(data?.slug);
  if(!path)return unavailable();
  // This is a link to the normal guest-login page, never an authentication token.
  const canonical=eventNfcUrl(id);
  if(!canonical)return new Response("Album derzeit nicht erreichbar.",{status:503,headers});
  return NextResponse.redirect(new URL(path,canonical),{status:307,headers});
 }catch{return new Response("Album derzeit nicht erreichbar.",{status:503,headers});}
}
