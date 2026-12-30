import { useEffect, useRef, useState } from "react";
import { inPlugin } from "../../audio/pluginBridge.ts";
import { useStore } from "../store.ts";
import { useSing, playTune, stopSinging, soundingSyllable, sungNow, ensureDictionary } from "../singing.ts";
import { TUNE_MENU } from "../../song/tunes.ts";
import { engine } from "../../audio/AudioEngine.ts";
import { canRecord, Clip } from "../../song/record.ts";
import { mouthWords } from "../mouthWords.ts";
import { V } from "../colors.ts";
import { Keys, KeysMode, MidiButton } from "./Keys.tsx";
import { ActionBar, PrimaryButton } from "./ActionBar.tsx";
import { Menu } from "./Controls.tsx";
import { PianoRoll } from "./PianoRoll.tsx";
import { SpectrumView } from "./SpectrumView.tsx";
import { typeSpace, typeStop } from "../hangul.ts";
import { Chip, Screen } from "./Screen.tsx";
import { LangPick } from "./LangPick.tsx";
import { EncoderPages } from "./Encoder.tsx";
import { noteName } from "./VoiceControls.tsx";
import type { InfoFn } from "./AnatomyView.tsx";

/** epilarynx narrowing for the singer's ring (measured: +3 to +12 dB at 2.4–3.6 kHz, adult male) */
const RING = 0.85;

/** the syllable being sung now: the tune's, or the one the held key is singing */
function syllableNow(): string | null {
  const s = useSing.getState();
  if (s.playing) return s.syllables[s.at]?.text ?? null;
  return soundingSyllable();
}

/** the syllable being sung, at the mouth */
export const singWords = mouthWords(sungNow, V.green);

/** Sing mode's lines over the face: the note, the syllable, the ring */
export const singInfo: InfoFn = (_m, _f, tele) => {
  const out: string[] = [];
  if (tele && tele.t.voicing > 0.3) out.push(`음 ${noteName(tele.t.f0)} ${tele.t.f0.toFixed(0)} Hz`);
  const syl = syllableNow();
  if (syl) out.push(`음절 ${syl}`);
  out.push(useStore.getState().artic.epilarynx >= RING - 0.05 ? "울림 켜짐" : "울림 꺼짐");
  return out;
};

function Lyrics() {
  const lyrics = useSing((s) => s.lyrics);
  const lang = useSing((s) => s.lang);
  const syllables = useSing((s) => s.syllables);
  const cursor = useSing((s) => s.cursor);
  const demo = useSing((s) => s.playing);
  const sungAt = useSing((s) => s.at);
  const setLyrics = useSing((s) => s.setLyrics);
  const setCursor = useSing((s) => s.setCursor);
  const at = demo ? sungAt : -1;
  const done = demo ? sungAt : cursor;
  const box = useRef<HTMLTextAreaElement>(null);
  const shift = useRef(false);
  useEffect(() => {
    const el = box.current!;
    // Enter goes on to the piano keys, to sing the words just written. Told by the line it would
    // break, not by its keydown: while a Hangul syllable is being composed, that one may only finish
    // the syllable. A touch keyboard has no Shift+Enter, so there it still breaks the line.
    const onBreak = (e: InputEvent) => {
      if (!["insertLineBreak", "insertParagraph"].includes(e.inputType) || shift.current || matchMedia("(pointer: coarse)").matches) return;
      e.preventDefault();
      useSing.setState({ typing: false });
      el.blur();
    };
    el.addEventListener("beforeinput", onBreak);
    return () => el.removeEventListener("beforeinput", onBreak);
  }, []);
  return (
    <div className="lyrics">
      <textarea
        ref={box}
        value={lyrics}
        onChange={(e) => setLyrics(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          // (Shift let go before a held Enter: still the same Shift+Enter)
          if (!e.repeat) shift.current = e.shiftKey;
        }}
        rows={Math.min(4, lyrics.split("\n").length)}
        lang={/[가-힣]/.test(lyrics) ? "ko" : lang}
        aria-label="부를 가사"
        placeholder="부를 가사를 입력하세요"
        title="노래하기를 누르면 이 가사를 곡에 맞춰 부릅니다. 건반은 누를 때마다 다음 글자를 부르고, 누른 채 다음 건반을 누르면 이어서 부릅니다. 띄어 쓴 “-”는 앞 글자를 다음 음까지 늘입니다. 엔터를 누르면 건반 치기로 넘어가고, 시프트+엔터는 줄을 바꿉니다."
      />
      <div className="syllables" role="group" aria-label="음절. 다음 건반이 표시된 글자를 부릅니다. 다른 글자를 고르면 거기서 시작합니다.">
        {syllables.map((s, i) => (
          <span key={i} className={`syl-wrap${s.wordEnd ? " word-end" : ""}`}>
            <button
              className={`syl${!demo && i === cursor ? " next" : ""}${i === at ? " now" : ""}${i < done ? " sung" : ""}${s.melisma ? " held" : ""}`}
              onClick={() => setCursor(i)}
              aria-current={!demo && i === cursor ? "step" : undefined}
              title={s.melisma ? "늘임표: 앞 글자를 이 음까지 늘입니다" : `“${s.text}”부터 부르기`}
            >
              {s.text}
            </button>
            {s.phraseEnd && (
              <span className="breath-mark" aria-label="숨">
                ’
              </span>
            )}
          </span>
        ))}
        {!syllables.length && <span className="dim">가사가 없으면 건반은 “아”, 노래하기는 “라”로 부릅니다.</span>}
        <Chip toggle={false} className="from-start" onClick={() => setCursor(0)} disabled={cursor === 0 && !demo}>
          처음부터
        </Chip>
      </div>
    </div>
  );
}

