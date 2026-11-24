# Steam 웹 엔진 아키텍처 검토

2026-11-23. Steam의 저장된 디컴파일·어셈블리, 현재 엔진 소스, 실제 CPK 검증 기록을 대조했다. Steam 실행 순서는 `game.exe`를 기준으로 한다. Vita의 기존 분석은 시간 계산과 대기 모션의 공통점·차이를 확인하는 데 사용했다. 아래 원본 호출 흐름은 정적 분석 결과이며 브라우저에서 모두 실행된 기록은 아니다.

**판단** 현재 자산 계층과 공통 상태 오너를 유지한다. 첫 프레임의 핵심은 `game.html`에서 일반 모드와 이벤트 모드를 같은 root에 설치하고, 이미 있는 월드·UI·렌더러에 pose 및 프레임 제출을 연결하는 것이다. 최신 실제 CPK 검증은 플레이어 콜백 한 번의 반환과 EVENT64 PC53까지다. 둘 다 검사 진입점에서 구동했으며 게임 root 완료는 0이다.

## 1. 원작과 TypeScript 시스템 대응

### 원작 진입과 모드 수명

```text
PE start → CRT → WinMain → 114040
  초기화 105240 또는 CInit2Thread → 085810 → A3530 → BBBF0(0,0,0)
  플랫폼 루프 114B50 → 1225F0

새 게임 097AA0 → 099A90 및 설정·난이도 반영 → BBBF0(1,0,164)
  → 일반 모드 초기화 086230 → 085C10 → 085C70
  → A5DC0(0,0,0) → e00_000_000.lin → A3DB0
  → 맵·EV·캐릭터 준비, 시작 LIN 진행
  → e40_000_000.lin 7026@89 → 공통 플레이어 게시 및 EV 배치
  → 7028@315 → BBBF0(1,1,512) → 기존 모드 phase 6 · A3130
  → EVENT64 mode 086C40 phase 0/1/2
  → EV8/MSCRIPT → e00_000_200.lin
  → 종료 조건 충족 시 086D90/086970 → 이전 모드 재요청
```

새 게임의 첫 LIN은 `085C70`의 인수와 `A5DC0`의 파일명 조합으로 확인했다. `e00_000_105.lin`은 타이틀 경로다. EVENT64 복귀는 저장 좌표를 사용한 모드 재진입이다. 예전 PC320의 VM을 보존해 다시 실행하는 방식으로 해석하면 actor·UI·LIN 수명이 어긋난다. [새 게임 호출 근거](LIN_EXECUTION_AUDIT.ko.md) · [모드 전환 근거](EVENT_MODE_RECOVERY.ko.md)

### 원작 프레임 순서

```text
114B50 → 1225F0
  ① 121B20   Steam clock 표본 생성
  ② 105280   시뮬레이션 활성 조건 검사 및 frame/tick 갱신
       002850 → BBA50 전환 큐 처리
          전환 큐가 이 틱을 점유하지 않으면 BC2D0 actor callback → BBA90(3)
       0028A0 → 월드 목록에서 body 수집 → FB350/F9AF0 물리
          → 동일 모델 위치 동기화 → 1014B0 모션 채널 → BC380 판정 범위
          → BBA90(4) → FD470/FD920 효과·입자 → 12A900 → 맵 각도
  ③ 10D7C0  활성 파일 I/O 요청의 진행·완료 처리
  ④ 105380 → 002B70
       조건부 0767A0 timeline 목록 갱신 → 124B80 카메라 행렬
       → BBA90(5) → 조건별 모델 준비 1084C0 → 118970 → 119900
       → 11D140 등 후속 렌더 준비
  ⑤ 121D70   대상·깊이 설정, 준비된 작업 소비(124B00 포함)
  ⑥ swap-chain Present
```

