import { cookies } from "next/headers";
import { AppError } from "./errors";

const COOKIE = "test_account";

export type AccountView = {
  id: string;
  testId: string;
  name: string;
  className: string;
  answers: Record<string, number[]>;
  completedAt?: string | null;
};

function parseAccount(raw: string | undefined): AccountView | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<AccountView>;
    if (!v || typeof v !== "object") return null;
    if (typeof v.id !== "string" || typeof v.testId !== "string") return null;
    if (typeof v.name !== "string" || typeof v.className !== "string") return null;
    return {
      id: v.id,
      testId: v.testId,
      name: v.name,
      className: v.className,
      answers: v.answers && typeof v.answers === "object" ? (v.answers as Record<string, number[]>) : {},
      completedAt: typeof v.completedAt === "string" ? v.completedAt : null,
    };
  } catch {
    return null;
  }
}

export async function getCurrentAccount(): Promise<AccountView | null> {
  const store = await cookies();
  return parseAccount(store.get(COOKIE)?.value);
}

export async function getCurrentAccountForTest(testId: string): Promise<AccountView | null> {
  const account = await getCurrentAccount();
  if (!account) return null;
  if (account.testId !== testId) return null;
  // merge answers cookie if present
  const store = await cookies();
  const answersRaw = store.get(`test_answers_${testId}`)?.value;
  if (answersRaw) {
    try {
      const answers = JSON.parse(answersRaw) as Record<string, number[]>;
      if (answers && typeof answers === "object") return { ...account, answers: { ...account.answers, ...answers } };
    } catch {}
  }
  return account;
}

export async function createAccount(testId: string, name: string, className: string): Promise<AccountView> {
  const n = name.trim();
  const c = className.trim();
  if (!n) throw new AppError("Ad zorunlu.");
  if (!c) throw new AppError("Sinif zorunlu.");
  return {
    id: `acc-${Math.random().toString(36).slice(2, 10)}`,
    testId,
    name: n,
    className: c,
    answers: {},
    completedAt: null,
  };
}

export function accountCookieName() {
  return COOKIE;
}

export function answersCookieName(testId: string) {
  return `test_answers_${testId}`;
}
