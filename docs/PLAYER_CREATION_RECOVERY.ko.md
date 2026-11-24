# 정상 7026 플레이어 생성·배치와 상태 진입 복원

최신 후속(2026-11-17): [공통 UI boot와 정상 player 게시 복원](UI_BOOT_PLAYER_RECOVERY.ko.md)을 우선 읽는다. 079A90 공통 root/자원/바인딩과060180·022C80을 거쳐024BEA player 게시까지 진행했다. 현재 PC89/state1/player=공통slot0, 중단은060F80 camera다. 활성 actor9/model12/channel13/body3/joint366/motionSet3, UI20/실제texture42. 408검사와 실제CPK·Chromium 검증 통과. 전체 UI frame/render·EV 최종 배치·world update·정상05DB70 exit는 미완료다. 아래 BFEA0/D0BE0 및 state0 기록은 해당 이전 단계의 사실로 보존한다.

최신 후속(2026-11-17): [HUD 자원·초기화 복원](HUD_RESOURCE_RECOVERY.ko.md)을 먼저 읽는다. 아래D0BE0 중단은 이전 상태다. 실제 health root·자원·배치 재생·BECC0/BF590 연결 후 현재 PC89의 BFEA0 탄종 UI owner에서 정지한다. stateId0/player미게시를 유지한다. 전체079A90·state1 완료는 아니다. 전체385검사와 실제CPK/브라우저 결과는 후속 문서에 기록했다.

2026-11-17. 최신 후속 기록. 이전 CHARACTER_PRELOAD_RECOVERY의 「실제 actor 미생성」 정지점을 넘었다. **7026 전체나 플레이 가능 상태를 완성한 것은 아니다.** 현재 첫 LIN은 플레이어 상태 초기화 도중 HUD의 실제 boot owner에서 정지한다.

## 실제 실행 결과

첫 e00 사전 실행·재로드 → 맵101 → e40 사전 실행·문맥 복귀 → **정상 7026@89 `[635,50,1]`** → 09E6D0 → A7AF0 → 06C980 → 024A10 → 022920 → BA520/BA030/BA3E0/BAA50 → 024F60 → 초기 BCB10 배치 → **060180 초기화 → D0BE0**까지 연결했다.

- 원본 명령 bytes는 `02 7B 00 32 00 01`. 단순 EV634 선택이나 group1로 추측하지 않는다. 같은 세 word를 저장 placementCoordinates에 기록한다.
- 공통 actor 5개: 코마루 본체1, 얼굴2, 머리3, 총4, 팔찌8. pool index는 생성 순서 `0,255,254,253,252`, 활성 목록 순서는 `0,252,253,254,255`이다.
- 모델 8개: 위 5개와 본체/얼굴/머리 그림자5/7/6. joint 351개, 일반 채널8개와 060180의 추가 채널1개를 사용한다.
- body 2개: 실제 본체와 060180의 카메라용 body. 별도 body를 플레이어처럼 복제하지 않았다.
- 카메라 PARAMS 선택·글로벌 쓰기, 원작 float32 방향 벡터 8쌍, capacity5/6의 빈 callback stack과 inventory1496-byte 상태를 준비한다.
- 현재 중단은 `NativeD0BE0 health root786810 owner unavailable`. PC89를 유지하고 actor.stateId는0, 전역 player는null이다. 024BEA의 player 게시, 022C80 motion bank, 최종 EV 위치 적용은 아직 정상 실행에서 도달하지 않았다.

`cache/verification/scene-activation-runtime.json`에 원본 asset 경로/SHA, 생성 목록·참조·수치·task·문맥과 해제 결과를 남겼다. 검사 종료 시 actor/model/body/channel/joint 할당이 모두0으로 돌아오는 것도 확인했다. residency 캐시는 actor 파괴와 별개로 유지한다.

## 디컴파일과 어셈블리 대조

