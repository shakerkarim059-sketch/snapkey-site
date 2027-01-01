import {retentionEnabled,albumRetention,albumSessionSeconds} from "../../../lib/album-retention.mjs";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {signToken} from "../../../lib/access-control.mjs";
import {albumRole,normalizeCode} from "../../../lib/album-codes.mjs";
import {consumeRateLimit} from "../../../lib/rate-limit.mjs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function POST(request) {
  try {
    const body = await request.json();
    const slug = typeof body?.slug==="string"?body.slug.trim():"";
    const password = normalizeCode(body?.password);

    if (!slug || slug.length>200 || !password || password.length>256) {
      return NextResponse.json(
        { error: "Slug und Passwort sind erforderlich." },
        { status: 400 }
      );
    }

    if(!await consumeRateLimit(supabase,request,"login-ip","all",40,600) ||
       !await consumeRateLimit(supabase,request,"login-album",slug,8,600)){
      return NextResponse.json({error:"Zu viele Versuche. Bitte später erneut versuchen."},{status:429,headers:{"Cache-Control":"no-store","Retry-After":"600"}});
    }
    const { data: event, error } = await supabase
      .from("events")
      .select("id, slug, access_password, admin_password" + (retentionEnabled()?",setup_completed,retention_exempt,retention_expires_at":""))
      .eq("slug", slug)
      .single();

    const role=error||!event?null:albumRole(password,event);
    if(!role)return NextResponse.json({error:"Zugangsdaten stimmen nicht."},{status:401,headers:{"Cache-Control":"no-store"}});
    const now=Date.now();
    const sessionSeconds=albumSessionSeconds(albumRetention(event,now),role,now);
    if(!sessionSeconds) return NextResponse.json({error:"Dieses Album ist noch nicht freigeschaltet oder abgelaufen."},{status:403,headers:{"Cache-Control":"no-store"}});
    const token = signToken({
      eventId: event.id,
      slug: event.slug,
      role,
      exp: now + 1000 * sessionSeconds,
    });

    const response = NextResponse.json({
      success: true,
      role,
    });

    response.cookies.set("event_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: sessionSeconds,
    });

    return response;
  } catch (error) {
    console.error("Event login failed");
    return NextResponse.json(
      { error: "Interner Serverfehler." },
      { status: 500 }
    );
  }
}
