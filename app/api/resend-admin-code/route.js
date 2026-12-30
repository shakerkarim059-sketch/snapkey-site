import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {openAlbumCode,codesEqual,escapeHtml} from "../../../lib/album-codes.mjs";
import {consumeRateLimit} from "../../../lib/rate-limit.mjs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function POST(request) {
  try {
    const body = await request.json();

    const slug = typeof body?.slug==="string"?body.slug.trim():"";
    const email = typeof body?.email==="string"?body.email.trim().toLowerCase():"";

    if (!slug || slug.length>200 || !email || email.length>254) {
      return NextResponse.json(
        { error: "Event und E-Mail sind erforderlich." },
        { status: 400 }
      );
    }

    if(!await consumeRateLimit(supabase,request,"resend-ip","all",5,3600) ||
       !await consumeRateLimit(supabase,request,"resend-email",slug+":"+email,2,3600,{shared:true}))
      return NextResponse.json({success:true,message:"Wenn die E-Mail-Adresse zum Album passt, wird der Code erneut angefordert. Bitte prüfe auch deinen Spam-Ordner. Falls keine Mail kommt, versuche es später erneut oder nutze den Support."});
    const { data: event, error } = await supabase
      .from("events")
      .select("title, slug, creator_email, admin_password, access_password")
      .eq("slug", slug)
      .single();

    if (error || !event) {
      return NextResponse.json({
        success: true,
        message:
          "Wenn die E-Mail-Adresse zum Album passt, wird der Code erneut angefordert. Bitte prüfe auch deinen Spam-Ordner. Falls keine Mail kommt, versuche es später erneut oder nutze den Support.",
      });
    }

    const creatorEmail = String(event.creator_email || "").trim().toLowerCase();

    if (creatorEmail !== email) {
      return NextResponse.json({
        success: true,
        message:
          "Wenn die E-Mail-Adresse zum Album passt, wird der Code erneut angefordert. Bitte prüfe auch deinen Spam-Ordner. Falls keine Mail kommt, versuche es später erneut oder nutze den Support.",
      });
    }

    const adminCode=openAlbumCode(event.admin_password,event.slug,"admin");
    const guestCode=openAlbumCode(event.access_password,event.slug,"guest");
    if(!adminCode||codesEqual(adminCode,guestCode)) return NextResponse.json({success:true,message:"Wenn die E-Mail-Adresse zum Album passt, wird der Code erneut angefordert. Bitte prüfe auch deinen Spam-Ordner. Falls keine Mail kommt, versuche es später erneut oder nutze den Support."});
    const eventUrl = `${process.env.NEXT_PUBLIC_APP_URL}/event/${encodeURIComponent(event.slug)}`;

    try { if (process.env.SNAPKEY_EMAIL_MODE === "live" && process.env.RESEND_API_KEY) { const result=await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "getsnapkey <info@mail.getsnapkey.de>",
        to: event.creator_email,
        ...(process.env.SNAPKEY_BUSINESS_EMAIL?{reply_to:process.env.SNAPKEY_BUSINESS_EMAIL}:{}),
        subject: "Dein Admin-Code für dein Snapkey Album",
        html: `
          <div style="margin:0;padding:0;background:#faf8f5;font-family:Arial,sans-serif;color:#1a1612;">
            <div style="max-width:620px;margin:0 auto;padding:32px 18px;">
              <div style="background:#ffffff;border:1px solid #ebe5dd;border-radius:28px;padding:32px;box-shadow:0 18px 50px rgba(26,22,18,0.08);">
                <div style="font-size:28px;font-weight:800;letter-spacing:-0.04em;color:#1a1612;margin-bottom:24px;">
                  getsnapkey
                </div>

                <div style="display:inline-block;padding:8px 14px;background:#f5efe7;border:1px solid #ebe5dd;border-radius:999px;font-size:13px;font-weight:700;color:#6b5f54;margin-bottom:18px;">
                  Admin-Code angefordert
                </div>

                <h1 style="margin:0;font-size:32px;line-height:1.1;letter-spacing:-0.05em;color:#1a1612;">
                  Hier ist dein Admin-Code.
                </h1>

                <p style="margin:18px 0 0;font-size:16px;line-height:1.7;color:#6b5f54;">
                  Für dein Album <strong style="color:#1a1612;">${escapeHtml(event.title)}</strong> wurde der Admin-Code erneut angefordert.
                </p>

                <div style="padding:20px;background:#f5efe7;border:1px solid #ebe5dd;border-radius:20px;margin:24px 0;">
                  <div style="font-size:12px;font-weight:700;color:#9a8d82;text-transform:uppercase;">
                    Admin-Code
                  </div>

                  <div style="margin-top:6px;font-size:22px;font-weight:800;color:#1a1612;">
                    ${escapeHtml(adminCode)}
                  </div>
                </div>

                <a href="${eventUrl}" style="display:block;text-align:center;background:#1a1612;color:#ffffff;text-decoration:none;font-size:16px;font-weight:800;padding:16px 22px;border-radius:999px;margin:24px 0;">
                  Album öffnen
                </a>

                <p style="margin:0;font-size:13px;line-height:1.6;color:#9a8d82;">
                  Wichtig: Teile diesen Admin-Code nicht mit Gästen. Gäste benötigen nur den Gäste-Zugangscode.
                </p>

                <div style="height:1px;background:#ebe5dd;margin:26px 0;"></div>

                <p style="margin:0;font-size:14px;line-height:1.6;color:#6b5f54;">
                  Viele Grüße<br />
                  <strong style="color:#1a1612;">Dein Snapkey Team</strong>
                </p>
              </div>
            </div>
          </div>
        `,
      }),
    });
      if(!result.ok)console.error("Admin recovery email provider declined");
    }}catch{console.error("Admin recovery email delivery uncertain");}

    return NextResponse.json({
      success: true,
      message:
        "Wenn die E-Mail-Adresse zum Album passt, wird der Code erneut angefordert. Bitte prüfe auch deinen Spam-Ordner. Falls keine Mail kommt, versuche es später erneut oder nutze den Support.",
    });
  } catch (error) {
    console.error("Admin code recovery failed");
    return NextResponse.json(
      { error: "Interner Serverfehler." },
      { status: 500 }
    );
  }
}
