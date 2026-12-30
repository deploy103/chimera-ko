import { type DialectPreset, type Lang } from "../../wasm/engine.ts";
import { Menu } from "./Controls.tsx";
import { Chip } from "./Screen.tsx";

const LANGS: { value: Lang; label: string }[] = [
  { value: "en", label: "영어" },
  { value: "tr", label: "터키어" },
  { value: "es", label: "스페인어" },
  { value: "fi", label: "핀란드어" },
];

const DIALECT_LABELS: { value: DialectPreset; label: string }[] = [
  { value: "neutro", label: "표준 억양" },
  { value: "rioplatense", label: "아르헨티나 억양" },
  { value: "castellano", label: "스페인 본토 억양" },
];

/** The language words in Latin script are read in (Hangul and other scripts are read by their own). */
export function LangPick(props: { value: Lang; onChange: (l: Lang) => void; dialect: DialectPreset; onDialectChange: (d: DialectPreset) => void }) {
  return (
    <div className="lang-pick" role="group" aria-label="로마자 가사를 읽는 언어">
      <span className="dim">로마자 읽기</span>
      {LANGS.map((l) => (
        <Chip key={l.value} on={props.value === l.value} onClick={() => props.onChange(l.value)} title={`로마자로 쓴 가사를 ${l.label}로 읽습니다. 한글은 늘 한국어로 읽습니다.`}>
          {l.label}
        </Chip>
      ))}
      {props.value === "es" && <Menu label="억양" value={props.dialect} options={DIALECT_LABELS} onChange={props.onDialectChange} />}
    </div>
  );
}
