# Tubekit

YouTube를 쓰면서 불편했던 점을 고치는 개인용 유저스크립트입니다.

설치·업데이트 주소:

```text
https://raw.githubusercontent.com/Oince/tubekit/main/tubekit.user.js
```

## 기능

| 기능 | 하는 일 | 데스크톱·iPad | 모바일 웹 | 다른 사이트에 넣은 영상 |
|---|---|:-:|:-:|:-:|
| 오른쪽 댓글 패널 | 오른쪽 열을 `댓글 \| 관련 동영상` 탭으로 바꿉니다. | O | | |
| 쇼츠를 영상 화면에서 열기 | 쇼츠를 `/watch` 화면에서 엽니다. | O | O | |
| 최고 화질 자동 선택 | 4K까지 가장 높은 화질로 바꿉니다. | O | O | O |
| 영상 회전 | 플레이어의 회전 버튼으로 90°씩 돌립니다. | O | | |
| 백그라운드 재생 | Safari를 나가거나 화면을 잠가도 이어 듣습니다. | | O | |
| 모바일 채팅 | 생방송의 채팅과 지난 방송의 채팅 다시보기를 영상 아래에 엽니다. | | O | |
| 모바일 댓글 보강 | 댓글창에서 인기순과 최신순을 고르고, 외국어 댓글을 번역하고, 댓글의 GIF를 보고, 답글을 대화별로 묶어 봅니다. 번역은 로그인했을 때 나옵니다. | | O | |

## 개발

macOS, Windows, Linux에서 같은 명령을 씁니다. Node.js 22.13 이상(22.x), 24.x, 26 이상 중 하나가 필요합니다.

```bash
npm ci
npm run build
npm test
```

실시간 YouTube 확인(`npm run e2e`)에는 Google Chrome과 Playwright WebKit이 더 필요합니다. Chrome은 직접 설치하고, WebKit은 아래 명령으로 받습니다. Linux에서는 끝에 `--with-deps`를 붙입니다.

```bash
npx playwright install webkit
```
