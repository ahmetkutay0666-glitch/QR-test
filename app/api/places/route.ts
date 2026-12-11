import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { fail } from "@/lib/http";
import { AppError } from "@/lib/errors";
import { parseMediaForm } from "@/lib/uploads";
import { parseFields } from "@/lib/place-data";
import { createPlace } from "@/lib/place-service";

// Yeni sayfa: metin alanları + medya dosyaları (multipart/form-data)
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });

  try {
    const form = await req.formData();
    const fields = parseFields(form);
    const files = await parseMediaForm(form);
    const id = await createPlace(fields, files);
    return NextResponse.json({ id }, { status: 201 });
  } catch (e) {
    if (!(e instanceof AppError)) console.error(e);
    return fail(e);
  }
}
