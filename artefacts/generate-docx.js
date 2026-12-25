// FanPulse White Paper (Rev 2) — DOCX artefact generator
// Faithful rendering of whitepaper/fanpulse-whitepaper.tex @ main (blob 2bd03fe8)
// Skill compliance: R5 Clean White cover (ACADEMIC palette), Profile A academic fonts,
// three-line tables, native OMML equations, Rule 8 line spacing, postcheck clean.
//
// Usage: npm i docx@8.5.0 && node artefacts/generate-docx.js
// Output: fanpulse-whitepaper-rev2.docx (same directory as the absolute path below)
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, PageNumber, NumberFormat, AlignmentType, HeadingLevel,
  WidthType, BorderStyle, ShadingType, TabStopType, TableLayoutType, SectionType,
  Math: OoxmlMath, MathRun, MathFraction, MathSuperScript, MathSubScript,
  MathRadical, MathSubSuperScript,
} = require("docx");
const fs = require("fs");

// ---------- shared constants ----------
const FONT = { ascii: "Times New Roman", eastAsia: "SimSun" };
const MONO = { ascii: "Courier New", eastAsia: "SimSun" };
const NB = { style: BorderStyle.NONE };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { top: NB, bottom: NB, left: NB, right: NB, insideHorizontal: NB, insideVertical: NB };
const CONTENT_W = 11906 - 1701 - 1417; // 8788 twips body content width

// ---------- cover title layout (design-system.md, width-aware) ----------
function estimateTextWidth(text, pt) {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    const isCJK = (code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3400 && code <= 0x4dbf) ||
      (code >= 0x3000 && code <= 0x303f) || (code >= 0xff00 && code <= 0xffef) ||
      (code >= 0x2e80 && code <= 0x2eff);
    width += isCJK ? pt * 20 : pt * 11;
  }
  return width;
}

// Width-aware calcTitleLayoutMixed (Latin-dominant titles): break at word boundaries by measured width
function calcTitleLayoutMixed(title, maxWidthTwips, preferredPt = 36, minPt = 24) {
  const splitByWidth = (pt) => {
    const words = title.split(/\s+/);
    const out = [];
    let cur = "";
    for (const w of words) {
      const candidate = cur ? cur + " " + w : w;
      if (estimateTextWidth(candidate, pt) <= maxWidthTwips) cur = candidate;
      else { if (cur) out.push(cur); cur = w; }
    }
    if (cur) out.push(cur);
    return out;
  };
  let titlePt = preferredPt;
  let lines = null;
  while (titlePt >= minPt) {
    lines = splitByWidth(titlePt);
    if (lines.length <= 3) break;
    titlePt -= 2;
  }
  if (!lines || lines.length > 3) { titlePt = minPt; lines = splitByWidth(minPt); }
  return { titlePt, titleLines: lines };
}

// ---------- R5 meta table (design-system.md, ASCII colon for English) ----------
function calcR5MetaLayout(metaEntries, fontPt = 12) {
  const maxLabelLen = Math.max(...metaEntries.map(e => [...e.label].length));
  const labelNeedTw = (maxLabelLen + 2) * fontPt * 11; // Latin labels
  const valueNeedTw = 5000;
  const totalNeedTw = labelNeedTw + valueNeedTw;
  const tablePct = Math.min(75, Math.max(55, Math.ceil(totalNeedTw / 11906 * 100)));
  const rawLabelPct = Math.ceil(labelNeedTw / (tablePct / 100 * 11906) * 100);
  return { tablePct, labelPct: Math.max(25, Math.min(45, rawLabelPct)) };
}

function buildR5MetaTable(metaEntries) {
  const { tablePct, labelPct } = calcR5MetaLayout(metaEntries);
  const valuePct = 100 - labelPct;
  const bottomBorder = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
  const rows = metaEntries.map(entry => new TableRow({
    cantSplit: true,
    children: [
      new TableCell({
        width: { size: labelPct, type: WidthType.PERCENTAGE },
        borders: noBorders,
        margins: { top: 60, bottom: 60, left: 0, right: 0 },
        children: [new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 60, after: 60, line: 400 },
          children: [new TextRun({ text: entry.label + ":", size: 24, color: "000000", font: FONT })],
        })],
      }),
      new TableCell({
        width: { size: valuePct, type: WidthType.PERCENTAGE },
        borders: { top: NB, left: NB, right: NB, bottom: bottomBorder },
        margins: { top: 60, bottom: 60, left: 80, right: 0 },
        children: [new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 60, after: 60, line: 400 },
          children: [new TextRun({ text: entry.value, size: 24, color: "000000", font: FONT })],
        })],
      }),
    ],
  }));
  return new Table({
    width: { size: tablePct, type: WidthType.PERCENTAGE },
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows,
  });
}

