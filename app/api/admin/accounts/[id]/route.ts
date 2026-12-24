import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { deleteAccount } from "@/lib/account-service";

type Props = { params: Promise<{ id: string }> };

export async function DELETE(_req: Request, { params }: Props) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }
  try {
    const { id } = await params;
    await deleteAccount(id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Silinemedi" }, { status: 500 });
  }
}
