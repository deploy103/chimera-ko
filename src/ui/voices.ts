/**
 * Voice presets: a body (with its tract's length and the register it sings in) and the tone
 * controls the app already has (Pressed, Breathy, Bright, Rough, the vibrato's rate and Sing's
 * vibrato depth), set together from one menu. They are everyday voices to pick from, not
 * imitations of anyone (#184).
 */
import { DEFAULT_SOURCE, type VoiceSource } from "../wasm/engine.ts";
import type { BodyName } from "../worklet/protocol.ts";
import { presetOf, PRESETS, sameBody, tractLength, type BodyMix } from "./body.ts";
import { useStore } from "./store.ts";
import { DEFAULT_VIBRATO, useSing } from "./singing.ts";

/** The source values a preset sets; the rest (pitch, breath pressure, glide, fry) stay as they are. */
export type PresetTone = Pick<VoiceSource, "tension" | "breathiness" | "brightness" | "roughness" | "vibratoRate">;

export interface VoicePreset {
  id: string;
  label: string;
  /** the body chip it is listed under (Male 1 sings on a female body, but it is a male voice) */
  group: BodyName;
  /** what it is made of, in a line under the menu */
  note: string;
  body: BodyMix;
  /** the register it sings in, when it isn't its body's own */
  register?: BodyName;
  tone: PresetTone;
  /** Sing's vibrato depth on held vowels (cents) */
  vibrato: number;
  /** listed under its own heading rather than its body's */
  special?: boolean;
}

const TONE_KEYS = ["tension", "breathiness", "brightness", "roughness", "vibratoRate"] as const;

/** The app's own tone: what the body presets sing with. */
export const DEFAULT_TONE: PresetTone = {
  tension: DEFAULT_SOURCE.tension,
  breathiness: DEFAULT_SOURCE.breathiness,
  brightness: DEFAULT_SOURCE.brightness,
  roughness: DEFAULT_SOURCE.roughness,
  vibratoRate: DEFAULT_SOURCE.vibratoRate,
};

/** One preset; `tone` in TONE_KEYS' order. */
function voice(id: string, label: string, group: BodyName, note: string, body: BodyMix, tone: [number, number, number, number, number], vibrato: number, more: Pick<VoicePreset, "register" | "special"> = {}): VoicePreset {
  return { id, label, group, note, body, tone: Object.fromEntries(TONE_KEYS.map((k, i) => [k, tone[i]])) as unknown as PresetTone, vibrato, ...more };
}

/**
 * male1, female1 and female2 started from a fit of the engine to singers in ACE-Opencpop
 * (Shi et al., "Singing Voice Data Scaling-up: An Introduction to ACE-Opencpop and ACE-KiSing",
 * Interspeech 2024), then were adjusted by ear: roughness back to 0.1 and tension at most 0.6,
 * where the fit crackled. Only these aggregate numbers come from it. child1 is by ear alone: there
 * is no child singing data to fit. The rest are this edition's: set by the range each control
 * allows and checked by measurement (deploy/check-voices.sh), not fitted to any singer.
 */
export const VOICE_PRESETS: readonly VoicePreset[] = [
  // the fit's sound comes from the female folds; a male body with the same tract sounded otherwise
  voice("male1", "맑은 남성", "male", "또렷하고 떨림이 풍부함", PRESETS.female, [0.5, 0.05, 0.35, 0.1, 6.15], 27.5, { register: "male" }),
  voice("baritone", "중저음 남성", "male", "성도가 조금 긴 편, 부드럽고 낮은 울림", { ...PRESETS.male, length: 1.08 }, [0.45, 0.15, 0.2, 0.08, 5.5], 30),
  voice("bass", "동굴 저음", "male", "긴 성도, 어둡고 깊은 소리", { ...PRESETS.male, length: 1.18 }, [0.35, 0.2, 0.08, 0.12, 5], 20),
  voice("ballad", "발라드 남성", "male", "숨이 섞인 부드러운 소리", { ...PRESETS.male, length: 0.96 }, [0.4, 0.5, 0.35, 0.06, 5.6], 40),
  voice("rock", "허스키 록", "male", "힘주어 거칠게 지르는 소리", { ...PRESETS.male, length: 0.94 }, [0.8, 0.35, 0.65, 0.42, 5.8], 12),
  voice("tenor", "성악 테너", "male", "밝고 단단한 소리, 큰 떨림", { ...PRESETS.male, length: 0.92 }, [0.6, 0, 0.55, 0.05, 5.8], 70),
  voice("female1", "숨결 여성", "female", "짧은 성도, 숨소리가 많고 떨림이 옅음", { ...PRESETS.female, length: 0.877 }, [0.6, 0.8, 0.4, 0.1, 6.1], 10),
  voice("female2", "또렷한 여성", "female", "짧은 성도, 맑고 밝은 소리", { ...PRESETS.female, length: 0.818 }, [0.31, 0, 0.6, 0.1, 5.9], 20),
  voice("alto", "중저음 여성", "female", "긴 성도, 차분하고 따뜻한 소리", { ...PRESETS.female, length: 1.1 }, [0.42, 0.2, 0.18, 0.08, 5.4], 28),
  voice("jazz", "재즈 허스키", "female", "어둡고 거친 소리에 숨소리를 얹음", { ...PRESETS.female, length: 1.03 }, [0.4, 0.6, 0.22, 0.34, 5.2], 34),
  voice("diva", "파워 디바", "female", "힘 있고 밝게 뻗는 소리", { ...PRESETS.female, length: 0.92 }, [0.8, 0.05, 0.72, 0.1, 5.9], 45),
  voice("soprano", "성악 소프라노", "female", "맑은 소리, 큰 떨림", { ...PRESETS.female, length: 0.9 }, [0.45, 0, 0.45, 0.04, 5.7], 75),
  voice("whisper", "속삭임", "female", "힘을 빼고 숨으로 부르는 소리", PRESETS.female, [0.12, 1, 0.15, 0.06, 5.5], 8),
  voice("child1", "맑은 어린이", "child", "숨이 조금 섞이고 떨림이 없음", PRESETS.child, [0.5, 0.2, 0.3, 0.05, 6], 0),
  voice("rascal", "개구쟁이", "child", "힘주어 밝게 외치는 소리", { ...PRESETS.child, length: 1.08 }, [0.78, 0.1, 0.7, 0.22, 6.2], 6),
  voice("robot", "로봇", "female", "떨림도 숨소리도 없는 기계 같은 소리", { ...PRESETS.female, length: 0.96 }, [0.5, 0, 0.8, 0, 6], 0, { special: true }),
  voice("giant", "거인", "male", "가장 긴 성도, 크고 거친 소리", { ...PRESETS.male, length: 1.25 }, [0.7, 0.1, 0.05, 0.5, 4.5], 10, { special: true }),
  voice("fairy", "요정", "child", "가장 짧은 성도, 숨이 섞인 아주 작은 목소리", { ...PRESETS.child, length: 0.8 }, [0.35, 0.45, 0.8, 0.03, 6.8], 25, { special: true }),
  voice("elder", "할아버지", "male", "갈라지고 느리게 흔들리는 소리", { ...PRESETS.male, length: 1.03 }, [0.75, 0.6, 0.5, 0.8, 4], 60, { special: true }),
];

