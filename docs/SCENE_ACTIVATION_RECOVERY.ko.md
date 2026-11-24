# 장면 사전 실행·문맥 소유권·맵 활성화 복원

2026-11-16. 공통 엔진 코드와 연결을 추가했다. **전체 LIN 실행·새 게임 부팅·플레이 가능한 첫 장면 완료는 아니다.** 구조 전수 조사는 Steam831/Vita1666 파일, 관측 opcode68종으로 동일하다. 실행 분류 local13/partial27/unimplemented40도 유지한다. 이번에 연결한 부분 구현을 완전 지원 opcode로 올리지 않았다.

## 원작에서 다시 확인한 실행 의미

Steam `game.exe` SHA256 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`, IDA `demo`. 원문은 [scene-activation-recovery](evidence/scene-activation-recovery/), A5590와 BB3C0/109F70는 [map-resource-recovery](evidence/map-resource-recovery/)에 있다. [호출 인자·ASM·16개 handler 표](evidence/scene-activation-recovery/activation-order-and-prepass-table.asm.txt)도 저장했다. Vita의 장면 활성화 동등성은 이번 작업에서 검증하지 않았다.

`09E3D0 mode2 → BB310 → world100000 설정 → AFA80(current, codeStart) → A5590 → A5B30(0) → world100000 해제 → A5A40`

이전 callback 명칭의 오류를 수정했다. **AFA80은 해제가 아니라 C90 바이트 문맥을 depth−1로 복사하는 borrowed context 생성이다.** child PC는 codeStart, borrowed byte는1, callback count는0이다. 부모 PC에는7021 다음 위치를 보존한다. A5590 마지막에는 저장한 party를 복원하고 현재 문맥을 pop한 뒤 같은 LIN을 owned context로 다시 로드한다. 이후 mode2 호출자가 그 문맥을 pop한다.

A5590는 파일 순서대로 한번 실행하는 함수가 아니다. 7030 selector19/1F 사전 처리를 한 뒤 **16개 opcode별로 코드 시작부터 각각 검색**하고 handler를 호출한다.

`7022 → 7027 → 701D → 7045 → 703D → 702B → 702C → 702D → 702E → 703C → 703E → 703F → 7046 → 7047 → 7048 → 7049`

이후7026 player 배치/저장 위치 분기, 7030의14/39/25/2B 후처리, party 복원과 pop/reload가 있다. 모든 검색은 기존 AFB60 커널을 사용해 조건/RNG/metadata 부작용을 유지한다. handler가 PC를 바꾸면 그 PC에서 다음 검색을 시작한다. 실제 EV633의 A8450가 PC를 코드 시작으로 돌리므로7022 검색이 반복되는 것도 기록된다. 이를 중복 제거로 생략하지 않았다. 16개 handler를 모두 구현했다는 뜻은 아니며, 필요한 handler가 없으면 호출 위치에서 멈춘다.

## 추가한 공통 모듈

|모듈|실제 구현과 남은 범위|
|---|---|
|native-script-context.ts|기존 공유 script buffer의 C90 문맥과 EV4slot. AFA80 복사, matching owned ancestor에 EV 소유권 귀속, borrowed pop의 자원 유지, owned pop의 IO 대기·dispose, context reload. 이벤트 준비/등록 실패는 재요청해도 실패로 유지. mode1 그래픽 전체 해제와 임시 borrowed callback 문맥 경로는 명시적으로 중단|
|native-scene-prepass.ts|A5590의 native pass 순서·조건·party 보존·배치·selector 후처리·pop/reload. actor/player 등 실제 handler는 필수 의존성이고 자동 성공하지 않음|
|native-event-resource.ts|기존 EV8 converter 재사용. POST_PLY/ENM/OBJ, DSOMAP/DSOCHR, EVCAMPOS/TRG, MSCRIPT, RECT00의 자료 변환·원본/소비자 수명. **04B870 전체 task/가상 함수 초기화는 아직 아님**. 모르는 chunk 중단|
|native-event-callbacks.ts|A8450의 조건을 실행하는7023/7024 검색, end-label, 최대64개 영역 registry, PC 복귀. 기존 RECT00 decoder의 경계/높이 규칙 재사용. 등록한48byte 레코드와 count3208을 공유 buffer에 쓰고 borrowed의 양수 registry를 owned parent에 복사. 원작 native pointer는 EV/resource sidecar로 보존. 누락된 volume을 미초기화 bounds로 대신하지 않음|
|native-scene-lifecycle.ts|0227E0 player/chaser/state exit/80 attachment/17 controller 정리, BA850 model·physics·동적 work 해제와 B9D00 순환 리스트 제거. actor/model/body 객체 참조는 유지. 실제 allocation index/state/해제 함수가 필요하며 factory를 추측하지 않음. 06AF70 particle reset은 기존 버퍼와 native bitmap의 floor(capacity/32) 범위 보존|
|native-map-publish.ts|B4B90/105460 활성 MAP identity, BB3C0 환경·PARAMS 값/heading/음향 preset 요청·noFloor1000, BAD40 marker registry, 10B1D0 navigation floor projection·연결 비용·공유 전역. enabled audio는 실제 적용 owner 필수|
|native-map-activation.ts|BB310의 ready map 검증 → player 정리 → particle reset → 나머지 actor 정리 → 맵 게시|
|native-scene-bindings.ts|기존 NativeMapTransition에 위 실제 모듈을 연결. A5A40의 빈 snapshot/다른 LIN 분기는 처리하고, 일치하는 양수 snapshot의 미복원 actor 복구는 중단|

활성 MAP 전역804150을 카메라로 잘못 해석하지 않는다. 공유 storage를803DD0까지 확장해 환경/navigation/floor scratch를 같은 메모리에 게시한다. renderer·physics·후속 AI가 참조할 대상은 준비 자원의 같은 map 객체다. 원본 파일은 변경하지 않고 컴파일된 navigation position만 별도 보존한다. full109F70의 portal/material, BNB overlay와 빈 맵 inheritance는 계속 미지원이다.

## 실제 데이터 연결 검증

`tools/verify-scene-activation-runtime.ts`와 기존 `/session-check.html`에서 같은 공통 모듈을 실행했다.

1. 실제 초기 테이블과 첫 `e00_000_000.lin`, reset PC5223.
2. A4300로map101 선택, A5590 초기 prepass 완료 및 같은 LIN reload.
3. BB080 실제geometry/collision/48개 texture 준비. 초기 LIN의 다음700E가 지정한 `[40,0,0]`으로 전환.
4. e40 fade31회 → PC25의7021 `[0,101,2]` → BB310 맵 게시·particle reset → borrowed context.
5. 실제 EV634 `MP00_KR00_00_P0.ev8`,635 `MP00_KR00_00_EP0.ev8`,633 `MP00_KR00_00_R0.ev8`의 자료를 owned parent에 로드.
6. EV633의 callback3개: group50/id1→PC494, group1/id1→PC560, group1/id2→PC624. 부모 registry도3개, EV/resource identity 공유.
7. **A5590의7027@235에서 `Native A5590 handler 7027 owner unavailable`로 중단**. 바깥 VM은 원래7021@25를 유지한다. native prefix인 borrowed depth6, world bit100000 등은 오류를 성공으로 숨기거나 임의 rollback하지 않는다.

시작 orchestration과700E의 pop/load는 검증 harness가 명시적으로 호출한다. 기존 ScriptSession의 전체 native boot/전환 owner를 대체했다고 해석하지 않는다. UI pool/container는 빈 fixture, mode/설정0, RNG seed0, audio disabled, actor는 빈 capacity1, particle은 빈 capacity1/33이다. HUD/trophy/compositor는 호출 기록이다. EV 자료 준비를 모든 actor task 초기화 성공으로 간주하지 않는다. `game.html` gate는 유지한다.

ScriptTransitionHost에는 context owner를 한 번만 결합한다. NativeScriptContexts의 sidecar가 살아 있으면 기존 empty-resource commit/700E 경로가 이를 건너뛰고 공유 저장소를 지우지 못한다. 명시적 pop/dispose 후에만 초기 commit을 허용하며, 이 충돌 방지와 자원 해제 여부도 검사한다.

Chrome157 controlled scenario: pass=true, page/console 오류0, HTTP실패0. 48개 실제PNG를 ImageBitmap으로 해독했다. Firefox/iPhone Safari·시각적 장면·입력·FPS 검증은 하지 않았다. 기록은 `cache/verification/scene-activation-runtime.json`, `scene-activation-browser.json`이다. 브라우저 증거에는 사용 도구의 한계도 보존했다.

기존 `tools/verify-native-map-runtime.ts`에도 BB3C0 게시 검사를 추가했다. map101/157의 원본 face6,092/9,407과 texture48/28, 공유 bank75개를 확인했다. **두 맵의 navigation record는0개이고 marker는1개**여서 실제 경로 탐색을 검증한 것은 아니다. 비어 있지 않은 navigation의 floor projection/비용, marker16번 이후 분류, 환경 float32·음향 owner, resource 수명·callback 조건은 합성 바이너리/상태 회귀 검사로 별도 검증했다.

타입 검사·웹 빌드·전체317개 검사 통과(skip0). 기존297개에 공통 장면 회귀20개를 추가했다. PE77개 fixed layout 및 handler 표 identity 검사, Steam831/Vita1666 전체 구조 집계도 통과했다. 재현 명령:

```powershell
npm run typecheck
npm run build:web
npm test
node tools/verify-scene-activation-runtime.ts
node tools/verify-native-map-runtime.ts
node tools/audit-lin-corpus.ts
node tools/research/verify-lin-native.ts
```

소유4174 서버 세션22515가 새 모듈을 서비스한다. 사용자4173과 구분한다.

## 다음 복원 우선순위

1. **7027/09E790 → 06C5D0 → 06E350 → actor factory**. 06C5D0는 runtime type33 및 event/group/id 조건, enable byte2560을 확인한 뒤 실제 생성 경로를 호출한다. 에디터 이름/POST 배열만으로 actor를 생성하지 않는다. 이미 확보한024340/024A10 등 원문과 기존 actor/model/body/CharacterObject/motion owner를 실제 생성·state entry·해제까지 연결한다. 그 다음 같은 factory를 쓰는7026/701D와 나머지 prepass handler를 연결한다.
2. 04B870의 runtime chunk task/가상 함수 초기화와 registry 소비자, A7AF0 player/카메라/controller 생성. 현재 data converter와 task 실행을 구분한다.
3. A5DC0/700E/7010/7011의 전체 native 실행 owner 통합, mode1 그래픽 정리, 일치하는 A5A40 snapshot 복원. 임시 borrowed EV callback 문맥 분기도 조사한다.
4. BBBF0/BBC70 큐,086180 공통 pump, UI/font/audio backend. mode2 다른 group 요청을 임의 commit하지 않는다.
5. 전수 표의 관측 미지원33개와7030 selector/공통 하위 시스템을 의존성 순서로 복원한다. e40 prefix 또는 한 장면 성공을 전체 LIN 호환으로 확대하지 않는다.

