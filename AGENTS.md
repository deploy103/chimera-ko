# CHIMERA 한국어

원본 [CHIMERA](https://github.com/jamesondh/chimera-vocal-synth)의 노래 화면만 떼어 낸 한국어판입니다. README를 먼저 읽습니다.

- 소리 엔진(`crates/`)은 원본 그대로 둡니다. 원본(`upstream` 원격)의 수정을 받을 때 충돌이 없어야 합니다.
- `src/ui/store.ts`, `speech.ts`, `pluginBridge.ts`에는 화면에 없는 모드의 코드가 남아 있습니다. 원본과 같은 테스트로 지키려고 둔 것입니다.
- 화면에 보이는 글자와 `title`, `aria-label`은 한국어로 씁니다. `deploy/check-live.sh`가 확인합니다.
- `src/wasm/chimera.wasm`은 빌드 결과라 git에 없습니다. `bun run wasm`으로 만듭니다.
- 저작권이 있는 가사나 악보는 넣지 않습니다.
- 고친 뒤 `deploy/check.sh`를, 목소리를 고쳤으면 `deploy/check-voices.sh`도 돌립니다.
