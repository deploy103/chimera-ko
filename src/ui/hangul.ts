/**
 * Hangul typed on the computer keyboard, sung as it is typed: ㅇ then ㅏ held is 아 for as long as
 * ㅏ is down. A consonant waits for its vowel; one typed after a vowel may close that syllable
 * (안) or open the next (아나), so it is sung as a coda only once another consonant follows or
 * CODA_WAIT passes, with the vowel going on meanwhile. ㄴ ㅁ ㅇ ㄹ codas then hold like vowels.
 */
import { lyricsToSyllables, type Syllable } from "../wasm/engine.ts";
import { useStore } from "./store.ts";
import { endTyped, glideTyped, morphTyped, singTyped, useSing } from "./singing.ts";

/** the two-set (두벌식) layout, by the key's place (KeyboardEvent.code) */
const PLAIN: Record<string, string> = Object.fromEntries([..."QWERTYUIOPASDFGHJKLZXCVBNM"].map((k, i) => [`Key${k}`, "ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔㅁㄴㅇㄹㅎㅗㅓㅏㅣㅋㅌㅊㅍㅠㅜㅡ"[i]]));
const SHIFTED: Record<string, string> = { KeyQ: "ㅃ", KeyW: "ㅉ", KeyE: "ㄸ", KeyR: "ㄲ", KeyT: "ㅆ", KeyO: "ㅒ", KeyP: "ㅖ" };

/** The letter a key types, if any. */
export const jamoOf = (code: string, shift: boolean): string | undefined => (shift ? SHIFTED[code] : undefined) ?? PLAIN[code];

// in Unicode's order
const ONSETS = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const VOWELS = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const CODAS = " ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ";
/** letters typed one after the other that make one */
const PAIRS: Record<string, string> = {
  ㅗㅏ: "ㅘ", ㅗㅐ: "ㅙ", ㅗㅣ: "ㅚ", ㅜㅓ: "ㅝ", ㅜㅔ: "ㅞ", ㅜㅣ: "ㅟ", ㅡㅣ: "ㅢ",
  ㄱㅅ: "ㄳ", ㄴㅈ: "ㄵ", ㄴㅎ: "ㄶ", ㄹㄱ: "ㄺ", ㄹㅁ: "ㄻ", ㄹㅂ: "ㄼ", ㄹㅅ: "ㄽ", ㄹㅌ: "ㄾ", ㄹㅍ: "ㄿ", ㄹㅎ: "ㅀ", ㅂㅅ: "ㅄ",
};

/** how long a consonant after a vowel waits for a vowel of its own (ms) */
const CODA_WAIT = 400;
/** how long a sound outlives its key, so that ordinary typing joins up (ms) */
const GRACE = 110;

interface Typed {
  onset: string;
  vowel: string;
  coda: string;
}

const write = (t: Typed) => String.fromCharCode(0xac00 + (ONSETS.indexOf(t.onset) * 21 + VOWELS.indexOf(t.vowel)) * 28 + Math.max(0, CODAS.indexOf(t.coda || " ")));

/** How the last syllable of `text` is said there (its onset depends on what it follows). */
const say = (text: string): Syllable => lyricsToSyllables(text).at(-1)!;

/** the last syllable typed, sounding (`on`) or over */
let last: Typed | null = null;
let on = false;
/** the keys that keep it sounding */
const holders = new Set<string>();
/** the last consonant typed, not part of a syllable yet, and its key */
let waiting: { jamo: string; code: string } | null = null;
/** where it is sung (MIDI) */
let pitch = 60;
let codaTimer: ReturnType<typeof setTimeout> | undefined;
let endTimer: ReturnType<typeof setTimeout> | undefined;
const down = new Set<string>();

const body = () => useStore.getState().body;

/** Show what is being sung: a new syllable, or the last one as it is now. */
function show(text: string, again = false): void {
  const { typed } = useSing.getState();
  useSing.setState({ typed: ((again ? typed.slice(0, -1) : typed) + text).slice(-16) });
}

function rest(): void {
  clearTimeout(endTimer);
  clearTimeout(codaTimer);
  codaTimer = undefined;
}

function end(coda: Syllable["coda"] = [], text?: string): void {
  rest();
  on = false;
  holders.clear();
  endTyped(body(), coda, text);
}

/**
 * The waiting consonant closes the last syllable, if it can (else it goes on waiting for a vowel).
 * It is said as it is before `next`, the consonant typed after it: 합니다 [함니다], 있어 [이써].
 * `sure` when what was typed next makes it a coda, not only the time that passed.
 */
