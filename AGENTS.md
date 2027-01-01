# AGENTS.md

응답과 문서는 한국어로 쓴다. 기능을 가리키는 말은 `GLOSSARY.md`를, 결정의 이유는 `docs/adr/`를 따른다(`docs/agents/domain.md` 참고).

## 프로젝트

Tubekit은 사용자 혼자 쓰는 YouTube 편의 기능 모음이다. `src/`를 빌드한 `tubekit.user.js`가 배포물이며 git에 함께 커밋한다. 직접 고치지 않는다.

- `npm run build`: 배포물을 만든다. `src/`를 고치면 반드시 돌린다.
- `npm test`: 흉내 낸 YouTube에서 `src/`를 시험하고, 배포물이 최신 빌드인지 확인한다.
- `npm run e2e`: 실시간 YouTube에서 YouTube 가정과 배포물의 기본 흐름을 확인한다(ADR-0009).

## 사용 환경

| 기기 | 브라우저와 화면 | `.playwright/` 설정 = e2e 프로젝트 |
|---|---|---|
| iPhone 17 Pro | Safari, `m.youtube.com`, 터치 | `iphone` |
| iPad Pro 11인치 | Safari, 데스크톱 화면, 터치. 가로는 2열, 세로는 1열 | `ipad-landscape`, `ipad-portrait` |
| 맥북 | Safari, 오버레이 스크롤바 | `macbook-safari` |
| Windows PC | Chrome, 자리를 차지하는 스크롤바 | `windows-chrome` |

맥의 Chrome은 확인 대상이 아니다. 화면 너비나 2열 화면에 닿는 변경은 iPad 가로·세로와 2열 경계(스크롤바를 뺀 폭 1000px) 양쪽을 확인한다.

## 코드 규칙

- 기능끼리 import하지 않는다. 두 기능 이상이 실제로 쓰는 코드만 모듈 단위로 `src/core/`에 둔다.
- YouTube 플레이어 내부는 `src/core/youtube.js` 어댑터로만 건드린다.
- 페이지에 붙이는 id·클래스·CSS 변수는 `tubekit-<기능 id>-` 접두어를 쓴다. 댓글 패널만 예전 접두어 `tubekit-`를 유지한다.
- 코드와 설정 파일에 주석을 쓰지 않는다. 빌드가 만드는 UserScript 헤더는 예외다.

## 테스트 규칙

- 버그의 회귀 테스트는 Vitest에 둔다. e2e에는 기본 흐름만 두고, 광고 없이 전체 5분을 넘으면 보태기 전에 사용자에게 묻는다.
- YouTube가 바뀌어 흉내와 어긋나면 코드, Vitest의 흉내, 깨진 e2e 테스트를 같은 작업에서 고친다.
- `npm test`는 실제 화면이 깨져도 통과한다. 화면에 닿는 변경은 `npm run e2e`나 브라우저로 확인해야 완료다.
- 터치 기기의 문제는 마우스 클릭이 아니라 실제 터치(`npx playwright cli`의 `run-code`에서 `locator.tap()`)로 재현한다.

## 버전, 문서, git

- 동작이 바뀌면 `package.json`의 `version`을 올리고 다시 빌드한다. 버전이 올라야 설치된 유저스크립트가 업데이트된다.
- 마이너 버전은 `src/features/`에 새 기능이 하나 늘 때만 올린다. 이미 있는 기능에 무언가를 더하거나 고치는 것은 패치 버전을 올린다.
- 기능이나 적용 범위가 바뀌면 README 표도 고친다.
- 작업은 `main`에서 만든 `<feat|fix|refactor|docs|chore>/<짧은-영어-설명>` 브랜치에서 한다.
- 병합은 사용자가 요청할 때만 한다. 문서만 바뀐 경우가 아니면 `npm test` 통과를 확인하고 로컬 `main`에 스쿼시 병합한 뒤 브랜치를 지우고, 바로 원격 `main`에 푸시한다.

## 대화 수준

사용자는 설계 방향을 정하는 아키텍트이고 이 기술 스택은 생소하다. 질문, 설명, 보고 등 모든 대화를 이 수준에 맞춘다. 스택 용어 대신 일반 소프트웨어 언어로 설계와 동작을 이야기하고, 구현 세부는 사용자가 물을 때만 꺼낸다. 설계와 화면 동작이 바뀌는 결정은 묻고, 구현은 알아서 정한다.
