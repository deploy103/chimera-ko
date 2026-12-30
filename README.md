# CHIMERA 한국어

가사를 넣고 건반을 누르면 한 글자씩 노래하는 웹 악기입니다. Jameson Hodge의
[CHIMERA](https://github.com/jamesondh/chimera-vocal-synth)(MIT)에서 노래(SING) 화면만 떼어
한국어로 옮겼습니다. 기준 커밋은 `4d24055`입니다. 녹음이나 AI 모델은 쓰지 않습니다. 폐, 성대,
성도, 입술을 지나는 공기의 흐름을 계산해 소리를 냅니다.

## 원본과 다른 점

- 노래 화면만 남겼습니다. Play, Speak, Bestiary, Beatbox, 듀엣, DAW 플러그인은 없습니다.
- 화면 글자를 한국어로 바꾸고 한글 글꼴(Noto Sans KR)을 함께 넣었습니다.
- 목소리를 4종에서 19종으로 늘렸습니다(`src/ui/voices.ts`).
- 기본 곡으로 본조 아리랑을 넣었습니다(`src/song/tunes.ts`).
- 가사 언어 단추(영어, 터키어, 스페인어, 핀란드어)는 원본처럼 로마자 가사에만 적용됩니다. 한글은 늘
  한국어로 읽습니다.
- 컴퓨터 키보드로 한글을 치면 치는 대로 노래합니다(`src/ui/hangul.ts`). 모음 키를 누르고 있는 동안 소리가
  이어지고, 숫자 1~0과 위아래 화살표로 음을 바꿉니다. 원본처럼 글자 키를 피아노로 쓰려면 “건반 치기”를
  고릅니다. 마지막에 고른 방식은 브라우저가 기억합니다.
- 가사 칸에서 Enter를 누르면 “건반 치기”로 넘어가 바로 그 가사를 칠 수 있습니다. 줄은 Shift+Enter로
  바꿉니다. 터치 기기에서는 Enter가 그대로 줄을 바꿉니다.
- 소리 엔진(`crates/chimera`, `crates/chimera-wasm`)은 원본 그대로입니다.

## 목소리 추가하기

`src/ui/voices.ts`의 `VOICE_PRESETS`에 한 줄을 더하면 메뉴에 나옵니다. 숫자는 차례로 힘, 숨소리,
밝기, 거칠기, 떨림 속도(Hz)이고, 마지막은 떨림 깊이(센트)입니다. `length`는 성도 길이(0.75~1.25)로,
길수록 굵은 소리가 납니다. 고친 뒤 `deploy/check-voices.sh`로 음정, 끊김, 다른 목소리와의 차이를
확인합니다.

## 실행하기

bun과 Rust(`wasm32-unknown-unknown`)가 필요합니다. 이 폴더의 `.toolchain/`에 있으면 `deploy/`의
스크립트가 그것을 씁니다.

```sh
bun install
bun run dev # http://127.0.0.1:5317/
```

## 점검과 배포

```sh
bash deploy/check.sh                          # 타입, 테스트, 빌드(dist/)
bash deploy/check-voices.sh                   # 목소리마다 렌더링해서 측정
bash deploy/deploy.sh                         # dist/를 서버에 올림
bash deploy/check-live.sh https://서버주소/   # 실제 브라우저로 확인
```

서버 주소는 `deploy/server.env`에 적습니다(형식은 `deploy/deploy.sh` 맨 위). 이 파일은 git에 올리지
않습니다.

브라우저는 HTTPS(또는 localhost)에서만 소리 엔진(AudioWorklet)을 허용합니다. `http://` 주소로 열면
소리가 나지 않으므로 서버가 HTTPS로 돌려보냅니다.

## 라이선스

[MIT](LICENSE). 함께 든 파일은 각자의 라이선스를 따릅니다: CMU 발음 사전
([CMUDICT-LICENSE.txt](public/data/CMUDICT-LICENSE.txt)), 중국어 발음
([MANDARIN-PINYIN-LICENSE.txt](public/data/MANDARIN-PINYIN-LICENSE.txt)), 글꼴([public/fonts/](public/fonts/)).
