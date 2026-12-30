import { useEffect, useRef, useState } from "react";
import { useStore } from "../store.ts";
import { midiSupported } from "../midi.ts";
import { registerOf } from "../body.ts";
import { useSing } from "../singing.ts";
import { jamoOf, typeDown, typePitch, typeStop, typeUp } from "../hangul.ts";
import { Chip } from "./Screen.tsx";
import { hostOwnsLetters } from "../hostKeys.ts";

/** Computer-keyboard layout: two rows like a piano, a semitone each from the lowest key up. */
const LETTERS = "AWSEDFTGYHUJKOLP;";
/** by the key's place (KeyboardEvent.code): in Hangul its `key` is ㅁ or Process, not a */
const KEYMAP = new Map([...LETTERS].map((c, i) => [c === ";" ? "Semicolon" : `Key${c}`, i]));
/** the lowest key: a C for every voice, so A S D F are do re mi fa */
const BASES: Record<string, number> = { male: 48, female: 60, child: 60 };
/** While the letters type Hangul, the digits pick the pitch: 1 to 8 are do to do, then 9 and 0. */
const DIGITS = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
/** letters play no notes here, but Z and X still move the on-screen keys (the page never held those back) */
const hostOwnsKeys = () => hostOwnsLetters(document.documentElement.classList, navigator.platform);