/** The language Latin-script words are read in. */
function LyricsLang() {
  const lang = useSing((s) => s.lang);
  const setLang = useSing((s) => s.setLang);
  const dialect = useSing((s) => s.dialect);
  const setDialect = useSing((s) => s.setDialect);
  return <LangPick value={lang} onChange={setLang} dialect={dialect} onDialectChange={setDialect} />;
}

function SongControls() {
  const source = useStore((s) => s.source);
  const setSource = useStore((s) => s.setSource);
  const epilarynx = useStore((s) => s.artic.epilarynx);
  const setArtic = useStore((s) => s.setArtic);
  const vibrato = useSing((s) => s.vibrato);
  const setVibrato = useSing((s) => s.setVibrato);
  const tempo = useSing((s) => s.tempo);
  const setTempo = useSing((s) => s.setTempo);
  const key = useSing((s) => s.key);
  const setKey = useSing((s) => s.setKey);
  return (
    <EncoderPages
      label="노래 목소리"
      pages={[
        {
          name: "노래",
          encoders: [
            { label: "떨림", value: vibrato, min: 0, max: 80, step: 1, onChange: (v) => setVibrato(Math.round(v)), format: (v) => ({ value: String(Math.round(v)), unit: "센트" }) },
            { label: "떨림 속도", value: source.vibratoRate, min: 3.5, max: 7.5, onChange: (v) => setSource({ vibratoRate: v }), format: (v) => ({ value: v.toFixed(1), unit: "Hz" }) },
            { label: "숨소리", value: source.breathiness, min: 0, max: 1, onChange: (v) => setSource({ breathiness: v }), format: (v) => ({ value: String(Math.round(v * 100)), unit: "%" }) },
            // the singer's ring narrows the tube just above the folds, adding the bright band near 3 kHz
            { label: "울림", value: epilarynx, min: 0, max: 1, onChange: (v) => setArtic({ epilarynx: v }), format: (v) => ({ value: String(Math.round(v * 100)), unit: "%" }) },
          ],
        },
        // the tune's speed and key, from the next time Sing is pressed (the plugin has no tunes: the host plays)
        ...(inPlugin
          ? []
          : [
              {
                name: "곡",
                encoders: [
                  { label: "빠르기", value: tempo, min: 0.5, max: 1.5, step: 0.05, onChange: (v: number) => setTempo(Math.round(v * 20) / 20), format: (v: number) => ({ value: String(Math.round(v * 100)), unit: "%" }) },
                  { label: "조옮김", value: key, min: -12, max: 12, step: 1, onChange: (v: number) => setKey(Math.round(v)), format: (v: number) => ({ value: (v > 0.5 ? "+" : "") + String(Math.round(v)), unit: "반음" }) },
                ],
              },
            ]),
        {
          name: "음색",
          encoders: [
            { label: "밝기", value: source.brightness, min: 0, max: 1, onChange: (v) => setSource({ brightness: v }), format: (v) => ({ value: String(Math.round(v * 100)), unit: "%" }) },
            { label: "힘", value: source.tension, min: 0, max: 1, onChange: (v) => setSource({ tension: v }), format: (v) => ({ value: String(Math.round(v * 100)), unit: "%" }) },
            { label: "거칠기", value: source.roughness, min: 0, max: 1, onChange: (v) => setSource({ roughness: v }), format: (v) => ({ value: String(Math.round(v * 100)), unit: "%" }) },
          ],
        },
      ]}
    />
  );
}

/**
 * Sing's main button: sing the lyrics to the chosen tune, or stop. A song getting ready (audio
 * starting, the dictionary loading) counts as playing: Stop cancels it, and choosing another tune
 * replaces it. Record video sings it again into a clip of the face screen (Share and Save once it's done).
 */