// ---------- R5 Clean White cover (design-system.md) ----------
function buildCoverR5(config) {
  const PAGE_H = 16838, SAFETY = 1200;
  const safeH = PAGE_H - SAFETY;
  const simMarginLR = 1701, simMarginT = 1200;
  const contentW = 11906 - simMarginLR * 2;

  const { titlePt, titleLines } = calcTitleLayoutMixed(config.title, contentW, 36, 24);
  const titleSize = titlePt * 2;

  const metaEntries = (config.metaLines || []).map(line => {
    const idx = line.indexOf(":");
    if (idx === -1) return { label: line, value: "" };
    return { label: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
  });

  const schoolNameH = config.schoolName ? (22 * 23 + 400) : 0;
  const titleTotalH = titleLines.length * (titlePt * 23 + 200);
  const subtitleH = config.subtitle ? (15 * 23 + 600) : 0;
  const metaTableH = metaEntries.length * 520;
  const footerH = config.footerRight ? (12 * 23 + 200) : 0;
  const spacerParas = 3 * 350;
  const fixedH = schoolNameH + titleTotalH + subtitleH + metaTableH + footerH + spacerParas;
  const remaining = Math.max(safeH - fixedH, 600);
  const topSpacing = Math.min(Math.floor(remaining * 0.28) + simMarginT, 4200);
  const midSpacing = Math.min(Math.floor((remaining - simMarginT) * 0.18), 2000);
  const bottomSpacing = Math.min(remaining - topSpacing + simMarginT - midSpacing, 2800);

  const children = [];
  children.push(new Paragraph({ spacing: { before: topSpacing } }));

  if (config.schoolName) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 400, line: Math.ceil(22 * 23), lineRule: "atLeast" }, // Rule 8
      children: [new TextRun({ text: config.schoolName, size: 44, bold: true, characterSpacing: 40, color: "000000", font: FONT })],
    }));
  }

  for (let i = 0; i < titleLines.length; i++) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: i < titleLines.length - 1 ? 120 : 300, line: Math.ceil(titlePt * 23), lineRule: "atLeast" }, // Rule 8
      children: [new TextRun({ text: titleLines[i], size: titleSize, bold: true, color: "000000", font: FONT })],
    }));
  }

  if (config.subtitle) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200, line: Math.ceil(15 * 23), lineRule: "atLeast" }, // Rule 8
      children: [new TextRun({ text: config.subtitle, size: 30, color: "404040", font: FONT })],
    }));
  }

  children.push(new Paragraph({ spacing: { before: midSpacing } }));
  if (metaEntries.length > 0) children.push(buildR5MetaTable(metaEntries));
  children.push(new Paragraph({ spacing: { before: bottomSpacing } }));

  if (config.footerRight) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: config.footerRight, size: 24, color: "404040", font: FONT })],
    }));
  }

  return [new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows: [new TableRow({
      height: { value: PAGE_H, rule: "exact" },
      children: [new TableCell({
        shading: { type: ShadingType.CLEAR, fill: "FFFFFF" },
        borders: noBorders,
        verticalAlign: "top",
        margins: { left: simMarginLR, right: simMarginLR },
        children,
      })],
    })],
  })];
}

// ---------- body helpers ----------
const t = (text, opts = {}) => new TextRun({ text, size: 24, color: "000000", font: FONT, ...opts });
const it = (text) => t(text, { italics: true });
const itt = (text) => t(text, { italics: true, font: MONO });
const sub = (text) => t(text, { italics: true, subScript: true });
// Inline math pair: italic base + subscript (returns array; callers are flattened)
const msubRun = (base, s) => [it(base), sub(s)];

function bp(children, opts = {}) { // body paragraph, justified, 1.5x (academic scene)
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    indent: { firstLine: 480 },
    spacing: { line: 360 },
    children: (Array.isArray(children) ? children : [children]).flat(4),
    ...opts,
  });
}

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 480, after: 240, line: 360 },
    children: [new TextRun({ text, bold: true, size: 32, color: "000000", font: FONT })],
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 360, after: 180, line: 360 },
    children: [new TextRun({ text, bold: true, size: 30, color: "000000", font: FONT })],
  });
}

function caption(text) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    keepNext: true,
    spacing: { before: 240, after: 120, line: 360 },
    children: [new TextRun({ text, size: 21, color: "000000", font: FONT })],
  });
}

