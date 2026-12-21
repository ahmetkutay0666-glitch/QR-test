import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getEmbedUrl } from "@/lib/media";
import { getPlace, listPlaces } from "@/lib/place-service";
import { getTest, getTestByVenueId } from "@/lib/test-service";
import { getCurrentAccountForTest } from "@/lib/account-service";
import { hasBothAnswers } from "@/lib/page-progress";
import PlaceTest from "@/components/PlaceTest";
import TestAccountGate from "@/components/TestAccountGate";
import TestProgress from "@/components/TestProgress";
import PageDoneBadge from "@/components/PageDoneBadge";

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

  const account = test && index >= 0 ? await getCurrentAccountForTest(test.id) : null;
  if (test && index >= 0 && !account) {
    return <TestAccountGate testId={test.id} testName={test.name} />;
  }

  const completedIds = test
    ? venueIds.filter((venueId) => hasBothAnswers(account?.answers?.[venueId]))
    : [];

  let pages: { id: string; name: string }[] = [];
  if (test && venueIds.length > 0) {
    const all = await listPlaces();
    const byId = new Map(all.map((p) => [p.id, p.name]));
    pages = venueIds.map((venueId) => ({
      id: venueId,
      name: byId.get(venueId) ?? venueId,
    }));
  }

  return (
    <main className="min-h-screen bg-[#0f0f10] text-neutral-200">
      <div className="mx-auto max-w-3xl px-6 py-16 md:py-24">
        {test && index >= 0 && (
          <div className="mb-8">
            <TestProgress
              testId={test.id}
              testName={test.name}
              pages={pages}
              currentId={id}
              serverCompletedIds={completedIds}
            />
          </div>
        )}

        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.24em] text-neutral-500">Sayfa</p>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-neutral-100 md:text-5xl">
              {d.name}
            </h1>
          </div>
          <div className="pt-1">
            <PageDoneBadge placeId={id} serverDone={completedIds.includes(id)} />
          </div>
        </div>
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

