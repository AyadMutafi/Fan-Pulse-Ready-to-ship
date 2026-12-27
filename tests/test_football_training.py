import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'scripts'/'football-ml'))
from train import accepted, fit, metrics, infer, checked


class TrainingTest(unittest.TestCase):
    def test_consensus(self):
        self.assertTrue(accepted('negative', 'negative'))
        for left, right in [('positive','review'), ('positive','negative'),
                            ('mixed','positive'), ('unclear','negative'), ('review','review')]:
            self.assertFalse(accepted(left, right))

    def test_page_and_duplicate_exclusion(self):
        rows = [('en', str(i), label, t, page) for i, (label,t,page) in enumerate([
            ('positive','great finish','a'), ('negative','awful match','b'),
            ('negative','bad pass','c'), ('negative','Poor GAME!','d'),
            ('positive','well done','e')])]
        blocked = [('en','z','negative','poor game','c')]
        # No features for excluded pages, duplicates or disputes may enter the fit.
        signals = {h: dict(scores=dict(positive=p, negative=1-p), lex='review')
                   for h,p in [('0',.98), ('1',.02)]}
        decisions = {r[1]:r[2] for r in rows}
        decisions['4'] = 'negative'
        model, size = fit(rows, decisions, signals, blocked)
        self.assertEqual(size, 2)
        self.assertGreater(model['margin'], 0)
        self.assertEqual(model, fit(rows, decisions, signals, blocked)[0])

    def test_abstentions_and_questions(self):
        row = ('en','a','positive','What a goal?', 'page')
        self.assertEqual(infer(row, {'a':{}}, {}), 'review')
        score = metrics([row], {'a':'review'})
        self.assertIsNone(score['precision'])
        self.assertEqual(score['recall'], 0)
        self.assertEqual(score['coverage'], 0)

    def test_incomplete(self):
        with self.assertRaises(ValueError):
            checked([], 800)


if __name__ == '__main__':
    unittest.main()
