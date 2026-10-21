import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import CiteBlock from "./CiteBlock";
import { SiteContext } from "../data";
import type { Dataset, SiteData } from "../types";

const D: Dataset = {
  id: "visium-acc-geo-gse252108",
  title: "Visium of adrenocortical carcinoma",
  cancer_type: "ACC",
  cancer_type_name: "Adrenocortical Carcinoma",
  cancer_type_ncit: "",
  tissue: "",
  tissue_label: "",
  modality: "spatial_transcriptomics",
  platform: "visium",
  sequencer: "",
  n_samples: "",
  n_patients: "",
  accession: "GSE252108",
  access: "open",
  curation_status: "verified",
  last_verified: "",
  deposition_year: 2024,
  source_paper: "smith-2025-acc",
  paper_doi: "10.1000/acc.1",
  paper_year: 2025,
  paper_title: "Spatial heterogeneity in ACC",
  paper_venue: "Nature Cancer",
  lab: "",
  lab_name: "",
  pipeline_ref: "",
  method_name: "",
  reuse_notes: "",
};

const SITE: SiteData = {
  citation: {
    title: "OncoMap",
    authors: ["Samuriwo, Tendayi"],
    year: 2026,
    publisher: "Zenodo",
    doi: "10.5281/zenodo.21398323",
    url: "",
    note: "Preprint",
  },
  counts: { datasets: 1, cancer_types: 1 },
  facets: {
    modality: [],
    platform: [],
    cancer_type: [],
    access: [],
    curation_status: [],
  },
  datasets: [D],
};

function renderCite() {
  return render(
    <SiteContext.Provider value={SITE}>
      <CiteBlock d={D} />
    </SiteContext.Provider>,
  );
}

const refs = () => screen.getByLabelText(/References in/).textContent || "";

describe("CiteBlock", () => {
  it("shows the data availability statement and text references", () => {
    renderCite();
    expect(screen.getByText(/under accession GSE252108/)).toBeInTheDocument();
    expect(refs()).toContain(
      "Spatial heterogeneity in ACC. Nature Cancer (2025).",
    );
    expect(refs()).toContain("https://doi.org/10.5281/zenodo.21398323");
  });

  it("switches format and marks the active one", () => {
    renderCite();
    const bib = screen.getByRole("button", { name: "BibTeX" });
    fireEvent.click(bib);
    expect(bib).toHaveAttribute("aria-pressed", "true");
    expect(refs()).toContain("@article{smith-2025-acc,");
    expect(
      screen.getByRole("button", { name: "Download .bib" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "RIS" }));
    expect(refs()).toContain("TY  - DATA");
  });

  it("copies the references and announces it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    renderCite();
    fireEvent.click(screen.getAllByRole("button", { name: "Copy" })[1]);
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("References copied"),
    );
    expect(writeText).toHaveBeenCalledWith(refs());
  });

  it("falls back to the copy command when the Clipboard API is denied", async () => {
    const writeText = vi
      .fn()
      .mockRejectedValue(new DOMException("denied", "NotAllowedError"));
    Object.assign(navigator, { clipboard: { writeText } });
    const execCommand = vi.fn().mockReturnValue(true);
    Object.assign(document, { execCommand });
    renderCite();
    fireEvent.click(screen.getAllByRole("button", { name: "Copy" })[0]);
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Statement copied"),
    );
    expect(execCommand).toHaveBeenCalledWith("copy");
    // the temporary textarea is cleaned up
    expect(document.querySelector("textarea")).toBeNull();
  });
});
