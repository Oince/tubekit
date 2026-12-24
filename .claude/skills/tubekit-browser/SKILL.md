---
name: tubekit-browser
description: npx playwright cli와 npm run e2e로 YouTube에서 Tubekit 빌드를 브라우저로 다루는 방법. 자동 테스트 실행(기기별, 이전 빌드, 장면 스크린샷), 기기별 설정 파일로 세션 열기, 빌드 주입과 이전 빌드 넣기, 화면 너비·다크 모드·스크롤바 조건 만들기, 마우스·터치 조작과 광고 건너뛰기, 스크린샷과 동영상(mp4 변환, 좌우 붙이기), 작업 후 정리. Tubekit을 브라우저로 재현하거나 확인하려고 세션을 열거나 e2e를 돌리기 전에 읽는다.
---

# Tubekit 브라우저 다루기

`npm run e2e`(자동 테스트)와 `npx playwright cli`(손으로 하는 조작)로 YouTube에서 Tubekit을 브라우저로 다루는 방법이다. `npx playwright cli` 명령 사용법은 `playwright-cli` 스킬이나 `npx playwright cli <명령> --help`를 본다.

## 자동 테스트 실행

- `npm run e2e`는 실시간 youtube.com을 상대로 `e2e/`의 YouTube 가정 확인과 고정 검증 시나리오를 돈다. `npm test`와 따로 돌고 분 단위로 걸린다. 설정은 `playwright.config.mjs`이고, 기기 조건은 아래 "세션 열기"의 `.playwright/` JSON을 읽어 프로젝트 5개(`windows-chrome`, `macbook-safari`, `ipad-landscape`, `ipad-portrait`, `iphone`)를 만든다.
- 특정 기기만: `npm run e2e -- --project=ipad-landscape`. 특정 파일만: `npm run e2e -- e2e/right-rail-comments.spec.js`. 둘 다 함께 줄 수 있다.
- 주입하는 빌드는 기본이 저장소의 `tubekit.user.js`다. 이전 빌드로 돌리려면 `TUBEKIT_BUILD=<이전 빌드 경로> npm run e2e`. 이전 빌드는 아래 예시처럼 `git show`로 만든다. 코드를 고쳤으면 `npm run build`를 먼저 한다.
- 장면 스크린샷은 `TUBEKIT_SHOTS` 폴더에 남는다(기본 `test-results/shots`). 수정 전후 비교는 폴더를 나눠 두 번 돌린다. 같은 장면은 두 폴더에서 같은 상대 경로가 된다.

```sh
S=<스크래치패드>
git show <이전 커밋>:tubekit.user.js > $S/before.user.js
TUBEKIT_BUILD=$S/before.user.js TUBEKIT_SHOTS=$S/before npm run e2e
TUBEKIT_SHOTS=$S/after npm run e2e
```

- 자동 재시도는 꺼져 있다. 실패하면 아래 "실패 처리"를 따른다.

### 실패 처리

- YouTube 탓은 봇 확인 화면, 광고 시간 초과, 네트워크, 일시적 화면 실험처럼 다시 돌리면 사라질 수 있는 환경 문제다. 테스트는 이런 실패를 `YouTube environment:`로 시작하는 메시지로 낸다. 한 번 더 돌린 뒤 보고한다. 통과하면 통과로 보고하되 처음 실패한 원인을 함께 적는다. 또 실패하면 "검증하지 못함"으로 원인과 근거(화면, 기록)를 붙여 보고한다.
- `Device setup:`으로 시작하는 실패는 세션이 기기 조건(스크롤바 등)대로 뜨지 않은 것이다. 다시 돌려도 사라지지 않으므로 `.playwright/`나 `playwright.config.mjs`를 고친다.
- `YouTube가 아이콘 줄 화면을 도입한 것으로 보임`은 고장이 아니라 알림이다. 새 방문 3번이 모두 아이콘 줄 화면이면 일부러 실패한다. 고치거나 테스트를 완화하지 말고 사용자에게 알린다. 로그인한 기기에서도 보이는지 사용자가 확인하면 댓글 패널을 드랍하기로 정해 두었다. 이 실패만 있으면 작업 자체는 완료로 보고한다.
- YouTube가 구조를 바꿔 가정이 깨진 것은 다시 돌려도 사라지지 않고 Tubekit이 따라가야 하므로 Tubekit 탓으로 분류한다. AGENTS.md "소스 구조와 기능 추가"의 셋을 함께 고치는 규칙을 따른다.

## 세션 열기

