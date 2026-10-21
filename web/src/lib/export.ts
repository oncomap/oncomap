import type { Dataset } from "../types";

export const SITE_URL = "https://www.oncomap.org";

// Columns of a catalog export: the compiled datasets.csv fields a reuser needs,
// plus the record's canonical URL and its reusability score, so a downloaded
// file stands on its own without the catalog beside it.
export const EXPORT_COLUMNS = [
  "id",
  "url",
  "title",
  "cancer_type",
  "cancer_type_name",
  "cancer_type_ncit",
  "tissue",
  "tissue_label",
  "modality",
  "platform",
  "sequencer",
  "n_samples",
  "n_patients",
  "accession",
  "access",
  "curation_status",
  "last_verified",
  "deposition_year",
  "paper_doi",
  "paper_title",
  "paper_venue",
  "paper_year",
  "lab_name",
  "method_name",
  "reusability_score",
  "reuse_notes",
] as const;

export type ExportColumn = (typeof EXPORT_COLUMNS)[number];
export type ExportRow = Record<ExportColumn, string | number>;

export function toExportRow(d: Dataset): ExportRow {
  const src = d as unknown as Record<string, string | number | undefined>;
  const row = {} as ExportRow;
  for (const col of EXPORT_COLUMNS) {
    if (col === "url") row.url = `${SITE_URL}/dataset/${d.id}`;
    else if (col === "reusability_score")
      row.reusability_score = d.reusability ? d.reusability.score : "";
    else row[col] = src[col] ?? "";
  }
  return row;
}

// A cell a spreadsheet would evaluate as a formula (CSV injection). Values come
// from third-party repository metadata, so neutralise them with a leading quote.
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  if (typeof value === "string" && FORMULA_START.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// RFC 4180: comma-separated, CRLF line endings, quoted only where needed.
export function toCsv(rows: ExportRow[]): string {
  const lines = [
    EXPORT_COLUMNS.join(","),
    ...rows.map((r) => EXPORT_COLUMNS.map((c) => csvCell(r[c])).join(",")),
  ];
  return lines.join("\r\n") + "\r\n";
}

export function toJsonExport(
  rows: ExportRow[],
  meta: { version?: string; generated_at?: string; query?: string },
): string {
  return (
    JSON.stringify(
      {
        source: "OncoMap",
        view: `${SITE_URL}/catalog${meta.query ? `?${meta.query}` : ""}`,
        version: meta.version ?? null,
        generated_at: meta.generated_at ?? null,
        license: "CC-BY-4.0",
        count: rows.length,
        datasets: rows,
      },
      null,
      2,
    ) + "\n"
  );
}

export function exportFilename(
  version: string | undefined,
  count: number,
  ext: string,
): string {
  const v = version && version !== "unknown" ? `-v${version}` : "";
  return `oncomap${v}-${count}-datasets.${ext}`;
}

// Hands the browser a generated file. The object URL is released on the next
// tick, once the download has been started.
export function downloadText(filename: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
