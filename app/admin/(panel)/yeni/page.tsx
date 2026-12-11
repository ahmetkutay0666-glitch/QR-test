import PlaceForm from "@/components/PlaceForm";
import { getSiteConfig } from "@/lib/config";

export default function NewPlacePage() {
  const { maxUploadMb } = getSiteConfig();
  return (
    <main className="mx-auto max-w-3xl p-6">
      <PlaceForm maxMb={maxUploadMb} />
    </main>
  );
}
