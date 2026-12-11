import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getPlace } from "@/lib/place-service";
import { getTest } from "@/lib/test-service";
import { getCurrentAccountForTest } from "@/lib/account-service";
import TestAccountGate from "@/components/TestAccountGate";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function TestDetailPage({ params }: Props) {
  const { id } = await params;
  const test = await getTest(id);
  if (!test) notFound();

  const places = (await Promise.all(test.venueIds.map((vid) => getPlace(vid)))).filter(
    (p): p is NonNullable<typeof p> => p !== null
  );

  const account = await getCurrentAccountForTest(test.id);
  if (!account) {
    return <TestAccountGate testId={test.id} testName={test.name} />;
  }

  const first = places[0];
  if (first) {
    redirect(`/m/${first.id}?test=${test.id}`);
  }

  return (
    <main className="min-h-screen bg-[#0f0f10] text-neutral-200">
      <div className="mx-auto max-w-3xl px-6 py-16">
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-8 text-sm text-neutral-400">
          Bu testte sayfa bulunamadı.{" "}
          <Link href="/admin" className="text-neutral-200 underline underline-offset-4">
            Panele dön
          </Link>
        </div>
      </div>
    </main>
  );
}
