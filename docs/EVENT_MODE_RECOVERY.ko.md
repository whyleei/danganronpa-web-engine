# 7028와 공통 mode queue 복원

2026-11-17 후속. 이전 기록: [CAMERA_WORLD_RECOVERY.ko.md](CAMERA_WORLD_RECOVERY.ko.md).

## 현재 결론

7028 mode1의 전환 **요청과 기존 모드 정리 진입**을 구현했다. EV mode 초기화·task 실행·종료/복귀까지 완료한 것은 아니다. 실제 CPK 검사에서 마지막 LIN은 `e40_000_000.lin`, 정상7028@315 이후 **PC320**이다. PC를 검사 코드에서 옮기지 않았다. 명령의 정상 yield와 BBA50 queue가 다음 LIN 실행을 막는다.

현재 중단은 `BBC70 → BC220/BBE10 phase1 → old086230(6) → BAF00 → 07F540 → 0783A0`이다. `07F540` 앞부분인 `D1B70 →080490(fl_stop) →125F30`까지 기존 UI owner에 연결했다. **0783A0의 texture-work 참조 정리와 나머지07F540은 미구현이며 성공 처리하지 않는다.** queue에는4개 task가 남는다. 새086C40 mode owner는 아직 생성하지 않았다.

## 원작 대조와 정정

