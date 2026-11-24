# P3 브라우저 확인 기록

검증일: 2026-11-13. 사용자 설치본을 읽는 별도 서버 `127.0.0.1:4174`와 격리 캐시 `cache/p3-browser-qa-20261113/runtime`을 사용했다. 기존 사용자 서버는 종료하거나 교체하지 않았다. 테스트 서버는 확인을 마친 뒤 종료했다.

실제 조작한 브라우저는 Codex 인앱 브라우저이며, 기록된 UA는 Windows의 Chromium 157이다. Firefox 자동 조작은 앞선 환경의 URL 정책 지원 제한 때문에 수행하지 않았고 iPhone Safari 실기기도 사용하지 않았다. 아래 결과는 해당 두 브라우저의 합격을 뜻하지 않는다.

## 실제 화면에서 확인한 결과

| 대상 | 관측 결과 |
| --- | --- |
| `en00_helmet.bnc` | 68정점/132삼각형의 선 모델이 실제 표시됐다. 드래그 뒤 투영이 바뀌었다. 원작 재질·골격·애니메이션은 포함하지 않는다. |
| 렌더링 | 자동 회전 중 안정 구간에서 약120회/초 rAF가 관측됐다. 별도30/60 제한은 없다. 중지 후 `data-rendered-frames=1071`이 다음 관측에서도 그대로여서 유휴 상태의 추가 렌더링이 멈췄음을 확인했다. 전체 게임 벤치마크는 아니다. |
| 화질 | native DPR1.5에서 원본394×264 → 고화질591×396을 확인했다. 데스크톱 폭에서도 원본·고화질 전환이 적용됐다. GPU 측정이 가능한 자동 모드에서 배율이1보다 커지는 것도 관측했다. |
| 반응형 배치 | 1280×800,390×844 viewport를 사용했다. 좁은 폭에서 document clientWidth/scrollWidth가 모두375로 가로 넘침이 없었다. 임시 viewport 설정은 해제했다. 터치 기기·Safari 에뮬레이션 결과는 아니다. |
| 시작 LIN | 명령5248bytes/텍스트0개. 첫 run은1042steps 뒤 reset offset5223에서 yield, PC5233이다. 「다음 단계 확인」은4steps 뒤700E offset5250에서 blocked를 표시했다. 하단 상태도 blocked로 갱신된다. |
| 후속 LIN | `e40_000_000.lin`은 명령640bytes/텍스트1개. 별도로 열면 offset20의7016에서 명시적으로 멈췄다. 시작 파일에서 실제 장면 전환에 성공했다는 뜻은 아니다. |
| PNG | FontDeco의 실제 글리프 atlas가 표시됐고 `complete=true`,3072×1536을 확인했다. |
| 영상 | `movie_000.usm`,audioTrack0,12초 표본.1280×720, duration12.012012, readyState4, error 없음. native 재생 뒤 currentTime0.013→6.749초와 한국어 화면, ended를 확인했다. |
| 영상 탐색·재열기 | 중지 후 기존 video가 제거되고 다시 열기가 새 video를 만들었다. 정지 상태의 native ArrowRight 조작으로0.12012초까지 이동했고 seeking→seeked→canplay가 기록됐다. 소리의 청취 품질·전체 영화·스킵 의미는 검사하지 않았다. |
| HTTP | PNG/MP4 모두 HEAD200, prefix206, ETag304, suffix206/4bytes, UI의 pass=true. MP4 표본은1,818,297bytes였다. |
| 오류·선택 변경 | 선택을 바꾸면 이전 미디어가 제거됐다. `title_bg.btx` 준비는 치수/payload 불일치로 실패했고 이전 이미지나 영상이 남지 않았다. 임의 행 보정은 하지 않았다. |
| 브라우저 로그 | 최종 페이지에서 수집한 error/warn 로그는 비어 있었다. |

브라우저에서 발견한 진단 표시 문제도 수정했다. 다음 update를 실행한 뒤 하단 상태와 저장 기록이 첫 yield에 머물던 부분을 갱신하고, 기록은 snapshot으로 복사한다. 재검증 후 저장한 JSON에는 yield와 blocked가 각각 남는다.

## 재현 자료와 자동 검사

- `cache/verification/p3-browser-20261113.json`: UI의 「검증 기록 저장」으로 받은 원본. 재로드 이후 LIN·미디어 이벤트와 HTTP 결과를 포함한다. 모델의 앞선 조작은 아래 이미지와 위 관측 기록에 있다.
- `cache/verification/p3-browser-model-20261113.jpg`: 실제 브라우저의 전체 페이지 캡처.
- `cache/verification/p3-local.json`, `p3-http.json`: 실제 Steam/Vita LIN과 모델, 별도 HTTP 서버/컴파일 모듈 검사. 브라우저 검증과 별개다.
- `npm test`:86개 통과. `npm run typecheck`, `npm run build:web` 통과. clock7개와 렌더 정책6개를 포함한다.

프레임 제한 없는 렌더 정책은 [렌더 문서](RENDER_PERFORMANCE.ko.md), 게임 시간 계산과 이식 정책은 [시간 문서](formats/TIMING_NATIVE_P3.ko.md)에 있다. 현재 게임 host와 simulation 보간은 아직 연결되지 않았으며700E 전환·대사·이동·전투가 남아 있다.
