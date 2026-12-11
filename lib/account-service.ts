import { cookies } from "next/headers";
import { AppError } from "./errors";
import {
  localCompleteAccount,
  localCreateAccount,
  localGetAccount,
  localSaveAnswers,
  type LocalAccount,
} from "./local-store";

const COOKIE = "test_account";

export type AccountView = LocalAccount;

export async function getCurrentAccount(): Promise<AccountView | null> {
  const store = await cookies();
  const id = store.get(COOKIE)?.value;
  if (!id) return null;
  return localGetAccount(id);
}

export async function getCurrentAccountForTest(testId: string): Promise<AccountView | null> {
  const account = await getCurrentAccount();
  if (!account) return null;
  if (account.testId !== testId) return null;
  return account;
}

export async function createAccount(testId: string, name: string, className: string): Promise<AccountView> {
  const n = name.trim();
  const c = className.trim();
  if (!n) throw new AppError("Ad zorunlu.");
  if (!c) throw new AppError("Sınıf zorunlu.");
  return localCreateAccount(testId, n, c);
}

export async function saveAccountAnswers(accountId: string, testId: string, placeId: string, selected: number[]) {
  const account = await localGetAccount(accountId);
  if (!account || account.testId !== testId) throw new AppError("Hesap bulunamadi.", 404);
  const clean = [0, 1].map((i) => {
    const v = selected[i];
    return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 3 ? v : -1;
  });
  return localSaveAnswers(accountId, placeId, clean);
}

export async function finishAccount(accountId: string, testId: string) {
  const account = await localGetAccount(accountId);
  if (!account || account.testId !== testId) throw new AppError("Hesap bulunamadi.", 404);
  return localCompleteAccount(accountId);
}

export function accountCookieName() {
  return COOKIE;
}
