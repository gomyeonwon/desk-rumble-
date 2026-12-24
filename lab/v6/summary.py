import json
from collections import Counter
from statistics import mean, median
rows = [json.loads(line) for line in open('lab/v6/games.jsonl')]
assert len(rows) == 60
for terrain in ['round', 'bridge', 'hill', None]:
    for version in [5, 6]:
        group = [r for r in rows if r['version']==version and (not terrain or terrain==r['id'])]
        def total(field):
            return sum(r[field] for r in group)
        print(terrain, version, Counter(r['result'] for r in group),
              {key: total(key) for key in ['out','changes','grabs','releases','throws','down','rises','edge']})
        print('center %, x span, p95 median, longest, error, force',
              round(100*total('central')/total('ticks'),2),
              round(mean(x for r in group for x in r['span']),2),
              round(median(r['p95'] for r in group),2),
              *[round(max(r[k] for r in group),4) for k in ['maxAge','error','force']])
        modes=sum((Counter(r['modes']) for r in group),Counter())
        print(modes,[round(100*sum(b)/sum(modes.values()),2) for b in zip(*(r['bins'] for r in group))])
