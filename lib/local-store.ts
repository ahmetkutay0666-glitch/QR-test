import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import type { PlaceData } from "./place-data";

export type LocalMedia = { id: string; filename: string; url: string; role: "image" | "audio" | "video" | "logo" };
export type LocalPlace = {
  id: string;
  data: PlaceData;
  media: LocalMedia[];
  createdAt: string;
};

export type LocalTest = {
  id: string;
  name: string;
  venueIds: string[];
  createdAt: string;
};

export type LocalAccount = {
  id: string;
  testId: string;
  name: string;
  className: string;
  // placeId -> selected option indexes for 2 questions; -1 = unanswered
  answers: Record<string, number[]>;
  completedAt?: string | null;
  createdAt: string;
  // Discord senkronu için
  discordId?: string; // Discord mesaj ID'si (senkronlandıysa)
  dirty?: boolean; // Discord'a henüz yazılmadı/güncellenmedi
};

type Store = { places: LocalPlace[]; tests: LocalTest[]; accounts: LocalAccount[] };

const FILE = path.join(process.cwd(), "data", "places.json");

async function readStore(): Promise<Store> {
  try {
    const raw = await fs.readFile(FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<Store>;
    return {
      places: Array.isArray(parsed.places) ? (parsed.places as LocalPlace[]) : [],
      tests: Array.isArray(parsed.tests) ? (parsed.tests as LocalTest[]) : [],
      accounts: Array.isArray(parsed.accounts) ? (parsed.accounts as LocalAccount[]) : [],
    };
  } catch {
    // fall through
  }
  return { places: [], tests: [], accounts: [] };
}

async function writeStore(store: Store) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(store, null, 2), "utf8");
}

export async function localListPlaces(): Promise<{ id: string; name: string }[]> {
  const store = await readStore();
  return store.places.map((p) => ({ id: p.id, name: p.data.name }));
}

export async function localGetPlace(id: string): Promise<LocalPlace | null> {
  const store = await readStore();
  return store.places.find((p) => p.id === id) ?? null;
}

export async function localCreatePlace(data: PlaceData): Promise<string> {
  const store = await readStore();
  const id = `local-${randomUUID().slice(0, 8)}`;
  store.places.unshift({ id, data, media: [], createdAt: new Date().toISOString() });
  await writeStore(store);
  return id;
}

export async function localUpdatePlace(id: string, data: PlaceData): Promise<string> {
  const store = await readStore();
  const idx = store.places.findIndex((p) => p.id === id);
  if (idx === -1) throw new Error("Sayfa bulunamadi");
  store.places[idx].data = data;
  await writeStore(store);
  return id;
}

export async function localDeletePlace(id: string): Promise<void> {
  const store = await readStore();
  const next = store.places.filter((p) => p.id !== id);
  if (next.length === store.places.length) throw new Error("Sayfa bulunamadi");
  const tests = store.tests.map((t) => ({ ...t, venueIds: t.venueIds.filter((v) => v !== id) }));
  await writeStore({ ...store, places: next, tests });
}

export async function localListTests(): Promise<LocalTest[]> {
  const store = await readStore();
  return store.tests;
}

export async function localGetTest(id: string): Promise<LocalTest | null> {
  const store = await readStore();
  return store.tests.find((t) => t.id === id) ?? null;
}

export async function localGetTestByVenueId(venueId: string): Promise<LocalTest | null> {
  const store = await readStore();
  return store.tests.find((t) => t.venueIds.includes(venueId)) ?? null;
}

export async function localCreateTest(name: string, venueIds: string[]): Promise<string> {
  const store = await readStore();
  const id = `local-test-${randomUUID().slice(0, 8)}`;
  const tests = store.tests.map((t) => ({
    ...t,
    venueIds: t.venueIds.filter((v) => !venueIds.includes(v)),
  }));
  tests.unshift({ id, name, venueIds, createdAt: new Date().toISOString() });
  await writeStore({ ...store, tests });
  return id;
}

