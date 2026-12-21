// Tarayıcı tarafındaki sayfa tamamlama durumu (sunucu verisiyle birleştirilir).

export function completedKey(placeId: string) {
  return `page_completed_${placeId}`;
}

export function answersKey(placeId: string) {
  return `page_answers_${placeId}`;
}

export function setPageCompleted(placeId: string, completed: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (completed) window.localStorage.setItem(completedKey(placeId), "1");
    else window.localStorage.removeItem(completedKey(placeId));
  } catch {
    // depolama kapalı olabilir
  }
  window.dispatchEvent(
    new CustomEvent("page-completed-change", { detail: { placeId, completed } })
  );
}

export function isPageCompleted(placeId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(completedKey(placeId)) === "1";
  } catch {
    return false;
  }
}

export function hasBothAnswers(selected: unknown): boolean {
  return (
    Array.isArray(selected) &&
    selected.length >= 2 &&
    [0, 1].every(
      (i) => typeof selected[i] === "number" && (selected[i] as number) >= 0
    )
  );
}
