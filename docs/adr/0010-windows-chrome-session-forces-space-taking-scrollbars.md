# Windows Chrome 세션은 맥 설정과 상관없이 자리를 차지하는 스크롤바로 연다

사용자는 맥에서 Safari만, Chrome은 Windows PC에서만 쓴다. 맥북은 "스크롤할 때"(오버레이) 스크롤바이고 Windows Chrome은 늘 보이며 자리를 차지하는 15~16px 스크롤바다. 그런데 Chrome 세션은 "맥의 Chrome"으로 꾸며져 있었고(맥 User-Agent), 스크롤바는 그 맥의 시스템 설정을 그대로 따랐다. 2026-12-01에 재 보니 개발 맥이 테스트 때문에 "항상"으로 바뀌어 있어 Chrome 세션이 우연히 15px 스크롤바로 떴다. 반면 문서와 ADR-0008은 "세션은 모두 오버레이라 Windows 스크롤바는 재현되지 않는다"고 적고 있었다. 맥 설정이 되돌아가면 Chrome 쪽 테스트는 아무 경고 없이 오버레이로 돈다. 그래서 Chrome 세션을 Windows Chrome으로 고정한다. 이름을 `windows-chrome`(맥북 Safari 쪽은 `macbook-safari`)으로 바꾸고, User-Agent를 Windows Chrome 값으로 바꾼다. 또 Chrome을 `.playwright/windows-chrome.sh`로 띄워 실행할 때 `-AppleShowScrollBars Always`를 주면, 맥 설정과 상관없이 늘 자리를 차지하는 스크롤바가 된다. 이 인자는 시스템 설정보다 앞서며, "항상"과 "스크롤할 때" 양쪽으로 시험해 확인했다. 기기마다 기대하는 스크롤바(Windows Chrome은 자리 차지, 맥북·iPad·iPhone은 오버레이)는 `playwright.config.mjs`에 적는다. `npm run e2e`는 테스트마다 이를 먼저 확인하고, 다르면 `Device setup:`으로 실패한다. ADR-0008의 "자리를 차지하는 스크롤바는 확인하지 않는다"는 결과를 대체한다.

## Considered Options

- **맥 시스템 설정에 기대기**: 설정 파일이 단순하지만, 결과가 그날의 맥 설정에 달리고 맥북 실사용 설정("스크롤할 때")과 충돌한다.
- **재현하지 않기(ADR-0008)**: 가장 단순하지만, v0.8.7처럼 Windows Chrome 스크롤바에서만 생기는 문제를 맥에서 확인할 길이 없다.
- **CSS로 스크롤바 폭 흉내 내기**: YouTube의 2열 경계가 실제와 달라진다(1014px에서도 2열).

## Consequences

- Chrome 경로(`/Applications/Google Chrome.app`)가 `windows-chrome.sh`에 박혀 있다. `npx playwright cli`는 설정의 `executablePath`를 현재 폴더 기준으로 풀기 때문에 저장소 루트에서 실행해야 한다.
- `windows-chrome.sh`는 맥에서만 쓴다. Windows와 Linux에서 `npm run e2e`는 그 OS에 설치된 Chrome을 찾아 그대로 띄운다. 스크롤바를 강제하지 않으므로, 자리를 차지하지 않으면 `Device setup:`으로 실패한다. `npx playwright cli`는 설정 파일을 그대로 읽으므로 맥이 아니면 환경 변수 `PLAYWRIGHT_MCP_EXECUTABLE_PATH`에 Chrome 경로를 준다.
- User-Agent와 스크롤바만 Windows이고 엔진은 맥의 Chrome이다. Windows 글꼴(맑은 고딕)과 글자 렌더링, `navigator.platform` 같은 값은 맥 그대로다.
- YouTube의 2열 경계는 스크롤바를 뺀 콘텐츠 폭 1000px이라, Windows Chrome 세션에서는 창 1014px가 1열이고 1015px부터 2열이다. 그래서 고정 시나리오의 경계 확인은 페이지 스크롤바 폭을 재서 경계를 잡는다. 오버레이 기기는 999/1000px, Windows Chrome은 1014/1015px이다.
- WebKit 세션은 맥 설정이 "항상"이어도 오버레이로 뜬다. 그래서 맥북에서 "항상"을 쓰는 경우는 재현할 수 없다. 사용자가 그 설정을 쓰지 않으므로 확인 대상이 아니다.