export async function localDeleteTest(id: string): Promise<void> {
  const store = await readStore();
  const next = store.tests.filter((t) => t.id !== id);
  if (next.length === store.tests.length) throw new Error("Test bulunamadi");
  const accounts = store.accounts.filter((a) => a.testId !== id);
  await writeStore({ ...store, tests: next, accounts });
}

export async function localCreateAccount(testId: string, name: string, className: string): Promise<LocalAccount> {
  const store = await readStore();
  const account: LocalAccount = {
    id: `local-acc-${randomUUID().slice(0, 10)}`,
    testId,
    name,
    className,
    answers: {},
    completedAt: null,
    createdAt: new Date().toISOString(),
    dirty: true,
  };
  store.accounts.unshift(account);
  await writeStore(store);
  return account;
}

export async function localGetAccount(id: string): Promise<LocalAccount | null> {
  const store = await readStore();
  return store.accounts.find((a) => a.id === id) ?? null;
}

export async function localListAccountsByTest(testId: string): Promise<LocalAccount[]> {
  const store = await readStore();
  return store.accounts.filter((a) => a.testId === testId);
}

export async function localSaveAnswers(accountId: string, placeId: string, selected: number[]): Promise<LocalAccount | null> {
  const store = await readStore();
  const idx = store.accounts.findIndex((a) => a.id === accountId);
  if (idx === -1) return null;
  store.accounts[idx] = {
    ...store.accounts[idx],
    answers: { ...store.accounts[idx].answers, [placeId]: selected },
    dirty: true,
  };
  await writeStore(store);
  return store.accounts[idx];
}

export async function localCompleteAccount(accountId: string): Promise<LocalAccount | null> {
  const store = await readStore();
  const idx = store.accounts.findIndex((a) => a.id === accountId);
  if (idx === -1) return null;
  store.accounts[idx] = { ...store.accounts[idx], completedAt: new Date().toISOString(), dirty: true };
  await writeStore(store);
  return store.accounts[idx];
}

export async function localDeleteAccount(accountId: string): Promise<void> {
  const store = await readStore();
  const next = store.accounts.filter((a) => a.id !== accountId);
  if (next.length === store.accounts.length) throw new Error("Hesap bulunamadi");
  await writeStore({ ...store, accounts: next });
}

export async function localListDirtyAccounts(): Promise<LocalAccount[]> {
  const store = await readStore();
  return store.accounts.filter((a) => a.dirty);
}

export async function localMarkAccountSynced(accountId: string, discordId: string): Promise<void> {
  const store = await readStore();
  const idx = store.accounts.findIndex((a) => a.id === accountId);
  if (idx === -1) return;
  store.accounts[idx] = { ...store.accounts[idx], discordId, dirty: false };
  await writeStore(store);
}

export async function localFindAccountByIdentity(testId: string, name: string, className: string): Promise<LocalAccount | null> {
  const store = await readStore();
  const n = name.trim().toLocaleLowerCase("tr");
  const c = className.trim().toLocaleLowerCase("tr");
  return (
    store.accounts.find(
      (a) =>
        a.testId === testId &&
        a.name.trim().toLocaleLowerCase("tr") === n &&
        a.className.trim().toLocaleLowerCase("tr") === c
    ) ?? null
  );
}

export async function localRestoreAccount(input: {
  id: string;
  testId: string;
  name: string;
  className: string;
  discordId?: string;
}): Promise<LocalAccount> {
  const store = await readStore();
  const existing =
    store.accounts.find((a) => a.id === input.id) ||
    store.accounts.find(
      (a) =>
        a.testId === input.testId &&
        a.name.trim().toLocaleLowerCase("tr") === input.name.trim().toLocaleLowerCase("tr") &&
        a.className.trim().toLocaleLowerCase("tr") === input.className.trim().toLocaleLowerCase("tr")
    );
  if (existing) return existing;

  const account: LocalAccount = {
    id: input.id,
    testId: input.testId,
    name: input.name,
    className: input.className,
    answers: {},
    completedAt: null,
    createdAt: new Date().toISOString(),
    discordId: input.discordId,
    dirty: true,
  };
  store.accounts.unshift(account);
  await writeStore(store);
  return account;
}

export function isLocalId(id: string) {
  return id.startsWith("local-");
}
