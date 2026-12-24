import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getEmbedUrl } from "@/lib/media";
import { getPlace, getPlaceNames } from "@/lib/place-service";
import { getTest, getTestByVenueId } from "@/lib/test-service";
import { getCurrentAccountForTest } from "@/lib/account-service";
import PlaceTest from "@/components/PlaceTest";
import TestAccountGate from "@/components/TestAccountGate";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ k?: string; test?: string }>;
};

const loadPlace = cache(getPlace);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const place = await loadPlace(id);
  if (!place) return { title: "Sayfa bulunamadı" };
  return { title: place.data.name, description: place.data.summary ?? undefined };
}

export default async function VisitorPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const place = await loadPlace(id);
  if (!place) notFound();

  const d = place.data;

  const embed = d.videoUrl ? getEmbedUrl(d.videoUrl) : null;
  const videoSrc = place.video?.url ?? null;
  const heroImage = place.images[0];

  const testId = typeof sp.test === "string" ? sp.test : null;
  const test = testId ? await getTest(testId) : await getTestByVenueId(id);
  const venueIds = test?.venueIds ?? [];
  const index = test ? venueIds.indexOf(id) : -1;
  const total = venueIds.length;

  const account = test && index >= 0 ? await getCurrentAccountForTest(test.id) : null;
  if (test && index >= 0 && !account) {
    return <TestAccountGate testId={test.id} testName={test.name} />;
  }

  const names = test ? await getPlaceNames(venueIds) : {};
  const testVenues = test
    ? venueIds.map((vid, i) => ({
        id: vid,
        name: names[vid] ?? `Sayfa ${i + 1}`,
      }))
    : [];

  function isCompleted(venueId: string) {
    const selected = account?.answers?.[venueId];
    if (!Array.isArray(selected)) return false;
    return selected.slice(0, 2).every((v) => typeof v === "number" && v >= 0);
  }

  return (
    <main className="min-h-screen bg-[#0f0f10] text-neutral-200">
      <div className="mx-auto max-w-3xl px-6 py-16 md:py-24">
        {test && index >= 0 && (
          <div className="mb-8 rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-500">{test.name}</p>
                <p className="mt-1 text-sm text-neutral-300">
                  Sayfa {index + 1} / {total}
                </p>
              </div>
              <p className="text-xs text-neutral-500">{testVenues.filter((v) => isCompleted(v.id)).length}/{total} tamamlandı</p>
            </div>

            {testVenues.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {testVenues.map((v, i) => {
                  const done = isCompleted(v.id);
                  const active = v.id === id;
                  return (
                    <Link
                      key={v.id}
                      href={`/m/${v.id}?test=${test.id}`}
                      className={`relative rounded-lg border px-3 py-2 pr-8 text-sm transition ${
                        active
                          ? "border-neutral-500 bg-neutral-800 text-neutral-100"
                          : "border-neutral-800 bg-neutral-950 text-neutral-300 hover:border-neutral-700"
                      }`}
                    >
                      <span className="block truncate">
                        <span className="text-neutral-500 mr-1">{i + 1}.</span>
                        {v.name}
                      </span>
                      {done && (
                        <span className="absolute right-2 top-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600/20 text-[11px] text-emerald-400">
                          ✓
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <p className="text-xs font-medium uppercase tracking-[0.24em] text-neutral-500">Sayfa</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-neutral-100 md:text-5xl">
          {d.name}
        </h1>
        {d.summary && <p className="mt-4 text-base leading-relaxed text-neutral-400">{d.summary}</p>}

        {heroImage && (
          <div className="mt-10 overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={heroImage.url}
              alt={d.name}
              className="aspect-[16/9] w-full object-cover"
            />
          </div>
        )}

        <div className="mt-10 space-y-10">
          {d.description && (
            <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
              <h2 className="text-sm font-medium uppercase tracking-[0.16em] text-neutral-400">Hakkında</h2>
              <p className="mt-4 whitespace-pre-line leading-7 text-neutral-300">{d.description}</p>
            </section>
          )}

          {d.history && (
            <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
              <h2 className="text-sm font-medium uppercase tracking-[0.16em] text-neutral-400">Tarihçe</h2>
              <p className="mt-4 whitespace-pre-line leading-7 text-neutral-300">{d.history}</p>
            </section>
          )}

          {place.images.length > 0 && (
            <section>
              <h2 className="text-sm font-medium uppercase tracking-[0.16em] text-neutral-400">Galeri</h2>
              <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
                {place.images.map((img) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={img.id}
                    src={img.url}
                    alt={d.name}
                    loading="lazy"
                    className="aspect-square w-full rounded-xl border border-neutral-800 object-cover"
                  />
                ))}
              </div>
            </section>
          )}

          {place.audio && (
            <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
              <h2 className="text-sm font-medium uppercase tracking-[0.16em] text-neutral-400">Sesli rehber</h2>
              <audio controls src={place.audio.url} className="mt-4 w-full" />
            </section>
          )}

          {(embed || videoSrc) && (
            <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
              <h2 className="text-sm font-medium uppercase tracking-[0.16em] text-neutral-400">Video</h2>
              <div className="mt-4">
                {embed ? (
                  <iframe
                    src={embed}
                    title={`${d.name} videosu`}
                    allowFullScreen
                    className="aspect-video w-full rounded-xl border border-neutral-800"
                  />
                ) : (
                  <video controls src={videoSrc!} className="w-full rounded-xl border border-neutral-800" />
                )}
              </div>
            </section>
          )}

          {d.test?.questions?.length === 2 && (
            <PlaceTest
              questions={d.test.questions}
              testId={test?.id}
              placeId={id}
              initialSelected={account?.answers?.[id]}
              showFinish={Boolean(test && account)}
            />
          )}
        </div>
      </div>
    </main>
  );
}
