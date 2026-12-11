import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { accountCookieName, answersCookieName } from "@/lib/account-service";

type Props = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Props) {
  try {
    const { id } = await params;
    const store = await cookies();
    const accountRaw = store.get(accountCookieName())?.value;
    if (!accountRaw) return NextResponse.json({ error: "Hesap bulunamadi" }, { status: 401 });

    let account: { testId?: string } | null = null;
    try { account = JSON.parse(accountRaw); } catch { account = null; }
    if (!account || account.testId !== id) {
      return NextResponse.json({ error: "Hesap bulunamadi" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as { placeId?: string; selected?: number[] };
    if (!body.placeId || !Array.isArray(body.selected)) {
      return NextResponse.json({ error: "Gecersiz veri" }, { status: 400 });
    }

    const key = answersCookieName(id);
    let answers: Record<string, number[]> = {};
    const existing = store.get(key)?.value;
    if (existing) {
      try { answers = JSON.parse(existing) as Record<string, number[]>; } catch { answers = {}; }
    }

    const clean = [0, 1].map((i) => {
      const v = body.selected![i];
      return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 3 ? v : -1;
    });
    answers[body.placeId] = clean;

    store.set(key, JSON.stringify(answers), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Cevaplar kaydedilemedi" }, { status: 500 });
  }
}
