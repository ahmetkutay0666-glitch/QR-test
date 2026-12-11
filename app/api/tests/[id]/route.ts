import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { deleteTest } from "@/lib/test-service";

type Props = { params: Promise<{ id: string }> };

export async function DELETE(_req: Request, { params }: Props) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }

  try {
    const { id } = await params;
    await deleteTest(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Test silinemedi" }, { status: 500 });
  }
}