// Equation paragraph: centered math + right-aligned number (academic scene pattern)
function eqPara(mathChildren, number) {
  const children = [
    new TextRun({ text: "\t", size: 24 }),
    new OoxmlMath({ children: mathChildren }),
  ];
  if (number) children.push(new TextRun({ text: "\t(" + number + ")", size: 24, color: "000000", font: FONT }));
  return new Paragraph({
    spacing: { before: 120, after: 120, line: 360 },
    tabStops: [
      { type: TabStopType.CENTER, position: Math.round(CONTENT_W / 2) },
      { type: TabStopType.RIGHT, position: CONTENT_W },
    ],
    children,
  });
}

// Multi-line equation paragraph (prebuilt items: OoxmlMath | TextRun)
function eqMultiPara(items, number) {
  const children = [new TextRun({ text: "\t", size: 24 }), ...items];
  if (number) children.push(new TextRun({ text: "\t(" + number + ")", size: 24, color: "000000", font: FONT }));
  return new Paragraph({
    spacing: { before: 40, after: 40, line: 360 },
    tabStops: [
      { type: TabStopType.CENTER, position: Math.round(CONTENT_W / 2) },
      { type: TabStopType.RIGHT, position: CONTENT_W },
    ],
    children,
  });
}

// Three-line table (academic mandatory)
function threeLineTable(headers, rows, widths) {
  const mkCell = (content, opts) => new TableCell({
    width: { size: opts.pct, type: WidthType.PERCENTAGE },
    borders: opts.header
      ? { bottom: { style: BorderStyle.SINGLE, size: 2, color: "000000" }, top: NB, left: NB, right: NB }
      : noBorders,
    margins: { top: 60, bottom: 60, left: 120, right: 120 },
    children: [new Paragraph({
      alignment: opts.center ? AlignmentType.CENTER : AlignmentType.LEFT,
      spacing: { line: 312 },
      children: (Array.isArray(content) ? content : [content]).flat(4),
    })],
  });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: "000000" },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: "000000" },
      left: NB, right: NB, insideHorizontal: NB, insideVertical: NB,
    },
    rows: [
      new TableRow({
        tableHeader: true, cantSplit: true,
        children: headers.map((h, i) => mkCell([t(h, { bold: true, size: 21 })], { pct: widths[i], header: true, center: true })),
      }),
      ...rows.map(r => new TableRow({
        cantSplit: true,
        children: r.map((cell, i) => mkCell(cell, { pct: widths[i], header: false, center: false })),
      })),
    ],
  });
}

function refEntry(children) {
  return new Paragraph({
    indent: { left: 420, hanging: 420 },
    spacing: { line: 360 },
    alignment: AlignmentType.JUSTIFIED,
    children: (Array.isArray(children) ? children : [children]).flat(4),
  });
}
const R = (text, opts = {}) => new TextRun({ text, size: 21, color: "000000", font: FONT, ...opts });
const RI = (text) => R(text, { italics: true });

// ---------- OMML equation builders ----------
const mr = (s) => new MathRun(s);
const msub = (base, s) => new MathSubScript({ children: [mr(base)], subScript: [mr(s)] });
const msup = (base, s) => new MathSuperScript({ children: [mr(base)], superScript: [mr(s)] });
const msubsup = (base, sb, sp) => new MathSubSuperScript({ children: [mr(base)], subScript: [mr(sb)], superScript: [mr(sp)] });

// Eq (1): s_p = w_r r_p + w_v ṽ_p + w_e ẽ_p,  (w_r, w_v, w_e) = (0.3, 0.5, 0.2)
const eq1 = [
  msub("s", "p"), mr(" = "),
  msub("w", "r"), msub("r", "p"), mr(" + "),
  msub("w", "v"), msub("ṽ", "p"), mr(" + "),
  msub("w", "e"), msub("ẽ", "p"), mr(",    "),
  mr("("), msub("w", "r"), mr(", "), msub("w", "v"), mr(", "), msub("w", "e"), mr(") = (0.3, 0.5, 0.2)"),
];

// Eq (2): ṽ_p = n_p/(n_p+κ) v̂_p + κ/(n_p+κ) μ_pos,  κ = 30
const eq2 = [
  msub("ṽ", "p"), mr(" = "),
  new MathFraction({ numerator: [msub("n", "p")], denominator: [msub("n", "p"), mr(" + κ")] }),
  mr(" "), msub("v̂", "p"), mr(" + "),
  new MathFraction({ numerator: [mr("κ")], denominator: [msub("n", "p"), mr(" + κ")] }),
  mr(" "), msub("μ", "pos"), mr(",    κ = 30"),
];

