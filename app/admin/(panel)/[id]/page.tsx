import { notFound } from "next/navigation";
import PlaceForm from "@/components/PlaceForm";
import QrCustomizer from "@/components/QrCustomizer";
import { getSiteConfig } from "@/lib/config";
import { getPlace } from "@/lib/place-service";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function EditPlacePage({ params }: Props) {
  const { id } = await params;
  const place = await getPlace(id);
  if (!place) notFound();

  const { siteUrl } = getSiteConfig();
  const d = place.data;

  return (
    <main className="mx-auto grid max-w-6xl gap-8 p-6 lg:grid-cols-[1fr_360px]">
      <PlaceForm initial={{ id, name: d.name, test: d.test ?? null }} />
      <div className="lg:sticky lg:top-6 lg:self-start">
        <QrCustomizer
          placeId={id}
          url={`${siteUrl}/m/${id}`}
          initial={d.qr}
          logoUrl={place.logo?.url ?? null}
        />
      </div>
    </main>
  );
}
