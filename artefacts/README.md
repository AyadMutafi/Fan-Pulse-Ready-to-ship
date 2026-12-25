# FanPulse Paper Artefacts (Rev 2)

Compiled distributable versions of the white paper source `whitepaper/fanpulse-whitepaper.tex`
(Rev 2, merged via PR #54, source blob `2bd03fe88d79de3018e022dbb02caade20f4b2ab`).

## Artefacts

| Artefact | Description | QA |
|---|---|---|
| `fanpulse-whitepaper-rev2.pdf` | 6-page PDF compiled with Tectonic 0.15.0 from a byte-identical copy of the merged Rev 2 LaTeX source (git-blob SHA verified before compilation). PDF metadata set (Title / Author: Ayad Mutafi / Creator / Subject). | `pdf_qa.py`: pass. Remaining warnings are false positives of the formula-overflow heuristic on LaTeX equation numbering; all 6 pages visually verified. |
| `fanpulse-whitepaper-rev2.docx` | Word version: R5 Clean White academic cover, Times New Roman Profile A, native OMML equations (1)-(4), three-line tables (Table 1, Table 2), hanging-indent references, running header + page numbers. | `postcheck.py`: 0 errors (1 expected warning: mixed line spacing by design - cover Rule 8 atLeast, body 1.5x, table cells 1.3x). |

The compiled binaries are distributed through the workspace artefacts panel alongside the
repository. This folder carries the provenance and the full regeneration path so the
artefacts remain reproducible from source at any time:

- **PDF**: `tectonic whitepaper/fanpulse-whitepaper.tex` (or `pdflatex` twice; no packages beyond a standard TeX distribution are required).
- **DOCX**: install `docx@8.5.0`, then `node artefacts/generate-docx.js` (deterministic generator; writes `fanpulse-whitepaper-rev2.docx`).

## Integrity

- Source of truth: `whitepaper/fanpulse-whitepaper.tex` @ blob `2bd03fe8` on `main` (Rev 2: Flop of the Week, frozen composite weights 0.30/0.50/0.20, sentiment sources clarified per the Dec 25 executive markup).
- The PDF was compiled from a copy verified byte-identical to that blob before compilation.
- No content edits were made in either artefact; no fabricated data or citations introduced.
- Regenerated artefacts should be re-verified with `pdf_qa.py` / `postcheck.py` before distribution.
