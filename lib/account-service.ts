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

async function getDiscordAccount(id: string): Promise<AccountView | null> {
  const msg = await fetchMessage(id);
  if (!msg) return null;
  const data = parseAccountMessage(msg.content);
  if (!data) return null;
  return { id, ...data };
}

async function saveDiscordAccount(id: string, data: AccountData): Promise<void> {
  await editMessage(id, encodeAccount(data), [], []);
}

export async function getCurrentAccount(): Promise<AccountView | null> {
  const store = await cookies();
  const ref = parseCookie(store.get(COOKIE)?.value);
  if (!ref) return null;
  if (!hasDiscordConfig() || ref.id.startsWith("local-")) {
    return localGetAccount(ref.id);
  }
  try {
    return await getDiscordAccount(ref.id);
  } catch {
    return null;
  }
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

  if (!hasDiscordConfig()) {
    return localCreateAccount(testId, n, c);
  }

  const data: AccountData = {
    app: MARKER,
    v: 1,
    testId,
    name: n,
    className: c,
    answers: {},
    completedAt: null,
    createdAt: new Date().toISOString(),
  };
  const msg = await createMessage(encodeAccount(data), []);
  return { id: msg.id, ...data };
}

export async function saveAccountAnswers(accountId: string, testId: string, placeId: string, selected: number[]) {
  const clean = cleanSelected(selected);

  if (!hasDiscordConfig() || accountId.startsWith("local-")) {
    const account = await localGetAccount(accountId);
    if (!account || account.testId !== testId) throw new AppError("Hesap bulunamadi.", 404);
    return localSaveAnswers(accountId, placeId, clean);
  }

  const account = await getDiscordAccount(accountId);
  if (!account || account.testId !== testId) throw new AppError("Hesap bulunamadi.", 404);
  const updated: AccountData = {
    app: MARKER,
    v: 1,
    testId: account.testId,
    name: account.name,
    className: account.className,
    answers: { ...account.answers, [placeId]: clean },
    completedAt: account.completedAt ?? null,
    createdAt: account.createdAt,
  };
  await saveDiscordAccount(accountId, updated);
  return { id: accountId, ...updated };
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

  if (!hasDiscordConfig() || accountId.startsWith("local-")) {
    const account = await localGetAccount(accountId);
    if (!account || account.testId !== testId) throw new AppError("Hesap bulunamadi.", 404);
    for (const [placeId, selected] of Object.entries(cleanedExtra)) {
      await localSaveAnswers(accountId, placeId, selected);
    }
    const done = await localCompleteAccount(accountId);
    return done ?? { ...account, answers: { ...account.answers, ...cleanedExtra }, completedAt: new Date().toISOString() };
  }

  const account = await getDiscordAccount(accountId);
  if (!account || account.testId !== testId) throw new AppError("Hesap bulunamadi.", 404);
  const merged = { ...(account.answers ?? {}), ...cleanedExtra };
  const updated: AccountData = {
    app: MARKER,
    v: 1,
    testId: account.testId,
    name: account.name,
    className: account.className,
    answers: merged,
    completedAt: new Date().toISOString(),
    createdAt: account.createdAt,
  };
  await saveDiscordAccount(accountId, updated);
  return { id: accountId, ...updated };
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
  if (!hasDiscordConfig()) {
    return localListAccountsByTest(testId);
  }
  try {
    const msgs = await listBotMessages();
    const out: AccountView[] = [];
    for (const msg of msgs) {
      const data = parseAccountMessage(msg.content);
      if (!data || data.testId !== testId) continue;
      out.push({ id: msg.id, ...data });
    }
    return out;
  } catch {
    // Discord erisilemezse yerel hesaplari goster
    return localListAccountsByTest(testId);
  }
}

export async function deleteAccount(accountId: string): Promise<void> {
  if (!hasDiscordConfig() || accountId.startsWith("local-")) {
    await localDeleteAccount(accountId);
    return;
  }
  await deleteMessage(accountId);
}
