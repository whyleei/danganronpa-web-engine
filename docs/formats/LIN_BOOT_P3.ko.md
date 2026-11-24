# LIN 초기화 재연결 조사

작성: 2026-11-13. 재연결된 Steam `iaas`, Vita `c0yi`를 읽기 전용으로 조사했다. 두 analysis_wait가 완료/추가 함수0, survey는 기존 SHA-256과 일치를 보고했다. 이번에는 함수별 bounded disassembly를 바로 로컬 파일에 저장했다. IDB 변경·원작 실행·장시간 decompile은 하지 않았다.

## 해결한 첫 명령: 7030 selector19

Steam `0x14009F570`은 4개의 unsigned BE16 word를 읽는다. 첫 word는 selector, 나머지는 세 인자다. case25(decimal, hex19)는 `0x14009F9B2`에서 `0x1400B0730(context,arg1,arg2,arg3)`을 호출하고 wrapper는0을 반환한다. 이 case는 payload8bytes 외 추가 block을 소비하지 않는다.

helper의 전체 범위를 확인했다. 실제 효과는 native uint16 두 슬롯(`0x1407B9366`, `0x1407B9368`) 중 하나를 설정/해제하는 것이다. 진단 문자열은 `spfCHASER`다. 원작 캐릭터 이름과 모델 ID의 대응은 별도로 확인해야 하므로 이름을 붙이지 않는다.

- arg3=1이면 첫 슬롯,0이면 두 번째 슬롯. 다른 값은 native invalid-parameter 경로다. 웹 구현은 상태 변경 없이 거부한다.
- arg2=0이면 arg1 값과 관계없이 선택한 슬롯을0으로 만든다.
- arg2≠0이면 arg1을 다음 native model ID로 바꿔 저장한다. 나머지 ID는 명시적 실패다.

| arg1 | native model ID |
| --- | --- |
| 0 | 1 |
| 1 | 4 |
| 10 | 122 |
| 15 | 123 |
| 12 | 93 |
| 13 | 112 |

실제 시작 파일의 인자는 `[19,1,0,1]`이므로 첫 슬롯만 비운다. helper에는 이 지원 경로의 추가 callback이나 전역 bit 변경이 없다. `LinMachine`은 명시적으로 받은 `chaserSlots:Uint16Array(2)`를 복사하고 이 효과를 구현한다. 해당 상태가 제공되지 않은 기존 caller는 명령을 통과하지 않는다. 이는 원작 최초 상태를 자동으로0이라고 가정하지 않기 위한 계약이다.

selector19까지 지원한 시점에는 양 플랫폼 모두1,041개 명령 뒤 `7030/2E`, 절대 offset5223(`1467`)에서 멈췄다. 그 사이 flag write1,037개와 work7/work8 초기화를 처리하며 유일한 nonzero flag write는4EF=1이다. 이후 [reset mode0](LIN_RESET_P3.ko.md)을 구현해 현재는 해당 명령도 처리한 뒤 yield(PC5233)한다. 다음 update는4명령 뒤700E(offset5250)에서 막힌다. 진단 실행은 호출자가 명시한 테스트 상태이며 원작 실행을 관측한 결과는 아니다.

## 다음 selector와 전환 경로

같은 Steam switch에서 case46(hex2E)은 `0x1400B0880`을 호출하고1을 반환한다. case47(hex2F)은 `0x1407B9360` bit1을 arg1의0/비0에 따라 설정/해제한다. 두 case 모두 구조상 payload8bytes라 파서에 반영했지만 효과 실행 지원과는 분리했다.

`2E`의 reset 함수에는 party/player 관련 word, work5/work9, 여러 native 상태의 초기화와 모드별 callback 등록이 있다. 현재 boot의 mode0은 명시적 nativeBoot/work/chaser 상태에서 확인한 필드만 변경하고 yield하도록 구현했다. 일반 flag 배열을 초기화하거나 no-op로 넘기지 않는다. 특수 모드7 및 양수 모드는 더 큰 경로를 가지며 미지원이다.

