import type { Citation, Dataset } from "../types";
import { accessionLink, accessionParts, PLATFORM_DESC } from "./format";

export type CiteFormat = "text" | "bibtex" | "ris";

export interface AccessionInfo {
  // Repository name as it appears in a reference ("" when only a DOI is known).
  name: string;
  // The same repository as it reads mid-sentence, article included.
  prose: string;
  id: string;
  url: string | null;
  isDoi: boolean;
  // "accession": cited by its identifier; "link": cited by its URL.
  kind: "accession" | "link";
}

export function describeAccession(raw: string): AccessionInfo {
  const acc = raw.trim();
  const url = accessionLink(acc);
  const after = acc.slice(acc.indexOf(":") + 1);
  const base = { url, isDoi: false, kind: "accession" as const };
  if (/^GSE\d+$/i.test(acc))
    return {
      ...base,
      name: "NCBI Gene Expression Omnibus (GEO)",
      prose: "the NCBI Gene Expression Omnibus (GEO)",
      id: acc,
    };
  if (/^SYNAPSE:syn\d+$/i.test(acc))
    return {
      ...base,
      name: "Human Tumor Atlas Network (HTAN), Synapse",
      prose: "the Human Tumor Atlas Network (HTAN) via Synapse",
      id: after,
    };
  if (/^S-BIAD\d+$/i.test(acc))
    return {
      ...base,
      name: "EMBL-EBI BioImage Archive",
      prose: "the EMBL-EBI BioImage Archive",
      id: acc,
    };
  if (/^E-(MTAB|GEOD|PROT)-\d+$/i.test(acc))
    return { ...base, name: "ArrayExpress", prose: "ArrayExpress", id: acc };
  if (/^PRJNA\d+$/i.test(acc))
    return {
      ...base,
      name: "NCBI BioProject",
      prose: "NCBI BioProject",
      id: acc,
    };
  if (/^10\.5281\/zenodo\./i.test(acc))
    return {
      ...base,
      name: "Zenodo",
      prose: "Zenodo",
      id: acc,
      isDoi: true,
      kind: "link",
    };
  if (/^10\.\d{4,9}\//.test(acc))
    return { ...base, name: "", prose: "", id: acc, isDoi: true, kind: "link" };
  if (/^CELLxGENE:/i.test(acc))
    return {
      ...base,
      name: "CZ CELLxGENE Discover",
      prose: "CZ CELLxGENE Discover",
      id: after,
      kind: "link",
    };
  if (/^10X:/i.test(acc))
    return {
      ...base,
      name: "10x Genomics",
      prose: "10x Genomics",
      id: after,
      kind: "link",
    };
  if (url) {
    let host = "";
    try {
      host = new URL(url).hostname.replace(/^www\./, "");
    } catch {
      /* unparseable: cite the bare link */
    }
    return { ...base, name: host, prose: host, id: acc, kind: "link" };
  }
  return { ...base, name: "", prose: "", id: acc };
}

const doiUrl = (doi: string) => `https://doi.org/${doi}`;

// "A", "A and B", "A, B and C"
function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

// Ensure a sentence fragment ends in terminal punctuation exactly once.
function sentence(s: string): string {
  const t = s.trim();
  return /[.?!]$/.test(t) ? t : `${t}.`;
}

export function platformName(platform: string): string {
  const desc = PLATFORM_DESC[platform];
  return desc ? desc.split(" - ")[0] : platform;
}

// Ready-to-paste sentence for a manuscript's data availability section.
export function dataAvailability(d: Dataset): string {
  const infos = accessionParts(d.accession).map(describeAccession);
  if (!infos.length) return "";

  // Identifiers from the same repository read as one clause: "GEO under
  // accessions GSE1 and GSE2". Link-cited sources stand alone.
  const sources: ({ prose: string; ids: string[] } | string)[] = [];
  for (const i of infos) {
    if (i.kind === "accession" && i.prose) {
      const group = sources.find(
        (s): s is { prose: string; ids: string[] } =>
          typeof s !== "string" && s.prose === i.prose,
      );
      if (group) group.ids.push(i.id);
      else sources.push({ prose: i.prose, ids: [i.id] });
    } else {
      const link = i.isDoi ? doiUrl(i.id) : i.url || i.id;
      sources.push(i.prose ? `${i.prose} (${link})` : link);
    }
  }
  const rendered = sources.map((s) =>
    typeof s === "string"
      ? s
      : `${s.prose} under ${s.ids.length > 1 ? "accessions" : "accession"} ${joinList(s.ids)}`,
  );

  const modality =
    d.modality === "spatial_transcriptomics"
      ? "Spatial transcriptomics"
      : d.modality === "spatial_proteomics"
        ? "Spatial proteomics"
        : "Spatial omics";
  const platform = d.platform ? ` (${platformName(d.platform)})` : "";
  const study = d.paper_doi
    ? `, as described in the original study (${doiUrl(d.paper_doi)})`
    : "";
  return `${modality} data${platform} were obtained from ${joinList(rendered)}${study}.`;
}

// --- reference formats --------------------------------------------------

const BIB_ESCAPES: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "{": "\\{",
  "}": "\\}",
  "&": "\\&",
  "%": "\\%",
  $: "\\$",
  "#": "\\#",
  _: "\\_",
  "~": "\\textasciitilde{}",
  "^": "\\textasciicircum{}",
};

