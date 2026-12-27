# Football training pilot after #62

Keep this candidate offline. Automated review found 144 matching polar labels among 800 public football discussion excerpts. No independent human annotation was available. These weak labels describe discussion sentiment, not verified EPL player opinions. No production votes, evidence, matchweek locks or ratings change.

## Dataset and label provenance

Join review.json by SHA-256 of the normalized full comment to tests/fixtures/football-800.json for its page URL, ordinal, language and original provisional AI label. Each value holds language, blind decision and disposition. The separate [BERT reviewer](https://huggingface.co/nlptown/bert-base-multilingual-uncased-sentiment) received only text and digest. Its review-domain training and uneven language support limit transfer. It was already used for agreement checks in #62. Its outputs are independent of the initial labels, but it is neither a native speaker nor a new gold standard.

Retain positive or negative when the provisional label matches the blind decision at 0.70 combined probability for four/five or one/two stars. Quarantine 169 disagreements including unclear or mixed references with polar predictions. Exclude 487 abstentions. Never count abstention as neutral. No mixed training labels. The prior mixed cue rule remains separate.

|Language|Positive|Negative|Total|
|---|---:|---:|---:|
|Arabic|25|3|28|
|Catalan|14|8|22|
|English|0|28|28|
|French|4|12|16|
|Italian|2|7|9|
|Portuguese|11|11|22|
|Romanian|4|5|9|
|Spanish|2|8|10|

## Results against provisional labels

Class-balanced logistic regression combines the frozen DistilBERT polarity margin, lexicon direction and language-specific words. Five folds are assigned by page URL hash. Each fit excludes test pages and normalized text duplicates. All predictions are assessed against original provisional labels, including unclear and disputed cases, never just the agreement subset. The 48 additional comments are excluded from training. Their separate evaluation also withholds their source pages, leaving 118 accepted training rows. Sites, authors and threads may still overlap.

|Set and method|Correct / answered|Precision|Coverage|Recall|
|---|---:|---:|---:|---:|
|800 prior|64/106|60.4%|13.25%|14.9%|
|800 trained|88/137|64.2%|17.13%|20.5%|
|48 prior|4/8|50.0%|16.67%|13.3%|
|48 trained|5/12|41.7%|25.00%|16.7%|

The initial 0.78 model-only cutoff gave 69/96 on the 800, sacrificing coverage. After seeing both results we reduced that cutoff to 0.60 when the prior contextual model agrees, keeping 0.68 for lexical predictions. Both sets are therefore exploratory. See metrics.json for the initial run, final scores and language breakdown. Precision declined on the 800 in Arabic, Spanish, Italian and Romanian. English has no accepted positive training examples. Before release, acquire a fresh match-separated set with two independent native speakers per language, resolve disagreements, and evaluate player targets separately.

## Reproduce locally

Use the dependency, model and page setup in [the previous report](../offline-sentiment.md). From the repo root with those cache paths run

```bash
bash scripts/football-ml/train.sh "$cache/pages" "$cache/model" "$cache/second" "$cache/output"
python3 tests/test_football_training.py
node --test tests/*.mjs
```

Only review.json and metrics.json are publishable outputs. Keep output/private outside Git. It contains training.jsonl, the fitted model with recoverable vocabulary, and blind.jsonl for independent annotation without prior decisions. Keep label files separate from reviewers. No paid API, external inference or model fine-tuning is required. Missing or changed comments stop the replay.
