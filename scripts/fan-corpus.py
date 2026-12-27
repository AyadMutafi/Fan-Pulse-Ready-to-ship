"""Public forum adapters. Store only labels and content fingerprints in Git."""
import json,re,hashlib,sys
from pathlib import Path
from html.parser import HTMLParser

class Comments(HTMLParser):
    def __init__(self,lang):
        super().__init__()
        self.lang=lang
        self.posts=[]
        self.depth=self.quote=0
    def handle_starttag(self,t,a):
        d=dict(a)
        c=(d.get('class') or '').split()
        if self.depth:
            if t==self.tag:self.depth+=1
            if t=='blockquote':self.quote+=1
            if t in ('p','br','div','li'):self.parts.append(' ')
            return
        if {'ca':'comment-content' in c,'es':'messageText' in c,
            'en':'bbWrapper' in c,'ro':c==['content'],'ar':(d.get('id') or '').startswith('post_message_'),
            'fr':d.get('data-role')=='commentContent','it':d.get('data-role')=='commentContent',
            'pt':'post' in c and d.get('itemprop')=='text'}[self.lang]:
            self.depth=1
            self.tag=t
            self.quote=0
            self.parts=[]
    def handle_endtag(self,t):
        if self.depth:
            if t=='blockquote':self.quote=max(0,self.quote-1)
            if t==self.tag:
                self.depth-=1
                if not self.depth:self.posts.append(' '.join(''.join(self.parts).split()))
    def handle_data(self,s):
        if self.depth and not self.quote:self.parts.append(s)

def parse(lang,html):
    parser=Comments(lang)
    parser.feed(html)
    return parser.posts

def key(text):
    return hashlib.sha256(text.encode()).hexdigest()

if __name__=='__main__':
    cache=Path(sys.argv[1])
    pages=json.loads(Path('tests/fixtures/football-800.json').read_text())
    discover='--discover' in sys.argv
    known={digest for p in pages for _,digest,_ in p['items']}
    if '--holdout' in sys.argv:
        if discover:sys.exit('Choose one mode')
        holdout=json.loads(Path('tests/fixtures/football-48.json').read_text())
        selections={(p['lang'],p['url']):p['items'] for p in holdout}
        if any(h in known for p in holdout for _,h,_ in p['items']):
            sys.exit('Holdout overlap')
        pages=[dict(p,items=selections.pop((p['lang'],p['url']),[]))
               for p in json.loads((cache/'sources.json').read_text())]
        if selections:sys.exit('Missing holdout pages')
    if discover:
        pages=json.loads((cache/'sources.json').read_text())
    rows=[]
    for i,p in enumerate(pages):
        if not discover and not p['items']:continue
        lang=p['lang']
        path=cache/f'{i}.html'
        if discover and not path.exists():continue
        posts=parse(lang,path.read_text())
        bodies={key(t):t for t in posts}
        if discover:
            for j,t in enumerate(posts):
                digest=key(t)
                if len(t)>=6 and digest not in known and 'http' not in t:
                    known.add(digest)
                    rows.append([lang,p['url'],j,digest,t[:100]])
        else:
            for j,digest,label in p['items']:
                if digest not in bodies:sys.exit(f'Changed or missing comment on page {i}, ordinal {j}')
                rows.append([lang,digest,label,bodies[digest][:100]])
    print(json.dumps(rows))
