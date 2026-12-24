import { cookies } from "next/headers";
import { hasDiscordConfig } from "./config";
import {
  createMessage,
  deleteMessage,
  editMessage,
  fetchMessage,
  invalidateBotMessagesCache,
  listBotMessages,
} from "./discord";
import { AppError } from "./errors";
import {
  localAddDeletedAccount,
  localCompleteAccount,
  localCreateAccount,
  localDeleteAccount,
  localFindAccountByIdentity,
  localGetAccount,
  localIsAccountDeleted,
  localListAccountsByTest,
  localListDirtyAccounts,
  localMarkAccountSynced,
  localRestoreAccount,
  localSaveAnswers,
} from "./local-store";

const COOKIE = "test_account";
const MARKER = "mekan-test-account";
const HEADER = "[Hesap] ";

export type AccountView = {
  id: string;
  testId: string;
  name: string;
  className: string;
  answers: Record<string, number[]>;
  completedAt?: string | null;
  createdAt: string;
  discordId?: string;
  dirty?: boolean;
};

type AccountData = {
  app: typeof MARKER;
  v: 1;
  testId: string;
  name: string;
  className: string;
  answers: Record<string, number[]>;
  completedAt: string | null;
  createdAt: string;
};

function parseCookie(raw: string | undefined): { id: string; testId: string; name?: string; className?: string } | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { id?: string; testId?: string; name?: string; className?: string };
    if (typeof v?.id === "string" && typeof v?.testId === "string") {
      return {
        id: v.id,
        testId: v.testId,
        name: typeof v.name === "string" ? v.name : undefined,
        className: typeof v.className === "string" ? v.className : undefined,
      };
    }
  } catch {}
  return null;
}

function encodeAccount(data: AccountData): string {
  const header = `${HEADER}${data.name} (${data.className}) - ${data.testId}`;
  return `${header}\n\`\`\`json\n${JSON.stringify(data)}\n\`\`\``;
}

