# 디컴파일 근거만 사용하는 복원

2026-11-16 사용자 추가 지시: 브라우저에 맞는 내부 구현 변경을 허용한다. 보존 대상은 원작 상태 변화·입력 반응·관찰 가능한 화면/소리/스크립트 진행이며, 원작의 메모리 배치·자료구조·임시 할당 방식까지 강제하지 않는다. 아래 추정 행동 금지는 유지한다. `FB350/F9AF0`, 원본 PSM9 바닥, 카메라 충돌 질의와 공통 월드 갱신을 추가한 현재 상태는 [NATIVE_WORLD_PHYSICS](NATIVE_WORLD_PHYSICS.ko.md)에 기록했다. 이 문서 아래의182검사/물리 미구현 기록은 이전 상태다.

2026-11-15 사용자 지시를 우선한다. **원작 동작은 디컴파일·어셈블리와 원본 데이터로 확인한 것만 구현한다.** 편의상 정한 카메라, 이동·충돌·입력 추정값을 정상 게임 경로에 넣지 않는다. 단순히 fallback이라고 문서에 적는 것으로 허용된 것이 아니다.

## 이번에 철회한 실행 경로

- `game.js`의 port look-at/fixed distance/FOV·near/far, 브라우저 XY를 즉시 world 이동으로 바꾸던 경로, 렌더 mesh 기반 임의 capsule/floor/step 값, NPC의 추정 action 준비 adapter를 기본 실행에서 제거했다.
- `MapCollision`/`PlayerController`의 이전 근사 경로는 삭제하고 명시적인 unsupported guard로 변경했다. native 이동 커널의 출력은 충돌 처리 전 누산 필드다. native 충돌/카메라 필수 결과가 없을 때 이를 world position으로 commit하지 않는다.
- 현재 `game.html`은 필수 native player/camera 의존성을 설명하고 실행을 정지한다. 이전 기능과 테스트를 원작 재구현 완료로 계속 표시하지 않는다.
- `scene.html`은 기존 renderer/model 확인 도구다. 이 화면의 정규화·회전/확대는 원작 카메라가 아님을 표시한다. 기능 확장의 목표는 아니며 렌더 출력 동일성·성능 확인에만 사용한다.

## 확인한 잘못과 수정 근거

실제 일반 이동 `05EA20`은 `024260` 이후 model+4의 **회전된 실제 heading**을 `023970`의 두 angle 인수에 모두 넘긴다. 이전 구현은 목표 방향으로 즉시 이동했고 turning slowdown도 이 호출의 실제 인수 관계와 맞지 않았다. `0239D0`는 물리 flag+2의80에 따라 direct XY(+12/+16) 또는 이동 누산(+28/+32)을 갱신한다. `FB350` 이전에 렌더 mesh 바닥에 맞춰 world position에 바로 반영하는 것은 원작 경로가 아니다. 상세 원문과 새 커널은 `PLAYER_CONTROL.ko.md`에 있다.

이동 뒤 `023D00 → 063000 → 023D00`도 별도 순수 커널로 복원했다. 실제 접촉 flags/linked actor를 받아 원작3D 이동 길이와0.9/0.5 계수로 상대 pendingXY를 누산하며, 두 companion 포인터를 순회해 방향 차의 부호로 옆 목표를 쓴다. decompiler가 현재 heading의 부호로 잘못 표현한 부분은 반환 register를 확인해 바로잡았다. 이 커널도 원본 접촉 관계를 생성하거나 물리 충돌을 대신하지 않는다. `F9AF0`의 전체 원문은 확보했으며 아직 실행 복원 전이다.

카메라는 `060180 → 0600B0`의 PARAMS 초기값, `060F80`, `0583C0 → 05BF00 → 0224B0`의 상태 보간, `021DC0/0217E0`의 충돌·가림 보정, `020E10`의 전역 publish가 필요하다. `124B80 → 1209F0/120B80` 행렬도 원작 LH/Z-up·D3D depth 경로를 따라야 한다. 기존 임의 look-at의 eye/target을 유지한 채 projection만 바꾸어 원작 카메라라고 주장하지 않는다. 새 상태 계약과 검사는 `NATIVE_CAMERA_RECOVERY.ko.md`에 기록한다.

## 성능 수정의 경계

카메라 값을 추정해 바꾸거나 프레임을 고정해서 드롭을 숨기지 않는다. 아래 변경은 기존 출력과 명령 순서를 보존하는 메모리·렌더 backend 최적화다.

- `multiplyAffine`은 별도 output buffer에 직접 쓰고 alias일 때만 temporary를 쓴다. native float32 연산 순서와 나머지 행렬 lane의 값은 보존한다.
- `nativeModelMatrixInto`와 모델 확인 화면의 작업 행렬/투영 배열을 재사용한다. 새 회전·카메라 공식을 넣지 않았다.
- pose 출력 buffer, 부착 palette와 model preparation 작업 공간을 재사용한다. 원본 이전 코드와 실제 Komaru 저장 pose/palette를 바이트로 비교한다.
- profile=1일 때만 CPU 단계별/rAF 간격을 계측한다. 기존 scene 화면의 CPU 측정 시작점이 모션 갱신 뒤에 있던 문제도 수정했다. 숫자는 GPU 시간이 아니다.

실제 Komaru 저장 pose117개와 부착 skin240프레임은 수정 전과 모든 matrix bytes가 같다. Node CPU workload의 최종 중앙값은0.224189→0.124398ms/update다. 브라우저는 별도로 Chrome157 headless/1280×720/native 해상도에서 동일 모션·회전을 각6초 실행했다. CPU total p95는1.3→1.1ms, p99는2.6→1.6ms였으나 rAF 최대 간격은49.9→50ms로 남았다. 실행별 시스템 부하·첫 프레임/워밍업 영향은 분리되지 않았으며 이 한 번의 비교로 끊김 원인이나 해결을 확정하지 않는다. 상세 결과는 `cache/verification/native-model-browser.json`, CPU 비교는 `native-model-cpu.json`에 있다. GPU 시간·Firefox·iPhone Safari 실기기는 측정하지 않았다.

기존 `verify-player-control.ts`는 추정 geometry 이동 도구에서 원본 CHARACTER64 필드/unsupported 경계 감사로 교체했다. 새 출력은 `player-control-native-audit.json`이며 과거 `player-control-local.json`을 현재 충돌 성공 근거로 재사용하지 않는다.

## 현재 검증

타입 검사, 웹 빌드와 전체182개 검사가 통과했다(`cache/verification/native-only-tests.log`). 이는 위 순수 커널과 기존 복원 범위의 검사이며 전체 원작 플레이와의 일치 판정은 아니다. Chrome의 현재 game.html에서는 native 의존성 gate, disabled 실행 버튼과 page error0을 확인했다(`native-only-gate-browser.json`). 새 native-camera 모듈도 HTTP200으로 전달된다. 서버는 별도4174에서 실행 중이다.
