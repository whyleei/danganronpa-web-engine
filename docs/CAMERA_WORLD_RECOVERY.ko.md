> 후속: [EVENT_MODE_RECOVERY.ko.md](EVENT_MODE_RECOVERY.ko.md).7028은 PC320까지 정상 yield하고 mode queue의 기존 UI 해제0783A0에서 중단한다. 이 문서의PC315는 이전 경계다.

# 카메라 초기화·정상 EV 배치와 후속 공통 실행

2026-11-17 후속. `060F80` 정지점을 해결했다. IDA `v5vn`의 Steam `game.exe` 입력 SHA-256 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`를 재확인했다. `noa32c.exe`는 분석하지 않았다. 아래 구현은 디컴파일·ASM, 실제 CPK 및 제어된 브라우저 검사와 대조했다. 원작 프로세스 전체 상태/화면의 동등성 검증은 아니다.

## 현재 정상 실행 위치

| 항목 | 실제 CPK / 브라우저 결과 |
|---|---|
| LIN | `e40_000_000.lin`, **PC315**, `7028 [00,40,01]` = event64/mode1에서 중단 |
| 정상7026 | **89에서 반환 완료**, 실제 `06C980` 배치와 후속 카메라 호출을 거쳤음 |
| player | 공통 slot0 / character1 / stateId1, `players.player`와 같은 객체 |
| 위치 | `[0.5454002023,-5.5113625526,0.1999999881]`, collision polygon5863 |
| player 방향 | `1.4660766125` rad, 원본 POST_PLY의2592 필드 |
| 카메라 초기화 | **2회**: 생성 직후 모델 heading, EV 배치 뒤 카메라 heading |
| EV 카메라 방향 | `1.8500490189` rad, POST_PLY flags2 때문에2600 필드 사용 |
| camera output eye | `[1.2099735737,-6.3778238297,1.7239152193]` |
| camera output target | `[0.9299048185,-5.4011077881,1.5499999523]` |
| camera output pitch / distance | `-0.1720104367` / `1.0160769224`, 실제 기존 PSM9 collision 코어 결과 |
| actor/model/channel/body/joint/motion set | **9/12/13/3/366/3** |
| UI resource / UI texture | **20 / 42**, 기존 캐릭터 cache model19/motion7/effect7/texture40 유지 |
| 실제 전체 게임 프레임 | **아직 완료되지 않음**. 카메라 초기화 갱신2회와 별도 부품 검사를 프레임 성공으로 계산하지 않음 |

`normalEVPlacement`는 이제 `NativePlayerCommand → createPlayer 반환 → playerRecord → camera →024340`의 정상 호출에서 얻는다. 이전처럼 중단 후 `placement.playerRecord`를 따로 호출하지 않는다. 현재 첫 구간의 chaser 슬롯은 실제 LIN 상태에서0/0이므로 `024340`의 빈 슬롯 반환을 실행했다. 이를 live chaser 업데이트 성공으로 확대하지 않는다.

## 연결한 소유권과 카메라 동작

`native-player-camera.ts`는 `NativePlayerStartupGlobals`의 기존 외부/runtime byte view와 공통 actor, controller17개, 후보 목록을 사용한다. 독립 player나 카메라 history 사본을 만들지 않았다. `native-camera.ts`의 reset/goal/보간/발행 계산과 `NativeCameraWorldCollision`을 재사용한다.

- `024BF1..024BFA` ASM은 model+4 heading을 XMM0에 싣는다. 기존 factory의 인자 없는 camera 호출을 실제 heading 전달로 수정했다.
- `060F80`의 mode, near/zoom/pitch/distance, 네 history, flag500 chaser 분기와 resetCount 쓰기를 복원했다. `2E4490=.4`는 확인한 `.data` initializer다.
- 초기화 마지막에 current eye를 `2E44C8..D0` staging 값으로 다시 쓰는 동작도 보존한다. 현재 fixture에서는 `[0,0,0]`이며 이를 방금 발행한 eye로 임의 보정하지 않았다. 비제로 staging/history 검사도 추가했다.
- `0583C0`의 후보 수·null terminator·잔여 tail, mode1/15와 `05A870`의 controller 조회를 기존 공통 owner에 연결했다. `040190`의 controller+3233/virtual80, `040230`의 selected index를 구분한다. 아직 없는 live virtual은 해당 분기에서 중단한다.
- `05BF00`의 일반 target, right-stick 회전·감도·work modifier·pitch clamp, recenter, controller mouse override60-tick timer를 연결했다. `115C20`은 `native-camera-input.ts`에서 같은 analog globals를 갱신한다. 새 mouse serial에는 실제 recenter adapter가 필수다. raw type0/동일 frame serial0 fixture의 native no-effect 분기를 플랫폼 입력 완료로 주장하지 않는다.
- 첫 구간의 target 보정에서 `041D00`은 원본의 실제 return0이다. 본 좌표를 임의 생성해 통과시키지 않았다. `057620`의 controller-directed camera, 다른 mode와 `057C00` left-stick damping 등은 필요한 분기에서 계속 막힌다.

## 모션·chaser·player update

`NativeModelMotion`은 `1014B0`의 두 채널과 primary/secondary bank 탐색을 기존 `advanceNativeMotionChannel`에 연결한다. bank 탐색 cursor/source가 두 채널 사이에 유지되는 원작 순서를 보존한다. secondary fallback 때 native bank flag가 **0x600**이 될 수 있어 기존 코어의 허용 범위를 수정했다. 채널의 resolved bank/source는 같은 resident cache를 참조한다. 공유 PSCa header+6 변경 시 오래된 bank count cache를 재사용하지 않는다. directory metadata 읽기도 알려진 source 범위를 넘으면 임의 값을 만들지 않는다.

실제 CPK에서 LIN 중단을 먼저 캡처한 뒤 **별도의32-tick model phase 검사**를 실행했다. body/frame2539, face/frame58, hair/frame105와 기존 channel/bank identity를 확인했다. 이는 `0590C0`부터 렌더까지 한 프레임을 완료했다는 뜻이 아니다. `1082E0 →1073B0 →106C80/106810`의 공통 joint/pose 소비·보간·material/packet 연결은 아직 남아 있다. 별도 CharacterObject의 frame0 표시로 대체하지 않았다.

`NativePlayerChasers`는 `024340`, `063EB0`, `064710/063840`을 기존 factory/placement/motion owner에 연결한다. follow target은 같은 actor이며3072-byte history 하나를 보유한다. CHARACTER의 다섯 bank ID와 PARAMS 기반 배치를 재사용한다. 비제로 history/bone 보존을 검사했다. 실제 첫 LIN에서는 슬롯0/0 반환만 검증했고, live `063230` update 및 flag500의 `064570` 등은 미구현이다.

`NativePlayerUpdate`는 `0590C0`의 body flag·조준 표시 reset·weapon selection·배터리 회복·타이머·입력 hold·동일 RNG의 상태 전환 처리까지 복원했다. 첫 player movement state0은 원본 표 `2E4300 →04FAA0`이다. **현재 여기서 명시적으로 중단**한다. handler를 공급해도 아직 없는 `024DA0` 이후 공통 tail을 성공으로 반환하지 않는다. callback을 factory에 연결했지만 실제 전체 world loop를 가동했다고 주장하지 않는다.

## 정상 종료와 실패 계약

`NativePlayerStateExit`가 정상 **05DB70**을 담당한다. prefix cleanup을 호출하지 않는다. 실제 CPK 생성 객체를 `NativeActorLifecycle.clearPlayers →stateExit[1]`로 해제해 다음을 확인했다.

1. tool detach/release, action stack destructor, `048A50` inventory destructor. task phase2 callback을 임의 실행하지 않는다.
2. `0351D0`의 조준 actor3개, target texture, `033C20`의 registry/pointer texture/body, 비활성 `0331E0` 분기.
3. flags475/476와 world08000000 해제. LIN 중단 뒤 이 세 bit를 세운 **명시적인 비제로 종료 fixture**도 별도로 기록했다.

원본05DB70은 **7EBBC8 camera body를 해제하지 않는다.** 정상 종료 직후 UI root20개·PAK texture39개와 camera body1개가 남는다. 검사 종료의 별도 world/resource 정리에서 이를 해제한 후 actor/model/body/channel/joint/motion set/UI texture가 모두0임을 확인했다. 공통 캐릭터/맵 cache의 resident 자료와 실행 객체 개수는 별개다.

managed CPU/ImageBitmap 자원의 파괴 계약을 UI owner에 명시했다. 외부 GPU backend는 실제 completion owner 없이는125F30 경계를 통과하지 못한다. active sound, live aiming registry/effect, active bone/companion HUD 등의 미해결 분기는 계속 실패한다. 종료 중 오류가 나면 이미 실행한 해제를 다시 반복하지 않도록 동일 actor lease의 실패를 유지한다. 이 분기까지 모든 종료 기능을 복원했다는 뜻은 아니다.

## 프레임 순서 수정과 비동기 준비

원작 `1225F0 →105280 →002850/0028A0`, `BBA90`, `086230`을 대조하면서 기존 공통 world callback에서 **phase 인자가 누락된 오류**를 발견했다. BBA90의 tail `jmp rdx`는 ECX를 보존한다.

```text
actor callbacks
  → BBA90(3) →0860B0 → LIN A3DB0
  → body / model1014B0 / actor bounds
  → BBA90(4) →086100 → camera 및 공통 후속
  → particles / post effects
  →105380 →002B70 → BBA90(5)와 model/render 준비
