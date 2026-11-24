# 플레이어 이동 복원 감사 — 추정 구현 제거

2026-11-16 후속: [공통 월드·물리 복원](NATIVE_WORLD_PHYSICS.ko.md)에서 원본 PSM9 및 `FB350/F9AF0` 물리 commit·발판·접촉·단차·가장자리 재시도를 구현했다. `nativeBodyMovementView`로 이 문서의 이동 누산을 같은 body에 연결하고 world/model/camera와 함께 검사했다. 기존 compatibility guard를 추정 controller로 되돌리지 않았다. 실제 player 생성·상태·입력 owner 연결은 남아 있다.

2026-11-15. 사용자의 새 지시에 따라 **렌더 geometry 충돌 fallback과 임의 browser controller를 제거했다.** 현재 `MapCollision`과 `PlayerController` export는 과거 호출을 놓치지 않도록 생성 시 `NativeMovementUnsupportedError`로 거부하는 compatibility guard다. 작동하는 이동 컨트롤러로 계산하지 않는다. 순수 native 이동 산술과 native 필드 계약만 남겼다.

## 이번에 바로잡은 잘못된 연결

이전 구현은 CHARACTER64의 실제 tuning을 읽었지만, 원작 알고리즘을 동일하게 실행하지 않았다. 다음을 디컴파일과 x64 어셈블리로 대조해 수정했다.

| 이전 구현의 문제 | 확인한 원작과 수정 |
| --- | --- |
| 카메라 yaw와 WASD를 임의 sin/cos 벡터로 투영 | 삭제했다. 순수 커널은 native `80351C` stickAngle, `803520` stickMagnitude와 실제 camera heading 필드를 명시적으로 받는다. 브라우저 입력 adapter는 아직 unsupported다. |
| desired 방향으로 즉시 이동하며 모델만 회전 | `05EA20`의 `05EC0C`는 회전 후 render actor+4 heading을 읽고 xmm2와 xmm3 양쪽에 복사한다. `023970`의 실제 이동 방향은 이 **보간 후 render heading**이다. |
| desired−현재 heading을 speed slowdown에 사용 | `0239D0`의 difference는 xmm3−xmm2다. 이 locomotion 호출에서는 두 인수가 같아 difference0이다. 다른 caller를 위해 두 각도를 독립 인수로 보존했다. |
| 모든 float를 JS double로 계산 | `nativeTurn`, `nativeAccelerate`, `nativeDecelerate`는 SSE `subss/mulss/addss/divss` 각 단계 뒤 float32로 반올림한다. 예를 들어 raw216의 변환 결과는 정확한1이 아닌0x3f7fffff다. |
| `atan2(sin,cos)`로 각도 정규화 | `103B80`은 float32 ±2π를 최대16회 적용한다. ±π 경계는 둘 다 그대로 유지한다. 이 bounded loop를 복원했다. |
| 작은 각도를 epsilon 이내면 정지시키기 | `024260`의 어셈블리는 epsilon 비교 외에도 turn>=0, turn<=0을 모두 요구한다. 실제로 turn이0인 경우에만 분기가 성립한다. 임의의 small-angle snap을 넣지 않았다. |
| Shift를 누르는 동안만 run, analog 크기 유지 | `05EA20`의 characterId1..3 / native button mask / runTimer 조건을 복원했다. 해당 run button 경로는 timer480을 기록한다. run이면 analog scale을1로 강제하며, walk만 magnitude/128을 쓴다. timer 감소는 상위 `0590C0`의 별도 상태 갱신이므로 커널 안에서 임의로 감소시키지 않는다. |
| input disabled면 speed 즉시0 | 삭제했다. `05EA20`의 world flag 입력 차단 경로는 `0241A0` 감속을 호출한다. manager 자체가 정지한 경우에는 상위 caller가 이 커널을 호출하지 않아야 한다. |
| 변위를 곧장 world position에 적용 | `0239D0`는 물리 flag+2의 bit80에 따라 directXY(+12/+16) 또는 pendingXY(+28/+32)를 쓴다. pending은 native collision 전의 누산 값이며 world position commit이 아니다. `0241A0`는 flag80과 무관하게 pendingXY만 쓴다. |
| 렌더 triangle으로 원작 충돌을 대체 | 코드 삭제/사용 거부. native FB350/F9AF0, actor volume, collision 자료와 lifecycle은 미완료다. 기본 radius/height/step-height와 floor threshold도 모두 제거했다. |

## 증거와 필드

