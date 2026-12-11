// Sayfa verisinin sekli, JSON kodlama/cozme ve form ayristirma.
import type { OutgoingFile } from "./discord";
import { AppError } from "./errors";
import { LIMITS } from "./config";

export const MARKER = "mekan-discord";
export const HEADER = "[Mekan] ";

export const DOT_STYLES = [
  "square",
  "dots",
  "rounded",
  "extra-rounded",
  "classy",
  "classy-rounded",
] as const;
export type DotStyle = (typeof DOT_STYLES)[number];

export type QrSettings = {
  dotsColor: string;
  backgroundColor: string;
  dotsStyle: DotStyle;
};

export const DEFAULT_QR: QrSettings = {
  dotsColor: "#1e293b",
  backgroundColor: "#ffffff",
  dotsStyle: "rounded",
};

export type TestQuestion = {
  question: string;
  options: [string, string, string, string];
  correctIndex: number; // 0-3
};

export type PlaceTest = {
  questions: [TestQuestion, TestQuestion];
};

export type PlaceData = {
  app: typeof MARKER;
  v: 1;
  name: string;
  summary: string | null;
  description: string | null;
  history: string | null;
  videoUrl: string | null;
  qr: QrSettings;
  test?: PlaceTest | null;
  accessKey?: string;
};

export type PlaceFields = Pick<PlaceData, "name" | "summary" | "description" | "history" | "videoUrl"> & {
  test?: PlaceTest | null;
};

export type MediaRole = "image" | "audio" | "video" | "logo";
export type Role = MediaRole | "data";

export const MEDIA_RULES: Record<MediaRole, Record<string, string>> = {
  image: { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" },
  logo: { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" },
  audio: { "audio/mpeg": ".mp3", "audio/wav": ".wav", "audio/x-wav": ".wav" },
  video: { "video/mp4": ".mp4" },
};

export type UploadedFile = { role: MediaRole; type: string; data: Buffer };

export function roleOf(filename: string): Role | null {
  if (filename === "data.json") return "data";
  const m = /^(image|audio|video|logo)-/.exec(filename);
  return m ? (m[1] as MediaRole) : null;
}

export function extFor(role: MediaRole, type: string): string {
  return MEDIA_RULES[role][type];
}

export function isPlaceData(x: unknown): x is PlaceData {
  if (typeof x !== "object" || x === null) return false;
  const o = x as Record<string, unknown>;
  return o.app === MARKER && typeof o.name === "string";
}

export function encodePlace(data: PlaceData): { content: string; dataFile: OutgoingFile | null } {
  const header = `${HEADER}${data.name.slice(0, 100)}`;
  const json = JSON.stringify(data);
  const inline = `${header}\n\`\`\`json\n${json}\n\`\`\``;

  if (inline.length <= 1900 && !json.includes("```")) {
    return { content: inline, dataFile: null };
  }
  return {
    content: header,
    dataFile: { filename: "data.json", type: "application/json", data: Buffer.from(json, "utf8") },
  };
}

export function extractInlineData(content: string): PlaceData | null {
  const m = /```json\n([\s\S]*?)\n```/.exec(content);
  if (!m) return null;
  try {
    const parsed = JSON.parse(m[1]);
    return isPlaceData(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function sanitizeQr(raw: unknown): QrSettings {
  const o = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const hex = (v: unknown, fallback: string) =>
    typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;
  return {
    dotsColor: hex(o.dotsColor, DEFAULT_QR.dotsColor),
    backgroundColor: hex(o.backgroundColor, DEFAULT_QR.backgroundColor),
    dotsStyle: DOT_STYLES.includes(o.dotsStyle as DotStyle)
      ? (o.dotsStyle as DotStyle)
      : DEFAULT_QR.dotsStyle,
  };
}

const str = (v: FormDataEntryValue | null) =>
  typeof v === "string" && v.trim() ? v.trim() : null;

function sanitizeTest(raw: unknown): PlaceTest | null {
  if (typeof raw !== "object" || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.questions) || o.questions.length !== 2) return null;

  const questions = o.questions.map((q) => {
    if (typeof q !== "object" || q === null) return null;
    const qq = q as Record<string, unknown>;
    const question = typeof qq.question === "string" ? qq.question.trim() : "";
    const opts = Array.isArray(qq.options) ? qq.options : [];
    if (opts.length !== 4) return null;
    const options = opts.map((opt) => (typeof opt === "string" ? opt.trim() : ""));
    const correctIndex =
      typeof qq.correctIndex === "number" && Number.isInteger(qq.correctIndex) && qq.correctIndex >= 0 && qq.correctIndex <= 3
        ? qq.correctIndex
        : -1;
    if (!question) return null;
    if (options.some((opt) => !opt)) return null;
    if (correctIndex < 0) return null;
    return { question, options: options as [string, string, string, string], correctIndex };
  });

  if (questions.some((q) => q === null)) return null;
  return { questions: questions as [TestQuestion, TestQuestion] };
}

export function parseFields(form: FormData): PlaceFields {
  const name = str(form.get("name"));
  if (!name) throw new AppError("Sayfa adi zorunlu");
  if (name.length > 100) throw new AppError("Sayfa adi en fazla 100 karakter olabilir");

  const fields: PlaceFields = {
    name,
    summary: str(form.get("summary")),
    description: str(form.get("description")),
    history: str(form.get("history")),
    videoUrl: str(form.get("videoUrl")),
  };

  const rawTest = str(form.get("test"));
  if (rawTest) {
    try {
      const parsed = JSON.parse(rawTest);
      const test = sanitizeTest(parsed);
      if (!test) throw new AppError("Test bilgileri gecersiz. Her soru icin 4 secenek ve dogru cevap secilmelidir.");
      fields.test = test;
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError("Test bilgileri okunamadi.");
    }
  } else {
    // Allow empty test (not provided) to keep old behavior.
    // If user sends explicit empty marker, treat as null.
    const marker = form.get("test");
    if (typeof marker === "string" && marker.trim() === "") {
      // no test provided
    }
  }

  for (const [key, value] of Object.entries(fields)) {
    if (typeof value === "string" && value.length > LIMITS.maxTextLength) {
      throw new AppError(`${key} en fazla ${LIMITS.maxTextLength} karakter olabilir`);
    }
  }
  if (fields.videoUrl && !/^https?:\/\//i.test(fields.videoUrl)) {
    throw new AppError("Video linki http:// veya https:// ile baslamali");
  }
  return fields;
}

export function parseRemoveIds(form: FormData): string[] {
  try {
    const v = JSON.parse(String(form.get("removeIds") ?? "[]"));
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function makeAccessKey() {
  return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
}

export function ensureAccessKey(data: PlaceData): PlaceData {
  if (data.accessKey && typeof data.accessKey === "string") return data;
  return { ...data, accessKey: makeAccessKey() };
}

export function newPlaceData(fields: PlaceFields): PlaceData {
  return { app: MARKER, v: 1, ...fields, qr: DEFAULT_QR, test: fields.test ?? null, accessKey: makeAccessKey() };
}
