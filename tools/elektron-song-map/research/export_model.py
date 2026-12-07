"""Выгрузка модели формы из Raveform segments.json для генератора (data.js).
Запуск: python3 -I export_model.py путь/к/segments.json model.json"""
import json, sys, collections, statistics as st
L = json.load(open(sys.argv[1]))
GROUPS = {
  'm': {'Techno', 'Tech House', 'House'},
  'o': {'Melodic House & Techno', 'Progressive House', 'Electronica', 'Deep House'},
  'all': None,
}
MAP = {'altintro': 'intro', 'altoutro': 'outro'}
def r8(x): return max(8, int(round(x / 8)) * 8)
def q(a, ps=(25, 50, 75)):
    a = sorted(a); n = len(a)
    return [round(a[min(n - 1, int(p / 100 * n))], 3) for p in ps]
out = {}
for g, names in GROUPS.items():
    tr = [x for x in L if names is None or x['genre'] in names]
    trans = collections.defaultdict(collections.Counter)
    lens = collections.defaultdict(collections.Counter)
    mins, nsec, bars, intro, outro, gpos, mpos, mbars, nbrk, brk_order = [], [], [], [], [], [], [], [], [], []
    for x in tr:
        bar = 240 / x['average_bpm']
        S = [(MAP.get(s['name'], s['name']), (s['end'] - s['start']) / bar) for s in x['sections'] if s['name'] != 'end']
        if len(S) < 3: continue
        # склеиваем подряд идущие одинаковые части в одну (длина суммируется)
        M = []
        for n, b in S:
            if M and M[-1][0] == n: M[-1][1] += b
            else: M.append([n, b])
        seq = ['^'] + [n for n, b in M] + ['$']
        for a, b in zip(seq, seq[1:]): trans[a][b] += 1
        for n, b in M: lens[n][r8(b)] += 1
        T = sum(b for n, b in M); bars.append(T); nsec.append(len(M)); mins.append(T * bar / 60)
        at = 0; starts = []
        for n, b in M: starts.append(at); at += b
        intro.append(M[0][1] if M[0][0] == 'intro' else 0)
        outro.append(M[-1][1] if M[-1][0] == 'outro' else 0)
        d = [i for i, (n, b) in enumerate(M) if n == 'drop']
        if d: gpos.append(starts[d[0]] / T)
        bk = [(starts[i] / T, b) for i, (n, b) in enumerate(M) if n == 'breakdown']
        nbrk.append(len(bk))
        if bk:
            p, b = max(bk, key=lambda z: z[1]); mpos.append(p); mbars.append(b)
            if len(bk) >= 2: brk_order.append((bk[0][1], bk[-1][1]))
    out[g] = {
        'n': len(tr),
        'trans': {a: dict(c) for a, c in trans.items()},
        'lens': {n: dict(sorted(c.items())) for n, c in lens.items() if sum(c.values()) >= 5},
        'norm': {'minutes': q(mins), 'bars': q(bars), 'sections': q(nsec), 'intro': q(intro), 'outro': q(outro),
                 'groove': q(gpos), 'brk': q(mpos), 'brkBars': q(mbars),
                 'nbrk': collections.Counter(nbrk).most_common()},
        'first_vs_last_break': {'first_longer': sum(1 for a, b in brk_order if a > b + 4),
                                'last_longer': sum(1 for a, b in brk_order if b > a + 4),
                                'same': sum(1 for a, b in brk_order if abs(a - b) <= 4)},
    }
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False)
for g, R in out.items():
    print(g, R['n'], R['norm'], R['first_vs_last_break'])
    print('  start', R['trans']['^'])
