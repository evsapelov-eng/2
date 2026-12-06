"""Synthesise a 100-second test song with a clear shape (intro, verse, build, drop,
break in another key, final drop) to check the pipeline without real music."""
import sys
import numpy as np
import soundfile as sf

SR = 44100
BPM = 120
beat = 60 / BPM


def tone(f, dur, amp=0.2):
    t = np.arange(int(dur * SR)) / SR
    env = np.minimum(1, t / 0.02) * np.exp(-t * 1.5)
    return amp * env * (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t))


def kick():
    t = np.arange(int(0.25 * SR)) / SR
    return 0.9 * np.sin(2 * np.pi * (50 + 90 * np.exp(-t * 30)) * t) * np.exp(-t * 14)


def snare(rng):
    t = np.arange(int(0.18 * SR)) / SR
    return 0.35 * rng.standard_normal(len(t)) * np.exp(-t * 22)


def hat(rng):
    t = np.arange(int(0.05 * SR)) / SR
    n = rng.standard_normal(len(t))
    n = np.diff(n, prepend=0)
    return 0.12 * n * np.exp(-t * 80)


def midi(n):
    return 440 * 2 ** ((n - 69) / 12)


def chord(root, minor=False):
    third = 3 if minor else 4
    return [root, root + third, root + 7]


def main(path):
    rng = np.random.default_rng(1)
    total = 100
    y = np.zeros(int(total * SR) + SR)

    def put(sig, t):
        i = int(t * SR)
        y[i:i + len(sig)] += sig[: len(y) - i]

    # (start, end, chords (root midi, minor), drums level, pad level)
    plan = [
        (0, 16, [(57, True), (53, False), (48, False), (55, False)], 0, 0.5),     # intro A minor, pads only
        (16, 40, [(57, True), (53, False), (48, False), (55, False)], 1, 0.6),    # verse, kick+snare
        (40, 48, [(53, False), (55, False)], 2, 0.7),                              # build (snare roll)
        (48, 64, [(57, True), (53, False), (48, False), (55, False)], 3, 1.0),    # drop: full
        (64, 80, [(52, False), (59, False), (61, True), (57, False)], 0, 0.45),   # break in E major
        (80, 100, [(57, True), (53, False), (48, False), (55, False)], 3, 1.0),   # final drop
    ]
    for start, end, chords, drums, pad in plan:
        t, bar_i = start, 0
        while t < end - 1e-6:
            root, mn = chords[bar_i % len(chords)]
            for n in chord(root, mn):
                put(tone(midi(n), 4 * beat, 0.12 * pad), t)
            put(tone(midi(root - 24), 4 * beat, 0.35 * pad * (1 if drums else 0.3)), t)
            for b in range(4):
                tb = t + b * beat
                if drums >= 1:
                    put(kick(), tb)
                    if b % 2 == 1:
                        put(snare(rng), tb)
                if drums >= 3:
                    put(kick(), tb + beat * 0.5) if b == 3 else None
                    for e in range(2):
                        put(hat(rng), tb + e * beat / 2)
                if drums == 2:  # build: accelerating snare roll, rising
                    prog = (tb - start) / (end - start)
                    k = 2 if prog < 0.5 else 4
                    for e in range(k):
                        put(snare(rng) * (0.4 + 0.8 * prog), tb + e * beat / k)
            if drums >= 3:
                # lead melody on top
                for e in range(8):
                    put(tone(midi(root + 12 + [0, 3, 7, 12, 7, 3, 10, 7][e]), beat / 2, 0.1), t + e * beat / 2)
            t += 4 * beat
            bar_i += 1
    y /= np.max(np.abs(y)) * 1.05
    sf.write(path, y[: total * SR], SR)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "demo.wav")
