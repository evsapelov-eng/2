"""Синтетические техно-треки с известной формой для проверки анализатора референсов.
python3 make_test_tracks.py out_dir   → out_dir/*.wav и truth.json"""
import numpy as np, json, sys, wave, os
SR = 22050
rng = np.random.default_rng(1)
def env(n, a=0.002, d=0.2):
    t = np.arange(n) / SR; return np.minimum(1, t / a) * np.exp(-t / d)
def kick(n):
    t = np.arange(n) / SR; f = 50 + 90 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, .001, .18)
def hat(n):
    x = rng.standard_normal(n); x = np.diff(x, prepend=0); return x * env(n, .0005, .03) * .25
def bass(n, f=55):
    t = np.arange(n) / SR; return (np.sin(2*np.pi*f*t) + .4*np.sin(4*np.pi*f*t)) * env(n, .005, .12) * .6
def pad(n, f=220):
    t = np.arange(n) / SR; return sum(np.sin(2*np.pi*f*r*t) for r in (1, 1.25, 1.5)) * .08
def perc(n):
    t = np.arange(n) / SR; return np.sin(2*np.pi*800*t) * env(n, .001, .05) * .3
LAYERS = {'intro': 'KH', 'buildup': 'KHPN', 'drop': 'KBHP', 'drop2': 'KBHPA', 'breakdown': 'A', 'cooldown': 'KBH', 'outro': 'KH'}
def render(form, bpm):
    beat = int(SR * 60 / bpm); bar = beat * 4
    total = sum(b for _, b in form) * bar; y = np.zeros(total + SR)
    pos = 0
    for name, bars in form:
        L = LAYERS[name]
        for k in range(bars * 4):
            s = pos + k * beat
            if 'K' in L: y[s:s+beat] += kick(beat)
            if 'H' in L: y[s+beat//2:s+beat//2+beat//2] += hat(beat//2)
            if 'B' in L: y[s+beat//2:s+beat] += bass(beat - beat//2)
            if 'P' in L and k % 4 == 3: y[s+beat//4:s+beat//4+beat//2] += perc(beat//2)
        seg = bars * bar
        if 'A' in L: y[pos:pos+seg] += pad(seg)
        if 'N' in L: y[pos:pos+seg] += rng.standard_normal(seg) * np.linspace(0, .15, seg)
        pos += seg
    y /= np.abs(y).max() * 1.1
    return y
TRACKS = {
  't1_classic_128': (128, [('intro', 16), ('buildup', 16), ('drop', 32), ('breakdown', 16), ('drop2', 32), ('cooldown', 16), ('outro', 16)]),
  't2_two_breaks_124': (124, [('intro', 32), ('drop', 32), ('breakdown', 8), ('drop', 24), ('breakdown', 24), ('drop2', 32), ('outro', 16)]),
  't3_minimal_long_130': (130, [('intro', 24), ('buildup', 8), ('drop', 48), ('breakdown', 16), ('drop2', 48), ('outro', 32)]),
}
out = sys.argv[1]; os.makedirs(out, exist_ok=True); truth = {}
for name, (bpm, form) in TRACKS.items():
    y = render(form, bpm)
    with wave.open(f'{out}/{name}.wav', 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype('<i2').tobytes())
    truth[name] = {'bpm': bpm, 'form': [(n.replace('drop2', 'drop'), b) for n, b in form]}
json.dump(truth, open(f'{out}/truth.json', 'w'), indent=1)
print('ok', list(truth))
