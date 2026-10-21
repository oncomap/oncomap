import { describe, it, expect } from "vitest";
import {
  csvCell,
  toCsv,
  toExportRow,
  toJsonExport,
  exportFilename,
  EXPORT_COLUMNS,
} from "./export";
import type { Dataset } from "../types";

function ds(over: Partial<Dataset> = {}): Dataset {
  return {
    id: "visium-acc-geo-gse1",
    title: "Visium of adrenocortical carcinoma",
    cancer_type: "ACC",
    cancer_type_name: "Adrenocortical Carcinoma",
    cancer_type_ncit: "C9325",
    tissue: "UBERON:0001235",
    tissue_label: "adrenal cortex",
    modality: "spatial_transcriptomics",
    platform: "visium",
    sequencer: "",
    n_samples: 7,
    n_patients: "",
    accession: "GSE1",
    access: "open",
    curation_status: "verified",
    last_verified: "2026-07-01",
    deposition_year: 2024,
    source_paper: "",
    paper_doi: "",
    paper_year: "",
    paper_title: "",
    paper_venue: "",
    lab: "",
    lab_name: "",
    pipeline_ref: "",
    method_name: "",
    reuse_notes: "",
    reusability: { score: 71, met: 5, total: 7, signals: [] },
    ...over,
  };
}

describe("csvCell", () => {
  it("leaves plain values unquoted", () => {
    expect(csvCell("GSE1")).toBe("GSE1");
    expect(csvCell(7)).toBe("7");
    expect(csvCell("")).toBe("");
    expect(csvCell(undefined)).toBe("");
  });

  it("quotes commas, quotes and line breaks, doubling inner quotes", () => {
    expect(csvCell("a, b")).toBe('"a, b"');
    expect(csvCell('the "TME"')).toBe('"the ""TME"""');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
  });

  it("neutralises cells a spreadsheet would run as a formula", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    // still quoted when the guarded value also needs quoting
    expect(csvCell("=1,2")).toBe(`"'=1,2"`);
  });

  it("does not alter real numbers", () => {
    expect(csvCell(-3)).toBe("-3");
  });
});

describe("toExportRow", () => {
  it("adds the canonical record URL and reusability score", () => {
    const r = toExportRow(ds());
    expect(r.url).toBe("https://www.oncomap.org/dataset/visium-acc-geo-gse1");
    expect(r.reusability_score).toBe(71);
    expect(r.cancer_type_name).toBe("Adrenocortical Carcinoma");
  });

  it("leaves the score blank when a record has none", () => {
    expect(toExportRow(ds({ reusability: undefined })).reusability_score).toBe(
      "",
    );
  });
});

describe("toCsv", () => {
  it("writes a header and one CRLF-terminated line per row", () => {
    const csv = toCsv([toExportRow(ds()), toExportRow(ds({ id: "b" }))]);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe(EXPORT_COLUMNS.join(","));
    expect(lines).toHaveLength(4); // header + 2 rows + trailing empty
    expect(lines[3]).toBe("");
    expect(lines[1].split(",")[0]).toBe("visium-acc-geo-gse1");
  });
});

describe("toJsonExport", () => {
  it("wraps rows with provenance for the exported view", () => {
    const out = JSON.parse(
      toJsonExport([toExportRow(ds())], {
        version: "0.1.0",
        generated_at: "2026-07-15",
        query: "status=verified",
      }),
    );
    expect(out.source).toBe("OncoMap");
    expect(out.view).toBe("https://www.oncomap.org/catalog?status=verified");
    expect(out.version).toBe("0.1.0");
    expect(out.license).toBe("CC-BY-4.0");
    expect(out.count).toBe(1);
    expect(out.datasets[0].id).toBe("visium-acc-geo-gse1");
  });

  it("omits the query string for an unfiltered view", () => {
    const out = JSON.parse(toJsonExport([], {}));
    expect(out.view).toBe("https://www.oncomap.org/catalog");
    expect(out.version).toBeNull();
  });
});

describe("exportFilename", () => {
  it("names the file by catalog version and row count", () => {
    expect(exportFilename("0.1.0", 96, "csv")).toBe(
      "oncomap-v0.1.0-96-datasets.csv",
    );
    expect(exportFilename(undefined, 3, "json")).toBe(
      "oncomap-3-datasets.json",
    );
    expect(exportFilename("unknown", 3, "json")).toBe(
      "oncomap-3-datasets.json",
    );
  });
});