function close(next?: string, sure = !!next): void {
  clearTimeout(codaTimer);
  codaTimer = undefined;
  if (!last || !waiting) return;
  const { jamo, code } = waiting;
  const coda = last.coda ? PAIRS[last.coda + jamo] : CODAS.includes(jamo) ? jamo : undefined;
  if (coda) {
    // the vowel is over already (slow typing) and the ㅇ may still be the next 아's: shown, but not sung yet
    if (!on && !sure && jamo === "ㅇ") return show(write({ ...last, coda }), true);
    const before = last.coda ? say(write(last)).coda[0]?.ipa : undefined;
    last.coda = coda;
    waiting = null;
    const text = write(last);
    show(text, true);
    const said = (next ? lyricsToSyllables(text + write({ onset: next, vowel: "ㅡ", coda: "" }))[0] : say(text)).coda[0];
    const rings = !!said && ["n", "m", "ŋ", "l"].includes(said.ipa);
    if (said && said.ipa !== before) {
      const hum: Syllable = { text, onset: [], nucleus: said, coda: [], wordEnd: true, phraseEnd: false };
      if (on) {
        // a ㄴ rings on while its key or the vowel's is down; a ㄱ shuts the sound off
        if (!rings || !(holders.size || down.has(code))) return end([said], text);
        if (down.has(code)) holders.add(code);
        morphTyped(hum, body());
      } else if (rings && !(next && before)) {
        // the vowel is over already: the ㄴ alone
        on = true;
        if (down.has(code)) holders.add(code);
        singTyped({ ...hum, text: jamo }, pitch, body());
        if (!holders.size) endTimer = setTimeout(() => end(), GRACE);
      }
      return;
    }
  }
  if (on && !holders.size && !next) end();
}

function vowel(jamo: string, code: string): void {
  rest();
  const both = last && !waiting && !last.coda ? PAIRS[last.vowel + jamo] : undefined;
  let syl: Syllable;
  if (last && both) {
    // ㅗ going on to ㅏ: the same syllable, now 와
    last = { ...last, vowel: both };
    const text = write(last);
    show(text, true);
    syl = { ...say(write({ onset: "ㅇ", vowel: both, coda: "" })), text };
    holders.add(code);
    if (!useStore.getState().started) syl = say(text); // nothing of it is sung yet
    else if (on) return morphTyped(syl, body());
  } else {
    let onset = waiting?.jamo ?? "ㅇ";
    if (waiting && last) show(write(last), true); // a ㅇ shown as its coda is this one's
    else if (last?.coda) {
      // as in writing, a coda followed by a vowel was its onset: 한, then ㅏ, is 하나
      const pair = Object.keys(PAIRS).find((k) => PAIRS[k] === last!.coda) ?? last.coda;
      onset = pair.at(-1)!;
      last.coda = pair.slice(0, -1);
      show(write(last), true);
    }
    const next: Typed = { onset, vowel: jamo, coda: "" };
    const text = write(next);
    syl = { ...say((last ? write(last) : "") + text), text };
    last = next;
    waiting = null;
    show(text);
  }
  holders.clear();
  holders.add(code);
  on = true;
  const st = useStore.getState();
  if (st.started) return singTyped(syl, pitch, st.body);
  // the first key of all starts the audio: sung once it is up, if still held
  const now = last;
  void st.start().then(() => on && last === now && useStore.getState().started && singTyped(syl, pitch, body()));
}

/** A letter key went down: sing it at `midi`. */
export function typeDown(code: string, jamo: string, midi: number): void {
  down.add(code);
  pitch = midi;
  if (VOWELS.includes(jamo)) return vowel(jamo, code);
  void useStore.getState().start();
  // two consonants in a row: the first was a coda
  if (waiting) close(jamo);
  waiting = { jamo, code };
  if (!last) return;
  rest();
  codaTimer = setTimeout(() => close(), CODA_WAIT);
}

export function typeUp(code: string): void {
  down.delete(code);
  // a consonant still waiting decides how the sound ends
  if (!holders.delete(code) || holders.size || codaTimer !== undefined) return;
  clearTimeout(endTimer);
  endTimer = setTimeout(() => end(), GRACE);
}

/** The pitch changed: what is sounding glides there. Says whether anything was. */
export function typePitch(midi: number): boolean {
  pitch = midi;
  if (on) glideTyped(midi);
  return on;
}

/** The space bar: a rest, and a gap in what is shown. */
export function typeSpace(): void {
  // a consonant just typed ends the word
  down.clear();
  holders.clear();
  const sounding = on;
  close(undefined, true);
  waiting = null;
  last = null;
  // (a coda hummed on its own ends by itself)
  if (on && sounding) end();
  if (/\S$/.test(useSing.getState().typed)) show(" ");
}

/** Forget what was typed and stop its sound (the window losing the keyboard, another way to play). */
export function typeStop(): void {
  rest();
  down.clear();
  waiting = null;
  last = null;
  if (on) end();
}
