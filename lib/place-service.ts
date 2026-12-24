// Sayfa CRUD islemleri. Discord yapilandirilmis ise Discord'da, degilse yerel JSON dosyasinda tutulur.
import { randomUUID } from "crypto";
import { LIMITS, hasDiscordConfig } from "./config";
import {
  createMessage,
  deleteMessage,
  editMessage,
  fetchMessage,
  getBotUserId,
  getCachedBotMessage,
  listBotMessages,
  type DiscordAttachment,
  type DiscordMessage,
  type OutgoingFile,
} from "./discord";
import { AppError } from "./errors";
import {
  encodePlace,
  ensureAccessKey,
  extFor,
  extractInlineData,
  isPlaceData,
  newPlaceData,
  roleOf,
  type MediaRole,
  type PlaceData,
  type PlaceFields,
  type UploadedFile,
} from "./place-data";
import {
  isLocalId,
  localCreatePlace,
  localDeletePlace,
  localGetPlace,
  localListPlaces,
  localUpdatePlace,
} from "./local-store";

export type Media = { id: string; filename: string; url: string; role: MediaRole };

export type PlaceView = {
  id: string;
  data: PlaceData;
  message: DiscordMessage;
  images: Media[];
  audio: Media | null;
  video: Media | null;
  logo: Media | null;
};

const MESSAGE_ID = /^\d{5,25}$/;

const placeCache = new Map<string, { at: number; value: PlaceView | null }>();
const PLACE_TTL_MS = 5 * 60_000;

const dataCache = new Map<string, { at: number; value: PlaceData | null }>();
const DATA_TTL_MS = 5 * 60_000;

let namesCache: { at: number; items: { id: string; name: string }[] } | null = null;
const NAMES_TTL_MS = 5 * 60_000;

function placeNameFromMessage(msg: DiscordMessage): string | null {
  const inline = extractInlineData(msg.content);
  if (inline?.name) return inline.name;
  const m = /^\[Mekan\]\s*(.+)$/m.exec(msg.content);
  return m?.[1]?.trim() || null;
}

async function readData(msg: DiscordMessage): Promise<PlaceData | null> {
  const file = msg.attachments.find((a) => a.filename === "data.json");
  const key = `${msg.id}:${file?.id ?? "inline"}`;
  const cached = dataCache.get(key);
  if (cached && Date.now() - cached.at < DATA_TTL_MS) return cached.value;

  let value: PlaceData | null = null;
  if (file) {
    try {
      const res = await fetch(file.url, { cache: "force-cache" });
      if (res.ok) {
        const parsed = await res.json().catch(() => null);
        if (isPlaceData(parsed)) value = parsed;
      }
    } catch {}
  } else {
    value = extractInlineData(msg.content);
  }
  dataCache.set(key, { at: Date.now(), value });
  return value;
}

function toMedia(a: DiscordAttachment): Media | null {
  const role = roleOf(a.filename);
  if (!role || role === "data") return null;
  return { id: a.id, filename: a.filename, url: a.url, role };
}

function localToView(place: { id: string; data: PlaceData; media: { id: string; filename: string; url: string; role: MediaRole }[] }): PlaceView {
  const media = place.media;
  return {
    id: place.id,
    data: place.data,
    message: { id: place.id, content: "", author: { id: "local" }, attachments: [] },
    images: media.filter((m) => m.role === "image"),
    audio: media.find((m) => m.role === "audio") ?? null,
    video: media.find((m) => m.role === "video") ?? null,
    logo: media.find((m) => m.role === "logo") ?? null,
  };
}

export async function getPlace(id: string): Promise<PlaceView | null> {
  if (isLocalId(id) || !hasDiscordConfig()) {
    const local = await localGetPlace(id);
    if (!local) return null;
    if (!local.data.accessKey) {
      const fixed = ensureAccessKey(local.data);
      await localUpdatePlace(id, fixed);
      return localToView({ ...local, data: fixed });
    }
    return localToView(local);
  }

  const cached = placeCache.get(id);
  if (cached && Date.now() - cached.at < PLACE_TTL_MS) return cached.value;

  if (!MESSAGE_ID.test(id)) return null;
  try {
    // Önce önbellekteki kanal snapshot'ından al (ek Discord API isteği yok)
    let msg = await getCachedBotMessage(id);
    if (!msg) {
      msg = await fetchMessage(id);
      if (!msg || msg.author.id !== (await getBotUserId())) {
        placeCache.set(id, { at: Date.now(), value: null });
        return null;
      }
    }

    const data = await readData(msg);
    if (!data) {
      placeCache.set(id, { at: Date.now(), value: null });
      return null;
    }
    const safeData = ensureAccessKey(data);

    const media = msg.attachments.map(toMedia).filter((m): m is Media => m !== null);
    const view: PlaceView = {
      id,
      data: safeData,
      message: msg,
      images: media.filter((m) => m.role === "image"),
      audio: media.find((m) => m.role === "audio") ?? null,
      video: media.find((m) => m.role === "video") ?? null,
      logo: media.find((m) => m.role === "logo") ?? null,
    };
    placeCache.set(id, { at: Date.now(), value: view });
    return view;
  } catch (err) {
    console.error("[getPlace] discord fetch failed", id, (err as Error).message);
    // stale cache varsa onu kullan
    if (cached) return cached.value;
    return null;
  }
}

