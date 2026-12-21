import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { AppError } from "@/lib/errors";
import { accountCookieName, createAccount } from "@/lib/account-service";
import { getTest } from "@/lib/test-service";

type Props = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Props) {
  try {
    const { id } = await params;
    const test = await getTest(id);
    if (!test) return NextResponse.json({ error: "Test bulunamadi" }, { status: 404 });

    const body = (await req.json().catch(() => ({}))) as { name?: string; className?: string };
    const account = await createAccount(id, body.name ?? "", body.className ?? "");

    const store = await cookies();
    store.set(
      accountCookieName(),
      JSON.stringify({ id: account.id, testId: account.testId, name: account.name, className: account.className }),
      {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      }
    );

    return NextResponse.json({ ok: true, account: { id: account.id, name: account.name, className: account.className } });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Hesap olusturulamadi" }, { status: 500 });
  }
}
