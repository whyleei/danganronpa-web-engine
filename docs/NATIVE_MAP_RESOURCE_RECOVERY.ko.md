# 초기 맵·공통 LIN 검색·자원 준비 복원

후속 구현은 **[장면 사전 실행·문맥 소유권·맵 활성화 복원](SCENE_ACTIVATION_RECOVERY.ko.md)**을 우선한다. AFA80 borrowed context, A5590 공통 prepass, BB310 정리/BB3C0 게시, EV 소유권·A8450 callback을 연결했다. actual 시작 경로는 이제7021@25 안쪽7027 actor handler에서 정지한다. 아래297개검사/activation owner 부재 설명은 이전 시점의 기록이다. full actor/task/boot는 여전히 미복원이다.

2026-11-16 후속. **전체 LIN 실행 엔진/전체 게임 호환 완료가 아니다.** 기존 복원 코드를 재사용해 dispatcher→자원 준비→상태 반영과 mode2 문맥 전환의 공통 실행부를 추가했다.

## 이전 기록의 정정

실제 CPK의 `e40_000_000.lin@25`는 **7021 `[0,101,2]`, 즉 mode2**다. 이전 감사 문서의 mode0 설명은 잘못됐다. 당시 VM은 map host를 연결하지 않아 동일 위치에서 포괄적인 오류를 반환했고, 그 중단만으로 mode를 판단해서는 안 됐다. 회귀 검사를 실제 operand와 구체적인 미복원 owner까지 확인하도록 바꿨다.

원작085C70의 일반 시작 경로는 다음과 같다.

1. A5DC0로 실제 첫 LIN을 설치하고 A3DB0를1회 수행한다. 실제 e00_000_000에서는 PC5223 reset yield다.
2. **A4300→AFB60**가 context의 코드 시작에서7021을 검색하고 실제 map ID101을 읽는다. 파일명·좌표·정렬로 맵을 선택하지 않는다.
3. **A5590는 단순 PC 복구 함수가 아니다.** EV와 actor/player 등 장면 자원을 사전 생성하고 context를 다시 설치한다. 이 prepass 전체는 아직 연결하지 않았다. 별도의 필수 복원 대상이다.
4. modeFlags400이 없으면085AC0가2slot cache index/status를 초기화하고 **BB080(101)**이 초기 맵을 동기 준비한다. 브라우저에서는 같은 위치의 명시적인 비동기 준비 장벽으로 바꿀 수 있다.
5. 이후 e40의 mode2 명령은 현재/요청 맵 group과 준비 상태에 따라 활성화하거나 전환 큐를 요청한다. 준비된 geometry가 있다는 사실로 actor/context 활성화가 끝났다고 처리하지 않는다.

근거 원문: `docs/evidence/map-resource-recovery/`의085C70(기존 lin-audit 폴더),A4300,A5590,BB080,B4CA0,B7010,B4B90,BB310,BB3C0. 새 구현의 A4300 wrapper는 VM PC를 직접 변경하지 않지만, 공유 조건/RNG/검색 metadata의 부작용은 보존한다. native context의 사전 생성/재설치는 별도 owner가 담당해야 한다.

## 복원한 공통 실행 코드

|모듈|복원 범위|
|---|---|
|native-map-table.ts|MAPS64 104byte record의 두 filename pointer와 group, 원본 record 보존. A4300의 실제7021 조회. PSM9의128개 packed texture string과 prefix/suffix별 native texture parameter|
|native-lin-scan.ts|AFB60 구조 검색, terminal7025 종료,7032/7033 조건 평가, 공유 RNG/외부 flag query,7030 selector4D/4E/4F의76709D/9E/9F counter와 설정 byte 조건. 실행 VM과 동일한 A0F70 조건 커널 사용|
|native-map-cache.ts|BAF90 preload/BACE0 조회/BAE70 완료 반영/B4E30 요청/B7AB0 worker/BB080 초기 준비. 초기 로드와 비동기 preload를 구분|
|native-map-resources.ts|기존 decodeBnmMap과 NativeMapCollision에 실제 CPK bytes를 연결하고, 실제 BTX resource를 요구.128개 shared texture bank의 name 재사용/slot mapping. 원본 bytes 유지|
|native-map-host.ts|7021 mode0는 준비 요청 후 같은 dispatch를 계속한다. mode1 및 원작이 처리하지 않는 값은 확인된 return0. mode2는 실제 transition owner로 연결|
|native-map-transition.ts|09E3D0 mode2 group 비교/76075A signed marker/128 또는132 mode 요청/준비 재시도/활성화·문맥 정리 순서와 비동기 대기. 필수 owner가 없으면 원본 PC에서 정지|
|native-runtime-storage.ts|map ID/status/current slot, worker request/deferred/pause, scan metadata, script marker를 기존 game/script/world와 같은 buffer에 연결|

슬롯은7EC25C/260의각 signed16 ID와 status다. `-1`은 초기/빈 상태,0은 준비 중,1은 준비 완료다. BACE0의 반환값0(ready),-2(요청 맵 준비 중),-1(다른 준비 진행),1(없음)을 구분한다. main update인 **086180→BAE70**에서 worker의 busy를 확인하고 상태를 반영한다. worker Promise가 resolve된 순간에 임의로 ready를 게시하지 않는다. 물리용002850/0028A0 loop에 이 처리를 임의로 끼워 넣지 않았다.

원작 worker는2slot을 **한 스레드에서 순서대로** 처리한다. 전역128 texture bank가 공유되므로 두 map 준비를 독립적인 병렬 작업으로 바꾸지 않았다. 바쁜 slot으로 들어온 요청은 전역 deferred record76B710 하나를 덮어쓴다. 무제한 FIFO를 만들지 않는다. 원작의 deferred ID0 sentinel도 보존한다. 브라우저에서는 작업 생성/완료 시 Promise를 깨우므로 native의500-unit polling sleep이나 렌더 프레임 제한이 필요하지 않다. 이는 기능적 스케줄링 설계이며 FPS 개선 측정값이 아니다.

