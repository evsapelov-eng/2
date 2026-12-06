"""Audio analysis: turns a mixed track into time series a light score is built from.

Everything runs at one frame rate (FPS frames per second), so every feature lines up
with every light channel frame by frame.
"""
from __future__ import annotations

import numpy as np
import librosa

SR = 22050
FPS = 25                      # light frames per second (DMX-friendly, ~40 ms)
HOP = SR // FPS               # 882 samples
N_FFT = 4096

BANDS = {                     # Hz: the "four lanes" of the mix
    "sub": (20, 110),         # kick body, sub bass
    "low": (110, 400),        # bass, toms, warmth
    "mid": (400, 2500),       # vocal, guitars, keys
    "high": (2500, 11000),    # hats, cymbals, air, consonants
}

PITCHES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]

# Krumhansl–Kessler key profiles
_MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
_MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])


def _norm(x: np.ndarray, lo_pct=5, hi_pct=98) -> np.ndarray:
    """Normalise to 0..1 against the track's own range, so a quiet ballad and a loud
    rock song both use the full light range."""
    lo, hi = np.percentile(x, lo_pct), np.percentile(x, hi_pct)
    if hi - lo < 1e-9:
        return np.zeros_like(x)
    return np.clip((x - lo) / (hi - lo), 0.0, 1.0)


def _smooth(x: np.ndarray, seconds: float) -> np.ndarray:
    n = max(1, int(round(seconds * FPS)))
    if n == 1:
        return x.copy()
    k = np.hanning(n + 2)[1:-1]
    k /= k.sum()
    return np.convolve(np.pad(x, (n, n), mode="edge"), k, mode="same")[n:-n]


def estimate_key(chroma_vec: np.ndarray) -> tuple[int, str, float]:
    """Return (tonic pitch class, 'major'|'minor', confidence) for a 12-bin chroma."""
    v = chroma_vec - chroma_vec.mean()
    best = (0, "major", -2.0)
    for mode, prof in (("major", _MAJOR), ("minor", _MINOR)):
        p = prof - prof.mean()
        for tonic in range(12):
            r = np.corrcoef(v, np.roll(p, tonic))[0, 1]
            if np.isfinite(r) and r > best[2]:
                best = (tonic, mode, float(r))
    return best


