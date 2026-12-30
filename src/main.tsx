/**
 * Entry: load the engine (wasm) first — UI modules call into it as they load (Sing mode builds
 * its syllables at import time) — then import and render the app. A failed load can be retried.
 */
import "./ui/styles.css";
import { initChimera } from "./wasm/chimera.ts";

const root = document.getElementById("root")!;

async function boot(): Promise<void> {
  try {
    await initChimera();
    const { mount } = await import("./ui/mount.tsx");
    await mount(root);
  } catch (err) {
    console.error(err);
    root.replaceChildren();
    const box = document.createElement("div");
    box.className = "boot-error";
    const msg = document.createElement("p");
    msg.textContent = "목소리 엔진을 불러오지 못했습니다. 연결을 확인하고 다시 시도해 주세요. 계속 안 되면 페이지를 새로고침하세요.";
    const retry = document.createElement("button");
    retry.className = "primary";
    retry.textContent = "다시 시도";
    retry.onclick = () => void boot();
    box.append(msg, retry);
    root.append(box);
  }
}

void boot();