export function Keys() {
  const body = useStore((s) => s.body);
  const register = useStore((s) => s.register);
  const held = useStore((s) => s.heldNotes);
  const noteOn = useStore((s) => s.noteOn);
  const noteOff = useStore((s) => s.noteOff);
  const start = useStore((s) => s.start);
  // the key handler reads the ref (it is set up once); the state redraws the keys on Z and X
  const octave = useRef(0);
  const [shownOctave, setShownOctave] = useState(0);
  // the lowest key, from the register (so the keys stay on whole octaves of C)
  const base = BASES[registerOf(body, register)] + shownOctave * 12;
  const typing = useSing((s) => s.typing);
  /** the pitch typed Hangul is sung at, in semitones above the lowest key */
  const step = useRef(0);
  const [shownStep, setShownStep] = useState(0);
  /** sing typed Hangul there from now on; true if it is sounding already (it glides there) */
  const aim = (semitones: number) => {
    step.current = Math.max(0, Math.min(24, semitones));
    setShownStep(step.current);
    const { body, register } = useStore.getState();
    return typePitch(BASES[registerOf(body, register)] + octave.current * 12 + step.current);
  };
  /**
   * on-screen key held by a pointer → the note it played, released when that pointer lifts
   * anywhere: Z, X or a body change can redraw the keys under a held finger and drop its button
   */
  const byPointer = useRef(new Map<number, number>());

  useEffect(() => {
    /** pressed key → the note it played (released as that note, whatever the body or octave now) */
    const down = new Map<string, number>();
    const hostKeys = hostOwnsKeys();
    const onDown = (e: KeyboardEvent) => {
      const k = e.code;
      if ((e.repeat && k !== "ArrowUp" && k !== "ArrowDown") || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target && target.tagName === "SELECT") return;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        if ((target as HTMLInputElement).type !== "range" && (target as HTMLInputElement).type !== "checkbox") return;
      }
      if (useSing.getState().typing && !hostKeys) {
        // (the number pad's keys are arrows with Num Lock off)
        const digit = k.startsWith("Numpad") ? /^(\d)$/.exec(e.key) : /^Digit(\d)$/.exec(k);
        const jamo = jamoOf(k, e.shiftKey);
        if (jamo) {
          // a button just clicked would take the next space as another click
          if (target instanceof HTMLButtonElement) target.blur();
          const { body, register } = useStore.getState();
          typeDown(k, jamo, BASES[registerOf(body, register)] + octave.current * 12 + step.current);
        } else if (digit) aim(DIGITS[(Number(digit[1]) + 9) % 10]);
        else if ((k === "ArrowUp" || k === "ArrowDown") && !target.closest?.("input, [role=slider], [tabindex]")) aim(step.current + (k === "ArrowUp" ? 1 : -1));
        else return;
        e.preventDefault();
        return;
      }
      if (k === "KeyZ" || k === "KeyX") {
        octave.current = Math.max(-2, Math.min(2, octave.current + (k === "KeyZ" ? -1 : 1)));
        setShownOctave(octave.current);
      }
      const key = KEYMAP.get(k);
      if (hostKeys || key === undefined || down.has(k)) return;
      const { body, register } = useStore.getState();
      const midi = BASES[registerOf(body, register)] + octave.current * 12 + key;
      down.set(k, midi);
      void start();
      noteOn(midi);
      e.preventDefault();
    };
    const onUp = (e: KeyboardEvent) => {
      // macOS tells no key-up of a letter let go while Cmd is down
      if (e.key === "Meta") onBlur();
      typeUp(e.code);
      const midi = down.get(e.code);
      if (midi === undefined) return;
      down.delete(e.code);
      noteOff(midi);
    };
    const onBlur = () => {
      typeStop();
      for (const midi of down.values()) noteOff(midi);
      down.clear();
    };
    const onPointerUp = (e: PointerEvent) => {
      const midi = byPointer.current.get(e.pointerId);
      if (midi === undefined) return;
      byPointer.current.delete(e.pointerId);
      noteOff(midi);
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("contextmenu", onBlur); // the menu takes the key-up
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("contextmenu", onBlur);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [noteOn, noteOff, start]);
  // another way to play: nothing held in the last one hangs
  useEffect(() => typeStop, [typing]);

  const notes = Array.from({ length: 25 }, (_, i) => base + i);
  const isBlack = (m: number) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
  const whites = notes.filter((m) => !isBlack(m));
  /** the computer key that plays it, written on the key */
  const letter = (m: number) => {
    if (hostOwnsKeys()) return undefined;
    if (!typing) return LETTERS[m - base];
    const i = DIGITS.indexOf(m - base);
    return i < 0 ? undefined : String((i + 1) % 10);
  };
  const look = (m: number) => (held.includes(m) ? " down" : typing && m - base === shownStep ? " aim" : "");
  const press = (m: number) => (e: React.PointerEvent) => {
    if (typing && aim(m - base)) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    byPointer.current.set(e.pointerId, m);
    void start();
    noteOn(m);
  };
  return (
    <div className="keys-row">
      <div className="keys" data-layout="layered" aria-label={hostOwnsKeys() ? "건반. Z와 X로 옥타브를 바꿉니다." : typing ? "건반. 한글을 치면 노래하고, 숫자 1부터 0까지와 위아래 화살표로 음을 바꿉니다." : "건반. 컴퓨터 키보드 A부터 ;까지로 연주하고, Z와 X로 옥타브를 바꿉니다."}>
        <div className="white-row">
          {whites.map((m) => (
            <button key={m} className={`key white${look(m)}`} onPointerDown={press(m)} aria-label={`음 ${m}`} data-key={letter(m)} />
          ))}
        </div>
        <div className="black-row">
          {whites.map((m, i) => {
            const b = m + 1;
            const hasBlack = isBlack(b) && i < whites.length - 1;
            return hasBlack ? (
              <button key={b} className={`key black${look(b)}`} style={{ left: `calc(${((i + 1) / whites.length) * 100}% - 1.1%)` }} onPointerDown={press(b)} aria-label={`음 ${b}`} data-key={letter(b)} />
            ) : null;
          })}
        </div>
      </div>
    </div>
  );
}

/** What the computer's letter keys do: type Hangul to sing, or play the piano. */
export function KeysMode() {
  const typing = useSing((s) => s.typing);
  return (
    <>
      <span className="keys-hint">{typing ? "ㅇㅏ 누르고 있기 · 1~0 음 · ↑↓ 반음" : "글자 키로 연주 · Z X 옥타브"}</span>
      <Chip on={typing} onClick={() => useSing.setState({ typing: true })} title="한글을 치는 대로 노래합니다. ㅇ을 치고 ㅏ를 누르고 있으면 “아” 소리가 이어지고, 떼면 멈춥니다.">
        한글 치기
      </Chip>
      <Chip on={!typing} onClick={() => useSing.setState({ typing: false })} title="글자 키를 피아노 건반으로 씁니다. 누를 때마다 가사를 한 글자씩 부릅니다.">
        건반 치기
      </Chip>
    </>
  );
}

/** Connect a MIDI keyboard (a chip in the keys screen's header); says what is connected. */
export function MidiButton() {
  const midi = useStore((s) => s.midi);
  const setMidi = useStore((s) => s.setMidi);
  if (!midiSupported()) return null;
  const on = midi.status === "on";
  const status =
    midi.status === "connecting"
      ? "연결 중…"
      : midi.status === "denied"
        ? "브라우저가 막음"
        : on
          ? midi.inputs.length
            ? midi.inputs.join(", ")
            : "건반을 꽂아 주세요"
          : "꺼짐";
  return (
    <Chip on={on} onClick={() => setMidi(!on)} className="midi-chip" title={`MIDI 건반: ${status}. ${on ? "누르면 연결을 끊습니다." : "누르면 연결합니다(브라우저가 권한을 묻습니다)."}`}>
      MIDI{midi.status === "off" ? "" : `: ${status}`}
    </Chip>
  );
}