function parseAccountMessage(content: string): AccountData | null {
  const m = /```json\n([\s\S]*?)\n```/.exec(content);
  if (!m) return null;
  try {
    const p = JSON.parse(m[1]) as Partial<AccountData>;
    if (p.app !== MARKER || typeof p.testId !== "string") return null;
    if (typeof p.name !== "string" || typeof p.className !== "string") return null;
    const answers: Record<string, number[]> = {};
    if (p.answers && typeof p.answers === "object") {
      for (const [k, val] of Object.entries(p.answers as Record<string, unknown>)) {
        if (Array.isArray(val)) answers[k] = val.map((n) => (typeof n === "number" ? n : -1)).slice(0, 2);
      }
    }
    return {
      app: MARKER,
      v: 1,
      testId: p.testId,
      name: p.name,
      className: p.className,
      answers,
      completedAt: typeof p.completedAt === "string" ? p.completedAt : null,
      createdAt: typeof p.createdAt === "string" ? p.createdAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function cleanSelected(selected: unknown): number[] {
  const arr = Array.isArray(selected) ? selected : [];
  return [0, 1].map((i) => {
    const v = arr[i];
    return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 3 ? v : -1;
  });
}

function sameIdentity(
  a: { name: string; className: string },
  b: { name?: string; className?: string }
): boolean {
  if (!b.name || !b.className) return false;
  return (
    a.name.trim().toLocaleLowerCase("tr") === b.name.trim().toLocaleLowerCase("tr") &&
    a.className.trim().toLocaleLowerCase("tr") === b.className.trim().toLocaleLowerCase("tr")
  );
}

export async function getCurrentAccount(): Promise<AccountView | null> {
  const store = await cookies();
  const ref = parseCookie(store.get(COOKIE)?.value);
  if (!ref) return null;

  // 0) Silinmiş hesaplar cookie/yerel kopyadan geri dirilmesin
  if (await localIsAccountDeleted(ref)) return null;

  // 1) Yerel kayıt (normal durum)
  const local = await localGetAccount(ref.id);
  if (local) {
    if (local.testId !== ref.testId) return null;
    // Discord mesajı elle silindiyse yerel kopyayı da geçersiz kıl
    if (hasDiscordConfig() && local.discordId) {
      try {
        const msg = await fetchMessage(local.discordId);
        if (!msg) {
          await localDeleteAccount(local.id);
          invalidateBotMessagesCache();
          return null;
        }
      } catch {
        // Discord geçici erişilemezse yerel kaydı koru (yanlış silme yapma)
      }
    }
    return local;
  }

  // 2) Render restart / yerel kayıp: yalnızca Discord'da hâlâ varsa geri yükle
  if (ref.name && ref.className) {
    if (await localIsAccountDeleted(ref, true)) return null;
    if (!hasDiscordConfig()) {
      return await localFindAccountByIdentity(ref.testId, ref.name, ref.className);
    }
    try {
      const msgs = await listBotMessages();
      for (const msg of msgs) {
        const data = parseAccountMessage(msg.content);
        if (!data || data.testId !== ref.testId || !sameIdentity(data, ref)) continue;
        return await localRestoreAccount({
          id: ref.id,
          testId: data.testId,
          name: data.name,
          className: data.className,
          discordId: msg.id,
          answers: data.answers,
          completedAt: data.completedAt,
        });
      }
    } catch {
      // Discord erişilemezse yeni/boş hesap üretme; kullanıcıdan tekrar bilgi iste
    }
    return null;
  }

  // 3) Eski Discord-only oturumları yerel depoya aktar (tek seferlik)
  if (hasDiscordConfig() && !ref.id.startsWith("local-")) {
    try {
      const msg = await fetchMessage(ref.id);
      if (msg) {
        const data = parseAccountMessage(msg.content);
        if (data && data.testId === ref.testId) {
          return await localRestoreAccount({
            id: ref.id,
            testId: data.testId,
            name: data.name,
            className: data.className,
            discordId: ref.id,
            answers: data.answers,
            completedAt: data.completedAt,
          });
        }
      }
    } catch {
      // sessiz geç
    }
  }
  return null;
}

export async function getCurrentAccountForTest(testId: string): Promise<AccountView | null> {
  const account = await getCurrentAccount();
  if (!account || account.testId !== testId) return null;
  return account;
}

export async function createAccount(testId: string, name: string, className: string): Promise<AccountView> {
  const n = name.trim();
  const c = className.trim();
  if (!n) throw new AppError("Ad zorunlu.");
  if (!c) throw new AppError("Sınıf zorunlu.");

  // Yerelde oluştur; Discord'a 15 sn'lik arka plan senkronu ile gönderilecek.
  const local = await localCreateAccount(testId, n, c);
  return local;
}

export async function saveAccountAnswers(accountId: string, testId: string, placeId: string, selected: number[]) {
  const clean = cleanSelected(selected);
  const account = await localGetAccount(accountId);
  if (!account || account.testId !== testId) throw new AppError("Hesap bulunamadi.", 404);
  return localSaveAnswers(accountId, placeId, clean);
}

export async function mergeAndFinishAccount(
  accountId: string,
  testId: string,
  extraAnswers: Record<string, number[]>
) {
  const cleanedExtra: Record<string, number[]> = {};
  for (const [placeId, selected] of Object.entries(extraAnswers ?? {})) {
    if (typeof placeId === "string" && placeId) cleanedExtra[placeId] = cleanSelected(selected);
  }

  const account = await localGetAccount(accountId);
  if (!account || account.testId !== testId) throw new AppError("Hesap bulunamadi.", 404);
  for (const [placeId, selected] of Object.entries(cleanedExtra)) {
    await localSaveAnswers(accountId, placeId, selected);
  }
  const done = await localCompleteAccount(accountId);
  return done ?? { ...account, answers: { ...account.answers, ...cleanedExtra }, completedAt: new Date().toISOString() };
}

export function accountCookieName() {
  return COOKIE;
}

export type AccountScoreRow = {
  id: string;
  name: string;
  className: string;
  score: number;
  correct: number;
  wrong: number;
  blank: number;
  completedAt: string | null;
};

export function scoreAnswers(
  answers: Record<string, number[]>,
  places: { id: string; questions: { correctIndex: number }[] }[]
): { score: number; correct: number; wrong: number; blank: number } {
  let correct = 0;
  let wrong = 0;
  let blank = 0;
  for (const place of places) {
    const selected = answers[place.id] ?? [];
    for (let i = 0; i < place.questions.length; i++) {
      const sel = selected[i];
      if (typeof sel !== "number" || sel < 0) {
        blank++;
      } else if (sel === place.questions[i].correctIndex) {
        correct++;
      } else {
        wrong++;
      }
    }
  }
  return { score: correct * 30 + wrong * -10, correct, wrong, blank };
}

// Discord'dan elle silinen hesapların yerel kopyasını da temizler
async function pruneDeletedLocalAccounts(testId: string): Promise<void> {
  if (!hasDiscordConfig()) return;
  const synced = (await localListAccountsByTest(testId)).filter((a) => a.discordId && !a.dirty);
  if (synced.length === 0) return;
  try {
    const ids = new Set((await listBotMessages()).map((m) => m.id));
    for (const a of synced) {
      if (!ids.has(a.discordId!)) await localDeleteAccount(a.id);
    }
  } catch {
    // Discord erişilemezse yerel kayıtlar korunur
  }
}

export async function listAccountsForTest(testId: string): Promise<AccountView[]> {
  await pruneDeletedLocalAccounts(testId);

  // Yerel öncelikli
  const local = await localListAccountsByTest(testId);
  if (local.length > 0 || !hasDiscordConfig()) return local;

  // Yerelde yoksa (eski kayıtlar) Discord'dan oku
  try {
    const msgs = await listBotMessages();
    const out: AccountView[] = [];
    for (const msg of msgs) {
      const data = parseAccountMessage(msg.content);
      if (!data || data.testId !== testId) continue;
      out.push({ id: msg.id, ...data, discordId: msg.id, dirty: false });
    }
    return out;
  } catch {
    return local;
  }
}

export async function deleteAccount(accountId: string): Promise<void> {
  const account = await localGetAccount(accountId);
  if (account) {
    if (hasDiscordConfig() && account.discordId) {
      try { await deleteMessage(account.discordId); } catch {}
    }
    // Yerel silme kimliği "silindi" olarak işaretler; cookie'den geri oluşmaz
    await localDeleteAccount(accountId);
    return;
  }
  // Eski Discord-only kayıt
  if (hasDiscordConfig() && !accountId.startsWith("local-")) {
    let testId = "";
    let name = "";
    let className = "";
    try {
      const msg = await fetchMessage(accountId);
      const data = msg ? parseAccountMessage(msg.content) : null;
      if (data) {
        testId = data.testId;
        name = data.name;
        className = data.className;
      }
    } catch {}
    await deleteMessage(accountId);
    await localAddDeletedAccount({ id: accountId, testId, name, className });
    return;
  }
  await localDeleteAccount(accountId);
}

let syncInFlight = false;

export async function syncPendingAccountsToDiscord(): Promise<{ synced: number; pending: number }> {
  if (!hasDiscordConfig()) return { synced: 0, pending: 0 };
  if (syncInFlight) return { synced: 0, pending: 0 };
  syncInFlight = true;
  let synced = 0;
  try {
    const dirty = await localListDirtyAccounts();
    // Rate limit önlemi: her döngüde en fazla 1 kayıt gönder
    const account = dirty[0];
    if (account) {
      const data: AccountData = {
        app: MARKER,
        v: 1,
        testId: account.testId,
        name: account.name,
        className: account.className,
        answers: account.answers ?? {},
        completedAt: account.completedAt ?? null,
        createdAt: account.createdAt,
      };
      try {
        if (account.discordId) {
          await editMessage(account.discordId, encodeAccount(data), [], []);
          await localMarkAccountSynced(account.id, account.discordId);
        } else {
          const msg = await createMessage(encodeAccount(data), []);
          await localMarkAccountSynced(account.id, msg.id);
        }
        synced++;
      } catch (err) {
        // Rate limit / geçici hata: sonraki döngüde tekrar dene
        console.error("[discord-sync] account sync failed", account.id, (err as Error).message);
      }
    }
    const remaining = await localListDirtyAccounts();
    return { synced, pending: remaining.length };
  } finally {
    syncInFlight = false;
  }
}

// 15 saniyede bir yerel -> Discord senkronu (tek kayıt/döngü)
declare global {
  // eslint-disable-next-line no-var
  var __accountSyncInterval: ReturnType<typeof setInterval> | undefined;
}

export function ensureAccountSyncLoop() {
  if (!hasDiscordConfig()) return;
  if (globalThis.__accountSyncInterval) return;
  globalThis.__accountSyncInterval = setInterval(() => {
    void syncPendingAccountsToDiscord();
  }, 15000);
}

// Modül yüklendiğinde senkron döngüsünü başlat
ensureAccountSyncLoop();
