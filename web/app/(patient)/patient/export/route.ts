import { getRouteHandlerSupabaseClient } from "@/lib/database/server-client";
import { exportPatientData } from "@/lib/patient/data-controls";
import { toErrorResponse } from "@/lib/utilities/errors";

// Reads the signed-in user's cookies, so it must never be pre-rendered or cached at build time.
export const dynamic = "force-dynamic";

/** GET /patient/export: everything the signed-in patient has stored with Diagnowise, as a JSON download. */
export async function GET() {
  try {
    const data = await exportPatientData(getRouteHandlerSupabaseClient());
    const stamp = data.exportedAt.slice(0, 10);
    return new Response(JSON.stringify(data, null, 2), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="diagnowise-my-data-${stamp}.json"`, "Cache-Control": "no-store" },
    });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  }
}
