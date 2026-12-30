import { NextResponse } from "next/server";
import {createClient} from "@supabase/supabase-js";
import {signToken} from "../../../lib/access-control.mjs";
import {createHash,timingSafeEqual} from "node:crypto";
import {consumeRateLimit} from "../../../lib/rate-limit.mjs";
const supabase=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);

export async function POST(req) {
  try {
    const { password } = await req.json();

    if (typeof password!=="string"||!password||password.length>256) {
      return NextResponse.json(
        { error: "Passwort fehlt." },
        { status: 400 }
      );
    }

    if (!process.env.ADMIN_PASSWORD) {
      return NextResponse.json(
        { error: "ADMIN_PASSWORD fehlt." },
        { status: 500 }
      );
    }

    if(!await consumeRateLimit(supabase,req,"global-admin","all",5,900))
      return NextResponse.json({error:"Zu viele Versuche. Bitte später erneut versuchen."},{status:429,headers:{"Retry-After":"900","Cache-Control":"no-store"}});
    if (!timingSafeEqual(createHash("sha256").update(password).digest(),createHash("sha256").update(process.env.ADMIN_PASSWORD).digest())) {
      return NextResponse.json(
        { error: "Falsches Passwort." },
        { status: 401 }
      );
    }

    const token = signToken({
      role: "super_admin",
      exp: Date.now() + 1000 * 60 * 60 * 8,
    });

    const response = NextResponse.json({
      success: true,
    });

    response.cookies.set("admin_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 8,
    });

    return response;
  } catch (error) {
    console.error("Admin login failed");

    return NextResponse.json(
      { error: "Serverfehler." },
      { status: 500 }
    );
  }
}