`002850`은 큐 처리로 actor·phase 3을 건너뛰어도 0을 반환한다. `105280`은 그 반환값이 음수가 아니면 `0028A0`을 호출하고, 월드 단계에는 별도 플래그 조건이 있다. `1225F0`의 렌더 준비·제출도 `105280`과 별도 호출이다. 전환·일시정지 중 기존 화면을 표시하는 것과 활성 시뮬레이션 프레임 완료를 따로 집계해야 한다. 이 분기는 Steam IDA의 `002873–002894`, `10535C–105374`, `12265C–122675`에서 재확인했다. [시뮬레이션 원본](evidence/camera-startup-recovery/0x140105280_0x140105280.c) · [렌더 준비 원본](evidence/camera-startup-recovery/0x140002B70_0x140002B70.c) · [root 원본](evidence/camera-startup-recovery/0x1401225F0_0x1401225F0.c)

일반 모드 `086230`은 phase 3/4/5에서 각각 `0860B0/086100/086180`을 호출한다. phase 3의 `A3DB0` 외에도 phase 5에서 world bit `0x20000000`과 `04EF60` 조건이 맞으면 LIN을 다시 호출한다. phase 5의 UI는 `A3A80 → 07F2D0(0) → BE790 → 07F2D0(1)` 순서다. 이벤트 모드의 phase 5에는 오너 +38 조건이 있다. 최종 GPU 소비는 이후 `121D70` 안의 `1222A0 → 124B00`에서 확인했다. [일반 모드 원본](evidence/camera-startup-recovery/0x140086230_0x140086230.c) · [일반 표시 갱신 원본](evidence/camera-startup-recovery/0x140086180_0x140086180.c) · [이벤트 모드 원본](evidence/event-mode-recovery/0x140086C40_0x140086C40.c)