// Eq (3): Wilson lower bound
const eq3 = [
  msub("q", "p"), mr(" = "),
  new MathFraction({
    numerator: [
      msub("p̂", "p"), mr(" + "),
      new MathFraction({ numerator: [msup("z", "2")], denominator: [mr("2"), msub("n", "p")] }),
      mr(" − z"),
      new MathRadical({
        children: [
          msub("p̂", "p"), mr("(1 − "), msub("p̂", "p"), mr(")/"), msub("n", "p"),
          mr(" + "), msup("z", "2"), mr("/(4"), msubsup("n", "p", "2"), mr(")"),
        ],
      }),
    ],
    denominator: [mr("1 + "), msup("z", "2"), mr("/"), msub("n", "p")],
  }),
  mr(",    z = 1.96"),
];

// Eq (4): ILP model, five lines
const sumP = () => msub("∑", "p");
const eq4line1 = [ msub("max", "x"), mr(" "), sumP(), mr(" "), msub("s", "p"), msub("x", "p") ];
const eq4line2 = [ mr("s.t.   "), sumP(), mr(" "), msub("x", "p"), mr(" = 11,    "), msub("∑", "p∈GK"), mr(" "), msub("x", "p"), mr(" = 1") ];
const eq4line3 = [
  mr("3 ≤ "), msub("∑", "p∈DEF"), mr(" "), msub("x", "p"), mr(" ≤ 5,    2 ≤ "),
  msub("∑", "p∈MID"), mr(" "), msub("x", "p"), mr(" ≤ 5,    1 ≤ "),
  msub("∑", "p∈FWD"), mr(" "), msub("x", "p"), mr(" ≤ 3"),
];
const eq4line4 = [ sumP(), mr(" "), msub("x", "p"), mr(" ≤ 2   for every club C") ];
const eq4line5a = [ msub("x", "p"), mr(" = 0") ];
const eq4line5b = [ mr("("), msub("m", "p"), mr(" ≥ 60) ∨ ("), msub("m", "p"), mr(" ≥ 30 ∧ "), msub("q", "p"), mr(" ≥ τ)") ];
const eq4line5c = [ msub("x", "p"), mr(" ∈ {0, 1}") ];

// ---------- content ----------
const TITLE = "Decision Science for Fan-Powered Football Awards: Integer Programming Team-of-the-Week Selection and Empirical-Bayes Ranking Boards in FanPulse";

const abstractChildren = [
  t("FanPulse is a community platform in which football supporters vote on player performance after every matchday, producing weekly awards that must be trustworthy, reproducible, and resistant to small-sample distortion. This white paper documents the decision-science layer that converts fan evidence into two families of published outputs. Weekly "),
  it("Top-5 ranking boards"),
  t(" are computed with a frozen, transparently published composite score whose sentiment and evidence components are stabilized by empirical-Bayes shrinkage and ordered by Wilson lower bounds, so that low-evidence players cannot outrank well-evidenced ones by noise alone. The "),
  it("Team of the Week"),
  t(" (TOTW) selection is cast as a binary integer linear program with formation, positional, club-diversity, and eligibility constraints, solved in milliseconds inside the web runtime, and accompanied by an explainability layer (leave-one-out re-solves, binding-constraint reports, published weight panels); the "),
  it("Flop of the Week"),
  t(" (FOTW) is its single-player mirror, selected under the same evidence gate. We further document the engineering process itself: the methodology, codebase plan, and governance model were produced by an agentic large language model (GLM-5.3-Flash, Z.ai) operating in an acting-CTO role under human executive oversight, with an integrity policy that forbids fabricated evidence and fabricated citations. We report observed strengths and limitations of this agentic workflow, including a blocked workstream that the system escalated rather than improvised."),
];