const GROUP_NAME: Record<BodyName, string> = { male: "남성", female: "여성", child: "어린이" };

/** Every voice under its heading, for the menu. */
export const VOICE_MENU = VOICE_PRESETS.map((p) => ({ value: p.id, label: p.label, group: p.special ? "특별한 목소리" : GROUP_NAME[p.group] }));

/** The menu's entries: the body's own tone, then the presets. */
export type VoiceChoice = "default" | (typeof VOICE_PRESETS)[number]["id"];

/** What the menu's line says of each choice, and of a voice changed by hand (Custom). */
export const DEFAULT_NOTE = "위에서 고른 몸의 기본 음색";
export const CUSTOM_NOTE = "손으로 조절한 상태. 목소리를 고르면 다시 맞춰집니다";

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const sameTone = (s: PresetTone, t: PresetTone) => TONE_KEYS.every((k) => near(s[k], t[k]));

/**
 * Which entry the voice is now: a preset, the body's own tone ("default"), or null (Custom: a
 * control, the body or the register changed by hand).
 */
export function voiceChoiceOf(body: BodyMix, register: BodyName | null, source: PresetTone, vibrato: number): VoiceChoice | null {
  for (const p of VOICE_PRESETS) {
    if (sameBody(body, p.body) && register === (p.register ?? null) && sameTone(source, p.tone) && near(vibrato, p.vibrato)) return p.id;
  }
  const plain = register === null && tractLength(body) === 1;
  return plain && sameTone(source, DEFAULT_TONE) && near(vibrato, DEFAULT_VIBRATO) ? "default" : null;
}

/**
 * The body chip that is lit: a preset's group (Male 1 lights Male), else the register a preset
 * left (Male 1 with a knob turned is still a male voice), else the body when it is exactly one of
 * the three (a blend from the triangle lights none).
 */
export function voiceGroupOf(body: BodyMix, choice: VoiceChoice | null, register: BodyName | null = null): BodyName | null {
  return VOICE_PRESETS.find((p) => p.id === choice)?.group ?? register ?? presetOf(body);
}

/**
 * A body chip: that body, in its own register and tract. Leaving a preset goes to the new body's
 * default voice (another body's preset tone would read as Custom); a tone of your own stays.
 */
export function chooseBody(name: BodyName): void {
  const st = useStore.getState();
  const wasPreset = VOICE_PRESETS.some((p) => p.id === voiceChoiceOf(st.body, st.register, st.source, useSing.getState().vibrato));
  st.setBody(PRESETS[name]);
  if (wasPreset) chooseVoice("default");
}

/**
 * Pick a voice: a preset sets its body, register, tone and vibrato (rebuilding the voice only if
 * the body or register changes); "default" puts the tone and vibrato back on the body chosen,
 * at its own tract length and register. Under a register a preset left (Male 1 sings on a female
 * body), the body chosen is that register's: the Male chip's Default voice is the male body.
 */
export function chooseVoice(id: VoiceChoice): void {
  const p = VOICE_PRESETS.find((v) => v.id === id);
  const st = useStore.getState();
  const body = p ? p.body : st.register ? PRESETS[st.register] : { female: st.body.female, child: st.body.child };
  const register = p?.register ?? null;
  if (!sameBody(st.body, body) || st.register !== register) st.setBody(body, register);
  useStore.getState().setSource(p ? p.tone : DEFAULT_TONE);
  useSing.getState().setVibrato(p ? p.vibrato : DEFAULT_VIBRATO);
}
