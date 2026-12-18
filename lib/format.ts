const dateFormat = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const stampFormat = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "Australia/Brisbane" });

// For date only values stored as YYYY-MM-DD.
export function formatDate(value: string | null | undefined) {
  return value ? dateFormat.format(new Date(`${value}T00:00:00Z`)) : "Not set";
}

export function formatTimestamp(value: Date) {
  return stampFormat.format(value);
}

const dateTimeFormat = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Australia/Brisbane" });

// For example "18 Dec 2026, 9:41 am", in Brisbane time like every other date in the studio.
export function formatDateTime(value: Date) {
  return dateTimeFormat.format(value);
}

export function formatDimensions(l: number | null, w: number | null, h: number | null) {
  const m = (mm: number) => `${Number((mm / 1000).toFixed(2))} m`;
  const plan = l && w ? `${m(l)} by ${m(w)}` : l ? m(l) : w ? m(w) : null;
  const height = h ? `${m(h)} high` : null;
  return [plan, height].filter(Boolean).join(", ") || null;
}

export function formatFileSize(bytes: number | null) {
  if (!bytes) return "";
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
