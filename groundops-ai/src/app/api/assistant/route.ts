import { NextResponse } from "next/server";
import { z } from "zod";
import { answerPrompt } from "@/lib/assistant";

export const dynamic = "force-dynamic";

const Body = z.object({ prompt: z.string().min(1).max(500) });

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Prompt must be 1–500 characters" }, { status: 400 });
  }
  return NextResponse.json(answerPrompt(parsed.data.prompt));
}
