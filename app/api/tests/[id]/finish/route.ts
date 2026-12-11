import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { AppError } from "@/lib/errors";
import { accountCookieName, finishAccount, getCurrentAccountForTest } from "@/lib/account-service";
import { getPlace } from "@/lib/place-service";
import { getTest } from "@/lib/test-service";

type Props = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: Props) {
  try {
    const { id } = await params;
    const store = await cookies();
    const accountId = store.get(accountCookieName())?.value;
    if (!accountId) return NextResponse.json({ error: "Hesap bulunamadi" }, { status: 401 });

    const test = await getTest(id);
    if (!test) return NextResponse.json({ error: "Test bulunamadi" }, { status: 404 });

    await finishAccount(accountId, id);
    const account = await getCurrentAccountForTest(id);

    const places = (await Promise.all(test.venueIds.map((vid) => getPlace(vid)))).filter(
      (p): p is NonNullable<typeof p> => p !== null
    );

    const results = places.flatMap((p) => {
      const qs = p.data.test?.questions ?? [];
      const selected = account?.answers?.[p.id] ?? [-1, -1];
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
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Test bitirilemedi" }, { status: 500 });
  }
}
