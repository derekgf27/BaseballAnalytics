import { NextResponse } from "next/server";
import { answerReportsAssistant, type ReportsAssistantContext } from "@/lib/assistant/reportsAssistant";
import { AuthError, requireAppAccess } from "@/lib/auth/requireRole";

type RequestBody = {
  query?: string;
  context?: ReportsAssistantContext;
};

/** Keeps a single request from sending an unbounded prompt to the LLM. */
const MAX_QUERY_LENGTH = 1000;
const MAX_BODY_BYTES = 1024 * 1024;

export async function POST(req: Request) {
  try {
    await requireAppAccess();
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    return NextResponse.json({ error: "Could not verify access." }, { status: 500 });
  }

  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    }
    const body = JSON.parse(raw) as RequestBody;
    const query = body.query?.trim() ?? "";
    if (!query) return NextResponse.json({ error: "Query is required." }, { status: 400 });
    if (query.length > MAX_QUERY_LENGTH) {
      return NextResponse.json({ error: `Query must be ${MAX_QUERY_LENGTH} characters or fewer.` }, { status: 400 });
    }

    const context: ReportsAssistantContext = body.context ?? {
      game: null,
      preGameOverview: null,
      teamTrendInsights: [],
    };

    const result = await answerReportsAssistant(query, context);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Could not process assistant request." }, { status: 500 });
  }
}
