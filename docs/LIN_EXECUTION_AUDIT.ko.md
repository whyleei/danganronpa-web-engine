# LIN 실행 범위 전수 감사와 새 게임 공통 실행부 복원

최신 구현: **[장면 사전 실행·문맥 소유권·맵 활성화 복원](SCENE_ACTIVATION_RECOVERY.ko.md)**. native 공통 prepass/borrow·pop/EV 소유권/영역 registry/맵 게시를 연결하고 실제 EV634·635·633까지 확인했다. 다음 미구현은 A5590의7027 actor factory다. 전체317검사 통과. 구조80entry와 실행local13/partial27/unimplemented40은 그대로이며, 아래 중단 지점과297/282검사 보고는 과거 상태다.

후속 정정·구현: **[초기 맵·공통 LIN 검색·자원 준비 복원](NATIVE_MAP_RESOURCE_RECOVERY.ko.md)**을 함께 읽는다. 현재 구조80entry 확인, 실행local13/partial27/unimplemented40이다. e40 PC25는 **mode2**이며 초기 맵 준비는 원작085C70→A4300/A5590→BB080 경로에 있다. A5590 actor/resource prepass와 실제 mode2 활성화는 아직 미복원이다. 아래282검사와 브라우저 첫 감사 결과는 과거 기록이며, 후속297검사/새 실제 맵 준비·브라우저 결과가 최신이다.

2026-11-16. **전체 LIN 실행 엔진은 완전 복원되지 않았다.** 모든 설치 LIN의 구조 해독과 명령의 실행 의미·하위 시스템 복원은 별개다. 식당 LIN의 성공을 전체 게임 호환성으로 해석하지 않는다.

## 전체 설치 데이터와 dispatcher

|대상|LIN 수|끝까지 구조 해독|명령 수|사용 opcode|7030 selector|언어 디렉터리|
|---|---:|---:|---:|---:|---:|---|
|Steam|831|831|153,051|68|70|ha 831|
|Vita|1,666|1,666|302,321|68|69|ha 833 / jp 833|

전체 색인의 `.lin`을 CPK TOC와 대조한 뒤 실제 member를 읽었다. header, bytecode, text 경계와 파일 SHA-256을 보존했다. 0x70 검색으로 재동기화하지 않는다. opcode/operand 조합, 인접한 두 명령·세 명령, 700E/7010 참조와 원본 위치 예시를 집계한다. 텍스트 영역과 7025 뒤 최대3byte 정렬 padding은 명령으로 세지 않는다. 실패한 흐름은 prefix로 표시하는데, 이번 설치 corpus에는 실패가 없었다.

Steam operand 조합18,182종, 인접 pair691종/triple2,413종; Vita 조합18,129종, pair685종/triple2,395종. 비교식의 우변·work 대입값도 조합에 포함한다. Steam에만 selector0x51이 관측된다. 공통 경로831개 중 bytecode가 같은 파일803개, 파일 전체가 같은 파일391개이며, 이것으로 플랫폼 실행 의미의 동등성을 증명하지 않는다.