| 시스템과 Steam 주소 | 현재 모듈과 상태 오너 | 현재 검증과 남은 연결 |
| --- | --- | --- |
| 플랫폼·부팅 `114040 → 085810 → A3530`, 새 게임 `097AA0 → 099A90` | [native-runtime-storage](../src/runtime/native-runtime-storage.ts)의 공유 메모리, [native-game-state](../src/runtime/native-game-state.ts)의 save·checkpoint, `native-random.ts`, 공통 UI·캐시 | **CPK 부분 통합.** 실제 초기화 테이블·시작 LIN을 소비한다. mode1/0, allocator tag, RNG seed, 입력 타입, 오디오 비활성은 검사 하네스의 명시적 초기 조건이다. 타이틀→New Game→첫 모드가 자동으로 연결된 브라우저 진입점은 없다. |
| 데이터 전달과 I/O `10D7C0`, 맵 완료 `086180 → BAE70` | [prepared store](../src/server/prepared-store.ts), [asset client](../public/asset-client.js), `NativeMapCache`, `NativeContextCommands`, `NativeMapTransition` | **CPK 부분 통합.** 사전 변환·저용량은 같은 산출물 계약과 같은 런타임을 사용한다. Promise 완료, 맵 게시, LIN 명령 확인은 별개다. 브라우저 root가 공통 준비 상태를 소비하지 않는다. 원본의 파일 읽기 작업 테이블은 웹 I/O로 대체 가능하다. |
| mode queue `BBBF0/BBC70 → BBA50`, phase dispatch `BBA90` | [NativeModeQueue](../src/runtime/native-mode-queue.ts), `NativeTaskStack`, `NativeModeCleanup` | **CPK 부분 통합.** 7028이 전환을 등록하며 기존 phase 6, actor·UI 정리와 A3130, 이벤트 모드 설치를 통과한다. 큐 tick은 검사 코드가 공급한다. 검사에서 일반 모드 콜백은 phase 6만 허용한다. |
| 일반 LIN `085C70 → A5DC0 → A3DB0/A6EA0` | [ScriptTransitionHost / ScriptSession](../src/runtime/script-host.ts), [NativeScriptContexts](../src/runtime/native-script-context.ts), `LinMachine`, `NativeContextCommands` | **CPK 부분 통합.** 기존 시작 LIN·`e40_000_000.lin`의 확인 구간과 work/flag/PC 연동을 검증했다. 일반 모드 phase 3/5와 모든 문맥 호출은 연결되지 않았다. 파싱·인식은 명령의 실행 지원 범위를 나타내지 않는다. |
| 맵·EV·캐릭터 사전 준비 `A5590`, `BB310/B4B90/BB3C0`, `023500` | `NativeScenePrepass`, `NativeMapTransition/Activation/Publisher`, `NativeMapResources`, `NativeCharacterPreloader/Resources` | **CPK 부분 통합.** 초기 맵 101, 사전 준비와 차용 문맥, EV634/635/633, 실제 `06C980` 배치까지 확인했다. 정상 신규 actor 클래스·다른 맵 전환 전체는 별도 의존성이다. |
| EVENT64 `086C40 → 086BC0 → 086E70/A3DB0` | [NativeEventRuntimeMode](../src/runtime/native-event-runtime-mode.ts) → [EventScriptSession](../src/runtime/event-script-session.ts), `NativeEventTimeline`, `NativeEventDataResource/Tasks`, 공통 문맥 | **CPK 부분 통합.** 실제 EV8이 LIN을 요청해 PC53에 도달했고 정리를 확인했다. phase 1/4의 비어 있는 구현은 이 원본 모드에서 확인된 무동작 분기다. 다른 EV task 유형과 정상 종료·일반 모드 재진입은 미검증이다. |
| actor·플레이어 `BC2D0`, `7026 → 0590C0/04FAA0/024DA0`, `05DB70` | [NativeActorPool](../src/runtime/native-actor-pool.ts), [NativeActorLifecycle](../src/runtime/native-scene-lifecycle.ts), `NativePlayerCreation/State/Update/StateExit`, 기존 motion channel·interaction slot | **CPK 부분 통합.** 설치된 플레이어 콜백이 공급 clock 32에서 정상 반환하고 동일 객체를 사용했다. 후보 없음, world `0x800000`, 이동 상태 0으로 한정된다. 활성 입력·WCM·AI·여러 movement state는 별도다. |
| 입력·물리·카메라 `116460`, `FB350/F9AF0`, `086100 → 0583C0` | [createGameInput](../public/game-input.js), `NativeCameraInput`, [NativeWorldLoop](../src/runtime/native-world-loop.ts), `NativeBodySolver`, `NativeMapCollision`, `NativePlayerCamera` | **커널·독립 검사.** 실제 맵과 플레이어의 배치·카메라 초기화는 CPK 검증에 포함된다. 브라우저 물리 커널 검사는 별도 fixture를 사용한다. 라이브 입력 및 일반 모드 phase 4의 연속 카메라·월드 시뮬레이션은 미연결이다. |
| 모션·pose·판정 범위 `1014B0`, `BC380 → 1082E0 → 1073B0`, 렌더 `119900` | `NativeModelMotion/NativeMotionBank`, [model-transform](../src/runtime/model-transform.ts)의 `selectPoseRecords` 및 행렬, [native-actor-bounds](../src/runtime/native-actor-bounds.ts), 공통 joint pool | **부분 통합 및 독립 검사.** 실제 motion bank 바인딩은 확인했다. 채널 평가·행렬은 독립 검사에서 확인했으며 canonical joint 행렬을 판정·부착·렌더가 함께 소비하는 `1073B0` 경로는 미연결이다. |
| HUD·대화 `079A90`, `A3A80/07F2D0`, `11FA90/11FBC0` | `NativeGameUi`, `NativeUiResources`, `DialogueHost`, [NativeDialoguePresentation.bindResourceSubmission](../public/native-dialogue-view.js) | **CPK 부분 통합.** 보호 UI·폰트·도형과 글리프가 공통 renderer 준비까지 도달했다. `7001`은 phase 3에서 대기값을 읽고, 이벤트 phase 5가 같은 sample에서 차감한다. 입력 edge의 실제 소비와 일반 모드·EV의 화면 합성은 미확인이다. |
| 프레임 준비·제출 `002B70 → 121D70 → Present` | [ModelPipeline](../src/runtime/model-pipeline.ts), [World3D](../src/runtime/world3d.ts), [Renderer3D](../src/runtime/renderer3d.ts), `createRenderScheduler` | **독립 렌더와 게임 연결을 분리.** 독립 UI draw 4회와 픽셀 검증이 있다. 최신 CPK 세션은 작업 준비 2개·draw 0·root 프레임 0이다. [game.js](../public/game.js)는 실행 gate만 게시하며 root를 구성하지 않는다. |