IDA Steam 인스턴스 `d4dx`, game.exe SHA256 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`, auto-analysis idle/8410함수. Vita는 `p7k5`이나 이번 실행 의미는 Steam을 기준으로 했다. 사용자와 무관한 noa32c는 조사하지 않았다.

근거: `docs/evidence/event-mode-recovery/`의 전체 함수 C와 `selected-raw-pe.asm.txt`. 후자는 명시한 **선택 명령 범위**이며 전체 함수 ASM이 아니다. raw PE 재현은 `tools/research/verify-event-mode-native.ts`다.

- `09E860`의 world00800000 미설정 경로는2630(15), game flag4 저장/설정, 명령 PC rewind다. 색상은 기존 PARAMS 팔레트를 사용한다. 페이드 완료 후에야 실제 queue를 요청한다.
- 완료 경로는 event ID와 LIN 좌표를7ECAD0/2/4/6에 저장하고7ECAD8을 비운 뒤 A2F80을 호출한다. IDA가 CAD4를 DWORD처럼 표현하지만 ASM의 실제 저장은 **WORD**다. 세 좌표를 각각16bit로 보존했다.
- A2F80은 **LIN 문맥 전체를 복사하는 함수가 아니다.** 현재 LIN 좌표의 signed16→32 확장과, 같은 actor list 중 flags+4의100이 있고 flags+8의1000이 없는 최대16개 actor의 ID/characterID/model 위치를 저장한다. 첫 구간의 실제 일치 actor 수는0이다. 비제로·음수·16개 상한은 별도 fixture에서 검증했다.
- BBBF0는 shared mode/submode를 즉시1/1로 바꾸고 이전1/0을7EBBB8/C에 저장하며 flags에513(512|1)을 기록한다. 이전 검사의 mode0은 잘못된 시작 fixture였다. 원작097AA0의 `BBBF0(1,0,164)` 이후 상태를 **mode1/submode0 fixture**로 명시해 고쳤다. 실제 boot를 실행했다고 주장하지 않는다.
- BBC70는 `BC290,BC210,BC1C0,BC220,BC230,BC280`을 기존10C700 **LIFO** 스택에 등록한다. 실행은 역순이다. phase0/1/2를 그대로 보존한다. BBA50는 마지막 task를 제거한 tick도 월드를 실행하지 않는다.
- BBE10의 새 callback 선택은 기존 callback phase6와 공통 정리 **뒤**다. 이전 LIN은 A3130에서 실제 해제된다. 단순히 기존VM을 잠시 숨기고 독립 EventScriptSession을 시작하면 이 수명을 어긴다.
- 086230 phase6의 BAF00는0227E0(정상05DB70 포함) →06AF70 →잔여 actor BA850 순서다. UI 정리는 그 뒤다. 이번 경로는 검사 코드의 수동 clearPlayers를 제거하고 실제 queue callback에서 이 순서를 실행한다.
- B5170는 deferred 요청만 취소하고 이미 실행 중인 두 map job은 완료를 기다린다. `NativeMapCache.drainForMode()`가 기존 worker를 배출하며 미완료·실패를 성공으로 게시하지 않는다. 기다리는 동안 LIN countdown과 게임 시간은 진행하지 않는다.

## 구현과 소유권

- `src/runtime/native-mode-queue.ts`: shared mode 메모리와 기존 NativeTaskStack을 사용하는 공통 queue. 네이티브 단계별 callee는 필수 binding이며 미복원 callee는 중단한다. `BBA50`의 한 tick 한 task, phase2 및 오류 latch를 보존한다. 실패 뒤 teardown을 반복하지 않는다. 전체 callback 순서를 시험하는 fixture는 게임 하위 시스템 구현을 대신하지 않는다.
- `src/runtime/native-event-mode.ts`:7028 mode1/11과 A2F80. LIN/EV 할당을 소유하지 않으며 기존 NativeScriptContexts를 참조한다. 다른 LIN file/owner의 명령은 거부한다. 일반 mode3/4/FF 등은 계속 미지원이다.
- ScriptSession은 host의 mode suspension을 countdown/fade보다 먼저 검사한다. 기존 LIN VM과 EV 자원은 queue가 살아 있는 동안 유지되며, 이번 중단점에서 임의로 pop/replace하지 않는다. A3130을 아직 실행하지 않았으므로 정상 종료 시점이라고 해석하면 안 된다.
- NativeActorLifecycle의 `releaseNativePlayActors`가 기존 player/list/pool을 정리한다. 별도의 플레이어·actor/model/body를 생성하지 않는다. NativeGameUi는 기존 level root/resource에 fl_stop을 적용한다. UI를 통째로 dispose하는 것을07F540의 대용으로 사용하지 않는다.
- 기존 EventScriptSession의 canonical context 동시 소유 차단은 유지한다. 아직 이 guard를 제거하거나 별도 EV 실행기를 만들지 않았다. 다음 단계에서 해당 session을 canonical context adapter로 연결해야 한다.
- 검사 종료 시에만 명시적으로 context pop을 수행해 부모 EV task까지 해제한다. 이는 아직 미구현인 정상 A3130 정리를 대신했다는 뜻이 아니다.

## 실제 실행 결과

| 항목 | 확인 결과 |
|---|---|
| 연속 LIN | e00_000_000의 기존 시작 harness →e40_000_000,7028@315 정상 yield, PC320 |
| mode | shared1/0→1/1, 이전1/0,flags513; queue2 tick 완료,세 번째 task의 기존 모드 UI 해제에서 중단 |
| EV task 실행 | **아직 없음**. event64 mode owner 생성/초기화 전 |
| 실제 시뮬레이션 완료 프레임 | **0**, actualFullFrame=false |
| 전환 전 player | canonical slot0/state1,위치[.5454002,-5.5113626,.19999999],camera 초기화2회 |
| 전환 전 실행 객체 | actor9/model12/body3/channel13/joint366/motionSet3,UI20/texture42 |
| 새 중단점의 실행 객체 | player=null,actor0/model0/body1/channel0/joint0/motionSet0,UI20/texture39 |
| 남은 body | native05DB70가 해제하지 않는7EBBC8 camera body. 강제 해제를 정상 exit로 사용하지 않음 |
| LIN/EV | context depth7,PC320,부모EV634/635/633와 task 유지,A3130 미도달 |

player/model/body 역참조와 camera.players/globals는 기존 공통 owner다. 모션 bank/channel도 같은 pool model에 붙는다. **실제 pose1073B0와 렌더 소비가 연결된 것은 아니므로 네 시스템의 통합 프레임 동작을 검증했다고 말하면 안 된다.** 이전의 독립 motion32 tick/player prefix 검사를 이번 연속 경로 중간에서 제거했다. 해당 모듈 자체의 회귀 검사는 유지한다.

fixture 없이 확인한 것은 원본 PE 호출/저장 명령, 실제 CPK의 LIN·EVENT64·EV 자료, 정상 명령이 요청한 queue와 기존 owner의 상태/해제 경로다. 전체 boot/UI/플랫폼 초기화 대신 수행한 기존 시작 orchestration,mode1/0 post-entry 상태,빈 초기 actor/particle,allocator tag29,입력type0·mouse serial0,RNG seed0,설정0,audio disabled,보조3411C0=null은 계속 **명시적 fixture**다.7028 yield 이후에는 component tick,추가 flag 주입,수동 EV load/start,강제 PC 이동이 없다.

자동으로 이루어지는 것은7028에 의한 queue 등록과 등록된 callback의 선택·수명 호출이다. **BBA50에 해당하는 tick 호출 자체는 검사 harness가 `advanceBeforeWorld(32)`로 구동한다.** 실제1225F0 전체 root loop를 연결한 결과가 아니며, 전환 대기 tick을 게임 시뮬레이션 완료 프레임으로 세지 않는다.

## EV의 다음 경로와 최소 의존성

EVENT64의64번은 실제로 `e00_000_200.ev8`(flags1)을 선택한다. 이 파일은 MSCRIPT 한 chunk이며 `[0,0,200]` LIN을 start0/end59/gate=true로 지시한다. `tools/research/inspect-event-mode-resource.ts`와 `cache/verification/event64-resource.json`은 **정적 자료 확인**이며 실행 성공이 아니다.

우선순위:

1. **0783A0 →B5820**. native256×80/32×136 UI texture-work 테이블과 기존 texture bank의 참조를 연결한다. 범용 NativeUiResources와 character cache를 중복 소유하지 않는다. B5820은 texture type/refcount를 검사하며 무조건 release 또는 임의의 빈 테이블로 통과시켜서는 안 된다. 이후07F540의 protected resource 선택,CE0E0/D0800/D1CC0/F5EE0 root 해제를 실제 생성 owner에 연결한다.
2. 기존 mode phase6 종료 후 BBE10의 공통 actor/resource/audio/texture 정리와 **A3130의 canonical context 해제**. flags600에 따라 유지되는 map/character cache를 통째로 폐기하지 않는다. 기존 ScriptContexts와 현재 UI roots가 일부 해제된 상태를 서로 어긋나게 만들지 않는다.
3. 새 callback086C40(0) →086430 →BBB50 →0865F0: EVENT64 load,04B870 task 생성,086B50 virtual56 준비,canonical event reference 게시. 현재 NativeEventTasks는 네 종류만 구현되어 있어 **MSCRIPT factory/init도 필요**하다. 자료 해독이나 독립 timeline 구동으로 이 단계를 대체하지 않는다.
4. 086C40(2)→086FA0:086670/086F00,25D0(60),공통 task 스택5개 생성. 086BC0 phase3은 EV update086E70와LIN A3DB0 및 gate를 함께 사용한다. 기존 timeline과 EventScriptSession을 이 소유권 아래 연결한다.
5. 종료는086DA0/0869F0의 대화·skip·timer gate,086D80/0868D0의 fade/audio/UI 정리,086D90/086970의 복귀 좌표·이전 mode 재요청이다. **원래 VM PC320으로 단순 복귀한다고 추정하지 않는다.** 후속 common mode 재구성/자원 복원 호출을 함께 추적해야 한다.

월드 별도 필수 의존성은0590C0→04FAA0와tail,1073B0 pose 소비,render/particle 갱신이다. 이번에는7028 흐름에 우선했다. full-frame false와game gate를 유지한다.

## 검증

기존432검사를 유지하며 queue·비제로 snapshot·fade/flag·오류 latch·map drain/실패·실제 CPK 회귀를 추가했다. **448검사 통과,skip0**,타입 검사·웹 빌드·raw PE13 call site/간접 callback 표 검사 통과. 전수 LIN 구조 감사 Steam831/Vita1666,관측opcode68,selector70/69. opcode 분류 **handler-local13/partial27/unimplemented40 유지**이며7028은 부분 구현이다.

실제 CPK: `node tools/verify-scene-activation-runtime.ts`. `cache/verification/scene-activation-runtime.json`의 modeTransition이 새 중단점이고 상위 playerCreation/camera는 **queue 실행 전** snapshot이다. teardown은 검사 종료 후 수동 정리이며 context depth8/EV task0까지 확인한다.

브라우저는 기존 `/session-check.html`을 사용한다. Chromium157.0.8103.79,pass/오류0/HTTP실패0/teardown=true,동일 PC320/UI 정리 중단. Firefox/iPhone Safari 및 원작 화면/전체 게임 동등성은 미검증이다. browser 근거는 `cache/verification/event-mode-browser.json`,node 로그는 `event-mode-tests.log`/`event-mode-lin-audit.log`/`event-mode-scene.log`다.

소유4174 서버 세션19288. 사용자4173은 변경하지 않았다. 새 진단 페이지나 별도 이벤트 실행기는 추가하지 않았다.
