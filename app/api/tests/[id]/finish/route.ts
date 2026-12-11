import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { accountCookieName, answersCookieName } from "@/lib/account-service";
import { getPlace } from "@/lib/place-service";
import { getTest } from "@/lib/test-service";

type Props = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Props) {
  try {
    const { id } = await params;
    const store = await cookies();
    const accountRaw = store.get(accountCookieName())?.value;
    if (!accountRaw) return NextResponse.json({ error: "Hesap bulunamadi" }, { status: 401 });

    let account: { testId?: string; name?: string; className?: string; id?: string } | null = null;
    try { account = JSON.parse(accountRaw); } catch { account = null; }
    if (!account || account.testId !== id) {
      return NextResponse.json({ error: "Hesap bulunamadi" }, { status: 401 });
    }

    const test = await getTest(id);
    if (!test) return NextResponse.json({ error: "Test bulunamadi" }, { status: 404 });

    // answers from cookie
    let answers: Record<string, number[]> = {};
    const existing = store.get(answersCookieName(id))?.value;
    if (existing) {
      try { answers = JSON.parse(existing) as Record<string, number[]>; } catch { answers = {}; }
    }

    // optional merge from client (fallback)
    const body = (await req.json().catch(() => ({}))) as { answers?: Record<string, number[]> };
    if (body.answers && typeof body.answers === "object") {
      answers = { ...answers, ...body.answers };
    }

    // persist merged answers
    store.set(answersCookieName(id), JSON.stringify(answers), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    // mark completed
    store.set(accountCookieName(), JSON.stringify({ ...account, completedAt: new Date().toISOString() }), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    const places = (await Promise.all(test.venueIds.map((vid) => getPlace(vid)))).filter(
      (p): p is NonNullable<typeof p> => p !== null
    );

    const results = places.flatMap((p) => {
      const qs = p.data.test?.questions ?? [];
      const selected = answers[p.id] ?? [-1, -1];
      return qs.slice(0, 2).map((q, qi) => ({
        venueName: p.data.name,
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        selectedIndex: typeof selected[qi] === "number" ? selected[qi] : -1,
      }));
    });

    return NextResponse.json({
      ok: true,
      name: account?.name ?? "",
      className: account?.className ?? "",
      results,
    });
  } catch {
    return NextResponse.json({ error: "Test bitirilemedi" }, { status: 500 });
  }
}