- 기기별 설정 파일은 `.playwright/`에 기기 이름으로 있다(`iphone.json`, `ipad-landscape.json`, `macbook-safari.json` 등). 화면 크기·User-Agent·터치 같은 조건은 각 파일에 들어 있다.
- 세션은 기기 설정 파일을 주어 이름을 붙여 연다. 예: `npx playwright cli -s=safari open --config=.playwright/macbook-safari.json "<영상 주소>"`. 설정 파일 없이 열지 않는다. 명령은 저장소 루트에서 실행한다(`windows-chrome.json`의 Chrome 경로가 저장소 루트 기준이다).
- 세션은 기본으로 화면 없이(headless) 뜨고 프로필은 메모리에만 있다. 확장이 없어 AdGuard 설치본(실사용용 GitHub 배포본)이 적용되지 않는다. AdGuard 설정은 건드리지 않는다.
- `windows-chrome.json`은 맥에 설치된 시스템 Chrome을 Windows Chrome처럼 연다. User-Agent를 Windows Chrome 값으로 고정해 두었다. 화면 없는 Chrome의 기본 값(`HeadlessChrome`)이면 YouTube가 라이브 채팅에 "이전 버전의 브라우저" 안내를 띄운다. Chrome 버전이 크게 오르면 이 값도 맞춘다. Chrome은 `.playwright/windows-chrome.sh`를 거쳐 띄워 스크롤바를 고정한다(아래 "화면 조건 만들기").
- Safari 자리(맥북·iPad·iPhone) 설정은 Playwright WebKit을 쓴다. WebKit은 Safari 엔진이지만 실제 Safari와 같지 않고, 터치를 켠 설정에서도 `navigator.maxTouchPoints`는 0이다.
- `run-code`에 긴 코드를 줄 때는 `--filename`으로 파일을 넘기고, 값만 받을 때는 `--raw`를 붙인다.

## 스크립트 주입

- 설정 파일의 `initPage`(`.playwright/tubekit.cjs`)가 탭을 열 때 저장소의 `tubekit.user.js`를 읽어, 그 탭의 모든 문서에 페이지 시작 시점에 주입한다. 손으로 주입하지 않으므로 같은 페이지에 두 벌이 실행되지 않는다. 의심되면 `#tubekit-styles`가 하나인지 본다.
- Playwright의 주입은 문서 뼈대(`<html>`)가 생기기도 전에 실행되어 유저스크립트 관리자보다 이르다. 그래서 `tubekit.cjs`는 뼈대가 생긴 뒤 빌드를 실행하도록 감싼다.
- 빌드는 세션을 열 때 읽는다. `npm run build` 뒤에는 세션을 닫고 다시 연다.
- 수정 전 화면처럼 다른 빌드를 넣으려면 환경변수로 경로를 준다. 예: `TUBEKIT_BUILD=<이전 빌드 경로> npx playwright cli -s=before open --config=...`. 이전 빌드는 "자동 테스트 실행"의 예시처럼 만든다.
- `src/`의 개별 모듈은 주입하지 않는다.

## 화면 조건 만들기

- 너비는 `resize <너비> <높이>`로 바꾼다.
- 다크 모드는 `set-color-scheme dark` 뒤 `reload`해야 YouTube 화면에 반영된다. 되돌릴 때는 `clear-color-scheme` 뒤 `reload`한다.
- 스크롤바는 기기 설정 파일이 정한다. `windows-chrome`은 맥의 "스크롤 막대 보기" 설정과 상관없이 늘 자리를 차지하는 15px 스크롤바로 뜬다. 실제 Windows PC의 Chrome(158)도 늘 보이며 자리를 차지하는 15~16px 스크롤바다(2026-12-01 확인). 나머지(WebKit) 세션은 맥 설정과 상관없이 오버레이로 뜬다.
- 손으로 연 세션은 `npm run e2e`와 달리 스크롤바가 기기에 맞는지 자동으로 확인하지 않는다. 의심되면 `overflow:scroll` 요소의 `offsetWidth - clientWidth`를 재 본다.
- 아이콘 줄 화면은 일부 새 방문에만 나온다(2026-12-24에 49번 중 4번). 실험 플래그를 바꿔서는 켜지지 않는다. 새 방문을 반복해 나온 방문의 쿠키를 `state-save`로 저장하고 `state-load`로 다시 쓰면 고정된다. 표시는 `ytd-watch-flexy[show-fixed-side-menu]`다.
- 모바일 화면(`m.youtube.com`)은 `iphone.json`으로 연다. User-Agent가 세션을 열 때부터 들어가므로 YouTube가 바로 모바일 페이지를 내려준다.

## 페이지 조작