Steam IDA 현재 instance `demo`, 동일 EXE SHA256 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`. 관련 원문은 `evidence/player-control/`에 있다. 이번에는 가려진 register 인수를 어셈블리로 확인했다. `1032C0`와 `103B80`의 기존 inferred prototype/return C 표현만으로 float 인수가 없다고 판단하면 안 된다.

- `024A10` → actor+1392 callback `off2DEAA0=0590C0`.
- `0590C0` → 상태 표 `2E4300`, 상태0 `04FAA0`, 상태2 `0516D0`.
- `0516D0` → `05EA20(a1,v2)` → `024260` → `023970` → `0239D0`, 또는 `0241A0`.
- `060180`은 CHARACTER64 row+40/+44/+48/+52/+56/+60 float를 actor sidecar의 이동 tuning에 복사한다. 원작은 이 값에 임의의 lower clamp를 추가하지 않는다.
- 이동 구조는 actor+1408+40부터 `[speed,targetSpeed,walkAcceleration,walkSpeed,runAcceleration,runSpeed,turnSlowdown,heading,targetHeading,turnRate]` 10float다.
- `05EA20`은 world flag0x800이면 `802CDC`, 그 외에는 `2E4430`을 camera heading으로 고른다. 목표각은 `wrap(wrap(camera−π/2)+stickAngle)`다. `20DE10=0x3fc90fdb`, `21153C=0x3c000000`, `20E2D8=0x3d8efa35`를 원본에서 읽어 확인했다.
- `024260`의 turn factor는 `f32(f32(normalizedDelta*turnRate)*multiplier)`, 상한0.5다. `05EA20` caller의 multiplier는1이다.
- `023970`은 walk/run acceleration의 **상한1만** 적용한다. speedMultiplier를 선택 speed에 먼저 곱하고 `0239D0`로 넘긴다.
- `0239D0`는 `f32(f32(f32(f32(speed/60)/60)/60)*1000)*analogScale`, facing−movement 차이, acceleration 응답, displacement를 순서대로 계산한다.
- `0241A0`의 speed<=0.01 정지는 현재 sample의 pendingXY 변위를 기록한 **후**다. speed가0이 됐으므로 그 sample의 변위까지 없애면 잘못이다.
- `BCAA0`는 heading을 그대로 render actor+4와 physics+60에 쓴다. 부호 반전을 넣지 않는다. 후속 모델 행렬은 별도 native rendering 계층이다.
- idle body clip1은 `04FAA0`, walk7/run15는 `05EA20`에 근거가 있다. 상태2가 언제 상태0으로 돌아가는지까지 순수 이동 커널이 대신 판단하지 않는다.

## 사용 가능한 순수 API

```ts
nativeWrapAngle(angle);
nativeAngleDifference(from,to);
nativeTurn(state,{targetHeading,normalizedDelta,multiplier,epsilon});
nativeAccelerate(state,vectors,{
  running,movementAngle,facingAngle,analogScale,speedMultiplier,normalizedDelta
});
nativeDecelerate(state,vectors,{renderHeading,normalizedDelta});
nativeLocomotionStep(state,vectors,nativeInput);
nativePushLinkedActor(actor,requiredMask,excludedMask,scale);
nativeRedirectCompanion(actor,[companion0,companion1]);
nativeLocomotionPostStep(actor,[companion0,companion1]);
```

`state`는 위 10float에 대응한다. `vectors`는 실제 물리 flag와 directXY/pendingXY를 제공한다. `nativeLocomotionStep`의 입력은 native world flags, characterId, buttons/runButtonMask, runTimer, suppressMovement와 native stick/camera/render heading·normalizedDelta다. 커널이 임의로 world position이나 브라우저 camera state를 채우지 않는다.

`05EA20`의 이동 산술 뒤 `023D00`, `063000`, `023D00`도 후속 순수 커널로 복원했다. 아래 native-world adapter 경계의 실제 linked actor/companion 상태를 제공해야 호출할 수 있다. `nativeLocomotionStep`만 실행하고 후속 handler를 생략하면 안 된다. 이 커널들이 `0516D0` 상태 머신, native collision, 물체 상호작용 또는 메인 frame update 전체를 복원한 것은 아니다. 이들이 제공되기 전에는 게임 이동을 active로 연결하지 않는다.

Float32 연산 순서를 보존했지만, JS Math.sin/Math.cos/Math.atan2/Math.sqrt를 float32로 반올림한 값과 원작 CRT sinf/cosf/atan2f/sqrtf의 모든 마지막 비트가 일치한다는 검증은 아직 없다. 이는 수학 primitive의 수치 한계이며 다른 이동 정책을 넣는 허가가 아니다.

## linked actor 후처리의 정확한 경계

숨은 float 인수·반환·분기와 float32 길이 순서의 짧은 어셈블리는 [critical-math.asm.txt](evidence/player-control/critical-math.asm.txt)에 보존했다. C pseudocode의 잘못된 변수 표현으로 되돌리지 않는다.

`NativePostMoveActor`는 own physics+4 contactFlags, physics+28부터 pendingMovement **XYZ**, renderPosition XYZ와 renderHeading, 그리고 **physics+96 → collisionObject+1592**에서 해결한 실제 linkedActor를 명시적으로 받는다. 가까운 렌더 물체를 골라 linkedActor로 대신 넣지 않는다. `NativeLinkedMotionActor`는 actor+4 flags, +36 stateWord, renderPosition, pendingMovement, sidecar+96 resultPosition과 +112 resultFlags를 제공한다. companionSlots는 원작 `7EBC10..7EBC20`의 두 포인터에 대응하며 정확히2개이고, null도 실제로 포인터가0인 경우에만 전달한다. object identity로 포인터 동일성을 보존한다.

- `023D00`: own contactFlags byte의0x30이 있으면 `1045F0`로 pendingMovement의 **3차원** 길이를 구하고 scale을 곱한다. 결과0일 때에만 원본 상수0.05를 쓴다. linked actor의 required flag가 있고 excluded flag가 없으면 `1032A0`의 own→linked XY bearing으로 linked pendingXY를 누산한다. linked Z와 월드 위치를 변경하지 않는다.
- `063000`: linked가 두 companion 포인터 중 하나와 같고 `(stateWord&0xFFFD)==0`일 때만 처리한다. 어셈블리 `0630AD..0630BE`는 `1032C0(ownHeading,bearing)`의 **반환 각도 차이** sign을 검사한다. decompiler가 변수 v6(ownHeading)의 sign을 검사하는 것처럼 출력한 부분은 틀렸다. 차이가 음수면 heading−π/2, 그 외에는 heading+π/2를 wrap한다. `[cos,sin,0]`을 linked renderXYZ에 더해 resultXYZ를 쓰고 resultFlags의0x10을 지운 뒤0x20을 설정한다.
- 두 companion slot은 순서대로 모두 검사한다. 같은 actor 포인터가 두 번 들어 있으면 원작처럼 두 번 처리하며 임의로 deduplicate하지 않는다.
- `104510`은 XYZ 각각의 float32 더하기이고, `1045F0`는 `(x*x+y*y)+z*z` 순서의 float32 뒤 sqrtf다. `1032A0`은 XY 각각을 float32로 뺀 뒤 atan2f를 호출한다.
- `nativeLocomotionPostStep`은 원작 호출 순서와 상수를 그대로 사용한다: `023D00(0x801,0x10014,0.9)` → `063000` → `023D00(4,0x10811,0.5)`. 첫 scale은 native `20CE5C=0x3f666666`을 읽어 확인했다. 이 순서를 임의의 collision0/빈 companion 상태로 호출해 성공했다고 계산하지 않는다.

실제 actor pointer graph·contact 결과를 만드는 native-world adapter와 `FB350/F9AF0`는 여전히 미연결이다. F9AF0를 추출했다고 전체 충돌이 구현된 것은 아니다. 후처리 역시 pending/result 필드만 계산하며 world position commit으로 보고하지 않는다.

## 검증과 이전 보고서의 취급

`node --test tests/runtime/player-controller.test.ts` **15개 통과**, 타입 검사 통과. 검사는 native 각도 경계/16회 제한, zero-only epsilon 분기, SSE float32 결과, direct/pending 출력 구분, 감속 sample의 reset 순서, 실제 post-turn 방향 사용, native camera field 선택, runTimer/analog, suppression, fallback 사용 거부를 확인한다. 후속 검사6개는 Z를 포함한 push 크기, contact/actor flag, 반환 각도 차이로 고르는 lateral side, pointer 동일성·companion2개 순회, result flags, 정확한 두 push mask/scale, 누락된 world 상태의 변경 전 거부를 검증한다.

이전 `cache/verification/player-control-local.json`은 제거된 geometry fallback으로 만든 과거 결과다. **원작 충돌 또는 현재 이동 성공의 증거로 재사용하면 안 된다.** 부모 작업에서 `tools/verify-player-control.ts`를 원본 CHARACTER64 ID1..3 float 필드와 fallback 사용 거부 감사로 교체·실행했다. 현재 보고서는 `cache/verification/player-control-native-audit.json`이며, 충돌/이동을 시뮬레이션해 성공했다고 주장하지 않는다. 이 보고서의 linked-actor 후처리 의존성은 순수 커널의 존재와 실제 native-world 연결을 구분해 읽는다.
