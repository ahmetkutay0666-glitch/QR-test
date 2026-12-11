import Link from "next/link";
import CombinedTest from "@/components/CombinedTest";
import { getPlace, listPlaces } from "@/lib/place-service";
import { listTests } from "@/lib/test-service";

export const dynamic = "force-dynamic";

export default async function TestBuilderPage() {
  const [places, tests] = await Promise.all([listPlaces(), listTests()]);
  const usedVenueIds = new Set(tests.flatMap((t) => t.venueIds));
  const availablePlaces = places.filter((p) => !usedVenueIds.has(p.id));

  const full = await Promise.all(availablePlaces.map((p) => getPlace(p.id)));
  const venues = full
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .map((p) => ({
      id: p.id,
      name: p.data.name,
      questionCount: p.data.test?.questions?.length === 2 ? 2 : 0,
    }));

  return (
    <main className="min-h-screen bg-[#0f0f10] text-neutral-200">
      <div className="mx-auto max-w-4xl px-6 py-12 md:py-16">
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.24em] text-neutral-500">Test</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-neutral-100">Ortak Test Oluştur</h1>
            <p className="mt-2 text-sm text-neutral-400">
              İstediğiniz mekanları seçin. Seçilen mekanlar bu teste taşınır.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/admin/skorlar"
              className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800"
            >
              Skor Tablosu
            </Link>
            <Link
              href="/admin"
              className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800"
            >
              Panele dön
            </Link>
          </div>
        </div>

        {venues.length > 0 ? (
          <CombinedTest venues={venues} />
        ) : (
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-8 text-sm text-neutral-400">
            Teste eklenebilecek mekan kalmadı.{" "}
            <Link href="/admin" className="text-neutral-200 underline underline-offset-4">
              Mekanlara git
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
