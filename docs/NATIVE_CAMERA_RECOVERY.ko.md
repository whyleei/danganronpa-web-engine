# 원작 카메라 복원 범위 (2026-11-15)

2026-11-16 후속: [공통 월드·물리 복원](NATIVE_WORLD_PHYSICS.ko.md)에서 원본 맵/actor를 사용하는 `021DC0/0217E0` 충돌 backend와 `0212C0` segment query를 구현하고 `advanceNativeCamera`에 연결했다. 다층 query의 실제 높이 인수, target/거리 보정과 native factor 반환을 검사했다. camera mode/입력·초기 histories·player owner 전체는 여전히 미완료다. 아래 충돌 backend 미구현 표시는 이전 상태다.

Steam `game.exe` SHA256 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`, IDA `demo`의 정적 분석을 사용했다. 모든 주소는 image base `140000000`을 뺀 값이다. [근거 원문](evidence/native-camera/)에는 호출 함수별 C와 decompiler가 놓치는 부동소수점 반환을 확인한 `critical-math.asm.txt`를 보관했다.

**정상 게임 카메라 전체를 복원한 상태는 아니다.** 추가한 `src/runtime/native-camera.ts`는 아래 커널과 입력 계약을 구현한다. 카메라 충돌/가림 보정과 모드별 카메라를 복원하기 전까지 기존 임의 follow-camera를 이 커널에 넣고 원작 카메라라고 표시해서는 안 된다.

## 호출 경로

`086100 → 0583C0 → mode1/15:05A870 → 일반 분기:05BF00 → 0227A0 → 0224B0 → 020E10`. `0583C0`은 대상 actor 목록 및 카메라 mode dispatch를 처리한다. mode2/3/5/6/7/8/9/10/11/12/13/14와 lock-on `057620`, `CCamAlg` virtual+8은 별도이다.

렌더 `002B70`은 `124B80`에서 행렬을 만든다. native update의 호출 순서까지 추적해서 통합해야 한다. 브라우저가 렌더한 횟수를 native update 횟수로 취급하면 안 된다.

## 데이터에서 오는 초기 파라미터

`0600B0(index)`은 PARAMS64 primary 배열(header+24 u64 pointer, +32 count)의 signed int32 8개를 읽는다. `060180`과 플레이어 변경 `057880`은 character ID1..3에서 index120, 그 밖에는 index134를 고른다. 거리 등의 `.01f` 곱은 실수 `/100`의 double 계산과 달라질 수 있어 float32 연산을 유지했다.

| 항목 | 120 (Komaru) | 134 |
| --- | ---: | ---: |
| 초기 pitch (degree) | -10 | -20 |
| 거리 | 1.4 | 2.3 |
| 좌우 오프셋 | .4 | 0 |
| 높이 오프셋 | 1.35 | 1.6 |
| 입력 속도 | 1.2 | 1.8 |
| pitch 최소/최대 | -30 / 20 | -50 / 20 |
| zoom | .85 | 1 |

값은 로컬 `cache/model-native/params64.bnd`에서 새 decoder로 직접 확인했다. 표는 가독성을 위해 반올림했으며 런타임은 float32 값을 사용한다. 언어/맵에 따라 원본 데이터로 다시 읽는다.

`060F80(playerHeading)`은 mode1, 해당 pitch/distance/zoom, near=.05f, resetCount=1을 지정한다. flag500+secondary actor가 있으면 target actor와 yaw 및 smoothing=.1f가 달라진다. 기존 전역 eye/target을 네 history에 복사하고 **곧바로 0583C0을 실행**한다. 그 다음 0227A0, resetCount=2, desired pose→첫 history 복사가 이어진다. 따라서 파라미터+heading만으로 완성된 첫 프레임이라고 주장할 수 없다. `nativeCameraResetInputs`는 일반 actor 분기의 초기 입력만 반환한다.

`104C00` boot eye=[0,4,4], target=[0,0,2], near=.3f, far=64, FOV=40°(실제 float bits `3F32B8C3`), zoom1은 **전역 부팅 상태**다. 실제 맵의 플레이어 카메라 대체값으로 쓰지 않는다. `060F80`은 near를 .05로 바꾼다.

일반 `05BF00` target은 playerXYZ+[cos(filteredYaw−π/2)*lateral, sin(filteredYaw−π/2)*lateral, height]이다. filteredYaw는 history+64다. **2026-11-16 정정:** `041D00`은 bone offset을 반환하지 않는다. 같은 Steam EXE에서 직접 디컴파일한 결과 인자 없이 항상0을 반환하는 플랫폼 질의다. `05BF00`의 `else if(041D00())` 분기는 이 빌드에서 실행되지 않는다. 해당 분기를 bone 의존성으로 추가하지 않는다. 원문은 `evidence/native-dialogue/0x140041D00_0x140041D00.c`다. 다른 target/state 분기는 여전히 원문대로 복원해야 한다.

## 관성과 충돌 커널

history frame은 Float32 10개, 40byte stride: eyeXYZ, targetXYZ, yaw, pitch, zoom, distance. history는 native base `2E43F0`의 +0/+40/+80/+120이다.

`0227A0`은 desired target(+240), yaw(+252), pitch(+256), zoom(+264), distance(+260)를 +40 history로 옮긴다. `setNativeCameraGoal`이 이 부분이다.

`0224B0` 첫 alpha는 `global802CA4 * smoothingScale(+160)`이다. 1초과/resetword(+170)>0/force(+4408)면1. zoom/distance alpha는 max(alpha,.7f). 첫 보간 후 +40 eye를 target−[cos(yaw)*distance,sin(yaw)*distance,sin(pitch)*distance]로 만든다. **원작 식의 XY에 cos(pitch)는 없다.**

+80에 복사하고 native skip byte+168이0이면 `021DC0`(frame을 수정하고 correction float 반환), `020DA0` 재계산, skip byte+172가0이면 `0217E0`을 실행한다. 두 함수는 base+2360 candidate list와 원작 world collision 자료를 필요로 한다. 함수 전체는 evidence에 있지만 실행 구현은 아직 없다. `advanceNativeCamera`는 활성화된 보정 함수가 없으면 즉시 예외를 낸다. 임의로0을 반환하거나 skip byte를1로 바꿔 통과시키면 안 된다. 실제 `05BF00`은 두 skip byte를0으로 지정한다.

inertia(+164)=min(.9f, inertia+abs(previousCorrection−currentCorrection)); 두 번째 alpha=max(.3f,1−inertia)*firstAlpha. reset/force는 두 번째 alpha와 zoom alpha를1로 지정한 뒤 firstAlpha를 곱한다. 원작 ushort resetword는 force=true/resetCount=0일 때65535로 wrap된다. 마지막 distance 상한과 eye 재계산 후 publish하고 inertia*=.925f.

`021690`은 yaw/pitch의 shortest wrapped delta를 사용한다. Hex-Rays는 `1032C0` 반환 XMM0를 소실해서 old angle을 두 번 사용하는 틀린 식을 출력한다. 실제 asm을 구현했다. `103B80`은 4회 unroll×4 loop, 최대16번의 tau 가감이다. 임의 `%tau` 정규화로 바꾸지 않았다.

`critical-math.asm.txt`의022659..0226B8은 XMM3=max(.3f,1−inertia), reset 분기의 XMM3/XMM9=1,0226A1의 `mulss xmm3,xmm6`을 보관한다. 출력되지 않은 hidden float 인자를 C pseudocode만 보고 생략하면 두 번째 alpha가 달라진다. `vector-math.asm.txt`의103360은 float32 차이와 제곱, `(dy²+dx²)+dz²`, sqrtf 순서다. 020DA0은 이 길이를 먼저 저장하고 yaw=atan2(dy,dx), pitch=atan2(dz,cos(oldPitch)*newDistance)를 호출한다.

`publishNativeCameraFrame`은 `020E10`의 전역 eye/target/yaw/pitch/zoom/distance 및 방향을 반환한다. `021C40` 호출은 debug flag0x100에서 target을 그리는 기능이며 카메라 변환이 아니다.

## 렌더 행렬

`nativeCameraMatrices`는 `124B80 → 1209F0`의 finite/non-singular, shakeTicks=0 분기를 구현한다. near/far/FOV/zoom, logical viewport, roll, special-up flag를 모두 명시적으로 받아 임의 기본값을 공급하지 않는다. native logical viewport는 word30A3CC/30A3D0(기본960×544)이며 CSS 화면 비율을 자동으로 대입하지 않는다.

원작 좌표는 Z-up이고 view 생성 전에 [x,z,y]로 바뀐다. 1209F0은 LH LookTo이다. roll=-global roll을 적용한 뒤 원작 model XYZ를 받도록 view row1/2를 바꾼다. 따라서 반환 nativeView에는 이미 좌표축 변환이 들어있다. 모델에 별도의 Y/Z 스왑을 또 하면 틀린다.

행렬은 native row-vector/row-major이다. native projection은 cot(FOV/2), logicalAspect, zoom, far/(far−near)를 사용하고 clip Z 범위가0..1이다. WebGL용 반환 행렬은 clip depth만2z−w로 변환한다. 렌더 API의 전치/업로드 계약은 통합 측에서 일치시킨다.

`124B80`은 eyeXY==targetXY이면 targetY를 +1 또는 +.001로 바꾼다. packedequality면 renderEyeY+=3이다. `adjustedTarget`을 반환해서 이 전역 target 변경을 호출 측에서 보존할 수 있게 했다. 원작은 0/inf/NaN vector SIMD 마스크도 있으나 이 모듈은 미복원 singular 입력을 거절한다. active shake는 원문 확보 상태이나 아직 구현하지 않아 예외로 중단한다.

`1209F0`의 vector normalization은 **rsqrt 근사가 아니다**. `mulps → shufps/addss`로 `(x²+y²)+z²`, `sqrtps`, `divps`로 각 성분을 길이로 나누고 mask를 적용한다. finite/nonzero 분기는 이 순서를 사용한다. 무한 길이/길이0 및 NaN 마스크 분기는 실행 구현에 포함하지 않아 예외로 구분한다. 반면 `020E10→10E6F0` 방향 publication은 epsilon 1e-6에서 +Z fallback, 나머지는 한 번의1/length 후 성분 곱셈이다. 두 종류의 정규화를 혼동하지 않았다.

JS Math.sin/cos/atan2는 native CRT sinf/cosf와 모든 입력에서 bit-for-bit 동일함을 보증하지 않는다. float32 저장과 사칙연산 순서는 보존하되 네이티브 실행 snapshot과의 수치 대조는 아직 하지 않았다. 이 한계를 원작 전체 복원 완료로 과장하지 않는다.

## 검증과 후속 연결

`node --test tests/runtime/native-camera.test.ts`: 7개 통과. PARAMS relocation/signed value, shortest-angle seam, 필수 충돌 계약/ushort reset wrap, 관성의 실제 보간 비율, 방향 publication/zero fallback, Z-up eye/target 변환, native/WebGL near/far depth를 확인했다. `npm run typecheck`도 통과했다.

다음 필요 작업은 021DC0/0217E0의 원작 candidate builder 및 world query 연결, 05BF00 입력/자동 정렬/플레이어 bone 분기, 0583C0 모드 state 및 owner 초기화, 060F80 history 전체 초기화, active shake 및 특수 모드다. 이들이 복원되기 전 정상 게임 카메라 경로를 gate하는 것이 정확하다. scene preview를 유지한다면 명시적인 렌더 진단으로만 표시한다.
