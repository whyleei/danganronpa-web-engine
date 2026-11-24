# 공통 월드·물리 복원 — 2026-11-16

사용자 최신 지시: 내부 구현은 브라우저에 맞게 변경할 수 있다. 원작 상태 변화와 관찰 가능한 동작은 보존한다. 이번 구현은 native 주소/arena 대신 **동일 actor/body/model 객체 참조**, 재사용 scratch, 원본 공간 격자를 사용한다. 추정한 이동·카메라·렌더 mesh 충돌을 복구하지 않았다.

전체 게임은 여전히 미완료다. game.html의 실행 정지는 유지한다. 브라우저에서 공통 갱신 경로가 동작한다는 검사와 실제 native boot/LIN 장면 플레이를 구분한다.

## 근거와 공통 코드

Steam IDA `demo`, game.exe SHA256 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`, image base `140000000`. 아래 주소는 RVA다. 원문은 `evidence/native-collision/`, `evidence/native-world/`, 기존 `evidence/player-control/`, `native-camera/`, `native-player/`에 있다. 실행 중인 IDA에서 호출 직전의 숨겨진 float 인수와 반환 레지스터도 확인했다.

| 코드 | 근거와 역할 |
| --- | --- |
| `src/runtime/native-map-collision.ts` | `109F70→109310/109040/1091A0`, `F6F60/F6E60/F8A90/F8D00`: PSM9 원본 collision vertex/face, cell list, 두 plane, mask, slope, ceiling, group query |
| `native-body-floor.ts` | `F8990`, `F74C0/F96A0/F9210`, `F6DE0/FB700`: 양자화된 몸체 footprint, 네 모서리/가장자리, 다른 body 발판, surface 교집합, 재배치 조회 |
| `native-body-contact.ts` | `F7570/F7A20/F7F80/F84D0`: 방향별 body clipping, contact 포인터, 상대 pendingXY 밀기 |
| `native-body-solver.ts` | `FB350/F9AF0`: 중력, 이동 누산 소비, 단차/낭떠러지, 분할 이동, 발판 연결, 위/아래 이동, 바닥 재연결, 표시 Z smoothing, 가장자리 재시도 |
| `native-body-movement.ts` | 기존 `player-controller.ts`의 directXY/pendingXY를 같은 body 배열에 연결하는 지속 view. 프레임별 복사/별도 플레이어 좌표가 없다 |
| `native-camera-collision.ts` | `0574D0`, `020F60/021170`, `021E50/021DC0`, `0212C0`, `0217E0`: 같은 월드 자료·candidate actor를 사용하는 목표/거리 보정. 기존 `advanceNativeCamera`에 연결 |
| `native-world-state.ts`, `native-world-loop.ts` | `002850/0028A0/BC2D0/0583C0`: actor pool 순서와 world list 순서 구분, pause/단계 gate, 물리→모델 좌표→모션→충돌 범위 순서, 카메라 candidate 수집 |
| `native-actor-bounds.ts` | `BC380`: body-local/bone-world 두 끝점의 충돌 volume. pose 갱신·실제 bone 조회는 명시적 backend를 요구 |

메인 뒤의 `FD470`은 particle emitter, `FD920`는 particle update다. 이를 객체 접촉 판정이라고 부르지 않는다. 후속 `12A900`에는 `002ACA`가 **상수 .5**를 XMM0로 전달한다. 공통 loop에 실제 순서와 인수를 명시했고 세 owner의 구현은 아직 필요하다. 시험에서는 세 callback을 **횟수 기록기**로 공급했다.

## 보존한 분기와 브라우저 변경

- 원본 cell list 순서로 면을 검사한다. 일반적인 nearest-floor 정렬로 바꾸지 않는다. grid 좌표는 `cvttss2si`의0 방향 버림이므로 음수 소수 좌표를 `Math.floor`로 처리하지 않는다. 바깥 grid에서 일부 scratch metadata를 보존하는 동작도 유지한다.
- `F96A0` 초기 최소/최대 literal은500/−100이다. ceiling winding, byte count wrap, AND/OR mask, maximum/minimum, skip-corner flag와 body support 동일성을 구현했다. `FB700`은 첫 표본으로 초기화하며 support coercion이 없는 별도 의미다.
- `F8990`의 footprint heading 양자화는 카메라 `021170`의 정확히0/±π 비교와 다르다. 두 함수를 하나의 일반 회전 AABB로 합치지 않는다. body X 충돌과 Y 충돌의 swept footprint도 비대칭이다.
- 물리의 contact/지원 body는 실제 객체 참조다. 기존 linked-actor 후처리에 필요한 `physics+96→owner` 조회는 생성 owner가 제공해야 하며 가까운 렌더 객체를 선택하지 않는다.
- `F9AF0`의 pendingZ·착지 flags, slope 조건, substep 중단 mask, 두 Z 필드 교환, 큰 이동 분할과 모서리 복구 표를 반영했다. `30A310`의32개 float를 실제 PE bytes에서 읽었다. 원문에0으로 남는 회피 시도의 이동 크기를 임의로 개선하지 않는다.
- `FA599`는 `inc edi`다. Hex-Rays는 이를5로 잘못 표현하므로 가장자리 탐색은 원본처럼 최대10회다. `FA809`의 반환값으로 방향 차를 검사한다. 이동 가능한 빈 공간을 추정하는 일반 slide controller를 넣지 않았다.
- 카메라 segment의 첫 masked query는 world no-floor 높이를 사용하지만 `FB610`의 기준/후속 query는 실제 fromZ와 갱신된 sampleZ를 사용한다. 모두1000으로 통일하면 층 경계에서 결과가 바뀐다. 다층 fixture 회귀 검사를 추가했다.
- camera 첫/둘째 pass의 반환은 변위/거리 자체가 아니라 sin/cos factor와 유지된 보정 factor다. 이 값이 관성에 들어간다. 어셈블리의 XMM0 반환을 사용했다.
- `020F60`은 제외 actor를 받아 world list를 순회한다. `021170`의 바닥~상단 Z가 아니라 모델 중심±절반 높이를 사용하며, flags8이0이거나 전달 mask와 교차해야 한다. candidate 목록이 비고 slot1에 이전 actor가 남은 분기는 같은 world list view 또는 명시적020F60 backend가 필요하다.
- 원본 cell list 종료 위치는 load 때 계산하고 원본 list를 재사용한다. 정적 floor hot path의 polygon 배열·closure 생성, containment의 vertex 배열, camera sample point 배열을 제거했다. 객체·scratch·모델 position 배열을 재사용한다. 렌더 FPS 제한을 추가하지 않았다.

float32 산술 순서와 연산 저장은 보존했지만 JS sin/cos/atan2와 Microsoft CRT의 마지막 bit까지 같다는 주장은 하지 않는다. malformed input에 대한 bounded guard는 게임 속도 제한이 아니다.

## 검증

타입 검사·웹 빌드·전체 **258개 검사 통과**: `cache/verification/native-world-tests.log`. 바닥 순서/층 경계/ceiling·mask·동적 vertex/group, 네 방향 접촉·밀기, 낙하·착지·단차·천장·smoothing, 실제 공유 누산/위치, 단계/멈춤 flag와 모델/bone volume을 검사했다.

실제 식당 `data/_map/mp00_fr00_00.bnm`, SHA256 `741237a65faf6e72651e0002dfdb1625163073b1894b55dfd39dce7db3d74d7b`: vertex17,668, face18,496, floor face320, grid59×59/cell3,481/list word2,068을 읽었다. 이 맵의 group 배열은 비어 있다. `tools/verify-native-collision.ts`의 실제 표본은 `cache/verification/native-collision-local.json`이다. 움직이는 group은 loader 초기 bounds가0이며 후속 owner의 실제 transform/bounds 갱신이 필요하다.

`tools/verify-native-world-browser.ts`는 소유4190의 일회성 검증 서버다. 공개 게임 화면을 새로 만들지 않는다. 실제 CPK의 식당 맵·CHARACTER64·PARAMS64·`pl00_00_body_anm.bnc`를 요청하여 공유 locomotion/body/model-channel/volume/camera 경로를60회 실행했다. x는−12.374769→−8.485895로 진행하고 실제 floor polygon18232, mask20000000을 받았다. model position과 pending 소비, 세 단계 각각60회, finite camera와 volume publication을 확인했다. console/page error0개다.

**시험 body 크기/flags·초기 heading/history·클록은 명시적 fixture이며 복원된 플레이어 생성 상태가 아니다.** body 모션은 clip1의 일반 채널 검사이며 걷기 상태 전환·bone pose 렌더 완료 검사가 아니다. 후속 particle/effect callback은 횟수만 기록했다. 이 검증은60회 CPU batch이며 화면 FPS나 프레임 드롭 개선 측정이 아니다. native boot·전체 player camera mode·LIN 장면·완성된 게임을 재생한 증거로 쓰지 않는다.

브라우저 결과: `cache/verification/native-world-browser-kernels.json`, REA 전체 증거 `native-world-browser-evidence.json`, evidence `ev_6e2ef2a4ccc2071c8e3b5f6a2af6c82473b6bc56745f0f1e64a232f75d23c015`. game.html의 실행 정지와 오류0도 확인했다(`native-world-gate-browser.json`, evidence `ev_40298eb08632c605d6863a57d455ed3cc411c16adb5001b4ac22235dfb1bf8b5`). 새 runtime9개는4174에서 HTTP200이다. Chrome headless 검사이며 Firefox/iPhone Safari 실기기는 미검증이다. 이전 Firefox 조작 경로의 정책 제한을 우회하지 않는다.

## 다음 연결

1. 실제 player 생성/재생성(`0590C0/0516D0`)에서 physics dimensions/flags와 actor pool/list를 만든다. 이동·모션·AI·EV가 **같은 actor/model/body 객체**를 참조하게 한다. `NativeWorldLoop`의 callback은 모듈 연결 지점이며 구현되지 않은 시스템을 성공 noop으로 공급하지 않는다.
2. 모션 bank 선택·bone interpolation/pose owner를 연결한다. 기존 `CharacterObject`의 저장 key 반복을 native motion owner로 계산하지 않는다. HUD/대화는 기존 실제 PAK renderer를 공통 렌더 합성 단계에 붙인다.
3. 카메라 mode/입력·초기 histories·조준·전역 publish와 렌더 행렬을 연결한다. 새 collision backend가 있다고 임의 camera target/초기 pose를 정상 게임으로 활성화하지 않는다.
4. EV DSOMAP/DSOCHR의 생명주기·live group transform, LIN/메뉴·전투 및 particle/post-effect owner를 공통 상태에 연결한다. 기존 LIN 비동기 barrier, 대화/오디오/미디어 adapter는 재사용 가능하지만 모든 모듈의 실행 연결이 이미 끝났다는 뜻은 아니다.

소유 제품 검증 서버4174는 세션99075로 재시작했다. 사용자4173과 별개다.4190 서버는 검증 후 종료한다. 게임 데이터는 실행 중 사용자 CPK에서 요청하며 새 테스트 fixture에는 원작 asset bytes를 넣지 않았다.