최신 Node·Chromium CPK 기록에서 이벤트의 VM과 canonical PC는 모두 53이다. 플레이어의 별도 콜백과 EVENT64는 같은 실행에서 앞뒤로 검사했지만 동일 root scheduler가 실행한 결과는 아니다. 파일 형식과 자원 전달 검증, actor 콜백 반환, GPU 제출, 완성 프레임은 각각 다른 증거다. 기존 회귀 로그는 470개 통과이며 이번 문서 검토에서는 테스트를 새로 실행하지 않았다. [Node 기록](../cache/verification/player-interaction-node.json) · [Chromium 두 모드 비교](../cache/verification/player-interaction-browser.json) · [기존 회귀 로그](../cache/verification/player-interaction-tests.log)

## 2. 첫 정상 브라우저 게임 프레임

### 의존성 그래프

```text
공통 Asset Provider ──→ 준비된 LIN/EV·맵/충돌·actor·UI·GPU 자원
          │                         │
          └─→ 공통 세션 부팅 ──→ 설치된 일반 모드 및 canonical LIN
                                      │
입력과 Steam clock 표본 ──→ root 한 번의 실행 ──→ NativeModeQueue
                                      │                ├─ 일반 모드 086230
                                      │                └─ 7028 전환 후 이벤트 086C40
                                      │
                                      ├─ actor callback → phase 3 LIN / EV·LIN
                                      │                   └─ 준비 장벽 → 동일 표본으로 재개
                                      ├─ 물리·채널·판정 pose → phase 4·카메라·효과
                                      ├─ phase 5 UI/이벤트·맵 준비 → 모델 pose·draw 작업
                                      └─ 공통 렌더 제출 → 프레임 결과 게시
```

Steam의 검사 경로에서 `121B20`이 실제로 게시하는 정수·부동소수 delta는 32, 정규화 값은 1이다. 현재 `NativeClock`은 **Vita**의 elapsed window 모델이며, `RenderIndependentClock`의 누적·backlog 절단은 포트의 정책이다. 따라서 Steam의 처음 통합에서는 명시적 Steam 표본을 사용하고, rAF와 적응 해상도는 표시 정책으로 둔다. 새 rAF마다 같은 phase 3/5를 다시 호출하면 LIN 대기·입력 edge가 중복 소비된다. 프레임 번호가 화면 갱신 횟수와 독립적이어야 한다. [Steam 시간 원본](evidence/player-control/0x140121B20_0x140121B20.c) · [Vita 시간 분석](formats/TIMING_NATIVE_P3.ko.md)

