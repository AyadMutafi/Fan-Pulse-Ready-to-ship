# FanPulse White Paper

Publication-ready materials describing the FanPulse decision-science layer (dual Top-5 boards + TOTW/FOTW selector).

## Revision 3 proposal for CTO review

[Four-page source](fanpulse-rev3.tex) reconciles the weekly Top 5, analytical award and separate fan lineup paths at commit 92fca281. Pages 3 and 4 propose an experiment for younger supporters and a club analytics service. Neither is deployed. Run `tectonic whitepaper/fanpulse-rev3.tex` and verify four pages with pdfinfo. The original Rev 2 source and distribution workflow remain unchanged pending approval.

## Contents

| File | Purpose |
|---|---|
| `fanpulse-whitepaper.tex` | arXiv-ready white paper (LaTeX, `article` class, ~4 pages). |
| `fanpulse-linkedin.md` | Narrative LinkedIn adaptation of the paper. |

## Revision history

- **Rev 2 (December 25, 2026)**: FOTW renamed to Flop of the Week (single-player mirror of the Team, argmin under the same evidence gate); composite weights set to (match rating 0.30, fan sentiment 0.50, evidence 0.20) so the community voice carries the highest weight, per executive decision; clarified that sentiment is computed from allowlisted social posts (X, Reddit) plus on-platform votes; Table 2 task 3-a status updated to "in progress"; title and structure aligned with the CEO-reviewed PDF.
- **Rev 1**: initial structure and content.

## Compiling the LaTeX

Any modern TeX distribution works (TeX Live, MacTeX, MiKTeX):

```
pdflatex fanpulse-whitepaper.tex
pdflatex fanpulse-whitepaper.tex   # run twice for cross-references
```

No packages beyond a standard distribution are required (amsmath, booktabs, geometry, hyperref).

## arXiv submission checklist

1. **Authors**: Ayad Mutafi is sole corresponding author; GLM-5.3-Flash is credited in the Acknowledgments. Confirm author metadata in `\author{...}` before submission.
2. **License**: choose one at submission (recommended: arXiv non-exclusive license, or CC BY 4.0).
3. **Categories**: primary `math.OC`; cross-list `cs.AI`, `cs.MA`.
4. **No fabricated results or citations**: the paper deliberately claims no benchmark numbers and cites only widely verifiable references. Do not add "results" unless they are measured and reviewable.
5. **Submission artifact**: a single `.tex` file; no supporting datasets are needed.

## LinkedIn posting notes

- Post `fanpulse-linkedin.md` as the post body or as an attached article, depending on preferred format.
- The post links back to this repository rather than to unverified external claims.
- Author attribution: Ayad Mutafi (project lead).

## Integrity note

Both documents follow the project's data-integrity policy: no fabricated evidence, no invented citations, no unmeasured performance claims. Where work is in progress or blocked (e.g., the evidence-ingestion workstream), the documents say so explicitly.
