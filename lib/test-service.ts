import { AppError } from "./errors";
import {
  localCreateTest,
  localDeleteTest,
  localGetTest,
  localGetTestByVenueId,
  localListTests,
  type LocalTest,
} from "./local-store";

export type TestView = LocalTest;

export async function listTests(): Promise<TestView[]> {
  // Tests are stored locally (they group venues). This keeps the feature simple.
  return localListTests();
}

export async function getTest(id: string): Promise<TestView | null> {
  return localGetTest(id);
}

export async function getTestByVenueId(venueId: string): Promise<TestView | null> {
  return localGetTestByVenueId(venueId);
}

export async function createTest(name: string, venueIds: string[]): Promise<string> {
  const cleanName = name.trim() || `Test ${new Date().toLocaleDateString("tr-TR")}`;
  const ids = Array.from(new Set(venueIds.filter((v) => typeof v === "string" && v.trim())));
  if (ids.length === 0) throw new AppError("En az bir mekan secmelisiniz.");
  return localCreateTest(cleanName, ids);
}

export async function deleteTest(id: string): Promise<void> {
  const existing = await localGetTest(id);
  if (!existing) throw new AppError("Test bulunamadi", 404);
  await localDeleteTest(id);
}
