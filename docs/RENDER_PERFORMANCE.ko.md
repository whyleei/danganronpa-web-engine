# 렌더링 주기와 화질 정책

작성: 2026-11-13. 현재 적용 대상은 P3 BNC geometry 확인 화면이다. 완성 게임의 시뮬레이션 tick, 원작 애니메이션 속도, 전체 장면 성능을 확정한 결과는 아니다.

## 프레임 제한 없이 실행

`public/performance.js`의 scheduler는 애니메이션이 활성일 때 브라우저가 주는 `requestAnimationFrame`마다 그린다. 별도의 30/60 FPS 제한이나 `setTimeout` 프레임 간격을 넣지 않는다. 실제 호출 주기는 브라우저·모니터·전력 상태·부하에 따른다. 화면의 활성 rAF 회/초는 관측치이며 보장 FPS가 아니다.

기본 모델 화면은 정지해 있다. 드래그·크기·화질이 바뀔 때만 다음 rAF 하나를 예약하고, 같은 프레임의 여러 입력은 합친다. 자동 회전을 켜면 elapsed seconds × 각속도를 사용하므로 60Hz와 120Hz에서 같은 시간에 같은 각도만큼 회전한다. 숨김·context lost·dispose에서는 예약을 취소하고, 복귀 시 숨겨진 동안의 시간을 회전에 더하지 않는다.

GPU context가 복구되면 shader·buffer·uniform cache를 다시 만들고 표시를 재개한다. dispose에서는 ResizeObserver, document listener, pointer listener, rAF, GPU query와 GL 객체를 정리한다.

## 기능과 측정으로 정하는 화질

- **자동 화질:** native devicePixelRatio에서 시작한다. 실제 연속 프레임의 GPU 시간(지원 시)과 CPU 제출 시간을 rAF 간격과 비교해 해상도 배율을 조절한다. 유효한 GPU 측정이 없으면 CPU 부하에 따른 하향만 허용하며 자동 상향은 보류한다. UA/기기 이름으로 등급을 정하지 않는다.
- **원본 배율:** DPR을 그대로 요청한다. DPR 2 고정 상한은 없다. DPR 3 등도 아래 예산이 허용하면 사용한다.
- **고화질:** 사용자의 명시적 선택으로 native DPR의 1.5배를 요청해 supersampling한다. GPU capability와 메모리 예산은 계속 적용한다.

최종 drawing buffer는 `MAX_RENDERBUFFER_SIZE`, `MAX_VIEWPORT_DIMS`, 추정 attachment 예산 64MiB 안에서 정한다. MSAA sample 수를 반영해 pixel당 바이트를 추정한다. 이것은 선택한 canvas의 attachment 추정치이며 GPU 전체 메모리나 브라우저 실제 할당의 엄격한 상한은 아니다. 제한이 적용되면 실제 DPR과 버퍼 예산 제한을 화면에 표시한다.

자동 배율은 0.5~1.25 범위다. 측정 부하가 실제 프레임 간격의 75%를 넘는 상태가 8번 이어지면 배율을 낮추고 60개 관측 프레임 동안 유지한다. 유효한 GPU 측정을 포함해 35% 미만의 여유가 120번 이어지면 배율을 조금 올리고 120개 프레임 동안 유지한다. EMA와 이 유지 구간은 부하 변화에 화질이 계속 흔들리는 것을 줄인다. 유휴 이벤트의 긴 간격은 적응 판단에 사용하지 않는다.

GPU timer가 없는 브라우저에서는 짧은 CPU 제출 시간만으로 GPU의 여유를 판단할 수 없다. 이 경우 자동 상향을 막아 GPU 병목 중 해상도를 더 높이는 오판을 피한다. CPU 측정만으로 GPU 병목을 탐지하거나 자동으로 해소한다는 보장은 없다. 사용자는 원본 배율이나 고화질을 직접 선택할 수 있다.

이 정책은 화면 해상도 예산 조절이며 CPU 병목·큰 스크립트 실행·모델 파싱을 모두 해결하지는 않는다. 실제 게임 장면에서는 자산 수명·드로우 호출·스키닝·shader별 측정이 추가로 필요하다.

## 확인 가능한 수치와 비용

모델 아래 `.mesh-stats`는 활성 rAF cadence, CPU 제출 ms, GPU timer 지원/측정 ms, buffer 크기, native→effective DPR과 화질 모드를 표시한다. 통계 DOM은 애니메이션 중 최대 250ms마다 갱신한다. 이는 렌더링 주기 제한이 아니다.

GPU 시간은 `EXT_disjoint_timer_query_webgl2`의 비동기 query를 사용한다. 결과가 준비되지 않으면 기다리지 않고, disjoint 결과는 버린다. 미완료 query는 최대 3개다. 유휴 상태에서 결과만 얻으려고 계속 rAF를 돌리지 않으므로 GPU 측정은 다음 상호작용까지 대기할 수 있다. `gl.finish` 같은 강제 완료 대기는 사용하지 않는다.

uniform 위치는 context마다 한 번 조회해 재사용한다. canvas width/height와 viewport는 실제 buffer 크기가 달라질 때만 바꾼다. 드래그나 자동 회전 프레임마다 같은 크기의 buffer를 다시 할당하지 않는다.

## 검증

`node --test tests/runtime/render-policy.test.ts`의 6개 검사는 다음을 확인한다.

1. 60Hz/120Hz의 3초 회전 각도 일치.
2. DPR 3과 명시적 supersampling 허용, hardware/pixel 예산 제한.
3. 측정 부하가 지속될 때만 자동 배율 변경, native/유휴 모드 고정.
4. GPU 측정이 없거나 유효하지 않을 때 자동 상향을 보류하고, 지속적인 CPU 부하에 대한 하향은 허용.
5. 120개의 rAF를 모두 소비하고 유휴 요청을 합치며 숨김/종료 때 취소.
6. 같은 크기의 반복 프레임에서 buffer 재할당·uniform 재조회 방지.

정책 테스트와 JS 문법 검사는 통과했다. 실제 인앱 Chromium에서 모델 표시·드래그·화질 전환·자동 회전·유휴 중단을 확인했다. [브라우저 기록](P3_BROWSER_QA.ko.md)에 범위와 관측치를 남겼다. 실제 기기별 전체 장면 GPU 성능이나 Firefox·iPhone Safari 합격을 대신하는 결과는 아니다. 해당 기기에서는 백그라운드 복귀·context 복구까지 추가 확인해야 한다.