| 순서 | 최소 구현·검증 | 완료 판정 |
| --- | --- | --- |
| **1. 공통 세션 구성과 실제 진입** | `session-check.js`의 입증된 구성에서 필요한 초기값과 소유 관계를 추출한다. `game.html`의 단일 세션이 storage, actor pool, map publisher, script contexts, mode queue, UI와 renderer를 생성한다. 새 게임 요청을 처리하는 일반 모드 초기화를 붙이고 실제 LIN이 준비될 때까지 기다린다. | 사용자 시작에서 canonical 초기 상태가 만들어지고 첫 LIN이 실제 경로로 설치된다. 검사 코드가 부여하던 mode·PC·활성 자원은 완료 기준에 사용하지 않는다. |
| **2. Root의 모드·시간·비동기 접합** | `NativeWorldLoop`의 `managerBusy`와 `managerPhase`를 같은 `NativeModeQueue`에 바인딩한다. 일반 모드 phase 3에는 `ScriptSession`, 이벤트 모드에는 이미 있는 `NativeEventRuntimeMode`를 설치한다. 맵 완료·LIN 명령 확인·모드 작업 대기를 각 owner에서 확인한다. | 동일한 sample로 중단 지점을 이어가며 앞서 끝난 actor·입력·LIN을 반복 실행하지 않는다. 전환 큐를 처리하는 루프가 준비 장벽에 막혀 영구 대기가 되지 않는다. |
| **3. 첫 도달 월드의 실제 소비 연결** | 기존 `NativeBodySolver`, 활성 맵, motion bank, `refreshNativeActorBounds`, 카메라와 phase 4를 연결한다. 필요한 bone endpoint·부착만큼 `1073B0`의 공통 pose를 우선 구현한다. 입력 어댑터는 중립 표본도 실제 경로로 전달하고 잠금 상태를 존중한다. | body에서 모델로 상태가 전파되며, 활성 분기가 요구하는 pose·카메라·효과 처리가 완료된다. 중립 입력으로 첫 프레임을 확인한 뒤 별도 프레임에서 실제 입력 상태 전이를 확인한다. |
| **4. Phase 5와 단일 렌더 제출** | phase 5가 원작 순서로 UI·글리프·모델 작업을 준비한다. 하나의 renderer가 canvas 대상과 자원 lease를 소유하고 월드·UI를 제출한다. 기존 `Renderer3D`의 draw/순서·블렌딩을 사용한다. | 유효한 작업이 실제 GPU draw에 도달하고 제출 오류·context loss·미완료 의존성이 없다. 시뮬레이션 완료, 준비된 작업 수, GPU draw 수, root 완료를 별도로 기록한다. |
| **5. 전환 전후 연속 검증** | 첫 준비 가능한 일반 모드와 EVENT64를 같은 root로 실행한다. 7028의 원래 fade·queue·정리 조건을 그대로 거치고, 활성 모드에만 phase를 전달한다. | 일반 모드의 실제 프레임과 EVENT64의 실제 프레임을 구분할 수 있고, 새 프레임마다 canonical context/owner가 하나다. PC53에 이르는 기존 상태와 비교하고 정상 복귀는 별도의 연속 검증으로 남긴다. |

### EVENT64와 일반 플레이어의 합류 지점

1. root가 모드·시간·입력 표본을 보유한다. 일반 모드에서 player update는 이미 pool entry에 설치되어 있으므로 `BC2D0`에 해당하는 `NativeWorldLoop` 순회로만 실행한다. 진단의 직접 player 호출을 root에 옮겨 반복할 이유가 없다.
2. 일반 phase 3의 LIN이 `7028`을 실제로 만나면 기존 `NativeEventModeCommand`가 큐만 요청한다. 이후 `NativeModeQueue`의 phase 6과 A3130이 이전 mode·context를 정리한다. 이벤트 mode의 phase 0/2가 EV resource·task·LIN 세션을 만든다. 이벤트를 맞추려고 PC나 mode를 강제로 바꾸지 않는다.
3. root는 설치된 한 mode에 phase 3/4/5를 전달한다. `EventScriptSession`의 timeline load 재개와 `NativeWorldLoop`의 `resumePhase3` hook을 연결해 원래 sample을 유지한다. `NativeContextCommands`의 명령 진행 상태는 세션 자체의 `loading`과 구분한다. 준비 완료를 알리는 Promise가 resolve되면 중단된 명령을 확인·재개한다. `7001`의 화면 대기나 입력 대기는 I/O 정지와 달라 이후 phase가 정상 진행해야 한다. 같은 tick의 대화 시간 차감은 phase 5에서 한 번만 발생한다.
4. `NativeModeQueue`의 pending과 LIN·EV I/O의 pending을 별도 조건으로 본다. 전환이 일반 actor·phase 3을 보류하는 동안에도 queue·fade·필요한 자원 완료 처리는 진행되어야 한다. 반대로 일반 phase 3을 재개하기 전 새 clock이나 input edge가 그 작업에 섞여서는 안 된다.
5. 이벤트 모드의 종료는 저장 좌표·이전 mode에 대한 새 요청이며 phase 6이 세션·task·UI lease를 정리한다. 플레이어 루프를 이벤트에서 따로 계속 호출하거나 과거 mode instance를 부활시키지 않는다.

