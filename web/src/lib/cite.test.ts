import { describe, it, expect } from "vitest";
import {
  bibEscape,
  buildCitation,
  dataAvailability,
  describeAccession,
  platformName,
} from "./cite";
import type { Citation, Dataset } from "../types";

const CATALOG: Citation = {
  title: "OncoMap: a curated catalogue",
  authors: ["Samuriwo, Tendayi"],
  year: 2026,
  publisher: "Zenodo",
  doi: "10.5281/zenodo.21398323",
  url: "https://doi.org/10.5281/zenodo.21398323",
  note: "Preprint",
};

function ds(over: Partial<Dataset> = {}): Dataset {
  return {
    id: "visium-acc-geo-gse252108",
    title: "Visium spatial transcriptomics of adrenocortical carcinoma",
    cancer_type: "ACC",
    cancer_type_name: "Adrenocortical Carcinoma",
    cancer_type_ncit: "C9325",
    tissue: "",
    tissue_label: "",
    modality: "spatial_transcriptomics",
    platform: "visium",
    sequencer: "",
    n_samples: 7,
    n_patients: "",
    accession: "GSE252108",
    access: "open",
    curation_status: "verified",
    last_verified: "",
    deposition_year: 2024,
    source_paper: "smith-2025-acc",
    paper_doi: "10.1000/acc.1",
    paper_year: 2025,
    paper_title: "Spatial heterogeneity in adrenocortical carcinoma",
    paper_venue: "Nature Cancer",
    lab: "",
    lab_name: "Smith Lab",
    pipeline_ref: "",
    method_name: "",
    reuse_notes: "",
    ...over,
  };
}

describe("describeAccession", () => {
  it("names each repository OncoMap harvests from", () => {
    expect(describeAccession("GSE1").name).toBe(
      "NCBI Gene Expression Omnibus (GEO)",
    );
    expect(describeAccession("E-MTAB-1").name).toBe("ArrayExpress");
    expect(describeAccession("S-BIAD9").name).toBe("EMBL-EBI BioImage Archive");
    expect(describeAccession("10.5281/zenodo.5").name).toBe("Zenodo");
  });

  it("cites a Synapse record by its bare syn ID", () => {
    const a = describeAccession("SYNAPSE:syn26341501");
    expect(a.id).toBe("syn26341501");
    expect(a.url).toBe("https://www.synapse.org/Synapse:syn26341501");
  });

  it("treats DOIs as link-cited", () => {
    const a = describeAccession("10.5281/zenodo.5");
    expect(a.isDoi).toBe(true);
    expect(a.kind).toBe("link");
  });
});

describe("platformName", () => {
  it("takes the platform name from its description, else the code", () => {
    expect(platformName("visium")).toBe("10x Genomics Visium");
    expect(platformName("imc")).toBe(
      "Imaging Mass Cytometry (IMC, Fluidigm/Standard BioTools)",
    );
    expect(platformName("newthing")).toBe("newthing");
  });
});

describe("dataAvailability", () => {
  it("writes a single-accession statement with the original study", () => {
    expect(dataAvailability(ds())).toBe(
      "Spatial transcriptomics data (10x Genomics Visium) were obtained from " +
        "the NCBI Gene Expression Omnibus (GEO) under accession GSE252108, " +
        "as described in the original study (https://doi.org/10.1000/acc.1).",
    );
  });

  it("groups accessions from one repository", () => {
    expect(
      dataAvailability(ds({ accession: "GSE1;GSE2", paper_doi: "" })),
    ).toBe(
      "Spatial transcriptomics data (10x Genomics Visium) were obtained from " +
        "the NCBI Gene Expression Omnibus (GEO) under accessions GSE1 and GSE2.",
    );
  });

  it("cites DOI deposits by link and mixes repositories in order", () => {
    expect(
      dataAvailability(
        ds({
          modality: "spatial_proteomics",
          platform: "imc",
          accession: "10.5281/zenodo.5;S-BIAD9",
          paper_doi: "",
        }),
      ),
    ).toBe(
      "Spatial proteomics data (Imaging Mass Cytometry (IMC, Fluidigm/Standard BioTools)) " +
        "were obtained from Zenodo (https://doi.org/10.5281/zenodo.5) and the " +
        "EMBL-EBI BioImage Archive under accession S-BIAD9.",
    );
  });

  it("is empty when there is nothing to point to", () => {
    expect(dataAvailability(ds({ accession: "" }))).toBe("");
  });
});

