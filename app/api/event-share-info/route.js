import {retentionEnabled,albumRetention,mayWriteMedia} from "../../../lib/album-retention.mjs";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {getAccess,hasEventAccess} from "../../../lib/access-control.mjs";
import {openAlbumCode} from "../../../lib/album-codes.mjs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function POST(request) {
  try {
    const session = getAccess(request);

    if (!session) {
      return NextResponse.json(
        { error: "Nicht autorisiert." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const slug = body?.slug?.trim();

    if (!slug) {
      return NextResponse.json(
        { error: "Event fehlt." },
        { status: 400 }
      );
    }

    if (session.role!=="super_admin" && session.slug !== slug) {
      return NextResponse.json(
        { error: "Session passt nicht zu diesem Event." },
        { status: 403 }
      );
    }

    const { data: event, error } = await supabase
      .from("events")
      .select("id, slug, access_password"+(retentionEnabled()?",setup_completed,retention_exempt,retention_expires_at":""))
      .eq("slug", slug)
      .single();

    if (error || !event || !hasEventAccess(session,event.id)) {
      return NextResponse.json(
        { error: "Event nicht gefunden." },
        { status: 404 }
      );
    }

    if(retentionEnabled()&&!mayWriteMedia(albumRetention(event)))return NextResponse.json({error:"Album derzeit nicht zum Teilen verfügbar."},{status:403});
    return NextResponse.json({
      success: true,
      eventUrl: `${process.env.NEXT_PUBLIC_APP_URL}/event/${encodeURIComponent(event.slug)}`,
      guestCode: openAlbumCode(event.access_password,event.slug,"guest"),
    });
  } catch (error) {
    console.error("Event share failed");
    return NextResponse.json(
      { error: "Interner Serverfehler." },
      { status: 500 }
    );
  }
}