원작 실행 dispatcher는 **Steam A6EA0**, pump는 A3DB0이다. AFB60은 framing/탐색 경로이며 실행 dispatcher가 아니다. opcode7000..704F의80개 entry는 table2FE4D0, 길이 표216600과 대조했다. 실제 game.exe SHA-256은 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`. 69개 고유 Steam handler의 C 원문을 모두 확보했다. Vita dispatcher8106C344/table811F3458/길이81194AA4도 읽었다. Vita의73개 고유 handler 중67개는 C,6개는 IDB에 함수 정의가 없는 작은 leaf여서 BX LR까지 ASM을 확보했다. 원본 Vita ELF SHA-256은 `cacabb7a5a8a83cc24d2425a73fc1536488ab7123fe28e1d7f9e4985a315a0cb`.

dispatcher는 명령 시작PC를 저장하고 BE16 opcode를 읽는다. handler가1을 반환하면 해당 dispatch를 끝낸다. null entry만 길이 표로 건너뛴다. 7025는 명령 시작PC를 복구하고 script bit2000을 세운다. context가 반환되면 depth 비교로 중단한다. Steam7004/700D의41D00은 단순 return0이며 payload를 전진시키지 않는다. corpus에서 쓰이지 않는 이 명령을 임의의 고정 길이 skip으로 실행하지 않는다.

[80개 opcode 및 전체 관측 selector 표](LIN_OPCODE_COVERAGE.generated.ko.md)는 다음을 분리한다.

- `framing`: native-fixed/native-variable/unconfirmed. 7030은8byte,7032는4byte payload로 고정이다. 7033은 조건식 문법을 해독한다. 7034/7035는 구조 미확정이며 corpus에 없다.
- `handler-local`11개: marker/skip/leaf yield 자체의 범위. 전체 하위 시스템 지원이라는 뜻이 아니다.
- `partial`27개: 지원 분기와 연결된 모듈이 있지만 native owner·다른 submode·하위 동작이 남아 있다. 7028은 timeline/animation 모듈이 있는 상태이며 mode 전환 handler 완성이 아니다.
- `unimplemented`42개: 구조를 읽어도 실행을 지원하지 않는다. 실제 관측68종 중33종이 여기에 해당한다. 관측된 나머지는 local9종/partial26종이다.

모든 entry에 원본 handler, 구현 모듈, 제한, 직계 callee, 참조 전역, return 표현을 연결했다. 후자의 자동 추출 목록은 **탐색 색인**이며 완전한 쓰기/비동기/callback 분석이나 재귀 의존성 폐쇄가 아니다. Vita 원문 연결도 Steam 구현과의 의미 동등성을 뜻하지 않는다.

실행 범위를 확인하는 기준은 [src/runtime/lin-opcodes.ts](../src/runtime/lin-opcodes.ts)다. 원시 전수 집계는 `cache/verification/lin-full-corpus-audit.json`, 작은 요약은 `cache/verification/lin-coverage-summary.json`. 도구는 `node tools/audit-lin-corpus.ts`로 다시 실행한다.

## 원작 새 게임의 실제 경로

기존 main 복원 기록의 CRT→WinMain→114040→114B50→1225F0와 초기화085810→077690→A3530을 바탕으로, 이번에는 새 게임 callback부터 loader까지 직접 추적했다.

1. **097AA0**는 mode 전환 중이 아니고 F3360의 UI busy 결과가0일 때 진입한다. F3750의 새 선택 결과가1이면 trophy bitmap·save/checkpoint의각0x32768bytes와 관련 저장 필드를 지우고099A90을 호출한다.
2. **099A90**는 PARAMS/LEVEL/KOTODAMA 테이블에서 HP·탄약/상한·장비 초기값을 읽고 work와 flag를 초기화한다. **flag1380..1479를1로 설정**한다. HUD/trophy 호출과 설정 복사도 존재한다. SKILL bonus를 검사하는 flag는 앞선 clear로0이므로 이 reset에서의 초기 HP는 PARAMS+16이다.
3. C5430→09A490 난이도 기록,09ADC0 음량 설정과098100 설정 복사 후 modeByte7EAAC3=0, **BBBF0(1,0,164)**를 요청한다. BBBF0는 이전/새 mode와 flags를 기록하고 BBC70을 통해 **BC290→BC210→BC1C0→BC220→BC230→BC280** callback을 큐에 넣는다. 이 큐를 즉시 성공하는 직접 호출로 바꾸지 않았다.
4. 정상 게임 진입 **085C10**는 필요한 경우09A1C0 checkpoint 복원과03F850/A34E0을 거쳐085C70을 큐에 넣는다.
5. **085C70**의 entryFlags2000 경로는023500 world resume이며 첫 LIN load 경로와 다르다. 일반 경로는 저장된 signed16 좌표3개를 검사한다. 전부0이면 ASM에서 **ECX=0, EDX=0, R8D=sign-extended modeByte**로 A5DC0을 호출한 뒤 A3DB0을1회 호출한다. 저장 좌표가 있으면 해당3개를 사용한다.
6. 새 게임은 modeByte=0이므로 **A5DC0(0,0,0)**이다. loader가 실제로 `e%02d_%03d_%03d.lin`을 조합하므로 첫 파일은 **e00_000_000.lin**이다. 파일명 정렬에서 추정한 값이 아니다.

타이틀0892B0의 state52는 A5DC0(0,0,105), state53은 pump 대기를 수행한다. **e00_000_105.lin은 타이틀 경로**이며 새 게임 첫 파일과 구분한다.

A3530는 script prefix0x9CD0bytes clear 후 word760750=0x0801(depth8), sentinelFF, textSpeed1로 시작한다. 이어 UI/font/pool 생성이 있으므로 이 저장소 prefix 초기화만으로 native boot를 완료했다고 하지 않는다. A5DC0는 root일 때 전역을 정리하고 depth를 줄여 C90 context를 지우고 좌표·파일·text offset을 설치한다. textSpeed1/textDelay0/resourceLoaded1/scanLimit8을 설정한다. 브라우저 파일 준비는 비동기 장벽으로 바꾸었지만 아직 **빈 소유 자원 상태**의 전환만 검증했다.

근거: `docs/evidence/lin-audit-20261116/`의097AA0/099A90/085C10/085C70/A5DC0/BBBF0/BBC70/F3750/C5430 및 `new-game-entry-arguments.asm.txt`. loader의 실제 파일 데이터는 아래 회귀 검사에서 별도로 확인했다. 원작 프로세스를 실행해서 얻은 초기 메모리 snapshot이라는 주장은 하지 않는다.

## 이번에 실제로 복원·연결한 코드

|코드|근거와 동작|범위/남은 의존성|
|---|---|---|
|native-game-state.ts|099A90 저장소 초기화,09A000(0)·099280의 도달 가능한 장비/탄약 계산,09A1C0/09A3D0 checkpoint 복사|trophy/HUD owner는 필수 callback. 장비 쌍 synergy와 reset 외 kotodama 모드, 전체097AA0은 미완료|
|native-runtime-storage.ts|save/checkpoint/work/flag/chaser/boot/world/platform/script/fade/mode의 동일 buffer view. A3530 저장소 prefix|UI/resource/pointer를 생성하지 않는다. 난수 seed/queued mode 초기화도 별도|
|native-script-globals.ts|09D970 특수 flag: clear7EF→world bit100 clear, set7F5→787024 bit200000, set518→786FC8 bit1000000|필수 owner 없으면 bit 쓰기 전 정지. 반대 방향의 flag 조작은 원작처럼 일반 bit 쓰기|
|lin-machine.ts|09DCA0 signed32 work 계산/work0×32 yield/work3 속도 공유, A0F70 true 시 고정4bytes 또는704F 포함6bytes skip,7030/2F save bit2,7025 script bit2000,702A leaf yield|label/switch/owned context의 전체 native 수명은 여전히 partial|
|native-random.ts|104170 seed와1044B0의521word 공유 RNG. work1 비교는0..99 draw를 모든 term에서 소비|Math.random 대체 없음. caller가 실제 seed/state를 공급해야 한다. native boot timeGetTime seed owner 연결은 남음|
|native-fade-host.ts/fade.ts|09D8B0→2630/25D0/24D0. mode0..3, game/resume skip 조건, palette/rate 인수 ASM 대조, 전역 bit와 compositor 호출|compositor 필수. 실제 game renderer/boot owner 연결은 남음. fade-from 종료 시 native 음수 progress도 보존하도록 수정|
|ScriptSession/WorldScriptRunner/EventScriptSession|동일 work/flag/boot/global 참조, 파일 교체·자식 실행 중 변경 즉시 관측, load scalar reset, countdown gate, A3DB0 fade gate|UI/input/resource 전부를 처리하는 pump로 확대 해석하지 않는다. live context 교체·EV mode7010/700E 수명은 남음|
|DialogueHost|work3/A5DC0가 바꾸는 같은 textSpeed owner 읽기|UI·모든 대화 모드 완료가 아님|
|GameplayHost|freeze backend가 없으면 성공하던 경로를 원본PC에서 정지하도록 변경|실제 actor/player owner를 제공해야 함. booleans만 바꿔서 전체 freeze 성공으로 처리하지 않음|

원본 B0880 mode0의 mainFlags는 **world7EBBA0**이며 save7B9360과 다르다. counter1은 checkpoint+88의 실제 alias다. ScriptTransitionHost의 전역 projection과 save flag/좌표가 겹치는 부분도 같은 buffer에 연결했다. 임의의 per-LIN 복사본에 변경을 숨기지 않는다. 기존 actor/model/body 모듈을 별도 게임 상태로 재작성하지 않았다.

## 실제 데이터 회귀와 브라우저 검증

`node tools/verify-lin-runtime.ts`는 원본 PARAMS64/LEVEL64/KOTODAMA64와 실제 첫/후속 LIN을 읽고 SHA-256을 기록한다. 초기 HP3, 기본 stock35/-1…와 초기 flag100개를 확인한다. 실제 첫 LIN은 reset yield **PC5223**,700E **PC5250→[40,0,0]**로 진행한다. 새 LIN과 이전 LIN이 같은 work/flag를 공유하고 저장 좌표도 바뀐다. e40의7016 **PC20**은 실제 palette와31회 갱신으로 처리된다. 이후 **PC25의7021 mode2**에서 미복원 owner를 명시하고 정지한다.

식당 밖의 `e84_101_005.lin@140` clear2031, `e84_002_005.lin@3438` set2037, `e00_000_101.lin@20` set1304를 실제 operand로 검사했고, `e04_000_000.lin`의 work 명령13개도 재생했다. 이는 **선택한 명령의 검사**이며 해당 LIN 전체 실행 성공이 아니다.

`/session-check.html`은 같은 저장소·초기화 테이블·LIN·fade 모듈을 브라우저에서 연결한다. Chrome157.0.8103.51 controlled replay에서 pass=true, page/console 오류0, HTTP실패0, fade31회와 동일 PC25 정지를 확인했다. compositor/HUD/trophy는 **호출 기록 fixture**이고 pool/container와 mode0/설정0도 명시적인 fixture다. 원작 boot나 완성된 게임 화면·프레임 성능 증거가 아니다. Firefox와 iPhone Safari 실기기는 이번에 검증하지 않았다.

검증 기록: `cache/verification/lin-native-runtime.json`, `lin-native-browser.json`, `lin-audit-tests.log`. 타입 검사·웹 빌드·전체282개 검사 통과(이번 환경 skip0). 실제 CPK 회귀를 `tests/runtime/lin-actual-data.test.ts`에 포함했다. CPK/색인/감사 결과가 없는 다른 환경에서는 해당 실제 데이터 검사를 명시적으로 skip한다. 원작 에셋을 테스트 소스에 복사해 배포하지 않는다.

## 다음 복원 순서

1. **7021 mode0 →BAF90→B4E30**의2slot map/resource 준비 owner. BAF90는 같은 ID의 status1이면0, status0이면-2, 그 외 슬롯 선택·world bits 변경·비동기 준비를 수행한다. BACE0는0/-2/-1/1 상태를 구분한다. 준비중을 임의의 ready로 반환하지 않는다. 관련 BAF70/BAF90/BACE0/BB310 원문을 이번 증거 폴더에 추가했다.
2. **BBBF0/BBC70 mode queue**와097AA0의 난이도·음량·UI 결과 owner, A3530의 UI/font/pool을 실제 초기화한다. 085C10의 restore/actor gate와085C70의023500 resume 경로를 별도로 완성한다.
3. **A5DC0/700E/7010/7011 live context**: allocation, borrowed/owned slot, text·EV·actor 자원 해제와 mode flags를 기존 모듈에 연결한다. context 복구·종료 조건을 유지한다.
4. 관측33개 미지원 opcode와7030의 미지원 selector를 실제 빈도/공통 의존성에 따라 처리한다. 7028/EV mode queue→모션 bank/bone pose→공통 actor/player/body 및 AI callback·UI/audio/input owner 순서로 연결한다. 식당만의 성공 조건으로 범위를 줄이지 않는다.

`game.html`의 미복원 native 의존성 gate는 유지한다. 이 감사와 공통 실행부 복원은 게임 전체를 처리하기 위한 진척이며 전체 LIN/전체 게임 호환 완료 선언이 아니다.

