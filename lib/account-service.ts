import { cookies } from "next/headers";
import { hasDiscordConfig } from "./config";
import { createMessage, deleteMessage, editMessage, fetchMessage, listBotMessages } from "./discord";
import { AppError } from "./errors";
import {
  localCompleteAccount,
  localCreateAccount,
  localDeleteAccount,
  localGetAccount,
  localListAccountsByTest,
  localListDirtyAccounts,
  localMarkAccountSynced,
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

function parseCookie(raw: string | undefined): { id: string; testId: string } | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { id?: string; testId?: string };
    if (typeof v?.id === "string" && typeof v?.testId === "string") return { id: v.id, testId: v.testId };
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

export async function getCurrentAccount(): Promise<AccountView | null> {
  const store = await cookies();
  const ref = parseCookie(store.get(COOKIE)?.value);
  if (!ref) return null;
  // Yerel öncelikli (rate limit önlemi).
  const local = await localGetAccount(ref.id);
  if (local) return local;

  // Eski Discord-only oturumları yerel depoya aktar (tek seferlik)
  if (hasDiscordConfig() && !ref.id.startsWith("local-")) {
    try {
      const msg = await fetchMessage(ref.id);
      if (msg) {
        const data = parseAccountMessage(msg.content);
        if (data && data.testId === ref.testId) {
          const imported = {
            id: ref.id, // eski cookie id'sini koru
            testId: data.testId,
            name: data.name,
            className: data.className,
            answers: data.answers ?? {},
            completedAt: data.completedAt ?? null,
            createdAt: data.createdAt ?? new Date().toISOString(),
            discordId: ref.id,
            dirty: false,
          };
          // doğrudan local-store'a yazmak için düşük seviyeli yazım
          const { promises: fs } = await import("fs");
          const path = (await import("path")).default;
          const file = path.join(process.cwd(), "data", "places.json");
          const raw = await fs.readFile(file, "utf8").catch(() => "{}");
          const parsed = JSON.parse(raw) as { places?: unknown[]; tests?: unknown[]; accounts?: any[] };
          const storeData = {
            places: Array.isArray(parsed.places) ? parsed.places : [],
            tests: Array.isArray(parsed.tests) ? parsed.tests : [],
            accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
          };
          const existing = storeData.accounts.find((a: any) => a?.id === imported.id || a?.discordId === ref.id);
          if (!existing) {
            storeData.accounts.unshift(imported);
            await fs.mkdir(path.dirname(file), { recursive: true });
            await fs.writeFile(file, JSON.stringify(storeData, null, 2), "utf8");
            return imported as AccountView;
          }
          return existing as AccountView;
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

  // Yerelde oluştur; Discord'a arka plan senkronu ile gönderilecek.
  const local = await localCreateAccount(testId, n, c);
  void syncPendingAccountsToDiscord();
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
  void syncPendingAccountsToDiscord();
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

export async function listAccountsForTest(testId: string): Promise<AccountView[]> {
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
    await localDeleteAccount(accountId);
    return;
  }
  // Eski Discord-only kayıt
  if (hasDiscordConfig() && !accountId.startsWith("local-")) {
    await deleteMessage(accountId);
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
    for (const account of dirty) {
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

// 15 saniyede bir yerel -> Discord senkronu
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
  // İlk çalıştırma
  void syncPendingAccountsToDiscord();
}

// Modül yüklendiğinde senkron döngüsünü başlat
ensureAccountSyncLoop();