// Single pass, so an inserted backslash is never escaped twice.
export function bibEscape(s: string): string {
  return s.replace(/[\\{}&%$#_~^]/g, (c) => BIB_ESCAPES[c]);
}

const bibKey = (s: string) => s.replace(/[^A-Za-z0-9:_-]/g, "");
const str = (v: number | string | undefined | null) =>
  v === undefined || v === null ? "" : String(v).replace(/\s+/g, " ").trim();

type BibField = [name: string, value: string, kind?: "raw" | "braced"];

function bibEntry(type: string, key: string, fields: BibField[]): string {
  const present = fields.filter(([, v]) => v);
  const width = Math.max(...present.map(([n]) => n.length));
  const body = present
    .map(([n, v, kind]) => {
      // "braced": an extra brace pair keeps capitalisation and makes a
      // corporate author one name. "raw": url/doi are verbatim fields.
      const val =
        kind === "raw"
          ? v
          : kind === "braced"
            ? `{${bibEscape(v)}}`
            : bibEscape(v);
      return `  ${n.padEnd(width)} = {${val}}`;
    })
    .join(",\n");
  return `@${type}{${key},\n${body}\n}`;
}

function risEntry(type: string, tags: [string, string][]): string {
  const lines = [["TY", type], ...tags.filter(([, v]) => v)].map(
    ([t, v]) => `${t}  - ${str(v)}`,
  );
  return [...lines, "ER  - "].join("\r\n");
}

function hasStudy(d: Dataset): boolean {
  return Boolean(d.paper_doi || d.paper_title);
}

function apaAuthors(authors: string[]): string {
  const names = authors.map((a) => {
    const [family, given = ""] = a.split(",").map((p) => p.trim());
    const initials = given
      .split(/\s+/)
      .filter(Boolean)
      .map((g) => `${g[0]}.`)
      .join(" ");
    return initials ? `${family}, ${initials}` : family;
  });
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")}, & ${names[names.length - 1]}`;
}

function dataSources(infos: AccessionInfo[]): string {
  return infos
    .map((i) =>
      i.isDoi
        ? [i.name, doiUrl(i.id)].filter(Boolean).join(". ")
        : [[i.name, i.id].filter(Boolean).join(", "), i.url]
            .filter(Boolean)
            .join(". "),
    )
    .join("; ");
}

function textCitation(d: Dataset, c: Citation | null): string {
  const out: string[] = [];
  if (hasStudy(d)) {
    const venue = str(d.paper_venue);
    const year = str(d.paper_year);
    const where = venue
      ? year
        ? `${venue} (${year}).`
        : `${venue}.`
      : year
        ? `(${year}).`
        : "";
    out.push(
      [
        d.paper_title ? sentence(str(d.paper_title)) : "",
        where,
        d.paper_doi ? doiUrl(d.paper_doi) : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
  }
  const infos = accessionParts(d.accession).map(describeAccession);
  const year = str(d.deposition_year) ? `(${str(d.deposition_year)}).` : "";
  const title = `${str(d.title)} [Data set].`;
  const src = infos.length ? dataSources(infos) : "";
  out.push(
    [
      // APA: with no author, the title takes the author's place
      ...(d.lab_name
        ? [sentence(str(d.lab_name)), year, title]
        : [title, year]),
      // no full stop after a trailing URL: it would end up inside the link
      /https?:\/\/\S+$/.test(src) ? src : src && sentence(src),
    ]
      .filter(Boolean)
      .join(" "),
  );
  if (c) {
    out.push(
      [
        c.authors.length ? apaAuthors(c.authors) : "",
        c.year ? `(${c.year}).` : "",
        `${str(c.title)}${c.note ? ` [${c.note}]` : ""}.`,
        c.publisher ? `${c.publisher}.` : "",
        c.doi ? doiUrl(c.doi) : c.url,
      ]
        .filter(Boolean)
        .join(" "),
    );
  }
  return out.join("\n\n") + "\n";
}

function bibtexCitation(d: Dataset, c: Citation | null): string {
  const out: string[] = [];
  const dataKey = bibKey(d.id);
  if (hasStudy(d)) {
    out.push(
      "% Original study. OncoMap does not store author lists: import the DOI\n" +
        "% into a reference manager for the complete record.\n" +
        bibEntry(
          d.paper_venue ? "article" : "misc",
          bibKey(d.source_paper) || `${dataKey}-study`,
          [
            ["title", str(d.paper_title), "braced"],
            ["journal", str(d.paper_venue)],
            ["year", str(d.paper_year)],
            ["doi", str(d.paper_doi), "raw"],
            ["url", d.paper_doi ? doiUrl(d.paper_doi) : "", "raw"],
          ],
        ),
    );
  }
  const infos = accessionParts(d.accession).map(describeAccession);
  const dois = infos.filter((i) => i.isDoi);
  out.push(
    bibEntry("misc", dataKey, [
      ["title", str(d.title), "braced"],
      ["author", str(d.lab_name), "braced"],
      ["year", str(d.deposition_year)],
      [
        "howpublished",
        infos
          .map((i) => [i.name, i.isDoi ? "" : i.id].filter(Boolean).join(", "))
          .filter(Boolean)
          .join("; "),
      ],
      ["doi", dois.length === 1 ? dois[0].id : "", "raw"],
      [
        "url",
        infos.length
          ? infos[0].isDoi
            ? doiUrl(infos[0].id)
            : infos[0].url || ""
          : "",
        "raw",
      ],
    ]),
  );
  if (c) {
    out.push(
      bibEntry("misc", `oncomap${bibKey(str(c.year))}`, [
        ["author", c.authors.join(" and ")],
        ["title", str(c.title), "braced"],
        ["year", str(c.year)],
        ["publisher", str(c.publisher)],
        ["doi", str(c.doi), "raw"],
        ["url", c.doi ? doiUrl(c.doi) : str(c.url), "raw"],
        ["note", str(c.note)],
      ]),
    );
  }
  return out.join("\n\n") + "\n";
}

function risCitation(d: Dataset, c: Citation | null): string {
  const out: string[] = [];
  if (hasStudy(d)) {
    out.push(
      risEntry("JOUR", [
        ["TI", str(d.paper_title)],
        ["T2", str(d.paper_venue)],
        ["PY", str(d.paper_year)],
        ["DO", str(d.paper_doi)],
        ["UR", d.paper_doi ? doiUrl(d.paper_doi) : ""],
      ]),
    );
  }
  const infos = accessionParts(d.accession).map(describeAccession);
  const first = infos[0];
  out.push(
    risEntry("DATA", [
      ["TI", str(d.title)],
      ["PY", str(d.deposition_year)],
      [
        "DB",
        infos
          .map((i) => i.name)
          .filter(Boolean)
          .join("; "),
      ],
      [
        "AN",
        infos
          .filter((i) => !i.isDoi)
          .map((i) => i.id)
          .join("; "),
      ],
      [
        "DO",
        infos
          .filter((i) => i.isDoi)
          .map((i) => i.id)
          .join("; "),
      ],
      ["UR", first ? (first.isDoi ? doiUrl(first.id) : first.url || "") : ""],
      // Lab names are not personal names, so they would be mangled in AU.
      ["N1", d.lab_name ? `Data produced by ${str(d.lab_name)}` : ""],
    ]),
  );
  if (c) {
    out.push(
      risEntry("GEN", [
        ...c.authors.map((a): [string, string] => ["AU", a]),
        ["TI", str(c.title)],
        ["PY", str(c.year)],
        ["PB", str(c.publisher)],
        ["DO", str(c.doi)],
        ["UR", c.doi ? doiUrl(c.doi) : str(c.url)],
        ["N1", str(c.note)],
      ]),
    );
  }
  return out.join("\r\n") + "\r\n";
}

export function buildCitation(
  d: Dataset,
  catalog: Citation | null,
  format: CiteFormat,
): string {
  if (format === "bibtex") return bibtexCitation(d, catalog);
  if (format === "ris") return risCitation(d, catalog);
  return textCitation(d, catalog);
}

export const CITE_FILES: Record<
  CiteFormat,
  { ext: string; type: string; label: string }
> = {
  text: { ext: "txt", type: "text/plain;charset=utf-8", label: "Text" },
  bibtex: {
    ext: "bib",
    type: "application/x-bibtex;charset=utf-8",
    label: "BibTeX",
  },
  ris: {
    ext: "ris",
    type: "application/x-research-info-systems;charset=utf-8",
    label: "RIS",
  },
};