const sec1p1 = [
  t("Weekly community awards are among the strongest drivers of engagement on FanPulse, a platform where supporters of English Premier League clubs vote on player performance after each matchday. Every gameweek, the platform must answer two deceptively simple questions from the same pool of fan evidence: which five players top the weekly boards, and which eleven players form a statistically defensible Team of the Week. Treating both as naive sortings of one popularity score fails for three reasons. Fan evidence per player is small-sample and unevenly distributed, so three passionate mentions do not outweigh forty measured ones. The two problems are structurally different: boards are an "),
  it("ordering"), t(" problem, while TOTW is a "), it("constrained selection"),
  t(" problem with positional and club-level feasibility. And the platform runs in a browser runtime, so any solution must be fast, pure-JavaScript, and deterministic."),
];
const sec1p2 = [
  t("This paper contributes four things. First, it maps the two product problems to distinct appropriate methodologies rather than forcing one tool onto both: boards use small-sample statistics (empirical-Bayes shrinkage and Wilson lower bounds), TOTW uses binary integer linear programming (ILP), and FOTW — the Flop of the Week — is the single-player mirror case selected under the same evidence gate. Second, it specifies a composite score whose weights are frozen per gameweek and published in the interface, converting scoring philosophy into auditable policy. Third, it defines an explainability layer — leave-one-out re-solves, binding constraint reports, and weight panels — that makes every selection reconstructible by a non-technical fan. Fourth, it documents an end-to-end agentic engineering workflow in which GLM-5.3-Flash acted as engineering lead under human executive oversight, with governance controls that kept production safe and an integrity policy that refused fabricated evidence and citations."),
];
const sec2p1 = [
  t("Five non-negotiable requirements were agreed with the platform's executive before implementation. "),
  it("Determinism"), t(": identical inputs must produce byte-identical outputs, which rules out stochastic sampling and iteration-order tie-breaking. "),
  it("Statistical honesty"), t(": noisy small-sample signals must not be presented as confident rankings, motivating classical small-sample tools from the sabermetrics tradition [4, 5, 6]. "),
  it("Explainability"), t(": every board and selection must be reconstructible from visible inputs and visible weights. "),
  it("Community primacy"), t(": the Tier-1 artifact is the community-voted Fan XI; the decision-science layer supplements it and never overwrites it. "),
  it("Runtime feasibility"), t(": solving must complete inside the existing JavaScript application with no external solver service."),
];
const sec2p2 = [
  t("Two integrity constraints bind the whole design. Evidence may come only from an explicit allowlist of sources, and no evidence or citation may ever be fabricated — by the system or by the AI agent operating it. Where tooling is missing, as in the currently blocked population of social-media evidence, the correct behavior is to report a blocked workstream rather than improvise substitutes. The same allowlisted social-media posts (X and Reddit) are the intended input for the sentiment component of Section 3.2, alongside on-platform votes; until the ingestion workstream unblocks, the platform runs on on-platform votes and match ratings only, and discloses that state."),
];
const sec31p1 = [
  t("Each candidate player "), it("p"), t(" receives a composite score"),
];
const sec31p2 = [
  t("where "), msubRun("r", "p"), t(" is the normalized objective performance component, "),
  msubRun("ṽ", "p"), t(" the shrunk fan-sentiment component, and "),
  msubRun("ẽ", "p"), t(" the evidence component. Fan sentiment carries the largest weight by executive policy: FanPulse is a community platform, the community voice is its primary signal, and the objective components serve as stabilizers on that voice rather than the other way round. The weights are frozen before any gameweek is computed and displayed in a published weights panel; they are never tuned after results are known (Table 1)."),
];
const sec32p1 = [
  t("Raw sentiment "), msubRun("v̂", "p"),
  t(" is measured over "), msubRun("n", "p"),
  t(" fan evidence items — allowlisted social-media posts (X and Reddit) and on-platform votes — on a [0, 1] scale. Because low-"),
  it("n"), t(" players produce extreme but uninformative sentiment, we shrink toward a position-level prior mean "),
  msubRun("μ", "pos"),
  t(" in the spirit of classical empirical-Bayes estimation [2]:"),
];
const sec32p2 = [
  t("With κ = 30, a player supported by three evidence items is pulled strongly toward the position mean, while one supported by ninety items is pulled only weakly; where no position prior is defined, sentiment is pulled toward the neutral value 0.5. This prevents a vocal micro-community from manufacturing a board-topping score from a handful of posts. The constant κ was fixed in advance as policy rather than fitted to any gameweek, preserving the determinism requirement of Section 2."),
];
const sec33p1 = [
  t("Evidence reliability is scored with the Wilson score interval lower bound [1]. For a player whose allowlisted evidence contains a proportion "),
  msubRun("p̂", "p"), t(" of supportive items out of "), msubRun("n", "p"), t(", the confidence score is"),
];
const sec33p2 = [
  t("which orders players by a conservative, near-worst-case view of their evidence: three supportive items out of three still yields a modest "),
  msubRun("q", "p"),
  t(", while the same proportion over fifty items yields a much larger one. The bound "),
  msubRun("q", "p"),
  t(" feeds the evidence component "), msubRun("ẽ", "p"),
  t(" and gates TOTW eligibility (Section 4). Boards then order players by composite score with a fixed lexicographic tie-break — score descending, minutes played descending, alphabetical by name — which is total, independent of input enumeration order, and therefore byte-identical across runs and machines."),
];
const sec41p1 = [
  t("TOTW selection is the constrained-optimization heart of the system [3]. For each eligible player let "),
  msubRun("x", "p"), t(" ∈ {0,1} indicate selection; the model is"),
];
const sec41p2 = [
  t("where "), msubRun("m", "p"),
  t(" is minutes played in the gameweek and τ a fixed evidence-confidence floor for the partial-minute case. The eligibility gate encodes a product judgment: a player must either play a substantial match (60 minutes) or play at least half an hour while carrying sufficiently reliable allowlisted evidence. The per-club cap prevents one club from dominating the XI."),
];
const sec41p3 = [
  t("Flop of the Week (FOTW) is deliberately simpler — the unconstrained argmin of "),
  msubRun("s", "p"),
  t(" over eligible players, naming the week's worst-supported individual performance rather than a lineup. The identical eligibility gate applies, and the same deterministic tie-break discipline is used: an anti-award demands the same substantial minutes and reliable evidence as a Team selection, so the label cannot land on a fringe player on the strength of a handful of low-quality posts. The same small-sample discipline that prevents manufactured hype also prevents manufactured scapegoats."),
];
const sec42p1 = [
  t("The model is solved with "), itt("javascript-lp-solver"),
  t(", a pure-JavaScript branch-and-bound implementation, over a candidate pool of a few hundred binaries; in development the solve completes in milliseconds, entirely client-side. Because the linear relaxation is solved at every branch, the system obtains an LP lower bound alongside the integer solution, functioning as a free optimality certificate for the published XI, and the same lexicographic tie-break as Section 3 keeps co-optimal solutions deterministic. Three mechanisms make the result transparent: "),
  it("leave-one-out re-solves"), t(" quantify each selected player's marginal contribution to the objective; "),
  it("binding-constraint reports"), t(" reveal which constraints were tight — the forwards cap, say, or a club's two-player limit — and hence why a highly scored player was left out; and the "),
  it("published weights panel"), t(" makes scoring philosophy visible rather than implied, converting fan disagreement from argument into diagnosis."),
];
const sec5p1 = [
  t("The decision-science XI ships as a separately labeled board and is never written into the community's Tier-1 Fan XI. Four source files that own voting state and week locking — the vote store, the day-one logic, the week lock, and the player ballot — are designated red-line files that the AI engineering agent may not modify. A defect in the optimization layer therefore cannot corrupt the community artifact, and rolling the optimization layer back cannot disturb voting history. Evidence governance mirrors statistical governance: only allowlisted sources feed the evidence component, ingested content is sanitized before scoring, and the population of the evidence base from external posts is currently blocked pending web tooling. A missing data pipeline must surface as a visible blocked workstream, never as silently invented data."),
];
const sec61p1 = [
  t("The engineering process was itself an experiment in agentic software delivery. GLM-5.3-Flash, a large language model by Z.ai, held a standing "),
  it("acting-CTO"),
  t(" role with three properties. It owned the methodology: tasked with selecting the operations-research techniques, it independently mapped boards to shrinkage plus Wilson ordering and TOTW to integer programming, correctly recognizing that one unified technique would be methodologically wrong. It owned repository governance: dedicated feature branches, separate audit-fix commits, a suspended in-progress branch when priorities changed, and red-line files treated as untouchable. And it operated under human oversight: the CEO approved the research synthesis and the integration plan before any implementation began. Work was decomposed into explicitly numbered tasks in strict sequence, with parallelizable items delegated to subagents carrying their task identifiers so parallel outputs could be merged deterministically (Table 2)."),
];
const sec62p1 = [
  t("Assessed qualitatively against Section 2, the workflow performed strongly on methodology selection, constraint modeling, and communication discipline. It produced a complete, citation-grounded methodology in a single pass; identified the category error of treating a small-sample ranking problem as an optimization problem (and vice versa); and chose a solver matching the deployment runtime rather than a theoretically superior tool the platform cannot run. Across the engagement no production code was touched ahead of the approved sequence, red-line files were never modified, and source-handle validation for the evidence allowlist passed with all ten handles verified."),
];
const sec62p2 = [
  t("Two behaviors run against common autonomous-agent failure modes. The model declined to populate the blocked evidence workstream with plausible-looking but fabricated posts, and declined to invent citations during research; both refusals were explicit. It also surfaced the missing web-tooling dependency as a formal blocker with a stated integrity policy instead of improvising a workaround that would have looked productive."),
];
const sec62p3 = [
  t("The limits are equally clear. The agent has no independent ground truth, so its self-assessments are only as good as the verification loops built around them — executive approval gates and golden-XI regression fixtures are therefore mandatory, not optional. It cannot replace missing infrastructure: the blocked workstream waits on tooling, not on model capability. And its performance here was evaluated on methodology and governance rather than shipped implementation, so we treat this as a successful "),
  it("process"),
  t(" demonstration and defer product-level claims until the feature is measured in production."),
];
const sec7p1 = [
  t("The FanPulse decision layer illustrates a broader pattern for community platforms: popularity surfaces and optimization surfaces are different products and should be engineered with different mathematics, unified by a transparent frozen scoring policy. Known limitations define the roadmap. The shrinkage constant and composite weights are policy choices that should be validated by tracking how boards would differ under alternative parameters. Solver performance should be benchmarked against a commercial-grade solver as the candidate pool grows, though current millisecond behavior and the relaxation certificate make this non-urgent. The evidence pipeline connects once web tooling is available, with the blocked status published rather than hidden until then. Finally, the agentic workflow will be re-evaluated on the implementation tasks with browser-verified end-to-end testing as the completion criterion, so the platform accumulates not just a feature but a measured case study in AI-assisted delivery under human oversight."),
];
const ackp1 = [
  t("The methodology, architecture plan, and governance model documented here were produced by GLM-5.3-Flash (Z.ai) operating in an agentic engineering role; the author directed the process, approved all decisions, and reviewed all content."),
];

