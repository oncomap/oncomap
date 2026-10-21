import { useEffect, useRef, useState } from "react";
import { useSite } from "../data";
import type { Dataset } from "../types";
import {
  buildCitation,
  CITE_FILES,
  dataAvailability,
  type CiteFormat,
} from "../lib/cite";
import { downloadText } from "../lib/export";

const FORMATS: CiteFormat[] = ["text", "bibtex", "ris"];

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // The async Clipboard API can be denied outright (embedded browsers,
    // managed institutional profiles), so fall back to the copy command.
    return legacyCopy(text);
  }
}

function legacyCopy(text: string): boolean {
  const prev = document.activeElement as HTMLElement | null;
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  prev?.focus();
  return ok;
}

// How to cite a record: a ready-to-paste data availability sentence, and the
// study, data deposit and catalogue as Text / BibTeX / RIS references.
export default function CiteBlock({ d }: { d: Dataset }) {
  const { citation } = useSite();
  const [format, setFormat] = useState<CiteFormat>("text");
  const [status, setStatus] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const references = buildCitation(d, citation ?? null, format);
  const statement = dataAvailability(d);
  const file = CITE_FILES[format];

  async function copy(text: string, what: string) {
    const ok = await copyText(text);
    setStatus(
      ok ? `${what} copied` : "Couldn't copy - select the text and copy it",
    );
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus(""), 2500);
  }

  return (
    <section className="cite" aria-labelledby="cite-title">
      <h2 id="cite-title" className="cite-title">
        Cite this dataset
      </h2>
      <p className="cite-lede">
        Cite the original study and the data deposit. If OncoMap helped you find
        them, please cite the catalogue too.
      </p>

      {statement && (
        <div className="cite-statement">
          <div className="cite-bar">
            <h3>Data availability statement</h3>
            <button
              type="button"
              className="cite-btn"
              onClick={() => copy(statement, "Statement")}
            >
              Copy
            </button>
          </div>
          <p>{statement}</p>
        </div>
      )}

      <div className="cite-bar">
        <div
          className="modality-toggle cite-formats"
          role="group"
          aria-label="Citation format"
        >
          {FORMATS.map((f) => (
            <button
              key={f}
              type="button"
              className={"mod-btn" + (format === f ? " is-active" : "")}
              aria-pressed={format === f}
              onClick={() => setFormat(f)}
            >
              {CITE_FILES[f].label}
            </button>
          ))}
        </div>
        <div className="cite-actions">
          <button
            type="button"
            className="cite-btn"
            onClick={() => copy(references, "References")}
          >
            Copy
          </button>
          <button
            type="button"
            className="cite-btn"
            onClick={() =>
              downloadText(`${d.id}.${file.ext}`, file.type, references)
            }
          >
            Download .{file.ext}
          </button>
        </div>
      </div>
      <pre
        className="cite-pre"
        tabIndex={0}
        aria-label={`References in ${file.label} format`}
      >
        {references}
      </pre>
      {(d.paper_doi || d.paper_title) && (
        <p className="cite-note">
          OncoMap doesn't store the study's author list. Import its DOI into
          your reference manager for the complete record.
        </p>
      )}
      <p className="cite-status" role="status" aria-live="polite">
        {status}
      </p>
    </section>
  );
}