`docs/evidence/player-creation-recovery/`에 원문과 `verified-asm.txt`, `state-prefix-asm.txt`, `target.txt`를 저장했다. MCP Steam `demo` 입력 game.exe SHA256은 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`, 분석 idle을 재확인했다. 이번 정상 생성 경로에 대한 새 Vita 동등성 검증은 하지 않았다.

| 원본 | 확인·구현한 동작 |
|---|---|
| 0013F0/B9C20/B9D00 | free list를 head 뒤 삽입으로 구성하고 head를 꺼낸다. active도 head 뒤에 삽입한다. 단순 배열 append와 순서가 다르다. |
| BA520 | resident 확인, actor1416/work512, 옵션에 따른 model/body, back reference, BAA50, 일련번호·sentinel. BA63C의 model ID가 디컴파일에서 빠져 ASM의 EDX를 확인했다. |
| BA030/1085C0 | model264, texture slot, PSCa/source 참조, joint chain, PCHR 설정과 channel48. BA167의 RDX/R8/R9 인자도 확인했다. |
| 085350/107E40 | 각 actor/model/body/channel pool256, joint5120. joint cursor는 마지막 slot을 제외하고 순환하며 첫 할당은1이다. |
| BA3E0/1087D0 | body1600 초기값, round-robin, 원본 float bit 값. 접촉 결과 word+4와 제외 mask dword+88을 구분한다. |
| BAA50/BCCA0 | PCHR flags, 실제 bounding 레코드와 양수 크기 override, scale/heading 공유. |
| 024F60/0253B0/BCAC0 | 실제 부착 model과 bone, 그림자, 부모 model 연결. BA030에 전달되는 그림자 ID를 ASM으로 확인했다. |
| BCAA0/BCB10/BCB40/FB700 | 공통 body/model 위치·heading과 실제 collision floor metadata 반영. 모델만 있는 경로의 mode1은 조회한 floor를 기록하지 않는 원작 분기도 보존한다. |
| 06C980 | XMM1/2/3의 POST_PLY 좌표가 디컴파일에서 사라진 것을 확인했다. +2602 bit1에 따라 배치 mode0/2, 이후 +2592 heading 적용이다. |
| 06BF90/A7AF0 | 06BF90은 위치가 아니라 카메라용 각도 word를 반환한다. +2602 bit2면 +2600, 아니면 +2592를 선택한다. A7BEC가 float를 XMM0로 060F80에 전달한다. |
| 060180/0574D0/035240 | 부착 참조·bone을 보존하는 work280 초기화, hero/work22/flag 분기, 추가 channel, CHARACTER/PARAMS 복사, 카메라 body와 방향 basis. 06077F의 `xorps xmm0,xmm0`로 방향 초기각0을 확인했다. 035240은 interaction actor가 없으면 실제로 쓰기 없는 분기다. |
| 10C670/10C750/10C700/10C7A0 | 공유 LIFO callback stack의 생성·초기화 대기·갱신·제거. 087060은 1496-byte inventory에 capacity6 stack을 연결하는 생성자다. |

**공통 actor 표현의 오류도 수정했다.** actor `+52`는 생존 일련번호, `+32`는 갱신·월드 단계 flags다. BA850은 id/+4 flags/+52를 지우지만 +32를 지우지 않는다. NativeWorldLoop는 canonical actor의 serial을 검사하고 flags32를 별도로 적용한다. 기존 serial 없는 독립 테스트용 논리 객체는 호환 경로를 유지하지만 이를 원본 byte layout 검증으로 계산하지 않는다.

IDA의 uninitialized 주소를 `get_dword`로 읽은 `FFFFFFFF`는 실행 중 값이 아니다. `786A78..80`과 `786810`은 `is_loaded=False`임을 별도 증거에 남겼다. harness의 초기 위치 vector와 외부 player globals는 명시적0 초기 상태다. 이를 전체 native boot의 검증으로 확대하지 않는다.

## 공통 owner와 수명

- `NativeActorPool`은 기존 `NativeActorLifecycle`의 **하나의 active/free 목록**으로 생성·해제한다. map activation과 world loop가 같은 actor 객체를 본다. 별도 player actor 목록이나 EV actor 복제본을 만들지 않는다.
- actor/model/body는 원본 필드 offset을 갖는 저장소와 안정적인 JS 참조를 제공한다. 위치·이동 vector도 같은 float32 메모리를 공유한다. native pointer 필드는 `.physics`, `.model`, `.attachments`, `.parent`, `.shadow`, `.playerTool` 같은 sidecar 참조다. 숫자 포인터를 JS 주소처럼 꾸미지 않는다.
- `NativeCharacterResources`의 준비된 PSCa/GPU packet/texture를 재사용한다. 모델을 다시 decode하지 않는다. actor별 mutable channel/joint는 공통 pool에서 얻는다.
- `NativeScriptContexts`가 계속 LIN/EV의 유일한 owner다. `NativePlayerCommand`는 동일 EV runtime task와 공통 player owner를 참조하고, `NativeContextCommands`의 barrier에서 7026을 기다린다. 실패는 보류한 PC에서 다시 오류가 된다.
- 취소된 비동기 그림자 준비는 늦은 actor/model 배정을 막고 부분 생성된 부착·그림자·본체를 해제한다. native16-bit serial이 재사용되어도 JS allocationGeneration으로 오래된 작업이 새 actor를 덮어쓰지 못한다.
- `NativePlayerStartupGlobals`는 기존 runtime 메모리와 추가 player/camera 메모리에 대한 단일 view이며, camera body도 공통 body pool 참조다. future camera·입력 consumer는 이 view를 재사용해야 한다.
- `NativePlayerStateEntry.discardPrefix`는 미완료 상태의 **취소·검사 종료용 정리**다. 실제 정상 exit `05DB70` 전체를 대신하지 않는다. prefix 정리 → `releaseAttachments` → lifecycle release 순서로 검증했다. 상태 완료 후 정상 exit 연결은 남아 있다.

공통 callback stack은 원작대로 LIFO다. phase0의 반환값이0이 아니면 초기화를 다음 갱신에서 재시도한다. 성공한 tick에는 같은 record의 phase1도 실행한다. 명시적 pop은 phase2를 부르지만 10C6A0 destructor는 callback 없이 저장소를 해제한다. 이 코어는 전체 main scheduler나 모든 callback 복원을 뜻하지 않는다.

## 회귀 검사와 한계

기존337개에29개를 추가해 **366개 통과, skip0**. 타입 검사·웹 빌드 통과. pool/list 순서·포화·재사용, serial/flags 분리, shared byte view, 부착/그림자 해제, 취소/동일 serial 재사용, 7026의 BE16·비동기 대기·오류 유지, 060180의 상태 보존/분기, 공통 task 순서를 검사한다.

실제 CPK를 사용하는 검사는 위 첫 LIN 흐름을 따라 현재 D0BE0 중단까지 실행한다. 추가로 **VM 중단 상태를 먼저 기록한 뒤** 별도의 배치 부품 검사에서 EV635/group50/id1의 실제 레코드를 적용했다. 요청 좌표 `[0.5454002023,-5.5113625526,0.2000007629]`, 원본 floor polygon5863의 Z `0.1999999881`, heading `1.4660766125`를 얻었다. 이 `isolatedEVPlacement`는 정상7026 성공이나 상태 진입 우회가 아니다.

실제 body의 초기 halfX/halfY/height는0이다. model1의 초기 PSCa bounding 수와 PCHR가 그렇게 되어 있으며, 후속 BAC30의 motion bounding 적용 전에 임의 capsule을 넣지 않았다. 이 상태로 이동·전투를 검증하지 않는다.

`cache/verification/player-creation-browser.json`: Chromium157 controlled scenario pass, console/page 오류0, HTTP 실패0, teardown=true. 같은 생성 개수·추가 body·task owner·중단 원인을 확인했다. 실제 player 시점 화면, 원작 frame/GPU pose, Firefox/iPhone Safari 동등성 검증은 아니다. `game.html`의 native gate를 유지했다.

전수 LIN 감사도 다시 통과했다: Steam831/Vita1666, 관측 opcode68, selector70/69, 구조 해독 완료. 실행 분류는 **handler-local13/partial27/unimplemented40**을 유지한다. 7026/7027의 실제 구현 범위 설명만 갱신했다. 구조·부품 검사로 opcode 전체 또는 전체 게임 동등성을 주장하지 않는다.

## 다음 필수 의존성

1. **실제 HUD boot owner를 복원한다.** D0BE0의 +52/+56 scale 쓰기 자체는 구현했지만 현재 harness에는 `q786810`이 없다. 원본 생성 경로는 `085C70@085F29 → 079A90@079AC2 → CFA80`. CFA80은80-byte root를 만들고 초기화하며, 079A90은 이어 CFED0/CDBE0/CDC30/D1B90/D1BD0/F5B00/F5B50, UI 자료·instance를 준비한다. 원문을 확보했다. 그냥 임의 root 객체 하나를 넣어 boot 의존성이 해결됐다고 계산하지 말 것.
2. 060180의 D0BE0 이후 **BECC0 → D03B0/CFB10/CF940·CFD00**, BF590/BFEA0/BF5C0/C1020/BE560/CF840 등 실제 equipment/HUD owner를 추적·연결한다. 확인된 조건의 native no-effect leaf와 미구현 dependency를 구분한다.
3. 060180 말미의 033D40/032350 bone·weapon, target texture, 022B80/022DD0와 각 전역 변경을 복원한다. 같은 actor work, model/channel, startup globals를 재사용한다.
4. 이후 022C80 → BA6E0/B9E20/BAC30의 실제 motion-bank binding과 bounding, 060F80의 camera owner까지 이어야 024A10이 player를 게시하고 06C980이 EV의 최종 위치를 적용한다. 024340 chaser/입력0590C0와 일반7027의0247F0/0482D0도 남아 있다.
5. 정상 state exit는 `q2DEAD8[state]`, state1은 **05DB70**이다. 063EB0은 다른 상태의 진입 함수다. 해제 함수로 잘못 연결하지 말 것. native exit의 HUD/audio/tool/task 해제를 추적한 뒤 stateExit map에 설치한다.

저장된 증거와 한계를 유지하면서 계속 복원한다. 새 미구현 consumer를 성공 noop으로 채우지 않는다. 소유 서버4174 최신 세션81536, 사용자4173은 변경하지 않았다.