### 첫 프레임과 전체 플레이의 경계

| 첫 프레임에 충족해야 할 조건 | 실제 분기 도달 뒤 확장할 범위 |
| --- | --- |
| 정상 진입과 현재 mode phase, 초기 LIN과 이미 요구된 자원, actor·body·model의 동일성 | 전체 타이틀 메뉴, save/continue 및 엔딩 분기. 다만 사용자가 선택한 진입에 필요한 초기화는 선행 조건이다. |
| 현재 월드에서 호출되는 물리·채널·카메라와 판정·렌더가 읽는 pose | 아직 호출되지 않은 적 AI, chaser, 특수 bone·재질·월드 효과. 첫 월드가 호출하는 분기는 필수다. |
| 실제 입력 표본의 전달과 lock, 올바른 pause·입력 edge 수명 | 활성 이동·조준·사격, WCM 대화·물체, wheel·복합 d-pad·touch, 전체 입력과 음향 경로. 첫 프레임 뒤에도 이 기능이 있어야 전체 플레이가 가능하다. |
| 현재 화면의 보호 UI와 필요한 GPU 자원의 실제 제출 | 다른 효과·UI·EV 레코드, 영화·음성·음악 및 기기별 입력. 원작이 현재 구간에서 요구하면 미지원으로 기록한다. |
| 시작부터 첫 프레임까지 정상 종료·실패·취소의 안전성 | 전체 LIN opcode/selector, 다른 맵·챕터·모드 진입과 복귀의 통합 검증. EVENT64 PC53은 한 검증 지점이다. |

현재 `game.html`의 Run은 비활성 상태다. 첫 프레임 검증은 실제 시작 버튼에서 세션을 구성하여 실행한다. 완료 조건은 phase 3/4/5의 필요 분기와 시뮬레이션·pose·렌더 준비·실제 화면 제출을 통과한 한 root 실행이다. 화면을 다시 표시하는 횟수, `NativeWorldLoop.lastFrameComplete` 단독, UI work 수, 독립 GPU draw 수는 각각 따로 보고한다.

## 3. 유지할 구조와 수정할 접합점