boot의 남은 구조는 `2E` 뒤 work4=101/work5=0, `7021[0065,01]`, `700E[0028,0000,0000]`, `7025`다. native `7021`(`0x14009E3D0`)은 mode0/mode2를 별도로 처리하고 mode1은 효과 없이0을 반환한다. `700E`(`0x14009CD20`)는 기존 context·객체 상태를 정리한 뒤 세 BE16 값을 원작 LIN loader `0x1400A5DC0`에 전달한다. 이것을 단순한 파일 교체로 구현하면 빠지는 효과가 있다.

따라서 이 파일을 실행하는 경로의 다음 LIN 참조는 **`e40_000_000.lin`**이다. 해당 파일은 실제 Steam/Vita에 모두 있고 decoded700bytes가 동일하다(SHA-256 `cb41909a82de1de2f75886fe23576b764f9bec7564eb9ca2235170e4c0516fc2`). bytecode640bytes, text1개다. 처음에는 `7000`, `7016`, `7021 mode2`가 나타나고 offset64의7036에서 현재 구조 파서가 멈춘다. 파일명만으로 이것을 새 게임 플레이 장면이라고 확정하지 않는다.

## Steam 대사 교차 관측

Steam7001(`0x14009BE30`)도 성공 시 PC를 전진한 상태에서 yield한다. signed delay word `0x140767098`가 양수일 때는 명령 시작 PC로 되돌린다. source pointer는 `0x140766BE0`, UTF-16 cursor는 `0x140766BE8`, reveal-active는 byte `0x14076709B`, visible은 다음 byte다.

main `0x1400A3DB0`의 `0x1400A4001`은 reveal-active이면 문자 처리 `0x1400AB620`을 호출한 뒤 dispatcher를 건너뛴다. 문자 처리의 NUL 경로는 reveal-active를 지운다. reveal이 끝나면 main은 `0x1400A7050`의 입력 장벽을 먼저 확인하고 통과한 경우에만 dispatcher로 간다. 이 관계는 [Vita 조사](LIN_DIALOGUE_P3.ko.md)와 일치한다.

Steam700C(`0x14009CC00`)는 별도 bit10 대기를 만들고 timer를 normal480/special64로 설정한다. 입력 장벽은 수락해도 현재 update에서1을 반환한다. Steam7011(`0x14009D0F0`)은 context 정리/복귀 함수 `0x1400A5B30`을 호출한다. 대사 한 줄씩 넘기는 명령이 아니다.

Steam reveal-force mask helper `0x1400B9B00`은40, 다른 진행 helper `0x1400B9B10`은20을 반환한다. main과 장벽은 서로 다른 raw 입력 word/edge와 조합을 사용한다. Vita mask4000/2000을 Steam에 그대로 적용하거나 물리 버튼 이름을 붙이지 않는다. shared delta `0x140802C9C`의 단위도 아직 미확인이다. 따라서 임의 CPS/60Hz/한 확인 버튼으로 원작 대사 host를 대신하지 않는다.

## 검증과 보존

최신 `npm test`86개, 타입 검사, 웹 빌드 및 실제 Steam/Vita 각3개 LIN 검증을 통과했다. 기본값이 아닌 양쪽 슬롯, 모든 지원 model ID, clear와 nonzero enabled, 잘못된 side/character의 무변경 실패와 reset의 정확한 필드를 검사했다. 실제 boot는 명령 구조1,047개 전체를 읽고 reset yield 뒤700E에서 막힌다. 대사 파일의7025 뒤에는 양 플랫폼 모두3개의0byte가 있지만 일반 padding 규칙으로 확대하지 않았다.

로컬 원시 근거는 `docs/evidence/steam-spf-*-2026-11-13.json`, `steam-chaser-2026-11-13.json`, `steam-boot-*-2026-11-13.json`, `steam-dialogue-*-2026-11-13.json`, `steam-text-*-2026-11-13.json`, `p3-vita-dialogue-2026-11-13.json`이다. 이 파일들은 공개 제외다. corpus와 다음 파일 확인은 `p3-boot-priorities.json`, `p3-boot-successor.json`에 있다.

다음 우선순위는 [700E의 context·자원 host](LIN_TRANSITION_P3.ko.md), 후속7016/7021 mode2/7036이다. 대사 host는 이미 확인한 reveal/advance 장벽을 유지하면서 font/control/음성·특수 모드를 추가해야 한다. Vita 시간 공식과 웹 이식 정책은 [시간 조사](TIMING_NATIVE_P3.ko.md)에 구분했다.