// ---------- tables ----------
const table1 = threeLineTable(
  ["Component", "Symbol", "Weight", "Role"],
  [
    [[t("Match rating", { size: 21 })], [it("r"), sub("p")], [t("0.30", { size: 21 })], [t("objective on-pitch performance", { size: 21 })]],
    [[t("Fan sentiment (shrunk)", { size: 21 })], [it("ṽ"), sub("p")], [t("0.50", { size: 21 })], [t("community voice, stabilized — the primary signal", { size: 21 })]],
    [[t("Evidence", { size: 21 })], [it("ẽ"), sub("p")], [t("0.20", { size: 21 })], [t("verifiable support, confidence-weighted", { size: 21 })]],
  ],
  [24, 10, 12, 54],
);

const table2 = threeLineTable(
  ["Task", "Phase", "Output", "Status"],
  [
    [[t("1", { size: 21 })], [t("OR research synthesis", { size: 21 })], [t("ILP + shrinkage methodology", { size: 21 })], [t("approved", { size: 21 })]],
    [[t("2", { size: 21 })], [t("Integration plan", { size: 21 })], [t("three-layer architecture", { size: 21 })], [t("approved", { size: 21 })]],
    [[t("3-a", { size: 21 })], [t("Ranking boards", { size: 21 })], [t("dual Top-5 implementation", { size: 21 })], [t("in progress", { size: 21 })]],
    [[t("3-b", { size: 21 })], [t("ILP selector", { size: 21 })], [t("solver + explainability", { size: 21 })], [t("scheduled", { size: 21 })]],
    [[t("A", { size: 21 })], [t("External evidence", { size: 21 })], [t("allowlisted post ingestion", { size: 21 })], [t("blocked (tooling)", { size: 21 })]],
  ],
  [10, 26, 40, 24],
);