| 영역 | 판단 | 우선 수정점 또는 유지 이유 |
| --- | --- | --- |
| **공통 상태와 자산 Provider** | **유지** | `bindNativeRuntimeStorage`의 한 storage, `NativeGameState`의 work/flags, pool/list의 동일 actor, 현재 map publisher, 단일 UI bank·GPU renderer 계약을 유지한다. 사전 변환·저용량은 시작 입력만 다르다. 새 게임 이벤트 때문에 Provider를 바꾸거나 모델·body를 복제할 필요가 없다. |
| **Node·브라우저 구성 중복** | **접합 우선** | `tools/verify-scene-activation-runtime.ts`와 `public/session-check.js`가 loader 선택과 mode·UI·player 생성·tick·정리를 각각 구성한다. 프로덕션 세션 구성은 한 곳에 두고 진단은 clock·입력·관측 지점만 공급하게 한다. 원본 주소 상수를 전부 다시 나눌 필요는 없다. |
| **Queue·world 대기 상태** | **수정** | `NativeWorldLoop.advance`의 전역 `preparation.pending`을 queue의 busy 전체에 바로 연결하면 앞단에서 반환해 `BBA50` 펌프가 굶을 수 있다. queue 처리, phase 3 acknowledgement, 이후 물리·렌더의 게시 시점을 구분한다. phase 4 뒤 비동기 발생은 현재 오류 처리 범위다. `NativeWorldLoopState.flags`와 camera candidates는 canonical view로 공급한다. `NativePlayerCamera.update`도 후보를 모으므로 별도 루프에서 같은 값을 다시 작성할 이유가 없다. |
| **LIN 실행 래퍼와 소유권** | **유지 후 좁게 수정** | `ScriptTransitionHost`는 공유 scalar/context slot을 바인딩하고 `NativeScriptContexts`는 파일·PC·EV 수명을 보유한다. 일반·이벤트 래퍼가 `LinMachine`을 공유하는 것은 서로 다른 native mode 진입이므로 유지한다. `WorldScriptRunner` 및 `EventScriptSession`의 legacy stack은 canonical context와 공존시키지 않는다. 일반 `ScriptSession`의 직접 교체는 현재 `host.validate()`에서 살아 있는 context를 거부하며, 기존 prepare 성공 분기도 새 machine을 canonical context에 바인딩하지 않는다. 실제로 도달하는 파일 교체는 canonical pop·설치에 연결하고 일반 VM/slot PC의 동기화를 확인한다. |
| **Pose·모델 상태 중복 위험** | **수정** | `CharacterObject/MotionPlayer`는 미리보기용 pose·시간·모델 수명을 소유한다. 게임 actor에 여기에 다시 재생 상태를 부여하면 `NativeModelMotion`과 타이머·명령·root motion이 갈라진다. 행렬 계산·BNC 자료 해독·skin palette 구성은 재사용하고, `NativeActorModel`/joint pool이 pose를 한 번 평가한다. `World3D`는 GPU instance와 포즈 스냅샷만 소비한다. `BC380`은 bone endpoint에서 pose를 앞당겨 요구할 수 있으므로 렌더 시점에만 계산하는 방식으로 고정하지 않는다. |
| **Phase 5와 UI·GPU 제출** | **최우선 접합** | `NativeEventRuntimeMode.phase(5)`는 현재 제출 callback을 즉시 부르고, `World3D.render()`는 `Renderer3D.begin()`으로 대상을 다시 연다. 둘을 원래 호출 순서대로 직결하면 앞서 그린 UI가 뒤의 clear에 덮일 수 있다. Phase 5는 glyph 캡처 → UI 재생·대기 갱신 → geometry 준비를 보존하고, root의 단일 소비 지점에서 월드와 UI를 합성한다. 준비와 draw를 분리해 보관한다면 제출 전까지 texture lease를 유지한다. `DialoguePanel`과 `NativeDialoguePresentation`의 미리보기 constructor는 별도 표시용이며, 게임 HUD는 기존 bank를 쓰는 `bindResourceSubmission`을 사용한다. |
| **원본 구조의 단순화 범위** | **동작 중심으로 유지** | native 주소별 함수나 포인터 테이블을 일대일로 복제할 필요는 없다. 명령의 상태 변경, 호출·종료 순서, 입력 edge·대기 단위, actor의 pool/list 순서, pose 발행과 UI bucket/블렌딩을 보존한다. 브라우저에서는 자료 준비를 Promise/worker, 프레임 예약을 rAF, renderer를 WebGL2로 처리한다. 내부 자료 구조는 typed view·lease·정렬으로 표현하고 native scratchpad, 60개 파일 요청 테이블, D3D vtable 및 멀티윈도우 호출을 새 엔진의 요구사항으로 만들지 않는다. |

기존 분석 문서의 상태 표는 작성 당시 기록이다. 이번 판단에서는 최신 [인수인계](SOL_HANDOFF.ko.md)의 실제 검증과 코드의 정상 진입점을 우선했다. 근거가 충돌하기 쉬운 queue·clock·최종 제출은 저장된 원본과 연결된 Steam IDA에서 대조했다. Vita와 형식·기본 모션 번호가 다른 경우 Steam 값을 유지한다. [기존 메인 분석](ENGINE_MAIN_AUDIT.ko.md) · [월드·카메라 분석](CAMERA_WORLD_RECOVERY.ko.md) · [원본 엔진 호출 지도](ENGINE_RUNTIME.ko.md)
