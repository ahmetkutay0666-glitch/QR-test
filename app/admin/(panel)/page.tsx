import Link from "next/link";
import DeleteButton from "@/components/DeleteButton";
import DeleteTestButton from "@/components/DeleteTestButton";
import { getPlace, listPlaces } from "@/lib/place-service";
import { listTests } from "@/lib/test-service";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const [places, tests] = await Promise.all([listPlaces(), listTests()]);
  const usedVenueIds = new Set(tests.flatMap((t) => t.venueIds));
  const standalonePlaces = places.filter((p) => !usedVenueIds.has(p.id));

  const [standaloneFull, testsWithVenues] = await Promise.all([
    Promise.all(standalonePlaces.map((p) => getPlace(p.id))),
    Promise.all(
      tests.map(async (t) => {
        const venues = (await Promise.all(t.venueIds.map((id) => getPlace(id)))).filter(
          (p): p is NonNullable<typeof p> => p !== null
        );
        return { ...t, venues };
      })
    ),
  ]);

  const standaloneViews = standaloneFull.filter((p): p is NonNullable<typeof p> => p !== null);

  return (
    <main className="mx-auto max-w-5xl p-6">
      <div className="mb-8 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-neutral-500">Yönetim</p>
          <h1 className="mt-2 text-2xl font-semibold text-neutral-100">Mekanlar ve Testler</h1>
          <p className="mt-1 text-sm text-neutral-400">Mekanları yönetin, seçtiklerinizi ortak teste bağlayın.</p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/test"
            className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-200 transition hover:bg-neutral-800"
          >
            Ortak Test Oluştur
          </Link>
          <Link
            href="/admin/yeni"
            className="rounded-lg bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-900 transition hover:bg-white"
          >
            + Yeni Mekan
          </Link>
        </div>
      </div>

      <div className="space-y-8">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-medium uppercase tracking-[0.16em] text-neutral-400">Mekanlar</h2>
            <span className="text-xs text-neutral-500">{standaloneViews.length} mekan</span>
          </div>
          <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900">
            {standaloneViews.map((p, index) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-4 border-b border-neutral-800 p-4 last:border-b-0"
              >
                <div className="flex items-center gap-4">
                  <span className="flex h-8 w-8 items-center justify-center rounded-md bg-neutral-800 text-xs text-neutral-400">
                    {index + 1}
                  </span>
                  <div>
                    <p className="font-medium text-neutral-100">{p.data.name}</p>
                    <p className="mt-0.5 text-xs text-neutral-500">ID: {p.id}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-sm">
                  <Link href={`/m/${p.id}`} target="_blank" className="text-neutral-400 hover:text-neutral-100">
                    Görüntüle
                  </Link>
                  <Link href={`/admin/${p.id}`} className="text-neutral-300 hover:text-white">
                    Düzenle
                  </Link>
                  <DeleteButton id={p.id} name={p.data.name} />
                </div>
              </div>
            ))}
            {standaloneViews.length === 0 && (
              <p className="p-8 text-sm text-neutral-500">Bağımsız mekan yok. Yeni mekan ekleyebilir veya testleri aşağıdan yönetebilirsiniz.</p>
            )}
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-medium uppercase tracking-[0.16em] text-neutral-400">Testler</h2>
            <span className="text-xs text-neutral-500">{testsWithVenues.length} test</span>
          </div>

          <div className="space-y-4">
            {testsWithVenues.map((t) => (
              <div key={t.id} className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-base font-semibold text-neutral-100">{t.name}</p>
                    <p className="mt-1 text-xs text-neutral-500">{t.venues.length} mekan</p>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <Link href={`/test/${t.id}`} className="text-neutral-300 hover:text-white">
                      Testi aç
                    </Link>
                    <DeleteTestButton id={t.id} name={t.name} />
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  {t.venues.map((p, index) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-4 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-neutral-800 text-xs text-neutral-400">
                          {index + 1}
                        </span>
                        <div>
                          <p className="text-sm font-medium text-neutral-100">{p.data.name}</p>
                          <p className="text-[11px] text-neutral-500">ID: {p.id}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-sm">
                        <Link href={`/m/${p.id}`} target="_blank" className="text-neutral-400 hover:text-neutral-100">
                          Görüntüle
                        </Link>
                        <Link href={`/admin/${p.id}`} className="text-neutral-300 hover:text-white">
                          Düzenle
                        </Link>
                      </div>
                    </div>
                  ))}
                  {t.venues.length === 0 && (
                    <p className="text-sm text-neutral-500">Bu testte mekan yok.</p>
                  )}
                </div>
              </div>
            ))}

            {testsWithVenues.length === 0 && (
              <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-8 text-sm text-neutral-500">
                Henüz test yok. <Link href="/test" className="text-neutral-200 underline underline-offset-4">Ortak test oluştur</Link>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