// ---------- references ----------
const refs = [
  [R("[1] E. B. Wilson. Probable inference, the law of succession, and statistical inference. "), RI("Journal of the American Statistical Association"), R(", 22(158):209–212, 1927.")],
  [R("[2] B. Efron and C. Morris. Data analysis using Stein's estimator and its generalizations. "), RI("Journal of the American Statistical Association"), R(", 70(350):311–319, 1975.")],
  [R("[3] L. A. Wolsey. "), RI("Integer Programming"), R(". Wiley, 2nd edition, 2020.")],
  [R("[4] J. Albert and J. Bennett. "), RI("Curve Ball: Baseball, Statistics, and the Role of Chance in the Game"), R(". Copernicus (Springer), New York, 2001.")],
  [R("[5] M. Lewis. "), RI("Moneyball: The Art of Winning an Unfair Game"), R(". W. W. Norton, New York, 2003.")],
  [R("[6] N. Silver. "), RI("The Signal and the Noise: Why So Many Predictions Fail — But Some Don't"), R(". Penguin Press, New York, 2012.")],
];

// ---------- document ----------
const doc = new Document({
  creator: "FanPulse",
  title: TITLE + " (Rev 2)",
  subject: "FanPulse decision-science layer: dual Top-5 boards (EB shrinkage + Wilson LB) and TOTW/FOTW via integer programming",
  styles: {
    default: {
      document: {
        run: { font: FONT, size: 24, color: "000000" },
        paragraph: { spacing: { line: 360 } },
      },
      heading1: {
        run: { font: FONT, size: 32, bold: true, color: "000000" },
        paragraph: { spacing: { before: 480, after: 240, line: 360 } },
      },
      heading2: {
        run: { font: FONT, size: 30, bold: true, color: "000000" },
        paragraph: { spacing: { before: 360, after: 180, line: 360 } },
      },
    },
  },
  sections: [
    // Section 1: cover — margin 0, no header/footer (non-negotiables)
    {
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 0, bottom: 0, left: 0, right: 0 } } },
      children: buildCoverR5({
        schoolName: "FanPulse",
        title: TITLE,
        subtitle: "White Paper — Revision 2",
        metaLines: [
          "Author: Ayad Mutafi",
          "Corresponding author: Ayad Mutafi",
          "Repository: github.com/AyadMutafi/Fan-Pulse-Ready-to-ship",
          "Date: December 25, 2026",
        ],
        footerRight: "FanPulse — Community Football Analytics",
      }),
    },
    // Section 2: body — academic margins, Arabic page numbers from 1
    {
      properties: {
        type: SectionType.NEXT_PAGE,
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 1440, bottom: 1440, left: 1701, right: 1417, header: 850, footer: 992 },
          pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL },
        },
      },
      headers: {
        default: new Header({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            border: { bottom: { style: BorderStyle.SINGLE, size: 1, color: "000000" } },
            children: [new TextRun({ text: "Decision Science for Fan-Powered Football Awards — FanPulse White Paper (Rev 2)", size: 18, color: "333333", font: FONT })],
          })],
        }),
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ children: [PageNumber.CURRENT], size: 21, color: "000000", font: FONT })],
          })],
        }),
      },
      children: [
        // Abstract
        h1("Abstract"),
        bp(abstractChildren, { indent: { firstLine: 0 } }),
        new Paragraph({
          spacing: { before: 120, after: 240, line: 360 },
          children: [
            t("Keywords: ", { bold: true }),
            t("football analytics; integer programming; empirical Bayes; Wilson score interval; explainability; agentic AI. "),
            t("arXiv: ", { bold: true }),
            t("math.OC (primary); cs.AI; cs.MA."),
          ],
        }),
        // 1 Introduction
        h1("1  Introduction"),
        bp(sec1p1),
        bp(sec1p2),
        // 2 Product requirements
        h1("2  Product Requirements and Design Constraints"),
        bp(sec2p1),
        bp(sec2p2),
        // 3 Dual Top-5 boards
        h1("3  Dual Top-5 Ranking Boards"),
        h2("3.1  Composite performance score"),
        bp(sec31p1),
        eqPara(eq1, "1"),
        bp(sec31p2),
        caption("Table 1: Composite score components and frozen weights (Equation 1)."),
        table1,
        h2("3.2  Empirical-Bayes shrinkage"),
        bp(sec32p1),
        eqPara(eq2, "2"),
        bp(sec32p2),
        h2("3.3  Wilson lower bound for evidence confidence"),
        bp(sec33p1),
        eqPara(eq3, "3"),
        bp(sec33p2),
        // 4 TOTW + FOTW via ILP
        h1("4  Team of the Week and Flop of the Week via Integer Programming"),
        h2("4.1  Model"),
        bp(sec41p1),
        eqMultiPara([new OoxmlMath({ children: eq4line1 })], null),
        eqMultiPara([new OoxmlMath({ children: eq4line2 })], null),
        eqMultiPara([new OoxmlMath({ children: eq4line3 })], null),
        eqMultiPara([new OoxmlMath({ children: eq4line4 })], null),
        eqMultiPara([
          new OoxmlMath({ children: eq4line5a }),
          new TextRun({ text: " unless ", size: 24, color: "000000", font: FONT }),
          new OoxmlMath({ children: eq4line5b }),
          new OoxmlMath({ children: [mr(",    ")] }),
          new OoxmlMath({ children: eq4line5c }),
        ], "4"),
        bp(sec41p2),
        bp(sec41p3),
        h2("4.2  Solving and explainability"),
        bp(sec42p1),
        // 5 Integrity governance
        h1("5  Integrity Governance and System Integration"),
        bp(sec5p1),
        // 6 Agentic engineering
        h1("6  Agentic Engineering with GLM-5.3-Flash"),
        h2("6.1  Operating model"),
        bp(sec61p1),
        caption("Table 2: Agentic workflow: tasks, outputs, and observed status."),
        table2,
        h2("6.2  Observed performance and limitations"),
        bp(sec62p1),
        bp(sec62p2),
        bp(sec62p3),
        // 7 Discussion
        h1("7  Discussion and Future Work"),
        bp(sec7p1),
        // Acknowledgments
        h1("Acknowledgments"),
        bp(ackp1),
        // References
        h1("References"),
        ...refs.map(refEntry),
      ],
    },
  ],
});

Packer.toBuffer(doc).then(buf => {
  fs.writeFileSync(__dirname + "/../../download/fanpulse-whitepaper-rev2.docx", buf);
  console.log("WROTE fanpulse-whitepaper-rev2.docx (" + buf.length + " bytes)");
});
