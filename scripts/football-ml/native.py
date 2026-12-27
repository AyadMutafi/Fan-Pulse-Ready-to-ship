"""Generate private offline packets and reconcile independent human responses."""
import html
import json
import random
import re
import sys
from pathlib import Path
from train import LANGS, load

LABELS = ('positive','negative','mixed','unclear','exclude')


def packet(rows, lang):
    if lang not in LANGS:
        raise ValueError('unsupported language')
    subset = [(h,text) for l,h,text in rows if l==lang]
    if not subset or len(dict(subset)) != len(subset):
        raise ValueError('missing or duplicate rows')
    random.SystemRandom().shuffle(subset)
    options = ''.join(f'<option>{v}</option>' for v in LABELS)
    prompts = ''.join(f'<section><p dir="auto" lang="{lang}">{html.escape(t)}</p>'
                      f'<select required name="{h}" aria-label="Reaction {i}">'
                      f'<option value="">Choose…</option>{options}</select></section>'
                      for i,(h,t) in enumerate(subset,1))
    return Path(__file__).with_name('review.html').read_text().replace(
        'LANG_CODE',lang).replace('PROMPTS_HERE',prompts)


def reconcile(rows, roster, replies):
    if len(replies) not in (2,3):
        raise ValueError('need two reviewers and optionally one adjudicator')
    lang = replies[0]['lang']
    expected = {h for l,h,t in rows if l==lang}
    if lang not in LANGS or not expected:
        raise ValueError('unknown language')
    seen = set()
    ballots = []
    for reply in replies:
        code = reply['code']
        if not re.fullmatch('[a-zA-Z0-9_-]{4,40}',code) or code in seen:
            raise ValueError('invalid or repeat reviewer')
        if roster.get(code)!=lang or reply['lang']!=lang or reply['attested'] is not True:
            raise ValueError('unverified volunteer or wrong language')
        seen.add(code)
        votes = reply['votes']
        if set(votes)!=expected or not set(votes.values()) <= set(LABELS):
            raise ValueError('incomplete, foreign or invalid ballot')
        ballots.append(votes)
    a,b = ballots[:2]
    resolved, pending = {}, []
    for h in sorted(expected):
        if a[h]==b[h]:
            resolved[h]=a[h]
        elif len(ballots)==3 and ballots[2][h] in (a[h],b[h]):
            resolved[h]=ballots[2][h]
        else:
            pending.append(h)
    return dict(lang=lang,n=len(expected),pairAgreement=sum(a[h]==b[h] for h in expected)/len(expected),
                resolved=resolved,pending=pending)


if __name__=='__main__':
    rows = load(sys.argv[2])
    if sys.argv[1]=='pack':
        folder=Path(sys.argv[3])
        folder.mkdir(mode=0o700,parents=True,exist_ok=False)
        for lang in LANGS:
            for slot in 'ABC':
                (folder/f'{lang}-{slot}.html').write_text(packet(rows,lang))
    elif sys.argv[1]=='merge':
        print(json.dumps(reconcile(rows,load(sys.argv[3]),[load(x) for x in sys.argv[4:]]),indent=2))
    else:
        sys.exit('Expected pack or merge')
