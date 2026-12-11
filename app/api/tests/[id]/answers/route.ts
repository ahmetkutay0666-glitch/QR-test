import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { AppError } from "@/lib/errors";
import { accountCookieName, saveAccountAnswers } from "@/lib/account-service";

type Props = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Props) {
  try {
    const { id } = await params;
    const store = await cookies();
    const accountId = store.get(accountCookieName())?.value;
    if (!accountId) return NextResponse.json({ error: "Hesap bulunamadi" }, { status: 401 });

    const body = (await req.json().catch(() => ({}))) as { placeId?: string; selected?: number[] };
    if (!body.placeId || !Array.isArray(body.selected)) {
      return NextResponse.json({ error: "Gecersiz veri" }, { status: 400 });
    }

    await saveAccountAnswers(accountId, id, body.placeId, body.selected);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Cevaplar kaydedilemedi" }, { status: 500 });
  }
}