function SingActions() {
  const start = useStore((s) => s.start);
  const playing = useSing((s) => s.playing);
  const tune = useSing((s) => s.tune);
  const setTune = useSing((s) => s.setTune);
  const [pending, setPending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [clip, setClip] = useState<{ file: File; url: string } | null>(null);
  /** bumped by every start and stop: a start still waiting no longer counts */
  const request = useRef(0);
  /** bumped by every Record video: a clip still being finished for an earlier one isn't offered */
  const take = useRef(0);
  /** the clip recording now, if any (one at a time) */
  const recorder = useRef<Clip | null>(null);
  // the audio must be running: if it failed to start, nothing is planned and the error shows
  const ready = async () => {
    await start();
    if (!useStore.getState().started) throw new Error("no audio");
  };
  const drop = () => {
    recorder.current?.cancel();
    recorder.current = null;
    setRecording(false);
  };
  // the clip's life is the tune's run: it starts as the tune is sent (never for a start that was
  // cancelled), is saved when it's sung to the end, and goes when it's stopped from anywhere
  const sing = (id: string, record = false) => {
    typeStop();
    const n = ++request.current;
    const k = record ? ++take.current : take.current;
    drop();
    setPending(true);
    let mine: Clip | null = null;
    const hooks = !record
      ? {}
      : {
          onStart: () => {
            const face = () => document.querySelector<HTMLCanvasElement>(".screen.left canvas");
            const audio = engine.recordStream();
            if (n !== request.current || !face() || !audio) throw new Error("not recording");
            mine = recorder.current = new Clip(face, audio);
            setRecording(true);
            setClip(null);
          },
          onEnd: () => {
            const c = mine;
            if (!c || recorder.current !== c) return;
            recorder.current = null;
            setRecording(false);
            c.stop(`chimera-${id}`)
              .then((file) => take.current === k && setClip({ file, url: URL.createObjectURL(file) }))
              .catch((e) => console.warn("Record video:", e));
          },
          onStop: () => {
            if (mine && recorder.current === mine) drop();
          },
        };
    // a clip waits for the last sound (the song this one replaces) to die away, or it opens on its tail
    const go = record ? async () => (await ready(), await engine.quiet()) : ready;
    playTune(id, useStore.getState().body, go, hooks, useStore.getState().register)
      .catch(() => {})
      .finally(() => request.current === n && setPending(false));
  };
  const stop = () => {
    request.current++; // the song getting ready, if any, no longer counts
    setPending(false);
    stopSinging(); // its run's onStop drops the clip
    drop();
  };
  useEffect(() => () => void (clip && URL.revokeObjectURL(clip.url)), [clip]);
  // leaving Sing: nothing still starting may begin a clip, and one recording goes
  useEffect(
    () => () => {
      request.current++;
      take.current++;
      recorder.current?.cancel();
      recorder.current = null;
    },
    [],
  );
  const press = () => (playing || pending ? stop() : sing(tune));
  // typing Hangul, a space is a space
  const typing = useSing((s) => s.typing);
  const share = clip && typeof navigator.canShare === "function" && navigator.canShare({ files: [clip.file] });
  return (
    <ActionBar label="노래" onSpace={() => (typing ? typeSpace() : press())}>
      <PrimaryButton label="노래하기" playing={(!!playing || pending) && !recording} busy={recording ? "녹화 중…" : null} onClick={press} />
      <Menu
        label="곡"
        icon="note"
        value={tune}
        options={TUNE_MENU.map(({ tune: t, group }) => ({ value: t.id, label: t.name, group }))}
        onChange={(id) => {
          setTune(id);
          if ((playing || pending) && !recording) sing(id);
        }}
      />
      {canRecord() && (
        <Chip toggle={false} onClick={() => (recording ? stop() : sing(tune, true))} title="처음부터 다시 부르면서 얼굴을 영상으로 녹화합니다">
          {recording ? "취소" : "영상 녹화"}
        </Chip>
      )}
      {clip && share && (
        <Chip toggle={false} tone="amber" onClick={() => void navigator.share({ files: [clip.file] }).catch(() => {})}>
          공유
        </Chip>
      )}
      {clip && (
        <a className="chip" href={clip.url} download={clip.file.name}>
          저장
        </a>
      )}
    </ActionBar>
  );
}

/** Sing mode's right column: the song button, the pitch roll, the lyrics, the spectrum with the ring, the song voice, the keys. */
export function SingRight() {
  // the pronouncing dictionary for the lyrics: here rather than on the mode switch, since the app
  // opens on Sing without one
  useEffect(ensureDictionary, []);
  const ring = useStore((s) => s.artic.epilarynx >= RING - 0.05);
  const typing = useSing((s) => s.typing), typed = useSing((s) => s.typed);
  const next = useSing((s) => (s.playing ? null : (s.syllables[s.cursor]?.text ?? null)));
  return (
    <div className="right right-sing">
      {/* the plugin sings what the host plays: no tunes to sing or record */}
      {!inPlugin && <SingActions />}
      <Screen watch className="s-roll" title="음높이">
        <PianoRoll />
      </Screen>
      <Screen className="s-lyrics" title="가사" tools={inPlugin ? undefined : <><span className="keys-hint">엔터: 건반 치기로</span><LyricsLang /></>}>
        <Lyrics />
      </Screen>
      <Screen watch className="s-spec" title="스펙트럼" sub={ring ? "울림 켜짐" : ""}>
        <SpectrumView ring={ring} />
      </Screen>
      <Screen className="s-voice" title="음색 조절">
        <SongControls />
      </Screen>
      <Screen className="s-keys" title="건반" sub={typing ? typed : next ? `다음: ${next}` : ""} tools={<><KeysMode /><MidiButton /></>}>
        <Keys />
      </Screen>
    </div>
  );
}
