export type CsvValue = string | number | null | undefined;

/**
 * Escape one CSV field (RFC 4180) and defuse spreadsheet formula injection: text starting with
 * = + - @ (or a tab / carriage return) is prefixed with an apostrophe so Excel/Sheets treat it as text.
 * Real numbers are written as-is so legitimate negatives are not altered.
 */
export function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return "";
  let s = typeof value === "number" ? String(value) : value;
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Build a CSV document. `comments` become leading "# ..." rows (e.g. methodology notes). */
export function toCsv(header: string[], rows: CsvValue[][], comments: string[] = []): string {
  const lines = [
    ...comments.map((c) => csvCell(`# ${c}`)),
    header.map(csvCell).join(","),
    ...rows.map((r) => r.map(csvCell).join(",")),
  ];
  return lines.join("\r\n") + "\r\n";
}

/** Trigger a browser download of CSV text (UTF-8 with BOM so Excel reads it correctly). */
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
