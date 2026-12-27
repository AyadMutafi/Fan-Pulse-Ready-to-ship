"""Offline research only. Page-disjoint fits, independent automated review."""
import hashlib
import json
import math
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

LANGS = 'ar ca en es fr it pt ro'.split()
POLAR = ('positive', 'negative')
REVIEW = 'review'


def load(path):
    return json.loads(Path(path).read_text())


def checked(rows, n):
    expected = {h: (p['lang'], label, p['url'])
                for p in load(f'tests/fixtures/football-{n}.json')
                for _, h, label in p['items']}
    if len(rows) != n or len(expected) != n:
        raise ValueError('incomplete corpus')
    result = []
    for lang, h, label, text in rows:
        if h not in expected or expected[h][:2] != (lang, label) or not text:
            raise ValueError('unknown, repeated or relabelled example')
        result.append((lang, h, label, text, expected.pop(h)[2]))
    return sorted(result)


def fingerprint(text):
    return re.sub(r'[^\w]+', '', unicodedata.normalize('NFKC', text).casefold())


def accepted(reference, reviewer):
    return reference in POLAR and reference == reviewer


def features(row, signals):
    lang, h, _, text, _ = row
    info = signals[h]
    # Signed evidence is shared across languages. Word features are language-local.
    polarity = info['scores']['positive'] - info['scores']['negative']
    x = {'margin': polarity, 'lex': {'positive': 1, 'negative': -1}.get(info['lex'], 0)}
    for token in re.findall(r'\w{3,}', text.casefold()):
        x[lang + '/' + token] = 1
    return x


def fit(rows, decisions, signals, blocked):
    excluded = {r[4] for r in blocked}
    texts = {fingerprint(r[3]) for r in blocked}
    sample = [(features(r, signals), int(r[2] == 'positive')) for r in rows
              if r[4] not in excluded and fingerprint(r[3]) not in texts
              and accepted(r[2], decisions[r[1]])]
    counts = Counter(y for _, y in sample)
    if len(counts) < 2:
        raise ValueError('both polarities required')
    # Class-balanced L2 logistic regression, no language intercept or club priors.
    weights = defaultdict(float)
    for _ in range(80):
        gradient = Counter()
        for x, y in sample:
            residual = (prob(weights, x) - y) / (2 * counts[y])
            for key, value in x.items():
                gradient[key] += residual * value
        for key, value in gradient.items():
            weights[key] -= 0.6 * (value + 0.035 * weights[key])
    return dict(weights), len(sample)


def prob(weights, x):
    return 1 / (1 + math.exp(-sum(weights.get(k, 0) * v for k, v in x.items())))


def infer(row, signals, weights, cutoff=0.60):
    info = signals[row[1]]
    if re.search(r'[?¿؟]|https?:|/s\b|🙄|🤡', row[3], re.I):
        return REVIEW
    if info['base'] == 'mixed':
        return 'mixed'
    p = prob(weights, features(row, signals))
    label = 'positive' if p >= 0.5 else 'negative'
    if info['lex'] in POLAR:
        return label if label == info['lex'] and max(p, 1-p) >= 0.68 else REVIEW
    if info['base'] == label and max(p, 1-p) >= cutoff:
        return label
    return REVIEW


def metrics(rows, guesses):
    answered = sum(guesses[r[1]] != REVIEW for r in rows)
    correct = sum(guesses[r[1]] == r[2] for r in rows)
    clear = sum(r[2] != 'unclear' for r in rows)
    return dict(n=len(rows), clear=clear, answered=answered, correct=correct,
                precision=correct / answered if answered else None,
                recall=correct / clear if clear else None, coverage=answered / len(rows))


def evaluate(rows, signals, predictions):
    guesses = {'previous': {r[1]: signals[r[1]]['base'] for r in rows},
               'trained': predictions}
    return {l: {k: metrics([r for r in rows if l == 'all' or r[0] == l], g)
                for k, g in guesses.items()} for l in LANGS + ['all']}


def main(work, dest):
    rows = checked(load(work/'original'), 800)
    extra = checked(load(work/'holdout'), 48)
    decisions, signals = load(work/'decisions'), load(work/'signals')
    if set(decisions) != {r[1] for r in rows} or set(signals) != {r[1] for r in rows + extra}:
        raise ValueError('incomplete or contaminated review')
    if not set(decisions.values()) <= {*POLAR, REVIEW}:
        raise ValueError('invalid reviewer output')
    # Join review data to the immutable original manifest using the full body hash.
    audit = {}
    summary = {}
    for lang in LANGS:
        counts = Counter()
        for l, h, ref, _, _ in rows:
            if l != lang:
                continue
            d = decisions[h]
            status = ref if accepted(ref, d) else 'abstained' if d == REVIEW else 'disputed'
            counts[status] += 1
            audit[h] = [lang, d, status]
        summary[lang] = dict(counts)
    folds = defaultdict(list)
    for row in rows:
        folds[int(hashlib.sha256(row[4].encode()).hexdigest(), 16) % 5].append(row)
    predictions, strict = {}, {}
    for group in folds.values():
        model, _ = fit(rows, decisions, signals, group)
        strict.update({r[1]: infer(r, signals, model, 0.78) for r in group})
        predictions.update({r[1]: infer(r, signals, model) for r in group})
    model, size = fit(rows, decisions, signals, extra)
    test = {r[1]: infer(r, signals, model) for r in extra}
    strict_extra = {r[1]: infer(r, signals, model, 0.78) for r in extra}
    report = dict(initialCutoff078=dict(grouped=metrics(rows, strict), additional=metrics(extra, strict_extra)),
                  review=summary, grouped=evaluate(rows, signals, predictions),
                  additionalTrainingSize=size, additional=evaluate(extra, signals, test))
    dest.mkdir(parents=True, exist_ok=True)
    # Private outputs contain text or recoverable words. Never publish these.
    full_model, training_size = fit(rows, decisions, signals, [])
    report['trainingSize'] = training_size
    private = dest/'private'
    private.mkdir(mode=0o700, exist_ok=True)
    (private/'model.json').write_text(json.dumps(full_model))
    with (private/'training.jsonl').open('w') as training, (private/'blind.jsonl').open('w') as blind:
        for l, h, ref, text, url in rows:
            record = dict(lang=l, digest=h, text=text, url=url)
            blind.write(json.dumps(record, ensure_ascii=False)+'\n')
            if accepted(ref, decisions[h]):
                training.write(json.dumps(dict(record, label=ref), ensure_ascii=False)+'\n')
    (dest/'review.json').write_text('{\n'+',\n'.join(
        '  '+json.dumps(h)+': '+json.dumps(v) for h,v in sorted(audit.items()))+'\n}\n')
    (dest/'metrics.json').write_text(json.dumps(report, indent=2)+'\n')


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