- YouTube에 로그인하지 않는다.
- 쿠키·동의 팝업이 뜨면 필수가 아닌 항목은 거부한다.
- `click`은 실제 마우스 입력이다. 요소는 스냅숏 ref(`snapshot`·`find`로 찾음), CSS 셀렉터, Playwright 로케이터로 고른다. iframe(라이브 채팅 등) 안의 요소도 스냅숏 ref로 누를 수 있다.
- 터치는 `click`이 아니라 `run-code`에서 `locator.tap()`으로 보낸다. 예: `page.getByRole('tab', { name: '관련 동영상' }).tap()`. iframe 안은 `page.frameLocator('#chatframe')`로 들어간다.
- 광고가 재생되면 건너뛰기 버튼(`.ytp-skip-ad-button`, `.ytp-ad-skip-button-modern` 등)이 나타나는 즉시 누른다. YouTube는 실제 입력이 아닌 클릭을 무시하므로 `eval` 안의 `element.click()`으로는 넘어가지 않는다. `npx playwright cli click`이나 `run-code`의 `locator.click()`으로 누른다.
- 스크린샷은 `screenshot --filename=<절대 경로>`로 저장소 밖(스크래치패드 등)에도 바로 저장된다.

## 수정 전후 비교

- 고정 시나리오는 "자동 테스트 실행"의 예시처럼 이전 빌드와 수정 빌드로 각각 돌려 장면 스크린샷을 남긴다. 매번 동영상을 남기지는 않는다.
- 동영상은 이번 작업에서 실제로 고친 장면에만 전후 비교용으로 남긴다. 바뀐 것이 움직임·전환(탭 전환, 영상 이동, 스크롤 위치 복원, 터치 반응, 깜빡임)이면 동영상, 멈춘 화면의 배치·색이면 스크린샷을 쓰고, 어느 쪽을 골랐는지와 그 이유를 보고에 밝힌다. 동영상은 `npx playwright cli`로 찍어 `ffmpeg`로 맥에서 열리는 mp4로 바꾸고, 가능하면 이전·수정 두 편을 좌우로 나란히 붙인 한 편으로 만든다(명령은 아래 "동영상 찍기").
- 스크린샷은 차이가 작으면 해당 부분을 잘라 확대한 사진도 함께 준다.

## 동영상 찍기

- 세션이 열린 상태에서 `npx playwright cli -s=<세션> video-start <절대 경로>.webm`으로 시작하고 `video-stop`으로 끝낸다. 파일은 webm이다. 화면 크기는 기본으로 800x800 안에 맞춰지므로 필요하면 `--size 1280x720`을 준다(`--fps`도 있다).
- 터치 반응을 보일 때는 `video-show-actions`를 켠다. 조작마다 이름 표시가 화면에 겹친다. 그 밖의 옵션은 `playwright-cli` 스킬을 본다.
- 이전·수정 빌드는 세션을 따로 열어(`TUBEKIT_BUILD`) 같은 조작을 같은 순서로 찍는다.
- 맥에서 열리는 mp4로 바꾼다. 가로·세로가 홀수이면 인코딩이 실패하므로 `pad`를 붙인다.

```sh
ffmpeg -y -i before.webm -vf "pad=ceil(iw/2)*2:ceil(ih/2)*2" -c:v libx264 -pix_fmt yuv420p -movflags +faststart -an before.mp4
ffmpeg -y -i after.webm -vf "pad=ceil(iw/2)*2:ceil(ih/2)*2" -c:v libx264 -pix_fmt yuv420p -movflags +faststart -an after.mp4
```

- 이전(왼쪽)·수정(오른쪽) 두 편을 좌우로 붙인 한 편으로 만든다. 두 영상의 높이가 같아야 하므로 같은 조건으로 찍는다.

```sh
ffmpeg -y -i before.mp4 -i after.mp4 -filter_complex "[0:v][1:v]hstack=inputs=2" -c:v libx264 -pix_fmt yuv420p -movflags +faststart side-by-side.mp4
```

## 작업 후 정리

- 작업이 끝나면 `npx playwright cli close-all`로 연 세션을 모두 닫고, `npx playwright cli list`로 남은 세션이 없는지 확인한다. 사용자의 Chrome은 건드리지 않는다.
- 스냅숏·콘솔 기록이 쌓이는 저장소 안 `.playwright-cli/`는 `trash`로 지운다.
- `npm run e2e`를 돌렸다면 실행 산출물 `test-results/`와 `playwright-report/`도 `trash`로 지운다. 둘 다 git에서 제외되어 있다. 보고에 쓸 스크린샷은 `TUBEKIT_SHOTS`를 스크래치패드로 주어 그쪽에 남겼는지 먼저 확인한다.
- 그 밖에 띄운 보조 프로세스도 종료한다.
