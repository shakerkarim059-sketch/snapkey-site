import { NextResponse } from "next/server";
import { getAccess, isGlobalAdmin } from "../../../lib/access-control.mjs";

export async function GET(request) {
  if (isGlobalAdmin(request)) {
    return NextResponse.json({
      authenticated: true,
      role: "admin",
      slug: null,
      eventId: null,
      globalAdmin: true,
    });
  }

  const session = getAccess(request);

  if (!session) {
    return NextResponse.json(
      { authenticated: false },
      { status: 401 }
    );
  }

  return NextResponse.json({
    authenticated: true,
    role: session.role,
    slug: session.slug,
    eventId: session.eventId,
    globalAdmin: false,
  });
}
