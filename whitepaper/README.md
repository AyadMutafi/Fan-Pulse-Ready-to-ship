# FanPulse White Paper

Publication-ready materials describing FanPulse's layered statistical-optimization framework (dual Top-5 boards + ILP TOTW/FOTW selector).

## Contents

| File | Purpose |
|---|---|
| `fanpulse-whitepaper.tex` | arXiv-ready white paper (LaTeX, `article` class, ~4 pages). |
| `fanpulse-linkedin.md` | Narrative LinkedIn adaptation of the paper. |

## Compiling the LaTeX

Any modern TeX distribution works (TeX Live, MacTeX, MiKTeX):

```
pdflatex fanpulse-whitepaper.tex
pdflatex fanpulse-whitepaper.tex   # run twice for cross-references
```

No packages beyond a standard distribution are required (amsmath, geometry, enumitem, hyperref).

## arXiv submission checklist

1. **Authors**: add author names and affiliations in `\author{...}` before submission. arXiv requires real author metadata; the draft currently credits the engineering team and project lead.
2. **License**: choose one at submission (recommended: arXiv non-exclusive license, or CC BY 4.0).
3. **Categories**: primary `cs.SE` (software engineering case study); cross-list `cs.AI` or `math.OC`.
4. **No fabricated results or citations**: the paper deliberately claims no benchmark numbers and cites only widely verifiable references. Do not add "results" unless they are measured and reviewable.
5. **Submission artifact**: a single `.tex` file; no supporting datasets are needed.

## LinkedIn posting notes

- Post `fanpulse-linkedin.md` as the post body or as an attached article, depending on preferred format.
- The post links back to this repository rather than to unverified external claims.
- Author attribution: Ayad Mutafi (project lead).

## Integrity note

Both documents follow the project's data-integrity policy: no fabricated evidence, no invented citations, no unmeasured performance claims. Where work is in progress or blocked (e.g., the evidence-ingestion workstream), the documents say so explicitly.