describe("bibEscape", () => {
  it("escapes LaTeX specials exactly once", () => {
    expect(bibEscape("CD8+ T & B cells, 50% of {x}_1")).toBe(
      "CD8+ T \\& B cells, 50\\% of \\{x\\}\\_1",
    );
    expect(bibEscape("a\\b")).toBe("a\\textbackslash{}b");
  });
});

describe("buildCitation", () => {
  it("text: study, data deposit, then the catalogue", () => {
    const t = buildCitation(ds(), CATALOG, "text");
    const [study, data, catalog] = t.trim().split("\n\n");
    expect(study).toBe(
      "Spatial heterogeneity in adrenocortical carcinoma. Nature Cancer (2025). " +
        "https://doi.org/10.1000/acc.1",
    );
    expect(data).toBe(
      "Smith Lab. (2024). Visium spatial transcriptomics of adrenocortical " +
        "carcinoma [Data set]. NCBI Gene Expression Omnibus (GEO), GSE252108. " +
        "https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE252108",
    );
    expect(catalog).toBe(
      "Samuriwo, T. (2026). OncoMap: a curated catalogue [Preprint]. Zenodo. " +
        "https://doi.org/10.5281/zenodo.21398323",
    );
  });

  it("bibtex: article + data + catalogue entries with verbatim DOIs", () => {
    const b = buildCitation(ds(), CATALOG, "bibtex");
    expect(b).toContain("@article{smith-2025-acc,");
    expect(b).toContain("journal = {Nature Cancer}");
    expect(b).toContain("@misc{visium-acc-geo-gse252108,");
    expect(b).toMatch(/author\s+= \{\{Smith Lab\}\}/); // corporate author
    expect(b).toMatch(
      /howpublished = \{NCBI Gene Expression Omnibus \(GEO\), GSE252108\}/,
    );
    expect(b).toContain("@misc{oncomap2026,");
    expect(b).toMatch(/doi\s+= \{10\.5281\/zenodo\.21398323\}/);
    // the author-list caveat is a BibTeX comment, not a printed field
    expect(b).toMatch(/^% Original study/);
  });

  it("bibtex: a single DOI deposit becomes the data entry's doi", () => {
    const b = buildCitation(
      ds({
        accession: "10.5281/zenodo.5",
        source_paper: "",
        paper_doi: "",
        paper_title: "",
      }),
      null,
      "bibtex",
    );
    expect(b).not.toContain("@article");
    expect(b).toMatch(/doi\s+= \{10\.5281\/zenodo\.5\}/);
    expect(b).toMatch(/howpublished = \{Zenodo\}/);
  });

  it("ris: typed records, each closed by ER", () => {
    const r = buildCitation(ds(), CATALOG, "ris");
    const records = r.split("ER  - ");
    expect(records).toHaveLength(4); // 3 records + trailing
    expect(r).toContain("TY  - JOUR");
    expect(r).toContain("TY  - DATA");
    expect(r).toContain("AN  - GSE252108");
    expect(r).toContain("N1  - Data produced by Smith Lab");
    expect(r).toContain("TY  - GEN");
    expect(r).toContain("AU  - Samuriwo, Tendayi");
    expect(r).toContain("\r\n");
  });

  it("text: with no lab, the data reference leads with its title (APA)", () => {
    const data = buildCitation(ds({ lab_name: "" }), null, "text")
      .trim()
      .split("\n\n")[1];
    expect(data).toMatch(
      /^Visium spatial transcriptomics of adrenocortical carcinoma \[Data set\]\. \(2024\)\. /,
    );
  });

  it("text: never puts a full stop after a trailing URL, but does after an ID", () => {
    const viaUrl = buildCitation(ds(), null, "text");
    expect(viaUrl).not.toMatch(/acc=GSE252108\./);
    const noUrl = buildCitation(
      ds({ accession: "EGAS00001000001", paper_doi: "", paper_title: "" }),
      null,
      "text",
    );
    expect(noUrl.trim()).toMatch(/EGAS00001000001\.$/);
  });

  it("omits the study when a record has no linked paper", () => {
    const t = buildCitation(
      ds({ source_paper: "", paper_doi: "", paper_title: "", paper_venue: "" }),
      CATALOG,
      "text",
    );
    expect(t.trim().split("\n\n")).toHaveLength(2);
  });
});
