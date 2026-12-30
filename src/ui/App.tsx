import { lazy, Suspense, useEffect, useState } from "react";
import { useStore } from "./store.ts";
import { engine } from "../audio/AudioEngine.ts";
import { AnatomyView } from "./components/AnatomyView.tsx";
import { Menu, Segmented, Toggle } from "./components/Controls.tsx";
import { Screen } from "./components/Screen.tsx";
import { SingRight, singInfo, singWords } from "./components/SingPanel.tsx";
import type { BodyName } from "../worklet/protocol.ts";
import { BodyPad } from "./components/BodyPad.tsx";
import { useSing } from "./singing.ts";
import { chooseBody, chooseVoice, CUSTOM_NOTE, DEFAULT_NOTE, VOICE_MENU, VOICE_PRESETS, voiceChoiceOf, voiceGroupOf, type VoiceChoice } from "./voices.ts";

// three.js only loads when the 3D view is first shown; if it can't, the flat view stands in
const AnatomyView3D = lazy<typeof AnatomyView>(() =>
  import("./components/AnatomyView3D.tsx").then(
    (m) => ({ default: m.AnatomyView3D }),
    (e) => (console.error("3D view:", e), { default: AnatomyView }),
  ),
);

function TopBar() {
  const started = useStore((s) => s.started);
  const volume = useStore((s) => s.volume);
  const setVolume = useStore((s) => s.setVolume);
  const light = useStore((s) => s.lightAudio);
  const [load, setLoad] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setLoad(engine.load), 500);
    return () => clearInterval(id);
  }, []);
  return (
    <header className="topbar">
      <div className="brand">
        <span className="wordmark">Chimera</span>
        <span className="tagline">공기의 흐름을 계산해 노래하는 목소리</span>
      </div>
      <div className="topbar-right">
        <label className="volume">
          <span>음량</span>
          <input type="range" min={0} max={1} step={0.01} value={volume} onChange={(e) => setVolume(Number(e.target.value))} style={{ "--pos": `${volume * 100}%` } as React.CSSProperties} />
        </label>
        {started && (
          <span className="load" title={"소리 계산에 쓰는 처리 시간의 비율" + (light ? ". 이 기기에서는 48 kHz로 계산하기 벅차서 32 kHz로 가볍게 돌립니다. 새로고침하면 48 kHz로 다시 시도합니다." : "")}>
            엔진 부하 {Math.round(load * 100)} %{light && " · 32 kHz"}
          </span>
        )}
        <a className="plugin-link" href="https://github.com/jamesondh/chimera-vocal-synth" target="_blank" rel="noreferrer" title="Jameson Hodge의 CHIMERA (MIT 라이선스)">
          원본 CHIMERA
        </a>
      </div>
    </header>
  );
}

function ViewToggles() {
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  return (
    <div className="view-toggles">
      <Toggle label="3D" checked={view.threeD} onChange={(v) => setView({ threeD: v })} />
      <Toggle label="음압" checked={view.pressure} onChange={(v) => setView({ pressure: v })} />
      <Toggle label="공기 흐름" checked={view.particles} onChange={(v) => setView({ particles: v })} />
      <Toggle label="측정값" checked={view.calipers} onChange={(v) => setView({ calipers: v })} />
      <Toggle label="격자" checked={view.grid} onChange={(v) => setView({ grid: v })} />
    </div>
  );
}

/** The body, in the head's header: three presets and the triangle between them; below them, the voice. */
function BodyControl() {
  const body = useStore((s) => s.body);
  const register = useStore((s) => s.register);
  const source = useStore((s) => s.source);
  const vibrato = useSing((s) => s.vibrato);
  return (
    <div className="body-control">
      <div className="body-row">
        <Segmented<BodyName>
          label="몸"
          value={voiceGroupOf(body, voiceChoiceOf(body, register, source, vibrato), register)}
          onChange={chooseBody}
          options={[
            { value: "male", label: "남성" },
            { value: "female", label: "여성" },
            { value: "child", label: "어린이" },
          ]}
        />
        <BodyPad />
      </div>
      <VoiceRow />
    </div>
  );
}

/**
 * The voice presets (#184): a body and its tone in one choice, with a line saying what the choice
 * is made of. It lists every voice, whatever the body. Changed by hand (a tone control, the body),
 * it says so.
 */
function VoiceRow() {
  const body = useStore((s) => s.body);
  const register = useStore((s) => s.register);
  const source = useStore((s) => s.source);
  const vibrato = useSing((s) => s.vibrato);
  const now = voiceChoiceOf(body, register, source, vibrato);
  const options: { value: VoiceChoice | "custom"; label: string; disabled?: boolean; group?: string }[] = [{ value: "default", label: "기본 목소리" }, ...VOICE_MENU];
  if (now === null) options.unshift({ value: "custom", label: "직접 조절함", disabled: true });
  const note = now === null ? CUSTOM_NOTE : now === "default" ? DEFAULT_NOTE : VOICE_PRESETS.find((p) => p.id === now)!.note;
  return (
    <div className="voice-row">
      <Menu label="목소리" value={now ?? "custom"} options={options} onChange={(v) => v !== "custom" && chooseVoice(v)} />
      <span className="voice-note">{note}</span>
    </div>
  );
}

/** The tall left screen: the face with its overlays. No title: it shows itself. */
function LeftScreen() {
  const threeD = useStore((s) => s.view.threeD);
  const Face = threeD ? AnatomyView3D : AnatomyView;
  return (
    <Screen className="left" focus lead={<BodyControl />} label="움직이는 성도" tools={<ViewToggles />}>
      <Suspense fallback={null}>
        <Face info={singInfo} overlay={singWords} />
      </Suspense>
    </Screen>
  );
}

export function App() {
  return (
    <div className="app text-colors mode-sing">
      <TopBar />
      <main className="wall wall-sing">
        <LeftScreen />
        <SingRight />
      </main>
    </div>
  );
}
