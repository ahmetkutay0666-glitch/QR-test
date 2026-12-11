"use client";

import QRCodeStyling, { type DotType, type Options } from "qr-code-styling";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { DEFAULT_QR, DOT_STYLES, type DotStyle, type QrSettings } from "@/lib/place-data";

function buildOptions(data: string, s: QrSettings, size: number, image: string | null): Options {
  return {
    width: size,
    height: size,
    type: "svg",
    data,
    margin: 12,
    qrOptions: { errorCorrectionLevel: "H" },
    dotsOptions: { color: s.dotsColor, type: s.dotsStyle as DotType },
    backgroundOptions: { color: s.backgroundColor },
    cornersSquareOptions: { color: s.dotsColor, type: "extra-rounded" },
    cornersDotOptions: { color: s.dotsColor, type: "dot" },
    image: image ?? undefined,
    imageOptions: { crossOrigin: "anonymous", margin: 6, imageSize: 0.3, hideBackgroundDots: true },
  };
}

type Props = {
  placeId: string;
  url: string;
  initial: QrSettings | null;
  logoUrl: string | null;
};

export default function QrCustomizer({ placeId, url, initial, logoUrl }: Props) {
  const router = useRouter();
  const [s, setS] = useState<QrSettings>({ ...DEFAULT_QR, ...(initial ?? {}) });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const boxRef = useRef<HTMLDivElement>(null);
  const qrRef = useRef<QRCodeStyling | null>(null);

  const logoPreview = useMemo(() => (logoFile ? URL.createObjectURL(logoFile) : null), [logoFile]);
  useEffect(() => () => { if (logoPreview) URL.revokeObjectURL(logoPreview); }, [logoPreview]);

  const image = logoPreview ?? (removeLogo ? null : logoUrl);
  const options = useMemo(() => buildOptions(url, s, 280, image), [url, s, image]);

  useEffect(() => {
    if (!qrRef.current) {
      qrRef.current = new QRCodeStyling(options);
      if (boxRef.current) qrRef.current.append(boxRef.current);
    } else {
      qrRef.current.update(options);
    }
  }, [options]);

  const set = <K extends keyof QrSettings>(key: K, value: QrSettings[K]) =>
    setS((prev) => ({ ...prev, [key]: value }));

  function onLogo(e: ChangeEvent<HTMLInputElement>) {
    setLogoFile(e.target.files?.[0] ?? null);
    setRemoveLogo(false);
  }

  function download(ext: "png" | "svg") {
    new QRCodeStyling(buildOptions(url, s, 2000, image)).download({
      name: `qr-${placeId}`,
      extension: ext,
    });
  }

  async function save() {
    setBusy(true);
    setMsg("");
    const fd = new FormData();
    fd.append("settings", JSON.stringify(s));
    if (logoFile) fd.append("logo", logoFile);
    if (removeLogo) fd.append("removeLogo", "1");

    const res = await fetch(`/api/places/${placeId}/qr`, { method: "PUT", body: fd });
    setBusy(false);

    if (res.ok) {
      setMsg("QR ayarları kaydedildi.");
      setLogoFile(null);
      setRemoveLogo(false);
      router.refresh();
    } else {
      const d = await res.json().catch(() => ({}));
      setMsg(d.error ?? "Kaydedilemedi");
    }
  }

  return (
    <div className="space-y-5 rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-neutral-500">QR</p>
        <h2 className="mt-2 text-lg font-semibold text-neutral-100">QR kod</h2>
      </div>

      <div ref={boxRef} className="mx-auto flex w-[280px] justify-center rounded-xl border border-neutral-800 bg-neutral-950 p-2" />
      <p className="break-all text-center text-xs text-neutral-500">{url}</p>

      <div className="grid grid-cols-2 gap-4">
        <label className="text-sm text-neutral-300">
          Nokta rengi
          <input type="color" value={s.dotsColor} onChange={(e) => set("dotsColor", e.target.value)} className="mt-2 h-10 w-full cursor-pointer rounded border border-neutral-700 bg-transparent" />
        </label>
        <label className="text-sm text-neutral-300">
          Arka plan
          <input type="color" value={s.backgroundColor} onChange={(e) => set("backgroundColor", e.target.value)} className="mt-2 h-10 w-full cursor-pointer rounded border border-neutral-700 bg-transparent" />
        </label>
      </div>

      <label className="block text-sm text-neutral-300">
        Nokta stili
        <select
          value={s.dotsStyle}
          onChange={(e) => set("dotsStyle", e.target.value as DotStyle)}
          className="mt-2 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-neutral-100"
        >
          {DOT_STYLES.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
      </label>

      <div className="space-y-2 text-sm text-neutral-300">
        <p>Logo / ikon</p>
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onLogo} className="block w-full text-xs text-neutral-400 file:mr-3 file:rounded file:border-0 file:bg-neutral-800 file:px-3 file:py-2 file:text-neutral-200" />
        {(logoUrl || logoFile) && !removeLogo && (
          <button type="button" onClick={() => { setLogoFile(null); setRemoveLogo(true); }} className="text-red-400 hover:underline">
            Logoyu kaldır
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => download("png")} className="rounded-lg border border-neutral-700 py-2 text-sm text-neutral-200 hover:bg-neutral-800">
          PNG indir
        </button>
        <button type="button" onClick={() => download("svg")} className="rounded-lg border border-neutral-700 py-2 text-sm text-neutral-200 hover:bg-neutral-800">
          SVG indir
        </button>
      </div>

      <button type="button" onClick={save} disabled={busy} className="w-full rounded-lg bg-neutral-100 py-2.5 text-sm font-medium text-neutral-900 hover:bg-white disabled:opacity-50">
        {busy ? "Kaydediliyor..." : "Ayarları kaydet"}
      </button>

      {msg && <p className="text-sm text-neutral-400">{msg}</p>}
    </div>
  );
}