def analyze(path: str, n_sections: int | None = None) -> dict:
    y, sr = librosa.load(path, sr=SR, mono=True)
    duration = len(y) / sr

    S = np.abs(librosa.stft(y, n_fft=N_FFT, hop_length=HOP))
    n = S.shape[1]
    freqs = librosa.fft_frequencies(sr=sr, n_fft=N_FFT)
    power = S ** 2

    # --- dynamics ---------------------------------------------------------
    rms = librosa.feature.rms(S=S, frame_length=N_FFT)[0]
    loud_db = librosa.amplitude_to_db(rms, ref=np.max)
    loud = _norm(loud_db, 3, 99)                 # perceived loudness 0..1
    energy_slow = _smooth(loud, 4.0)             # "macro dynamics": the shape of the song

    bands = {}
    for name, (lo, hi) in BANDS.items():
        m = (freqs >= lo) & (freqs < hi)
        e = librosa.power_to_db(power[m].sum(axis=0) + 1e-10)
        bands[name] = _norm(e, 5, 99)

    centroid = librosa.feature.spectral_centroid(S=S, sr=sr)[0]
    brightness = _norm(np.log(centroid + 1), 5, 98)

    # --- rhythm -----------------------------------------------------------
    mel_db = librosa.power_to_db(librosa.feature.melspectrogram(S=power, sr=sr, n_mels=64))
    onset_env = librosa.onset.onset_strength(S=mel_db, sr=sr, hop_length=HOP)
    onset_n = _norm(onset_env, 50, 99.5)
    tempo, beats = librosa.beat.beat_track(onset_envelope=onset_env, sr=sr, hop_length=HOP)
    tempo = float(np.atleast_1d(tempo)[0])
    beats = np.asarray(beats, dtype=int)

    def band_flux(lo, hi):
        m = (freqs >= lo) & (freqs < hi)
        d = np.diff(librosa.power_to_db(power[m] + 1e-10), axis=1, prepend=0)
        return _norm(np.maximum(d, 0).mean(axis=0), 50, 99.5)

    kick_env = band_flux(30, 150)
    snare_env = band_flux(1500, 8000)

    def peaks(env, thr, min_gap_s):
        idx = librosa.util.peak_pick(env, pre_max=3, post_max=3, pre_avg=8, post_avg=8,
                                     delta=0.08, wait=int(min_gap_s * FPS))
        return [int(i) for i in idx if env[i] >= thr]

    kicks = peaks(kick_env, 0.45, 0.18)
    snares = peaks(snare_env, 0.45, 0.15)
    onsets = peaks(onset_n, 0.35, 0.08)

    # downbeats: assume 4/4, pick the beat phase whose beats carry most low end
    downbeat_phase = 0
    if len(beats) >= 8:
        low = bands["sub"] + bands["low"]
        scores = [low[beats[p::4]].mean() + onset_n[beats[p::4]].mean() for p in range(4)]
        downbeat_phase = int(np.argmax(scores))
    downbeats = beats[downbeat_phase::4] if len(beats) else beats

    # --- harmony ----------------------------------------------------------
    chroma = librosa.feature.chroma_stft(S=power, sr=sr, n_chroma=12)
    chroma = chroma[:, :n]
    track_key = estimate_key(chroma.mean(axis=1))

    # --- structure (sections) ----------------------------------------------
    mfcc = librosa.feature.mfcc(S=librosa.power_to_db(librosa.feature.melspectrogram(S=power, sr=sr)), n_mfcc=13)
    feat = np.vstack([librosa.util.normalize(chroma, axis=0), mfcc / (np.abs(mfcc).max() + 1e-9),
                      loud[None, :] * 2])
    if len(beats) > 16:
        sync_idx = np.unique(np.concatenate([[0], beats, [n - 1]]))
        feat_s = librosa.util.sync(feat, sync_idx, aggregate=np.median)
    else:
        sync_idx = np.arange(0, n, FPS)
        feat_s = librosa.util.sync(feat, sync_idx, aggregate=np.median)
    if n_sections is None:
        n_sections = int(np.clip(round(duration / 24), 3, 12))
    n_sections = min(n_sections, feat_s.shape[1] - 1)
    bounds_s = librosa.segment.agglomerative(feat_s, n_sections)
    bounds = sorted(set(int(sync_idx[min(b, len(sync_idx) - 1)]) for b in bounds_s) | {0})

    # snap to the nearest downbeat (within 1.5 s) so light changes land "on the one"
    if len(downbeats):
        snapped = []
        for b in bounds:
            j = downbeats[np.argmin(np.abs(downbeats - b))]
            snapped.append(int(j) if abs(j - b) <= 1.5 * FPS and b != 0 else b)
        bounds = sorted(set(snapped))
    # drop sections shorter than 4 s
    clean = [bounds[0]]
    for b in bounds[1:]:
        if b - clean[-1] >= 4 * FPS:
            clean.append(b)
    bounds = clean

    sections = []
    edges = bounds + [n]
    for i in range(len(bounds)):
        a, b = edges[i], edges[i + 1]
        tonic, mode, conf = estimate_key(chroma[:, a:b].mean(axis=1))
        sections.append({
            "index": i,
            "start": round(a / FPS, 3), "end": round(b / FPS, 3),
            "start_frame": a, "end_frame": b,
            "energy": float(loud[a:b].mean()),
            "low": float((bands["sub"][a:b] + bands["low"][a:b]).mean() / 2),
            "brightness": float(brightness[a:b].mean()),
            "density": float(len([k for k in onsets if a <= k < b]) / max((b - a) / FPS, 1e-3)),
            "key": f"{PITCHES[tonic]} {mode}", "tonic": tonic, "mode": mode,
            "key_confidence": round(conf, 3),
        })

    # Waveform overview for the viewer (min/max envelope, 2000 columns)
    cols = 2000
    step = max(1, len(y) // cols)
    yy = y[: step * cols].reshape(-1, step)
    wave = np.stack([yy.min(axis=1), yy.max(axis=1)], axis=1)

    # Coarse spectrogram (32 mel bands, 10 fps) for the viewer
    mel32 = librosa.power_to_db(librosa.feature.melspectrogram(S=power, sr=sr, n_mels=32, fmax=12000))
    mel32 = _norm(mel32.ravel(), 20, 99.7).reshape(mel32.shape)
    mel32 = mel32[:, :: max(1, FPS // 10)]

    return {
        "file": path,
        "duration": round(duration, 3),
        "fps": FPS,
        "frames": n,
        "tempo": round(tempo, 2),
        "key": f"{PITCHES[track_key[0]]} {track_key[1]}",
        "loud": loud, "energy_slow": energy_slow, "brightness": brightness,
        "bands": bands, "onset": onset_n, "kick_env": kick_env, "snare_env": snare_env,
        "chroma": chroma,
        "beats": beats.tolist(), "downbeats": np.asarray(downbeats).tolist(),
        "kicks": kicks, "snares": snares, "onsets": onsets,
        "sections": sections,
        "wave": wave, "mel": mel32,
    }
