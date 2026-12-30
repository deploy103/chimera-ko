/**
 * The page in a real browser: it must be Korean, and pressing 노래하기, the keys and another voice
 * must make sound (measured at the audio output), with no console error and no text cut off.
 * Usage: bun deploy/check-live.ts <url> [screenshot dir]   (CHROMIUM: the browser to run)
 */
import { mkdirSync } from "node:fs";
import { chromium, devices, type Page } from "playwright-core";
import { initEngine } from "../tests/harness.ts";

await initEngine();
const { VOICE_PRESETS } = await import("../src/ui/voices.ts");

const url = process.argv[2] ?? "http://127.0.0.1:5318/";
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });
const failures: string[] = [];
const check = (ok: boolean, what: string, got?: unknown) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${got === undefined ? "" : `: ${JSON.stringify(got)}`}`);
  if (!ok) failures.push(what);
};

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/snap/bin/chromium",
  args: ["--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader"],
});

/** loudest RMS at the output over `ms` */
const loudest = (page: Page, ms: number) =>
  page.evaluate(async (ms) => {
    const engine = (window as unknown as { __chimeraEngine: { analyser: AnalyserNode | null } }).__chimeraEngine;
    const buf = new Float32Array(2048);
    let top = 0;
    for (const end = performance.now() + ms; performance.now() < end; await new Promise((r) => setTimeout(r, 20))) {
      if (!engine.analyser) continue;
      engine.analyser.getFloatTimeDomainData(buf);
      top = Math.max(top, Math.sqrt(buf.reduce((s, x) => s + x * x, 0) / buf.length));
    }
    return top;
  }, ms);

async function run(w: number, h: number) {
  const tag = `${w}x${h}`;
  const page = await browser.newPage({ viewport: { width: w, height: h }, ignoreHTTPSErrors: true });
  page.on("console", (m) => m.type() === "error" && failures.push(`${tag} console: ${m.text()}`));
  // a slow machine (no GPU) gets the lighter 32 kHz voice, a new engine that drops the song being sung
  let lighter = false;
  page.on("console", (m) => m.text().includes("can't keep up") && (lighter = true, console.log(`     ${tag} ${m.text()}`)));
  page.on("pageerror", (e) => failures.push(`${tag} page error: ${e.message}`));
  page.on("response", (r) => r.status() >= 400 && failures.push(`${tag} ${r.status()} ${r.url()}`));
  await page.goto(url, { waitUntil: "networkidle" });
  const shot = async (name: string) => void (shots && (await page.screenshot({ path: `${shots}/${tag}-${name}.png`, fullPage: true })));
  check(await page.evaluate(() => isSecureContext && "audioWorklet" in AudioContext.prototype), `${tag} the browser allows the voice engine`);
  check(await page.evaluate(() => document.fonts.check('500 16px "Noto Sans KR"', "가")), `${tag} the Korean font is loaded`);

  // every word on the page is Korean, but for names and units
  const english = () => page.evaluate(() => {
    const out = new Set<string>();
    const names = /chimera|cents|midi|hz|khz|3d/gi;
    const add = (t: string | null) => {
      for (const word of (t ?? "").replace(names, "").match(/[A-Za-z]{3,}/g) ?? []) out.add(word);
    };
    const it = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = it.nextNode(); n; n = it.nextNode()) if (!n.parentElement!.closest("script,style")) add(n.textContent);
    for (const el of document.querySelectorAll("[title],[aria-label],[placeholder],optgroup")) for (const a of ["title", "aria-label", "placeholder", "label"]) add(el.getAttribute(a));
    return [...out];
  });
  const foreign = async () => (await english()).filter((x) => !["Daisy", "Bell", "Jameson", "Hodge", "MIT"].includes(x));
  check((await foreign()).length === 0, `${tag} no English left`, await foreign());

  // text that doesn't fit: cut off, or the page scrolling sideways
  const cut = () =>
    page.evaluate(() => {
      const bad = [...document.querySelectorAll<HTMLElement>("button, .screen-title, .screen-sub, .enc-label, .enc-readout, .voice-note, .tagline, label")]
        .filter((e) => e.checkVisibility() && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && getComputedStyle(e).display !== "inline")
        .map((e) => e.innerText);
      const words = document.querySelector("textarea")!;
      if (words.scrollHeight > words.clientHeight + 2) bad.push("(the lyrics' last line)");
      if (document.documentElement.scrollWidth > innerWidth + 1) bad.push("(the page scrolls sideways)");
      return bad;
    });
  check((await cut()).length === 0, `${tag} nothing is cut off`, await cut());
  await shot("1-열었을 때");

  // a machine without a GPU draws the 3D head so slowly that the clicks below come late
  await page.locator(".toggle", { hasText: "3D" }).click();

  // 노래하기 sings the default song, lighting its syllables in turn
  const primary = page.locator(".act-primary");
  check((await primary.innerText()).trim() === "노래하기", `${tag} the main button`, await primary.innerText());
  await primary.click();
  await page.waitForFunction(() => document.querySelector(".syl.now"), null, { timeout: 15_000 });
  check((await loudest(page, 1500)) > 0.02, `${tag} 노래하기 makes sound`);
  if (lighter) {
    await page.waitForTimeout(1500);
    await primary.click();
    await page.waitForFunction(() => document.querySelector(".syl.now"), null, { timeout: 15_000 });
  }
  const wasLighter = lighter;
  const lit = new Set<number>();
  for (let i = 0; i < 25; i++) {
    lit.add(await page.evaluate(() => [...document.querySelectorAll(".syl")].findIndex((e) => e.classList.contains("now"))));
    await page.waitForTimeout(100);
  }
  check(lit.size >= 3, `${tag} the syllables light in turn`, [...lit]);
  await shot("2-노래하는 중");
  if (lighter && !wasLighter) await primary.click(); // dropped just now: sing again
  check((await primary.innerText()).trim() === "정지", `${tag} the button stops while singing`, await primary.innerText());
  await primary.click();
  await page.waitForTimeout(1200);
  check((await loudest(page, 300)) < 0.003, `${tag} 정지 stops it`);

  // Hangul typed is sung as it is typed: ㅇ, then ㅏ for as long as it is down
  await primary.blur();
  const heard = () => page.locator(".s-keys .screen-sub").innerText();
  const pitch = () => page.evaluate(() => (window as unknown as { __chimeraEngine: { latest: { t: { f0: number } } } }).__chimeraEngine.latest.t.f0);
  await page.keyboard.down("KeyD");
  await page.keyboard.down("KeyK");
  await page.keyboard.up("KeyD");
  await page.waitForTimeout(2500);
  const held = await loudest(page, 400), low = await pitch();
  await page.keyboard.press("Digit5");
  await page.waitForTimeout(500);
  const high = await pitch();
  await shot("2-한글 치기");
  await page.keyboard.up("KeyK");
  await page.waitForTimeout(900);
  const after = await loudest(page, 300);
  check(held > 0.02 && after < held * 0.03 && (await heard()) === "아", `${tag} ㅇㅏ held sounds, let go stops`, { held, after, text: await heard() });
  check(Math.abs(high / low - 1.498) < 0.05, `${tag} 5 moves it from do to sol`, [low, high]);
  await page.keyboard.press("Space");
  const type = async (keys: string) => {
    let last = "";
    for (const k of keys) {
      // as people type: the next key goes down before the last one is up
      // (one key twice has to come up first)
      if (last === `Key${k}`) await page.keyboard.up(last);
      await page.keyboard.down(`Key${k}`);
      if (last && last !== `Key${k}`) await page.keyboard.up(last);
      last = `Key${k}`;
      await page.waitForTimeout(110);
    }
    return last;
  };
  const final = await type("DKSSUDGKTPDY");
  const typing = await loudest(page, 200);
  await page.keyboard.up(final);
  await page.waitForTimeout(400);
  check(typing > 0.02 && (await heard()) === "아 안녕하세요" && (await primary.innerText()).trim() === "노래하기", `${tag} 안녕하세요 is sung as typed, and a space starts no song`, await heard());
  // a space straight after a coda keeps it, and leaves nothing sounding
  await page.keyboard.press("Space");
  await page.keyboard.up(await type("DKSSUD"));
  await page.keyboard.press("Space");
  await page.waitForTimeout(900);
  const rest = await loudest(page, 300);
  check((await heard()).trim() === "아 안녕하세요 안녕" && rest < 0.003, `${tag} 안녕 and a space keeps the ㅇ, then rests`, { text: await heard(), rest });
  await page.getByRole("button", { name: "건반 치기" }).click();

  // the player's own words, a syllable to each key: the screen's and the computer's
  await page.locator("textarea").fill("안녕 반가워");
  check((await page.locator(".syl").allInnerTexts()).join("") === "안녕반가워", `${tag} typed words become syllables`);
  await page.locator("textarea").blur();
  const next = () => page.locator(".syl.next").innerText();
  const key = page.locator(".key.white").nth(4);
  await key.scrollIntoViewIfNeeded();
  const b = (await key.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.85);
  await page.mouse.down();
  const byMouse = await loudest(page, 600);
  await page.mouse.up();
  check(byMouse > 0.02 && (await next()) === "녕", `${tag} a key on the screen sings 안`, { level: byMouse, next: await next() });
  await page.keyboard.down("g");
  const byKey = await loudest(page, 600);
  await page.keyboard.up("g");
  check(byKey > 0.02 && (await next()) === "반", `${tag} the computer's G key sings 녕`, { level: byKey, next: await next() });

  // Enter in the lyrics goes to the piano keys, Shift+Enter breaks the line, and the way to play is kept
  const words = page.locator("textarea");
  const mode = async () => ((await page.getByRole("button", { name: "건반 치기" }).getAttribute("aria-pressed")) === "true" ? "건반" : "한글");
  const inWords = () => words.evaluate((e) => document.activeElement === e);
  const reload = async () => {
    await page.reload({ waitUntil: "networkidle" });
    await page.locator(".toggle", { hasText: "3D" }).click();
    return mode();
  };
  const before = await words.inputValue();
  const piano = await reload();
  await page.getByRole("button", { name: "한글 치기" }).click();
  const hangul = await reload();
  check(piano === "건반" && hangul === "한글", `${tag} the way to play is kept over a reload, either one`, [piano, hangul]);
  check(before === "안녕 반가워" && (await words.inputValue()) === before, `${tag} so are the words`, await words.inputValue());
  // a silent ㅇ starts the audio of the page just loaded
  await page.keyboard.press("KeyD");
  await page.waitForTimeout(2500);
  await words.fill("나는");
  await words.press("End");
  await page.keyboard.down("Shift");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Shift");
  await page.keyboard.down("Enter"); // held on: it repeats
  await page.keyboard.up("Enter");
  check((await words.inputValue()) === "나는\n\n" && (await inWords()) && (await mode()) === "한글", `${tag} Shift+Enter breaks the line and stays, Shift let go first too`, [await words.inputValue(), await mode()]);
  // an input method composing 해: its own Enter only finishes the syllable
  await words.fill("사랑");
  await words.press("End");
  const ime = await page.context().newCDPSession(page);
  await ime.send("Input.imeSetComposition", { text: "해", selectionStart: 1, selectionEnd: 1 });
  // (the key is named either way, by the system)
  for (const key of ["Process", "Enter"]) await ime.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code: "Enter", windowsVirtualKeyCode: 229 });
  const composing = [await words.inputValue(), await inWords(), await mode()];
  await ime.send("Input.insertText", { text: "해" });
  await words.press("Enter");
  check(composing.join() === "사랑해,true,한글" && (await words.inputValue()) === "사랑해" && !(await inWords()) && (await mode()) === "건반", `${tag} Enter goes to the keys, not while 해 is being composed`, [composing, await words.inputValue(), await mode()]);
  const sung: string[] = [];
  let quietest = 1;
  for (const k of ["KeyA", "KeyS", "KeyD"]) {
    await page.keyboard.down(k);
    await page.waitForTimeout(150);
    sung.push(await page.evaluate(() => document.querySelector(".key.down")?.getAttribute("aria-label") + " " + document.querySelectorAll(".syl.sung").length));
    quietest = Math.min(quietest, await loudest(page, 400));
    await page.keyboard.up(k);
  }
  check(quietest > 0.02 && sung.join() === "음 60 1,음 62 2,음 64 0", `${tag} then A S D sing 사랑해 on do re mi`, { sung, quietest });

  // the computer's keys play like a piano: A S D are do re mi, whether the keyboard is in Hangul
  // (the event then says ㅁ, or Process) or not, and each is written on its key on the screen
  const playing = () => page.locator(".key.down").evaluateAll((ks) => ks.map((k) => `${k.getAttribute("data-key")} ${k.getAttribute("aria-label")}`).join());
  const typed = (type: string, code: string, key: string) => page.evaluate(([t, code, key]) => document.body.dispatchEvent(new KeyboardEvent(t, { code, key, bubbles: true, cancelable: true })), [type, code, key]);
  const pressed: string[] = [];
  for (const [code, key] of [["KeyA", "a"], ["KeyS", "ㄴ"], ["KeyD", "Process"]]) {
    await typed("keydown", code, key);
    await page.waitForTimeout(100);
    pressed.push(await playing());
    await typed("keyup", code, key);
  }
  await page.waitForTimeout(100);
  check(pressed.join() === "A 음 60,S 음 62,D 음 64" && (await playing()) === "", `${tag} A S D play do re mi, in Hangul too`, pressed);
  await typed("keydown", "KeyF", "ㄹ");
  const inHangul = await loudest(page, 600);
  await typed("keyup", "KeyF", "ㄹ");
  check(inHangul > 0.02, `${tag} a key sounds with the keyboard in Hangul`, inHangul);

  // every voice: picked from the menu, named with its description, and heard
  const menu = page.locator(".voice-row select");
  await menu.click();
  await menu.selectOption("alto");
  await page.keyboard.down("g");
  await page.waitForTimeout(200);
  check((await playing()) === "G 음 67", `${tag} the keys play right after a voice is picked with the mouse`, await playing());
  await page.keyboard.up("g");
  const voices = await menu.evaluate((s: HTMLSelectElement) => [...s.options].filter((o) => !o.disabled).map((o) => ({ value: o.value, label: o.text })));
  check(voices.length === 20, `${tag} voices in the menu`, voices.length);
  const silent: string[] = [], lost: string[] = [], wrong: string[] = [];
  for (const v of w > 1000 ? voices : voices.slice(-2)) {
    await menu.selectOption(v.value);
    await page.waitForTimeout(250);
    await page.keyboard.down("g");
    if ((await loudest(page, 500)) < 0.01) silent.push(v.label);
    await page.keyboard.up("g");
    if ((await menu.inputValue()) !== v.value) lost.push(v.label);
    // the body the engine says it is singing with
    const body = VOICE_PRESETS.find((p) => p.id === v.value)?.body;
    const sung = await page.evaluate(() => (window as unknown as { __chimeraEngine: { latest: { body: unknown } } }).__chimeraEngine.latest.body);
    if (body && !Bun.deepEquals(sung, body)) wrong.push(v.label);
    if (v.value === "giant") await shot("3-거인");
  }
  check(!silent.length, `${tag} every voice sounds`, silent);
  check(!lost.length, `${tag} every voice stays picked`, lost);
  check(!wrong.length, `${tag} the engine sings with each voice's body`, wrong);
  await shot("4-목소리 바꾼 뒤");
  await page.getByRole("button", { name: "음색", exact: true }).click();
  check((await cut()).length === 0, `${tag} nothing is cut off on the 음색 page`, await cut());
  await shot("5-음색");

  // Latin letters are read in the language chosen, with every choice in Korean and on the screen
  await page.getByRole("button", { name: "스페인어", exact: true }).click();
  await page.locator("textarea").fill("hola 안녕");
  check((await page.locator(".syl").allInnerTexts()).join("|").toLowerCase() === "ho|la|안|녕", `${tag} 스페인어 reads Latin letters, Hangul stays Korean`, await page.locator(".syl").allInnerTexts());
  check((await foreign()).filter((x) => x !== "hola").length === 0 && (await cut()).length === 0, `${tag} 스페인어: Korean, nothing cut off`, [await foreign(), await cut()]);
  await shot("6-스페인어");

  // no lyrics: the tune is still sung
  await page.locator("textarea").fill("");
  await page.locator("textarea").blur();
  await primary.click();
  check((await loudest(page, 2500)) > 0.01, `${tag} 노래하기 without lyrics makes sound`);
  check((await foreign()).length === 0, `${tag} no English without lyrics`, await foreign());
  await shot("7-가사 없이");
  await page.close();
}

await run(1440, 900);
await run(390, 844);

// a touch keyboard has no Shift+Enter: there Enter breaks the line
const phone = await (await browser.newContext({ ...devices["Pixel 7"], ignoreHTTPSErrors: true })).newPage();
await phone.goto(url, { waitUntil: "networkidle" });
await phone.locator("textarea").fill("사랑");
await phone.locator("textarea").press("End");
await phone.locator("textarea").press("Enter");
const broken = await phone.locator("textarea").inputValue();
check(broken === "사랑\n" && (await phone.getByRole("button", { name: "한글 치기" }).getAttribute("aria-pressed")) === "true", "touch: Enter breaks the line and stays", broken);
await browser.close();
for (const f of failures) console.log("FAIL", f);
process.exit(failures.length ? 1 : 0);
