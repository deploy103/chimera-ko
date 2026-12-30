/**
 * Every voice sings Arirang's first line on the real engine, and its sound is measured (not the
 * engine's own report): is each held note in tune, does the sound break off or clip, and is every
 * voice's timbre different from the others'?
 * Usage: bun deploy/check-voices.ts [--wav dir]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { initEngine, WasmVoice } from "../tests/harness.ts";

await initEngine();
const { lyricsToSyllables, planSong, DEFAULT_SOURCE } = await import("../src/wasm/engine.ts");
const { ARIRANG } = await import("../src/song/tunes.ts");
const { VOICE_PRESETS } = await import("../src/ui/voices.ts");
const { registerOf } = await import("../src/ui/body.ts");

const FS = 48000, T0 = 0.35, BEAT = 60 / ARIRANG.bpm;
const wavDir = process.argv.includes("--wav") ? process.argv[process.argv.indexOf("--wav") + 1] : null;
const syls = lyricsToSyllables(ARIRANG.lyrics);
const phrase = ARIRANG.phrases[0];
const db = (x: number) => 10 * Math.log10(x + 1e-20);

/** pitch near `want` (Hz, ± 5 semitones) and how periodic the sound is (0..1), by normalised autocorrelation at 12 kHz */
function pitch(full: Float32Array, want: number): { f: number; clear: number } {
  const FS = 12000, x = Float32Array.from({ length: full.length >> 2 }, (_, i) => full[4 * i] + full[4 * i + 1] + full[4 * i + 2] + full[4 * i + 3]);
  const lo = Math.floor(FS / (want * 1.335)), hi = Math.ceil((FS / want) * 1.335), n = x.length - hi - 1;
  const at = (lag: number) => {
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < n; i++) (a += x[i] * x[i + lag]), (b += x[i] * x[i]), (c += x[i + lag] * x[i + lag]);
    return a / Math.sqrt(b * c + 1e-20);
  };
  let best = lo, r = -1;
  for (let l = lo; l <= hi; l++) {
    const v = at(l);
    if (v > r) (r = v), (best = l);
  }
  const [y0, y1, y2] = [at(best - 1), r, at(best + 1)];
  return { f: FS / (best + (0.5 * (y0 - y2)) / (y0 - 2 * y1 + y2 || 1)), clear: r };
}

