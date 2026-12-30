export function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/**
 * Null-safe formatDate. The admin subscription API sends "" (not null) for
 * missing dates, and new Date("") / new Date("—") both yield "Invalid Date".
 */
export function formatDateOrDash(date?: string | null): string {
  if (!date) return "—";
  const parsed = new Date(date);
  return isNaN(parsed.getTime()) ? "—" : formatDate(date);
}

/**
 * Today's date as yyyy-MM-dd, built from local parts — not
 * `new Date().toISOString().split("T")[0]`, which converts to UTC first and
 * so reports yesterday's date between 00:00–05:29 IST (CLAUDE.md's date-boundary
 * rule). Use this anywhere a form needs to default to "today".
 */
export function todayLocalIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}