async function discordPlaceNames(): Promise<{ id: string; name: string }[]> {
  if (namesCache && Date.now() - namesCache.at < NAMES_TTL_MS) return namesCache.items;
  const msgs = await listBotMessages();
  const items = msgs
    .map((m) => {
      const name = placeNameFromMessage(m);
      return name ? { id: m.id, name } : null;
    })
    .filter((p): p is { id: string; name: string } => p !== null);
  namesCache = { at: Date.now(), items };
  return items;
}

export async function listPlaces(): Promise<{ id: string; name: string }[]> {
  const local = await localListPlaces();
  if (!hasDiscordConfig()) return local;

  try {
    const discord = await discordPlaceNames();
    const seen = new Set(local.map((p) => p.id));
    return [...local, ...discord.filter((p) => !seen.has(p.id))];
  } catch {
    // Discord erisilemezse yerel kayitlari goster.
    return local;
  }
}

// Test içindeki sayfa isimlerini tek snapshot'tan döndürür (sayfa başına Discord isteği yok)
export async function getPlaceNames(ids: string[]): Promise<Record<string, string>> {
  const local = await localListPlaces();
  const map: Record<string, string> = Object.fromEntries(local.map((p) => [p.id, p.name]));
  if (hasDiscordConfig()) {
    try {
      for (const p of await discordPlaceNames()) map[p.id] = p.name;
    } catch {}
  }
  return map;
}

export class NotFoundError extends AppError {
  constructor() {
    super("Sayfa bulunamadi", 404);
  }
}

type WriteOpts = {
  data: PlaceData;
  current: DiscordMessage | null;
  removeIds: string[];
  files: UploadedFile[];
};

async function writePlace({ data, current, removeIds, files }: WriteOpts): Promise<string> {
  const existing = current?.attachments ?? [];
  const removed = new Set(removeIds);
  const newRoles = new Set(files.map((f) => f.role));

  const keep = existing.filter((a) => {
    const role = roleOf(a.filename);
    if (!role || role === "data") return false;
    if (removed.has(a.id)) return false;
    if (role !== "image" && newRoles.has(role)) return false;
    return true;
  });

  const keptImages = keep.filter((a) => roleOf(a.filename) === "image").length;
  const newImages = files.filter((f) => f.role === "image").length;
  if (keptImages + newImages > LIMITS.maxImages) {
    throw new AppError(`En fazla ${LIMITS.maxImages} fotograf ekleyebilirsiniz`);
  }

  const { content, dataFile } = encodePlace(data);
  const outgoing: OutgoingFile[] = files.map((f) => ({
    filename: `${f.role}-${randomUUID()}${extFor(f.role, f.type)}`,
    type: f.type,
    data: f.data,
  }));
  if (dataFile) outgoing.push(dataFile);

  if (keep.length + outgoing.length > LIMITS.maxAttachments) {
    throw new AppError("Discord mesaj basina en fazla 10 dosya kabul eder; bazi medyalari kaldirin");
  }

  if (current) {
    const msg = await editMessage(current.id, content, keep.map((a) => a.id), outgoing);
    return msg.id;
  }
  const msg = await createMessage(content, outgoing);
  namesCache = null;
  return msg.id;
}

export async function createPlace(fields: PlaceFields, files: UploadedFile[]): Promise<string> {
  if (!hasDiscordConfig()) {
    return localCreatePlace(newPlaceData(fields));
  }
  return writePlace({ data: newPlaceData(fields), current: null, removeIds: [], files });
}

export async function updatePlace(
  id: string,
  fields: PlaceFields,
  removeIds: string[],
  files: UploadedFile[]
): Promise<string> {
  if (isLocalId(id) || !hasDiscordConfig()) {
    const existing = await localGetPlace(id);
    if (!existing) throw new NotFoundError();
    return localUpdatePlace(id, { ...existing.data, ...fields });
  }
  const place = await getPlace(id);
  if (!place) throw new NotFoundError();
  const result = await writePlace({
    data: { ...place.data, ...fields },
    current: place.message,
    removeIds,
    files,
  });
  placeCache.delete(id);
  namesCache = null;
  return result;
}

export async function updateQr(
  id: string,
  qr: PlaceData["qr"],
  logo: UploadedFile | null,
  removeLogo: boolean
): Promise<string> {
  if (isLocalId(id) || !hasDiscordConfig()) {
    const existing = await localGetPlace(id);
    if (!existing) throw new NotFoundError();
    return localUpdatePlace(id, { ...existing.data, qr });
  }
  const place = await getPlace(id);
  if (!place) throw new NotFoundError();

  const removeIds = removeLogo && place.logo ? [place.logo.id] : [];
  const result = await writePlace({
    data: { ...place.data, qr },
    current: place.message,
    removeIds,
    files: logo ? [logo] : [],
  });
  placeCache.delete(id);
  namesCache = null;
  return result;
}

export async function deletePlace(id: string): Promise<void> {
  if (isLocalId(id) || !hasDiscordConfig()) {
    const existing = await localGetPlace(id);
    if (!existing) throw new NotFoundError();
    await localDeletePlace(id);
    return;
  }
  const place = await getPlace(id);
  if (!place) throw new NotFoundError();
  await deleteMessage(id);
  placeCache.delete(id);
  namesCache = null;
}