/** energy in third-octave bands from 200 Hz to 10 kHz (dB, relative to the loudest), over 4096-sample FFT frames */
const BANDS = Array.from({ length: 18 }, (_, i) => 200 * 2 ** (i / 3));
function bands(x: Float32Array): number[] {
  const N = 4096, power = new Float64Array(N / 2), re = new Float64Array(N), im = new Float64Array(N);
  for (let s = 0; s + N <= x.length; s += N) {
    for (let i = 0, j = 0; i < N; i++) {
      re[j] = x[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
      im[j] = 0;
      for (let m = N >> 1; (j ^= m) < m && m > 0; m >>= 1);
    }
    for (let len = 2; len <= N; len *= 2)
      for (let k = 0; k < len / 2; k++) {
        const c = Math.cos((2 * Math.PI * k) / len), d = -Math.sin((2 * Math.PI * k) / len);
        for (let i = k; i < N; i += len) {
          const o = i + len / 2, tr = re[o] * c - im[o] * d, ti = re[o] * d + im[o] * c;
          (re[o] = re[i] - tr), (im[o] = im[i] - ti), (re[i] += tr), (im[i] += ti);
        }
      }
    for (let k = 0; k < N / 2; k++) power[k] += re[k] ** 2 + im[k] ** 2;
  }
  const out = BANDS.map((f) => power.subarray(Math.ceil((f * 2 ** (-1 / 6) * N) / FS), Math.ceil((f * 2 ** (1 / 6) * N) / FS)).reduce((a, b) => a + b, 0));
  const top = Math.max(...out);
  return out.map((e) => db(e / top));
}

const rows: { id: string; label: string; cents: number; worst: number; clear: number; rms: number; peak: number; gap: number; timbre: number[] }[] = [];
for (const p of VOICE_PRESETS) {
  const shift = ARIRANG.octave[registerOf(p.body, p.register)] * 12;
  let k = -1;
  const notes = phrase.map(([midi, beats], i) => {
    const held = ARIRANG.held!.includes(i);
    if (!held) k++;
    const s = syls[k];
    return { midi: midi + shift, beats, syl: held ? { ...s, text: "~", onset: [], coda: [], melisma: true, phraseEnd: false } : s };
  });
  const v = new WasmVoice(FS);
  v.setBody(p.body);
  v.setSource({ ...DEFAULT_SOURCE, ...p.tone });
  const plan = planSong(notes, { body: p.body, bpm: ARIRANG.bpm, t0: T0, vibrato: p.vibrato });
  const t0 = v.schedule(plan.gestures, 0.03, true);
  const x = v.render(Math.ceil((plan.end + 0.3) * FS));
  if (wavDir) {
    mkdirSync(wavDir, { recursive: true });
    const b = Buffer.alloc(44 + x.length * 2);
    b.write("RIFF"), b.writeUInt32LE(36 + x.length * 2, 4), b.write("WAVEfmt ", 8), b.writeUInt32LE(16, 16), b.writeUInt16LE(1, 20), b.writeUInt16LE(1, 22), b.writeUInt32LE(FS, 24), b.writeUInt32LE(FS * 2, 28), b.writeUInt16LE(2, 32), b.writeUInt16LE(16, 34), b.write("data", 36), b.writeUInt32LE(x.length * 2, 40);
    x.forEach((s, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2));
    writeFileSync(`${wavDir}/${p.id}.wav`, b);
  }
  let t = T0 + (Number.isFinite(t0) ? t0 : 0.03);
  const off: number[] = [], clear: number[] = [];
  let quietest = Infinity, sum = 0, n = 0;
  notes.forEach((note) => {
    const a = t, dur = note.beats * BEAT;
    t += dur;
    if (dur < 0.5) return; // ornaments: too short to settle
    // the vowel's middle, a whole number of vibrato turns or so
    const f: number[] = [];
    for (let s = a + dur * 0.35; s < a + dur * 0.8; s += 0.02) {
      const w = x.subarray(Math.round(s * FS), Math.round((s + 0.045) * FS));
      const q = pitch(w, 440 * 2 ** ((note.midi - 69) / 12));
      f.push(1200 * Math.log2(q.f / (440 * 2 ** ((note.midi - 69) / 12))));
      clear.push(q.clear);
      let e = 0;
      for (const y of w) e += y * y;
      quietest = Math.min(quietest, e / w.length);
      sum += e / w.length;
      n++;
    }
    f.sort((x, y) => x - y);
    off.push(f[f.length >> 1]);
  });
  clear.sort((a, b) => a - b);
  let peak = 0;
  for (const y of x) peak = Math.max(peak, Number.isFinite(y) ? Math.abs(y) : Infinity);
  rows.push({
    id: p.id,
    label: p.label,
    cents: off.reduce((a, b) => a + b, 0) / off.length,
    worst: off.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0),
    clear: clear[clear.length >> 1],
    rms: db(sum / n),
    peak,
    gap: db(sum / n) - db(quietest),
    timbre: bands(x),
  });
}

const failures: string[] = [];
console.log("voice      mean¢ worst¢ clear  level   peak  dip   nearest");
for (const r of rows) {
  const near = rows
    .filter((o) => o !== r)
    .map((o) => ({ id: o.id, d: Math.sqrt(r.timbre.reduce((s, y, i) => s + (y - o.timbre[i]) ** 2, 0) / BANDS.length) }))
    .sort((a, b) => a.d - b.d)[0];
  console.log(`${r.id.padEnd(10)} ${r.cents.toFixed(0).padStart(5)} ${r.worst.toFixed(0).padStart(6)}  ${r.clear.toFixed(2)} ${r.rms.toFixed(1).padStart(6)} ${r.peak.toFixed(2).padStart(6)} ${r.gap.toFixed(1).padStart(5)}  ${near.id} ${near.d.toFixed(1)} dB`);
  if (Math.abs(r.worst) > 40) failures.push(`${r.id}: a held note is ${r.worst.toFixed(0)} cents off`);
  if (!(r.peak < 1)) failures.push(`${r.id}: clips (peak ${r.peak})`);
  if (r.gap > 20) failures.push(`${r.id}: breaks off in a held note (${r.gap.toFixed(0)} dB)`);
  if (r.rms < -45) failures.push(`${r.id}: too quiet (${r.rms.toFixed(0)} dB)`);
  if (near.d < 2) failures.push(`${r.id}: sounds like ${near.id} (${near.d.toFixed(1)} dB apart)`);
}
for (const f of failures) console.log("FAIL", f);
console.log(failures.length ? `${failures.length} problems` : `${rows.length} voices ok`);
process.exit(failures.length ? 1 : 0);
