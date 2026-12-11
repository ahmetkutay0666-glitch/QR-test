import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { createTest } from "@/lib/test-service";

export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as { name?: string; venueIds?: string[] };
    const id = await createTest(body.name ?? "", Array.isArray(body.venueIds) ? body.venueIds : []);
    return NextResponse.json({ id });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Test olusturulamadi" }, { status: 500 });
  }
}
