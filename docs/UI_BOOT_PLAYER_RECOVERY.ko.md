# 공통 UI boot와 정상 player 게시 복원

최신 후속: [카메라·정상 EV 배치·후속 실행](CAMERA_WORLD_RECOVERY.ko.md)을 우선 읽는다.060F80과정상7026 반환·실제EV배치를통과해PC315/7028 event64 mode1에서중단한다.432검사통과, 실제full-frame은미완료다. 아래060F80 정지는이전단계기록이다.

2026-11-17 후속. 앞선 HUD 문서의 `BFEA0` 정지점은 아래 범위에서 해결했다. Steam `game.exe` SHA-256 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`, IDA `demo`의 디컴파일·선택 ASM, 같은 파일의 raw PE 표 및 설치 CPK를 대조했다. 원작 프로세스의 전체 상태/화면과 나란히 비교한 동등성 검증은 아니다.

## 현재 실제 실행 결과

`tools/verify-scene-activation-runtime.ts`와 기존 `/session-check.html`에서 실제 시작 LIN·맵·EV·캐릭터 자료로 실행했다. 새 진단 화면을 추가하지 않았다.

| 항목 | 중단 직전 값 |
|---|---|
| LIN / PC | `e40_000_000.lin`, 정상 `7026@89`, 저장 배치 ID `[635,50,1]` |
| player | 공통 actor slot0, character1, **stateId1**, 공통 `players.player`와 동일 객체 |
| 활성 actor / model / channel / body / joint | **9 / 12 / 13 / 3 / 366** |
| 활성 motion set | **3**, body/face/hair primary ID **1/2/3**, secondary 없음 |
| UI resource / 실제 UI texture | **20 / 42** = boot PAK 이미지39 + named CG3 |
| 캐릭터 자원 캐시 | model19 / motion7 / effect7 / texture40, 기존 사전 준비 자료 재사용 |
| 맵 | 101, geometry/collision6092 faces, 준비된 표면 texture48 |
| 새 필수 중단 | **`024BFA → 060F80` 카메라 초기화** |

`060180`이 반환한 후 원작 `024A99` 순서대로 state1을 기록했고, `022C80` 뒤 `024BEA`에서 공통 player를 게시했다. **7026 자체는 아직 완료되지 않았다.** `060F80`이 막혀 factory가 반환하지 않았으므로 `06C980`의 최종 EV 배치, 후속 LIN 실행, `0590C0` player update는 아직 정상 경로로 진입하지 않았다. 현재 player 위치는 초기 collision 배치 `[0,0,0.1999999881]`다. 검사 끝의 `isolatedEVPlacement`는 중단 뒤 배치 부품만 따로 검사한 값이며, VM의 성공으로 계산하지 않는다.

motion bounding 연결 후 player body halfX/halfY=`0.4488893747`, height=`1.6054228544`, maxDrop=2다. 앞선 문서의 body 크기0은 연결 전 상태였다. 임의 capsule로 보정하지 않았다.

## 구현한 원작 경로

`native-ui-boot.ts`의 `NativeGameUi`가 한 `NativeUiResources`와 한 `NativeHealthHud`를 사용한다. `079A90`의 실제 순서로 다음을 연결했다.

1. 기존 `CFA80/CFED0/CF460` health 초기화.
2. `CDBE0 → CDC30`: 56-byte Jeno root, PAK3개, `act_jeno_01fever.bct`, 이름54개/UV/순서 등록.
3. `D1B90 → D1BD0`: 16-byte level root와 `act_lvup.pak`, 이름5개 바인딩.
4. `F5B00 → F5B50`: 88-byte Monokuma root, PAK4개, `act_mnkm_uv.bct`, 바인딩14개·UV24개·실제 텍스처 수/slot 보존.
5. main PAK7개, `FlashTexUV64` 앞153행, native UV·이름 상태·기기별 scalar texture 교환·표시 순서. `bt_ico_uv_pc.bnu`는 원작 `B9AE0`의 고정 `source+96` 참조를 사용한다. 완료 주소는 **`07D0B1`**이다.

`116F90`의 raw input type0은 **device2**다. 1/2/6/9→1, 3/5/7/8→0, 나머지→2이며, 0을 키보드 반환값0으로 추정하지 않았다. root 완료와 자원 해독, 일반 UI frame 실행/렌더링은 별개다. `ready`는 위 boot 자원·바인딩·초기 배치의 완료만 뜻한다. child placement `0841F0`, 전체 frame pump/render는 여전히 미연결이다.

`BFEA0 → C07B0` 및 실제 새 게임에서 이어 호출되는 `BF5C0`, `C1020 → C0D40/05E390/05E1D0/05E9D0`, `BE560/D0EB0`, 기존 `CF840`를 연결했다. LIN과 동일한 stock/equipment/work/flag를 읽는다. 선택 항목의 fullname 가시성도 `C0D40(1)` 이후 원작 분기에 맞췄다. `C0FC0/C0280` 전환 애니메이션, dual-equipment `099280` 조합 배율, Jeno 재진입/alternate HUD 등 아직 도달하지 않은 의존성은 해당 분기에서 명시적으로 중단한다.

`native-player-state-continuation.ts`는 기존 owner들을 빌려 `060180` 후반을 실행한다. `035010`은 이미 준비된 model267/274/277을 공통 pool에 할당하고 UV 전역을 갱신한다. `033D40`은 model273, `_cg/pl00_pointer.btx`, `aim_fktb.btx`, 96개 registry row, 공통 body를 초기화한다. model256 임시 actor의 body 경계값을 복사하고 즉시 같은 lifecycle로 해제한다. row의 native 미기록 tail4 bytes는 보존한다. KOTODAMA 값과 work248/252, PARAMS 타이머, 선택 탄종 보정, `ui_jeno_target.btx`와 음악 전역의 실제 hero 분기도 연결했다. resource kind22는 `_cg/`이며 `_tex_pc/`가 아니다.

`032350`은 현재 byte313D28=0인 실제 분기의 반환만 실행한다. BSS의 IDA `get_byte=255`를 초기값으로 읽지 않았다. `033230`의 zero reset도 대조했다. flag가 켜지면 아직 `CEB00`에서 중단한다.

`022B80 → BC740`은 기존 `NativeActorChannel`의 같은 bytes에 요청을 기록한다. 독립적인 모션 채널 객체를 만들지 않았다. **초기 `022DD0 →1014B0`은 포즈 적용이 아니다.** 실제 body/face/hair PSCa의 directory+32=0이고 model의 외부 bank set도 없으므로, 이 시점에는 각 채널 interpolation을0으로 쓴 뒤 반환한다. bound/special evaluator 분기는 여전히 명시적으로 막힌다. 이후 `060180`의 마지막 PARAMS 쓰기를 마친다.

`022C80 → BA6E0/B9E20/BAC30`은 CHARACTER secondary row의 **5개 motion ID 모두**를 순서대로 전달한다. 현재 row는 body1/face2/hair3/accessory0/0이다. 공통 actor pool에 native256개·1104-byte motion set 저장소를 연결했다. resident motion cache의 source/node/position/rotation을 빌리고 identity bone mapping, scale, channel bank flag와 원작의 공유 geometry header+6 초기화를 보존한다. `BAC30`은 기존 `initializeNativeActorBounds`를 재사용한다. `BA2D0` 근거로 model 해제 시 같은 motion set pool을 반환한다. 캐시를 별도로 복제하거나 바인딩할 때 자원 준비를 다시 실행하지 않는다.

## 수명·실패 계약과 검증

UI boot는 같은 pending promise를 공유하며 모든 단계가 끝나기 전에는 ready가 되지 않는다. 실패/취소는 자신이 만든 health/공통 UI handle만 해제하고 관계없는 UI를 보존한다. 늦은 BCT 도착이 dispose 뒤 source 필드를 되살리던 오류를 회귀 검사에서 발견해, live 확인 후에만 게시하도록 수정했다.

named CG도 같은 UI texture bank에서 경로별 reference를 공유한다. PAK slot과 충돌하지 않으며 늦은 decode/actor lease 취소는 반환된 texture를 정확히 한 번 해제한다. `033D40` 실패 후 pointer만 존재한다는 이유로 빠진 텍스처 준비를 건너뛰는 재시도도 막았다. `NativePlayerStateEntry.enter`가 비동기 continuation을 실제 반환/대기하도록 수정했고, prefix 취소를 조준 자원 정리에 연결했다.

`act_hp_bat`의 물리 이미지1·LLFS 선언4·table+10 계약은 바꾸지 않았다. `mem_chk!` word656D는 확인된 tag29/pool 할당 fixture에서의 인접 scalar일 뿐 texture가 아니다. 미확인 할당 경로에서는 계속 중단한다.

기존385개 + 추가23개 = **408개 통과, skip0**, 타입 검사·웹 빌드 통과. 실제 CPK boot/scene 검사와 raw PE 정적 표 검사도 통과했다. Chromium157에서 동일 실행 경로 **pass, page/console error0, HTTP 실패0, teardown=true**를 확인했다. Firefox/iPhone Safari와 실제 player 화면·동작 동등성은 이번 검증 범위가 아니다. UI PAK 중32MiB를 넘는 실제 파일 때문에 asset-client의 기본32MiB는 유지하고 해당 UI 요청만64MiB 이내의 명시 budget을 허용했다. 이것은 스트리밍·모바일 성능 최적화 완료를 뜻하지 않는다.

검사 종료는 game UI 해제 → 미완료 player prefix/조준 자원 정리 → 부착·actor/model/body/channel/motion set 해제 순서로 검증했고 모두0이다. 이는 **정상 state1 exit `05DB70`의 복원 완료가 아니다.** 캐릭터/맵 캐시는 계속 별도 공통 자원 owner의 resident 자료다.

재현 명령:

```text
npm test
npm run typecheck
npm run build:web
node tools/research/verify-ui-boot-native.ts
node tools/verify-native-ui-boot.ts
node tools/verify-scene-activation-runtime.ts
node tools/audit-lin-corpus.ts
node tools/research/verify-lin-native.ts
```

증거: `docs/evidence/ui-boot-recovery/`의 원문 C·선택 ASM, `cache/verification/ui-boot-native.json`, `native-ui-boot.json`, `scene-activation-runtime.json`, `ui-player-tests.log`, `ui-player-browser.json`. PE 검사 스크립트가 파일 hash와 Jeno/level/Monokuma/color 표·.data initializer를 독립 대조한다. 전체 LIN 구조 감사도 Steam831/Vita1666을 통과했지만 실행 분류 **handler-local13 / partial27 / unimplemented40**을 유지한다.

## 다음 필수 의존성

1. `024BFA →060F80`의 실제 camera 초기화. 같은 startup/runtime camera history를 사용하고, 입력 heading의 native 전달을 ASM으로 확인한다. 이어 `0583C0`의 공통 actor 후보 목록 → mode1 `05A870` → camera/bone/world collision 의존성을 연결한다. 기존 `native-camera.ts`와 collision 코어를 재사용한다. actor가 게시됐다는 이유로 camera 완료 callback을 넣지 않는다.
2. 생성 반환 이후 정상 `06C980` EV 배치, `024340` chaser와 `0590C0` player update, bound `1014B0` bank fallback/channel 갱신과 실제 pose 소비를 연결한다. 앞선 별도 CharacterObject의 표시 성공을 이 공통 모델의 갱신 성공으로 계산하지 않는다.
3. 상태 전환/맵 해제를 이어가기 전 `05DB70`의 HUD/audio/tool/task 해제 계약을 복원한다. 현재의 prefix cleanup을 정상 state exit로 설치하지 않는다.

`game.html`의 미완료 native 실행 gate는 유지한다. 소유 로컬 서버4174 세션44126, 사용자4173은 변경하지 않았다.