```

phase5의086180도 world20000000 분기에서는A3DB0를 추가 호출하므로, 모든 LIN 처리를phase3 한곳으로 합치면 안 된다. `NativeWorldLoop`가 이제3/4를 실제 callback에 전달한다. browser 비동기 준비는 필수 `preparation {pending,error}` view로 받는다. `NativeContextCommands`도 기존 pending 작업의 조회 view를 제공한다. 준비 완료와 LIN command acknowledgement는 구분한다. 비동기 phase3에는 실제 `resumePhase3(clock)` continuation이 필수이며, 준비 완료 후 이 continuation이 기존 LIN을 재개·acknowledge한 다음에만 physics로 넘어간다. continuation이 없으면 성공 처리하지 않는다. phase3에서 준비가 시작되면 actor callback을 다시 실행하지 않고 중단하며, 완료 후 **원래 clock**으로 physics 이후만 재개한다. 대기 중 들어온 큰 delta를 누적하지 않는다. 준비 실패와 미지원 phase4 비동기는 성공 프레임이 되지 않는다.

이것은 root 플랫폼 clock·모든 mode/EV 작업을 연결한 완성된 게임 루프가 아니다. 실제 원본 데이터 경로의 `actualFullFrame=false`를 유지한다. root를 연결할 때 map/mode를 포함한 모든 실제 준비 owner를 이 view에 묶고, pose/particle/render의 미구현 의존성을 먼저 해결해야 한다.

## 검증과 다음 작업

기존408개를 유지하고24개 추가: **432개 통과, skip0**. 타입·웹 빌드·실제 CPK 검사 통과. Chromium157.0.8103.79에서 정상 PC315, 실제 EV 배치, 카메라 초기화2회, 공통 bank 갱신 부품, 정상 exit 및 전체 검사 자원 정리를 확인했다. page/console 오류0, HTTP 실패0, teardown=true. Firefox/iPhone Safari·원작 화면·전체 게임 동등성은 미검증이다.

재현: `npm test`, `npm run typecheck`, `npm run build:web`, `node tools/verify-scene-activation-runtime.ts`, 기존 `/session-check.html`. 증거는 `docs/evidence/camera-startup-recovery/`의 C·선택 ASM, `cache/verification/scene-activation-runtime.json`, `camera-tests.log`, `camera-browser.json`이다. 일부 offline ASM 파일은 명시한 pdata 범위의 **fragment**이며 전체 함수의 근거로 확대하지 않는다.

다음 실제 LIN 의존성은 **7028@315 event64/mode1**이다. 현재 world00800000 분기는 `09E860 →A2F80 →BBBF0(1,1,512)`로 mode/context 전환과 후속 EV 실행을 요구한다. 기존 mode queue·LIN/EV owner와 event timeline을 재사용해야 한다. 이와 함께 `04FAA0`와0590C0 tail, `1073B0` pose 소비, live chaser/다른 camera 분기를 복원한다. opcode 구조/실행 분류는 handler-local13/partial27/unimplemented40을 유지한다.

소유 로컬 서버4174 세션58646. 사용자4173과 `noa32c.exe`는 변경하지 않았다. `game.html` native gate는 유지한다.
