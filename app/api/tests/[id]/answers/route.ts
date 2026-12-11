import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { AppError } from "@/lib/errors";
import { accountCookieName, saveAccountAnswers } from "@/lib/account-service";

type Props = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Props) {
  try {
    const { id } = await params;
    const store = await cookies();
    const raw = store.get(accountCookieName())?.value;
    if (!raw) return NextResponse.json({ error: "Hesap bulunamadi" }, { status: 401 });

    let ref: { id?: string; testId?: string } | null = null;
    try { ref = JSON.parse(raw); } catch { ref = null; }
    if (!ref?.id || ref.testId !== id) {
      return NextResponse.json({ error: "Hesap bulunamadi" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as { placeId?: string; selected?: number[] };
    if (!body.placeId || !Array.isArray(body.selected)) {
      return NextResponse.json({ error: "Gecersiz veri" }, { status: 400 });
    }

    await saveAccountAnswers(ref.id, id, body.placeId, body.selected);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Cevaplar kaydedilemedi" }, { status: 500 });
  }
}
