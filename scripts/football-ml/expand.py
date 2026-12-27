"""Rehydrate the supplemental training set. All private outputs stay outside Git."""
import json
import runpy
import sys
from pathlib import Path
from train import accepted, checked, fingerprint, fit, load

manifest = Path('tests/fixtures/football-expansion.json')


def collect(cache):
    parser = runpy.run_path('scripts/fan-corpus.py')
    index = {p['url']: i for i, p in enumerate(load(cache/'sources.json'))}
    reserved = {h for n in (800,48) for p in load(f'tests/fixtures/football-{n}.json')
                for _, h, _ in p['items']}
    result = []
    for page in load(manifest):
        url, lang = page['url'], page['lang']
        html = (cache/f'{index[url]}.html').read_text()
        bodies = {parser['key'](t): t for t in parser['parse'](lang, html)}
        for _, h, y, decision in page['items']:
            if h in reserved or h not in bodies:
                raise ValueError('duplicate, missing or reserved comment')
            reserved.add(h)
            result.append((lang, h, y, bodies[h][:155], url, decision))
    return result


def prepare(cache, original, work):
    rows = checked(load(original), 800)
    audit = load('docs/research/training/review.json')
    prior = [r for r in rows if accepted(r[2], audit[r[1]][1])]
    extra = collect(cache)
    additions = [r[:5] for r in extra if accepted(r[2], r[5])]
    training = prior + additions
    seen = {fingerprint(r[3]) for r in rows}
    for r in extra:
        if fingerprint(r[3]) in seen:
            raise ValueError('duplicate normalized excerpt')
        seen.add(fingerprint(r[3]))
    work.mkdir(mode=0o700, parents=True, exist_ok=True)
    for name, data in [('training', training), ('inference', [[l,h,t] for l,h,_,t,_ in training]),
                       ('blind', [[l,h,t] for l,h,_,t,_,_ in extra]),
                       ('second', [[h,t] for _,h,_,t,_,_ in extra])]:
        (work/f'{name}.json').write_text(json.dumps(data, ensure_ascii=False))


def refit(work):
    rows = load(work/'training.json')
    audit = load('docs/research/training/review.json')
    decisions = {h: v[1] for h,v in audit.items()}
    decisions.update({h:d for p in load(manifest) for _,h,_,d in p['items']})
    model, n = fit(rows, decisions, load(work/'signals.json'), [])
    if n != len(rows):
        raise ValueError('unreviewed examples in training')
    (work/'model.json').write_text(json.dumps(model))
    print(f'Offline fit on {n} comments')


if __name__ == '__main__':
    if sys.argv[1] == 'prepare':
        prepare(*map(Path, sys.argv[2:]))
    elif sys.argv[1] == 'fit':
        refit(Path(sys.argv[2]))
    else:
        sys.exit('Expected prepare or fit')
