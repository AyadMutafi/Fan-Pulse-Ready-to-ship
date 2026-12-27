import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'/'football-ml'))
from native import reconcile,packet
from train import LANGS,load


class ReviewTests(unittest.TestCase):
    rows = [('fr','x','<script>evil()</script>')]
    roster = dict(one1='fr',two2='fr',three3='fr')

    def reply(self,code,label):
        return dict(code=code,lang='fr',attested=True,votes={'x':label})

    def test_disagreements(self):
        votes = [self.reply('one1','mixed'),self.reply('two2','positive')]
        merge = lambda *args:reconcile(self.rows,self.roster,votes+list(args))
        self.assertEqual(merge()['pending'],['x'])
        self.assertEqual(merge(self.reply('three3','negative'))['resolved'],{})
        self.assertEqual(merge(self.reply('three3','mixed'))['resolved'],{'x':'mixed'})
        self.assertEqual(merge()['pairAgreement'],0)

    def test_improper_review(self):
        one=self.reply('one1','positive')
        two=self.reply('two2','positive')
        for patch in [dict(code='one1'),dict(code='other'),dict(attested=False),
                      dict(lang='en'),dict(votes={}),dict(votes={'x':'unknown'})]:
            with self.assertRaises(ValueError):
                reconcile(self.rows,self.roster,[one,{**two,**patch}])
        self.assertEqual(reconcile(self.rows,self.roster,[one,two])['pairAgreement'],1)

    def test_escape(self):
        page=packet(self.rows,'fr')
        self.assertNotIn('<script>evil()',page)
        self.assertIn('&lt;script&gt;',page)

    def test_corpus(self):
        seen={h for n in (800,48) for p in load(f'tests/fixtures/football-{n}.json')
              for _,h,_ in p['items']}
        accepted=[]
        for p in load('tests/fixtures/football-expansion.json'):
            self.assertTrue(p['url'].startswith('https://'))
            for _,h,y,d in p['items']:
                self.assertNotIn(h,seen)
                seen.add(h)
                if y==d:
                    self.assertIn(y,['positive','negative'])
                    accepted.append(p['lang'])
        self.assertEqual(set(accepted),set(LANGS))
        self.assertEqual(len(accepted),33)
        self.assertEqual(len(seen),952)


if __name__=='__main__':
    unittest.main()
