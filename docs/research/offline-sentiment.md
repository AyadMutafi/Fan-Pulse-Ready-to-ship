# Offline multilingual football pilot

Decision for CTO review: keep in research. No scheduled inference, production votes, scores, evidence rules or storage changed.

## Replication

Run in Bash from the repository root using Node 24 and Python 3. Install in the isolated research directory. Model files stay outside Git. The first step requires public internet access for packages, pinned weights and public forums. No paid API keys. Follow each site's access rules. The collector stops a host on failure. A changed comment can prevent exact replay.

```bash
set -euo pipefail
cache=$(mktemp -d)
ml=scripts/football-ml
npm ci --prefix "$ml" --ignore-scripts --no-audit --no-fund
node "$ml/weights.mjs" "$cache/model"
node "$ml/weights.mjs" "$cache/second" second
node scripts/collect-football.mjs "$cache/pages" --discover
bash "$ml/replay.sh" "$cache/pages" "$cache/model" "$cache/second"
```

The final command runs offline. Remove the private cache after review. No author names, comment bodies, model binaries or raw predictions are required in Git. Replays verify full-body SHA-256 before scoring the first 100 Unicode characters. Both quantized ONNX models are revision and checksum pinned. Scores below are from running the individual pipeline stages locally.

- [DistilBERT student](https://huggingface.co/lxyuan/distilbert-base-multilingual-cased-sentiments-student) via [Xenova](https://huggingface.co/Xenova/distilbert-base-multilingual-cased-sentiments-student). Plain threshold 0.75 with 0.30 margin. Neutral goes to review. Football cues in eight languages can recover uncertain cases, opposite cues produce mixed, disagreement with a confident model or negated cues cause abstention. Questions and some sarcasm markers go to review. These heuristics cannot resolve general sarcasm or which player a comment targets.
- [Independent BERT comparator](https://huggingface.co/nlptown/bert-base-multilingual-uncased-sentiment) via [Xenova](https://huggingface.co/Xenova/bert-base-multilingual-uncased-sentiment). A separate process receives only digests and text. It predicts polarity when either 1–2 or 4–5 stars reach 0.70 combined probability. Star predictions are internal diagnostics only. Agreement excludes abstentions and is not accuracy. Neither model should be assumed equally capable in all languages.

## Evaluation

Same provisional labels and metrics as [the 800 pilot](football-800.md). The additional six excerpts per language were screened from previously unscored comment hashes after freezing the cues and labelled before running predictions on them. The same AI reviewer assigned provisional labels. They are comment-disjoint, with possible shared pages, authors, matches, code switching and selection bias. Neither sample has independent human adjudication. Some excerpts are fragmentary or off topic. Acquire blinded native-speaker labels on match-separated player mentions before deployment. Do not use this benchmark as match evidence.

In each column below the numerator counts correct predictions against provisional labels, except the final column which measures independent model agreement. Denominators count answered cases. Full confusion matrices and unrounded metrics are in [offline-results.json](offline-results.json).

### Original 800

|Language|Prior|Plain|Football|Agreement|
|---|---|---|---|---|
|fr|5/10|12/21|10/19|11/11|
|es|2/4|6/12|6/11|9/9|
|pt|14/14|6/10|8/12|8/10|
|en|12/12|6/10|6/10|7/9|
|ar|8/16|14/20|14/20|17/17|
|it|0/2|4/5|4/5|4/4|
|ca|10/14|12/23|11/21|11/11|
|ro|1/6|5/11|5/8|5/5|
|Total|52/78|65/112|64/106|72/76|

### Additional 48

|Language|Prior|Plain|Football|Agreement|
|---|---|---|---|---|
|fr|—|0/1|0/1|—|
|es|0/1|1/1|1/1|1/1|
|pt|1/2|—|—|—|
|en|1/2|1/1|1/1|1/1|
|ar|—|1/1|1/1|1/1|
|it|—|—|—|—|
|ca|1/2|0/3|1/4|2/2|
|ro|0/1|0/1|—|—|
|Total|3/8|3/8|4/8|5/5|

Coverage rose from 9.75% to 13.25% and recall from 12.1% to 14.9% on the 800. Precision fell from 66.7% to 60.4%. Football rules recovered two correct Portuguese calls but lost two French and one Catalan versus plain inference. On the additional 48, four correct calls out of eight are insufficient to justify rollout.
