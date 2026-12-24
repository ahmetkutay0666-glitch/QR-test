// Discord REST API istemcisi. Sadece sunucu tarafında kullanılmalıdır (bot token burada).
import { getConfig } from "./config";
import { AppError } from "./errors";

const API = "https://discord.com/api/v10";

export type DiscordAttachment = {
  id: string;
  filename: string;
  url: string; // CDN adresi; süreli olduğu için her istekte mesaj yeniden çekilir
  size: number;
  content_type?: string;
};

export type DiscordMessage = {
  id: string;
  content: string;
  author: { id: string };
  attachments: DiscordAttachment[];
};

export type OutgoingFile = { filename: string; type: string; data: Buffer };

let nextDiscordAt = 0;
let discordQueue: Promise<void> = Promise.resolve();
const MIN_DISCORD_GAP_MS = 120;

async function waitDiscordTurn() {
  const run = discordQueue.then(async () => {
    const wait = Math.max(0, nextDiscordAt - Date.now());
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    nextDiscordAt = Date.now() + MIN_DISCORD_GAP_MS;
  });
  // Kuyruğu ilerlet (hata olsa bile zincir kopmasın)
  discordQueue = run.catch(() => {});
  await run;
}

async function request(path: string, init: RequestInit = {}, attempt = 0): Promise<Response> {
  const { botToken } = getConfig();
  await waitDiscordTurn();
  const res = await fetch(`${API}${path}`, {
    ...init,
    cache: "no-store",
    headers: { Authorization: `Bot ${botToken}`, ...(init.headers ?? {}) },
  });

  // Hız sınırı: Discord'un beklemeyi istediği süre kadar bekleyip tekrar dene
  if (res.status === 429 && attempt < 4) {
    const body = (await res.json().catch(() => ({}))) as { retry_after?: number };
    const waitMs = Math.min(Math.ceil((body.retry_after ?? 1) * 1000) + 500, 15000);
    nextDiscordAt = Date.now() + waitMs;
    await new Promise((r) => setTimeout(r, waitMs));
    return request(path, init, attempt + 1);
  }
  return res;
}

async function ensureOk(res: Response, what: string) {
  if (!res.ok) {
    const text = await res.text();
    throw new AppError(`Discord ${what} hatası (${res.status}): ${text.slice(0, 300)}`, 502);
  }
}

let botIdCache: string | null = null;

export async function getBotUserId(): Promise<string> {
  if (!botIdCache) {
    const res = await request("/users/@me");
    await ensureOk(res, "bot kimliği");
    botIdCache = ((await res.json()) as { id: string }).id;
  }
  return botIdCache;
}

export async function fetchMessage(messageId: string): Promise<DiscordMessage | null> {
  const { channelId } = getConfig();
  const res = await request(`/channels/${channelId}/messages/${messageId}`);
  if (res.status === 404) return null;
  await ensureOk(res, "mesaj okuma");
  return (await res.json()) as DiscordMessage;
}

// Kanaldaki botun kendi mesajlarını sayfalayarak toplar (tek snapshot, uzun önbellek)
let botMessagesCache: { at: number; max: number; items: DiscordMessage[] } | null = null;
let botMessagesInflight: Promise<DiscordMessage[]> | null = null;
const BOT_MESSAGES_TTL_MS = 5 * 60_000;

export async function listBotMessages(max = 500): Promise<DiscordMessage[]> {
  if (botMessagesCache && Date.now() - botMessagesCache.at < BOT_MESSAGES_TTL_MS && botMessagesCache.max >= max) {
    return botMessagesCache.items;
  }
  if (botMessagesInflight) return botMessagesInflight;

  botMessagesInflight = (async () => {
    const { channelId } = getConfig();
    const botId = await getBotUserId();
    const out: DiscordMessage[] = [];
    let before: string | undefined;

    while (out.length < max) {
      const qs = new URLSearchParams({ limit: "100" });
      if (before) qs.set("before", before);

      const res = await request(`/channels/${channelId}/messages?${qs.toString()}`);
      await ensureOk(res, "mesaj listeleme");

      const batch = (await res.json()) as DiscordMessage[];
      if (batch.length === 0) break;

      out.push(...batch.filter((m) => m.author.id === botId));
      before = batch[batch.length - 1].id;
      if (batch.length < 100) break;
    }
    botMessagesCache = { at: Date.now(), max, items: out };
    return out;
  })().finally(() => {
    botMessagesInflight = null;
  });

  return botMessagesInflight;
}

// Önbellekteki mesaj snapshot'ından tek mesajı okur (ek Discord isteği yok)
export function invalidateBotMessagesCache() {
  botMessagesCache = null;
}

export async function getCachedBotMessage(messageId: string): Promise<DiscordMessage | null> {
  try {
    const msgs = await listBotMessages();
    return msgs.find((m) => m.id === messageId) ?? null;
  } catch {
    return null;
  }
}

// Mevcut ekleri korumak için keepIds, yeni dosyalar için files kullanılır.
// Discord PATCH'te listelenmeyen mevcut ekler silinir; bu yüzden tam listeyi göndeririz.
function buildForm(content: string, keepIds: string[], files: OutgoingFile[]) {
  const payload = {
    content,
    attachments: [
      ...keepIds.map((id) => ({ id })),
      ...files.map((f, i) => ({ id: i, filename: f.filename })),
    ],
  };

  const fd = new FormData();
  fd.append("payload_json", JSON.stringify(payload));
  files.forEach((f, i) => {
    fd.append(`files[${i}]`, new Blob([new Uint8Array(f.data)], { type: f.type }), f.filename);
  });
  return fd;
}

export async function createMessage(content: string, files: OutgoingFile[]): Promise<DiscordMessage> {
  const { channelId } = getConfig();
  const res = await request(`/channels/${channelId}/messages`, {
    method: "POST",
    body: buildForm(content, [], files),
  });
  await ensureOk(res, "mesaj gönderme");
  botMessagesCache = null;
  return (await res.json()) as DiscordMessage;
}

export async function editMessage(
  messageId: string,
  content: string,
  keepIds: string[],
  files: OutgoingFile[]
): Promise<DiscordMessage> {
  const { channelId } = getConfig();
  const res = await request(`/channels/${channelId}/messages/${messageId}`, {
    method: "PATCH",
    body: buildForm(content, keepIds, files),
  });
  await ensureOk(res, "mesaj güncelleme");
  botMessagesCache = null;
  return (await res.json()) as DiscordMessage;
}

export async function deleteMessage(messageId: string): Promise<void> {
  const { channelId } = getConfig();
  const res = await request(`/channels/${channelId}/messages/${messageId}`, { method: "DELETE" });
  if (res.status !== 404) await ensureOk(res, "mesaj silme");
  botMessagesCache = null;
}