BB080의 새 준비 경로는 완료 후 slot ID/status/current index를 기록하며, **cached-ready 경로와 달리 B4B90를 직접 호출하지 않는다.** 이미 준비된 것을 재설치하는 경로에는 실제 install owner가 필수다.

mode2의 같은 group 경로는 다음 순서를 보존한다.

`BB310 activation → world bit100000 set → AFA80 → A5590 → A5B30(0) → world bit100000 clear → A5A40 → dispatch yield`

callback은 각각 필수 의존성이다. 아직 실제 actor/EV/context owner를 만들지 못한 곳에 빈 성공 함수를 넣지 않았다. 회귀 테스트의 callback 기록기는 순서·상태·대기를 검사하는 fixture이며 실제 장면 실행이 아니다. 다른 group 또는 signed marker 경로는 좌표 저장 뒤 BBBF0 요청을 하고, 실제 mode owner의 commit 전까지 후속 명령을 붙잡는다. 준비나 callback이 실패하면 ready/성공으로 변환하지 않는다.

## 7034/7035 구조 미확정 해소

Steam A0F70는 ECX7032/7033 두 경우만 처리하고, 다른 opcode는 payload를 읽거나 상태를 쓰지 않고 return0한다. Vita810698D4도 동일하게 R07032/7033 외에는 반환 경로로 분기한다. table length도0이다. 따라서7034/7035는 이 두 원본에서 **zero-payload·상태 변경 없는 명령**으로 확정하고 runtime에 추가했다. 근거는 `7034-7035-zero-payload.asm.txt`다. 설치 corpus에서는 관측되지 않았으므로 그 실행 검사는 synthetic binary fixture다.

현재80개 entry의 구조 범위가 확인됐다. 실행 분류는 **local13 / partial27 / unimplemented40**이다. 관측68종의 local9/partial26/unimplemented33은 변하지 않았다.80개 구조 해독과 모든 하위 시스템 구현을 구분한다. Steam/Vita 전체831/1666개 LIN 전수 집계도 다시 실행했으며 instruction/opcode/selector 수는 이전과 같다.

## 실제 데이터·브라우저 검증

`tools/verify-native-map-runtime.ts`는 실제 LIN에서 읽은 두 map ID로 초기 준비와 비동기 preload를 수행했다.

|선택 원본|맵|geometry/collision face|주 geometry draw|texture binding|
|---|---|---:|---:|---:|
|e00_000_000.lin@5245|101 / mp00_kr00_00.bnm|6,092 /6,092|45|48|
|e00_000_002.lin@5282|157 / mp05_gB00_00.bnm|9,407 /9,407|28|28|

총 texture bank 사용75개로 공통 항목1개를 재사용한다. Node에서는 실제 BTX를 RGBA로 해독해 각 이미지의 hash/크기와 원본 file hash를 기록했다. 준비한 collision은 기존 NativeBodyFloorProbe와 같은 객체로 연결했다. 두 LIN 전체 실행, player 생성 또는 해당 장면의 시각적 완성 검사가 아니다.

`tools/verify-lin-runtime.ts`와 기존 `/session-check.html`에도 실제 초기 맵 준비를 연결했다. Chrome157에서 맵101의 geometry/collision과48개 실제 PNG→ImageBitmap 준비, 동일 work/flag,31회 fade 갱신을 확인했다. pass=true, console/page 오류0, HTTP실패0이었다. 다음은 동일한 **PC25의 mode2 activation/context owner 부재**로 정지한다. 빈 UI pool/container, mode0/설정0, no-floor1000과 HUD/trophy/compositor 기록기는 명시적 fixture다. 실제 actor prepass나 전체 새 게임 부팅을 검증한 것이 아니다.

기록: `cache/verification/native-map-resource-runtime.json`, `native-map-resource-browser.json`, 갱신된 `lin-native-runtime.json`. 타입·웹 빌드 및 **전체297개 검사 통과, skip0**. Firefox/iPhone Safari 실기기·FPS·GPU 전체 render pass는 이번 검증 범위에 없다.

## 다음 필수 복원

1. **A5590 prepass**의 EV slot·actor/player 생성과 A5B30/A5DC0 문맥 정리. 기존 NativeSceneTables/EventScriptSession/actor-model-body 모듈을 공통 owner에 연결한다.
2. **BB310→0227E0/06AF70/BA850→B4B90→105460/BB3C0**의 활성 맵 publish와 실제 actor/EV 정리, 환경·음향·카메라 전역. renderer/collision이 단순 준비 buffer를 활성 world로 오인하지 않게 한다.
3. **BBBF0/BBC70 mode queue**와086180 전체 정상 게임 pump. 현재 mode2 helper는 queue의 실제 commit을 요구하며 이 실행기를 대체하지 않는다.
4. BNB overlay/빈 맵 B4CA0 inheritance,109F70의 나머지 portal/material/environment representation, paused worker와 자원 수명. 이 경로는 현재 명시적으로 중단한다.
5. 공통 scanner를 label/switch/A5590 등 나머지 원본 검색 호출자에 적용하고, 전수 표의 관측 미지원33개와 미지원7030 selector를 의존성 순서로 복원한다. 전체 LIN이 실행된 것으로 계산하지 않는다.

현재 resource preparation은 지원하는 primary geometry/collision/texture 경로의 자료 준비다. full109F70 및 원작 모든 렌더 패스 호환 완료가 아니며, 미복원 consumer는 계속 gate한다. `game.html`의 전체 게임 실행 gate도 유지한다.
