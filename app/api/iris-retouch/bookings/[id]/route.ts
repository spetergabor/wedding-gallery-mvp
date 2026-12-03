import { NextRequest, NextResponse } from "next/server";
import { authenticateIrisRetouch } from "@/lib/iris-retouch-auth";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest) {
  const integration = await authenticateIrisRetouch(request);
  if (!integration) return NextResponse.json({ ok: false, code: "invalid_token" }, { status: 401 });
  return NextResponse.json(
    {
      ok: false,
      code: "irismoment_write_sync_disabled",
      message: "The irismoment connection is read-only. Booking visibility remains enabled."
    },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}
