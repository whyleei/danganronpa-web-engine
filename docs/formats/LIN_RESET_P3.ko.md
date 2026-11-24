# P3 초기화·전환의 native 효과

작성: 2026-11-13. Vita c0yi를 재조회하고 analysis_wait 완료/추가 함수0, survey SHA-256 `cacabb7a5a8a83cc24d2425a73fc1536488ab7123fe28e1d7f9e4985a315a0cb` 일치를 확인했다. 정적 분석만 수행했으며 원작 실행·IDB 변경은 없다. 응답은 호출 직후 `docs/evidence/p3-reset-vita-2026-11-13.json`에 누적했다.

## 7030 selector2E의 mode0

Vita의7030 switch는 `8107122A`, selector46(hex2E)의 목적지는 `81071B2A`다. 기본4BE16 중 두 번째 word가 mode다. 시작 파일의 `[002E,0000,0000,0000]`에서는 다음 변경만 수행하고1을 반환해 yield한다. 뒤의 두 word는 이 분기에서 사용하지 않는다.

| 표현 상태 | Vita 저장 위치 | mode0 결과 |
| --- | --- | --- |
| sentinelByte | byte`812DEF9B` | FF |
| work5 | int32`812ADC20` | 0 |
| work9 | int32`812ADC30` | 0 |
| playerModelId | u16`812AD838` | 1 |
| chaserSlots[0] | u16`812AD83A` | 0 |
| chaserSlots[1] | u16`812AD83C` | 0 |
| mainFlags | u32`812ACEC0` | 기존 값에서100bit만 해제 |
| modeByte | byte`812DEF97` | 0 |
| auxiliaryByte | byte`812DEF99` | 0 |
| counter0 | u32`812AD8BC` | 0 |
| counter1 | u32`812E0074` | 0 |

마지막 두 저장은 `81066E9C`의 전체6개 명령에서 확인했다. 이 helper는 두 필드에0을 쓰고 반환하며 추가 callback을 호출하지 않는다. `counter0/1`은 소비자의 의미를 아직 규명하지 못했으므로 저장 역할을 나타내는 임시 이름이다. 전체 게임 상태/세이브 layout을 복원한 것은 아니다.

mode0은 mode>0/7의 callback 등록 경로를 거치지 않는다. 따라서 명시적으로 받은 위 상태·work·chaser 슬롯을 갱신하고 yield하는 작은 상태 투영을 구현할 근거가 있다. mode7 및 mode>0을 같은 초기화로 대체할 근거는 없다. 그 경로는 party flag, 배열 초기화와 native callback을 더 수행한다.

Steam의 대응 진입점은 `1400B0880`과 작은 helper`14009A3C0`다. [시작 파일 조사](LIN_BOOT_P3.ko.md)의 교차 근거와 함께 보며 서로 다른 플랫폼의 절대 주소를 그대로 재사용하지 않는다.

## 700E는 context 교체 이상의 전환

Vita handler pointer table의700E entry는`811F3490`의 Thumb pointer`81075651`, 함수 진입점은`81075650`이다. 세 BE16을 읽은 뒤 다음 경로가 있다.

- 현재 context stack index가8보다 작으면 world helper`8102A7FA` 호출 후 context 정리`81068E1C(0)`를 반복한다.
- `81068E1C`는 stack index를 증가시키고, context 소유인 경우 진행 중 파일 작업의 완료/해제를 기다리며 LIN buffer와 최대4개 객체 슬롯의 자원·하위 객체를 정리한다. 단순한 stack 배열 pop만이 아니다.
- 전환 후 객체`811EAF7C`가 있으면`8106188A`에서 virtual destructor와 free를 호출하고 pointer를0으로 만든다.
- script global의 bit18을 해제한다. bit17 관련 대사/음성 부수 상태도 조건부 정리한다.
- 다른 script flag8000이면 별도 transition 경로가 있다. 일반 경로에서는 필요 시 flag2000000 정리 helper를 호출한 뒤, 세 인자를 실제 LIN loader`81069420`에 전달한다.
- 이후 다른 world flag와4개의 화면/객체 상태 배열을 초기화하고1을 반환한다.

따라서 실제 native 소유 자산·world 객체·대사 상태를 가진 host를 마련하기 전까지 파일명만 바꾸는700E 구현으로 완전한 전환을 주장하지 않는다. 빈 자원 상태만 지원하는 작은 host를 만들 경우에도 그 전제와 미지원 mode를 명시적으로 검사해야 한다.

## 다음 파일의 7016과7021

첫 후속 LIN에 나오는7016 handler는`81075EFE`, payload는3개의u8이다. 첫 값의0/2는 helper`81002236`,1/3은`810021E0`를 사용한다. helper 인자는 세 번째 값(rate)과 두 번째 값(palette index)다. 관측한 상태는 색상·진행량·방향이며, 화면 전환/fade로 추론할 근거가 있지만 전체 renderer 합성의 시각 검증은 아직 없다.

- helper들은`812ACEC0+800`에 rate, `+804`에 progress, `+808`에 방향0/1을 기록한다. 색상은 native table의 palette+DC 항목에서 얻는다.
- rate>0이면 world bit22를 설정하고 bit23을 해제한다. 진행량은0..4096, 표시 alpha는 progress>>5의0..128 범위다. update는 recovered delta와 rate로 진행량을 바꾼다.
- mode0/2는 stage/section 및 world/script flag에 따라 helper와 추가 wait flag까지 모두 건너뛰는 분기가 있다. mode2/3은 적용 경로에서 script flag100000을 설정한다. 항상1을 반환한다.

7021 handler`81076622`는 BE16 resource/index와u8 mode를 읽는다. mode1은 효과 없이0을 반환한다. mode2는 현재 index의 native table(행 크기5C)의+50 필드와 대상 값을 비교한다. 같으면 기존 자산의 ready/loading 상태에 따라 context 복사·재실행·소유권 표시·대기 PC 복원 등을 수행하고, 다르면 다른 상태 전환을 예약한다. 단순히 asset 하나가 준비됐다는 표지만 바꾸는 명령이 아니다. 전체 resource table·소유권·callback을 복원하기 전에는 mode2를 명시적으로 미지원 처리한다.
