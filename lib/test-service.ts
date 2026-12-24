import { hasDiscordConfig } from "./config";
import { createMessage, deleteMessage, editMessage, fetchMessage, listBotMessages } from "./discord";
import { AppError } from "./errors";
import {
  localCreateTest,
  localDeleteTest,
  localGetTest,
  localListTests,
  type LocalTest,
} from "./local-store";

const MARKER = "mekan-test-def";
const HEADER = "[Test] ";

type TestData = {
  app: typeof MARKER;
  v: 1;
  name: string;
  venueIds: string[];
  createdAt: string;
};

export type TestView = LocalTest;

let testsCache: { at: number; items: TestView[] } | null = null;
const TESTS_TTL_MS = 5 * 60_000;

function encodeTest(data: TestData): string {
  const header = `${HEADER}${data.name}`;
  return `${header}\n\`\`\`json\n${JSON.stringify(data)}\n\`\`\``;
}

function parseTestMessage(content: string): TestData | null {
  const m = /```json\n([\s\S]*?)\n```/.exec(content);
  if (!m) return null;
  try {
    const p = JSON.parse(m[1]) as Partial<TestData>;
    if (p.app !== MARKER) return null;
    if (typeof p.name !== "string") return null;
    const venueIds = Array.isArray(p.venueIds) ? p.venueIds.filter((v): v is string => typeof v === "string") : [];
    return {
      app: MARKER,
      v: 1,
      name: p.name,
      venueIds,
      createdAt: typeof p.createdAt === "string" ? p.createdAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

async function listDiscordTests(): Promise<TestView[]> {
  if (testsCache && Date.now() - testsCache.at < TESTS_TTL_MS) return testsCache.items;
  const msgs = await listBotMessages();
  const out: TestView[] = [];
  for (const msg of msgs) {
    const data = parseTestMessage(msg.content);
    if (!data) continue;
    out.push({ id: msg.id, name: data.name, venueIds: data.venueIds, createdAt: data.createdAt });
  }
  testsCache = { at: Date.now(), items: out };
  return out;
}

async function getDiscordTest(id: string): Promise<TestView | null> {
  // Önce snapshot/cache (ek Discord isteği yok)
  const cached = testsCache && Date.now() - testsCache.at < TESTS_TTL_MS ? testsCache.items : await listDiscordTests();
  const found = cached.find((t) => t.id === id);
  if (found) return found;
  try {
    const msg = await fetchMessage(id);
    if (!msg) return null;
    const data = parseTestMessage(msg.content);
    if (!data) return null;
    return { id: msg.id, name: data.name, venueIds: data.venueIds, createdAt: data.createdAt };
  } catch {
    const tests = await listDiscordTests();
    return tests.find((t) => t.id === id) ?? null;
  }
}

export async function listTests(): Promise<TestView[]> {
  const local = await localListTests();
  if (!hasDiscordConfig()) return local;
  try {
    const discord = await listDiscordTests();
    const seen = new Set(discord.map((t) => t.id));
    return [...discord, ...local.filter((t) => !seen.has(t.id))];
  } catch {
    return local;
  }
}

export async function getTest(id: string): Promise<TestView | null> {
  const local = await localGetTest(id);
  if (local) return local;
  if (!hasDiscordConfig() || id.startsWith("local-")) return null;
  try {
    return await getDiscordTest(id);
  } catch {
    return null;
  }
}

export async function getTestByVenueId(venueId: string): Promise<TestView | null> {
  try {
    const tests = await listTests();
    return tests.find((t) => t.venueIds.includes(venueId)) ?? null;
  } catch {
    return null;
  }
}

export async function createTest(name: string, venueIds: string[]): Promise<string> {
  const cleanName = name.trim() || `Test ${new Date().toLocaleDateString("tr-TR")}`;
  const ids = Array.from(new Set(venueIds.filter((v) => typeof v === "string" && v.trim())));
  if (ids.length === 0) throw new AppError("En az bir sayfa secmelisiniz.");

  if (!hasDiscordConfig()) {
    return localCreateTest(cleanName, ids);
  }

  // Aynı sayfaları diğer testlerden çıkar
  const existing = await listDiscordTests();
  for (const t of existing) {
    const filtered = t.venueIds.filter((v) => !ids.includes(v));
    if (filtered.length !== t.venueIds.length) {
      const data: TestData = { app: MARKER, v: 1, name: t.name, venueIds: filtered, createdAt: t.createdAt };
      try { await editMessage(t.id, encodeTest(data), [], []); } catch {}
    }
  }

  const data: TestData = { app: MARKER, v: 1, name: cleanName, venueIds: ids, createdAt: new Date().toISOString() };
  const msg = await createMessage(encodeTest(data), []);
  testsCache = null;
  return msg.id;
}

export async function deleteTest(id: string): Promise<void> {
  if (!hasDiscordConfig() || id.startsWith("local-")) {
    const existing = await localGetTest(id);
    if (!existing) throw new AppError("Test bulunamadi", 404);
    await localDeleteTest(id);
    return;
  }
  const existing = await getDiscordTest(id);
  if (!existing) throw new AppError("Test bulunamadi", 404);
  await deleteMessage(id);
  testsCache = null;
}
