import { commerceEnabled } from "../../../lib/release-controls.mjs";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {sealAlbumCode,normalizeCode,codesEqual,escapeHtml} from "../../../lib/album-codes.mjs";
import {consumeRateLimit} from "../../../lib/rate-limit.mjs";
import {randomUUID} from "node:crypto";
import {setEventSession} from "../../../lib/event-session.mjs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

function generateSlug(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-");
}

export async function POST(request) {
  if (!commerceEnabled()) return NextResponse.json({error:"Bestellungen sind vorübergehend nicht verfügbar."}, {status:503});
  try {
    if (!process.env.SESSION_SECRET) throw new Error("Missing session secret");
    const body = await request.json();

    const {
      title,
      location,
      category,
      date,
      description,
      creatorEmail,
      password,
      adminPassword,
    } = body || {};

    if (typeof title!=="string"||!title.trim()||title.length>160) {
      return NextResponse.json(
        { error: "Bitte Titel eingeben." },
        { status: 400 }
      );
    }

    if (typeof creatorEmail!=="string"||creatorEmail.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(creatorEmail.trim())) {
      return NextResponse.json(
        { error: "Bitte E-Mail eingeben." },
        { status: 400 }
      );
    }

    if (normalizeCode(password).length<4||normalizeCode(password).length>128) {
      return NextResponse.json(
        { error: "Gäste-Code muss mindestens 4 Zeichen haben." },
        { status: 400 }
      );
    }

    if (normalizeCode(adminPassword).length<8||normalizeCode(adminPassword).length>128||codesEqual(password,adminPassword)) {
      return NextResponse.json(
        { error: "Admin-Code muss mindestens 8 Zeichen haben und sich vom Gäste-Code unterscheiden." },
        { status: 400 }
      );
    }

    if(!await consumeRateLimit(supabase,request,"create-ip","all",5,3600) ||
       !await consumeRateLimit(supabase,request,"create-email",creatorEmail.trim().toLowerCase(),3,3600,{shared:true})){
      return NextResponse.json({error:"Zu viele Album-Anfragen. Bitte später erneut versuchen."},{status:429,headers:{"Retry-After":"3600"}});
    }
    const slug = `${generateSlug(title).slice(0,120)}-${randomUUID()}`;

    const { data, error } = await supabase
      .from("events")
      .insert([
        {
          title,
          location: location || null,
          category: category || null,
          start_date: date || null,
          description: description || null,
          creator_email: creatorEmail.trim().toLowerCase(),
          access_password: sealAlbumCode(password,slug,"guest"),
          admin_password: sealAlbumCode(adminPassword,slug,"admin"),
          slug,
        },
      ])
      .select("id, slug, title")
      .single();

    if (error) {
      console.error("Event creation failed");
      return NextResponse.json(
        { error: "Event konnte nicht erstellt werden." },
        { status: 500 }
      );
    }

    const eventUrl = `${process.env.NEXT_PUBLIC_APP_URL}/event/${encodeURIComponent(data.slug)}`;

    let emailAccepted=false;
    try {
      if (process.env.SNAPKEY_EMAIL_MODE === "live" && process.env.RESEND_API_KEY) { const result=await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "snapkey-album-created-"+data.id,
        },
        body: JSON.stringify({
          from: "Snapkey <info@mail.getsnapkey.de>",
          to: creatorEmail.trim().toLowerCase(),
          ...(process.env.SNAPKEY_BUSINESS_EMAIL?{reply_to:process.env.SNAPKEY_BUSINESS_EMAIL}:{}),
          subject: "Dein Snapkey Album wurde erstellt 🎉",
          html: `
            <div style="margin:0;padding:0;background:#faf8f5;font-family:Arial,sans-serif;color:#1a1612;">
              <div style="max-width:620px;margin:0 auto;padding:32px 18px;">
                <div style="background:#ffffff;border:1px solid #ebe5dd;border-radius:28px;padding:32px;box-shadow:0 18px 50px rgba(26,22,18,0.08);">
                  <div style="font-size:28px;font-weight:800;letter-spacing:-0.04em;color:#1a1612;margin-bottom:24px;">
                    getsnapkey
                  </div>

                  <div style="display:inline-block;padding:8px 14px;background:#f5efe7;border:1px solid #ebe5dd;border-radius:999px;font-size:13px;font-weight:700;color:#6b5f54;margin-bottom:18px;">
                    Dein Album wurde erstellt
                  </div>

                  <h1 style="margin:0;font-size:34px;line-height:1.08;letter-spacing:-0.05em;color:#1a1612;">
                    Dein gemeinsames Album wurde erstellt.
                  </h1>

                  <p style="margin:18px 0 0;font-size:16px;line-height:1.7;color:#6b5f54;">
                    Dein Album wurde erstellt. Nach der Freischaltung kannst du den Link mit Familie,
                    Freunden oder Gästen teilen und Fotos sammeln.
                  </p>

                  <a href="${eventUrl}" style="display:block;text-align:center;background:#1a1612;color:#ffffff;text-decoration:none;font-size:16px;font-weight:800;padding:16px 22px;border-radius:999px;margin:28px 0;">
                    Album öffnen
                  </a>

                  <div style="padding:20px;background:#f5efe7;border:1px solid #ebe5dd;border-radius:20px;margin-bottom:24px;">
                    <div style="font-size:14px;font-weight:800;color:#1a1612;margin-bottom:16px;">
                      Deine Zugangsdaten
                    </div>

                    <div style="margin-bottom:16px;">
                      <div style="font-size:12px;font-weight:700;color:#9a8d82;text-transform:uppercase;">
                        Album-Link
                      </div>
                      <a href="${eventUrl}" style="display:block;margin-top:4px;color:#1a1612;text-decoration:none;font-size:14px;line-height:1.5;word-break:break-all;">
                        ${eventUrl}
                      </a>
                    </div>

                    <div style="margin-bottom:16px;">
                      <div style="font-size:12px;font-weight:700;color:#9a8d82;text-transform:uppercase;">
                        Zugangscode für Gäste
                      </div>
                      <div style="margin-top:4px;font-size:16px;font-weight:700;color:#1a1612;">
                        ${escapeHtml(normalizeCode(password))}
                      </div>
                    </div>

                    <div>
                      <div style="font-size:12px;font-weight:700;color:#9a8d82;text-transform:uppercase;">
                        Admin-Code
                      </div>
                      <div style="margin-top:4px;font-size:16px;font-weight:700;color:#1a1612;">
                        ${escapeHtml(normalizeCode(adminPassword))}
                      </div>
                    </div>
                  </div>

                  <div style="display:grid;gap:12px;">
                    <div style="padding:16px;border:1px solid #ebe5dd;border-radius:18px;">
                      <div style="font-size:14px;font-weight:800;color:#1a1612;margin-bottom:4px;">
                        1. Link teilen
                      </div>
                      <div style="font-size:14px;line-height:1.55;color:#6b5f54;">
                        Teile den Album-Link per WhatsApp, Einladung, QR-Code oder Snapkey mit deinen Gästen.
                      </div>
                    </div>

                    <div style="padding:16px;border:1px solid #ebe5dd;border-radius:18px;">
                      <div style="font-size:14px;font-weight:800;color:#1a1612;margin-bottom:4px;">
                        2. Gäste einladen
                      </div>
                      <div style="font-size:14px;line-height:1.55;color:#6b5f54;">
                        Deine Gäste können Fotos und Videos direkt über den Browser hochladen.
                      </div>
                    </div>

                    <div style="padding:16px;border:1px solid #ebe5dd;border-radius:18px;">
                      <div style="font-size:14px;font-weight:800;color:#1a1612;margin-bottom:4px;">
                        3. Erinnerungen sammeln
                      </div>
                      <div style="font-size:14px;line-height:1.55;color:#6b5f54;">
                        Alle Inhalte landen automatisch in deinem gemeinsamen Album.
                      </div>
                    </div>
                  </div>

                  <div style="margin:24px 0 0;padding:16px;background:#f5efe7;border:1px solid #ebe5dd;border-radius:18px;">
                    <div style="font-size:14px;font-weight:800;color:#1a1612;margin-bottom:6px;">
                      Speicherdauer
                    </div>
                    <div style="font-size:14px;line-height:1.6;color:#6b5f54;">
                      30 Tage Speicherzeit sind ab Eventdatum (bei mehrtägigen Events ab Eventende) oder späterer bezahlter Freischaltung inklusive.
                      Weitere 30 Tage sind einmalig für 4,99 € buchbar, ohne automatische Verlängerung. Vor Ablauf gibt es eine Erinnerung; als Album-Admin kannst du deine Originaldateien als ZIP sichern.
                    </div>
                  </div>

                  <p style="margin:26px 0 0;font-size:13px;line-height:1.6;color:#9a8d82;">
                    Wichtig: Bewahre diese E-Mail gut auf. Sie enthält deinen Album-Link,
                    den Gäste-Zugangscode und deinen Admin-Code.
                  </p>

                  <div style="height:1px;background:#ebe5dd;margin:26px 0;"></div>

                  <p style="margin:0;font-size:14px;line-height:1.6;color:#6b5f54;">
                    Viele Grüße<br />
                    <strong style="color:#1a1612;">Dein Snapkey Team</strong>
                  </p>
                </div>

                <p style="margin:18px 0 0;text-align:center;font-size:12px;color:#9a8d82;">
                  Diese E-Mail wurde automatisch versendet, weil ein Snapkey Album
                  mit deiner E-Mail-Adresse erstellt wurde.
                </p>
              </div>
            </div>
          `,
        }),
      });
      emailAccepted=result.ok;
      if(!emailAccepted)console.error("Album email provider declined");
      }
    } catch (mailError) {
      console.error("Album email failed");
    }

    const response = NextResponse.json({
      success: true,
      event: data,
      emailAccepted,
    });
    // The insert is authoritative: bind the new admin session to this exact
    // album only. No submitted slug, ID, or role is trusted.
    if (!setEventSession(response, data, "admin")) throw new Error("Could not establish new album session");
    return response;
  } catch (error) {
    console.error("Create event API failed");
    return NextResponse.json(
      { error: "Interner Serverfehler." },
      { status: 500 }
    );
  }
}
