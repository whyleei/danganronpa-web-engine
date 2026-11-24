# LIN 원작 명령 조사 — P3

작성: 2026-11-13. 아래 Vita 결과는 실제 IDA 정적 분석의 관측이다. 원작 실행 타이밍·브라우저 플레이를 관측한 것으로 취급하지 않는다. Steam 교차 검증과 실제 자산 분해 결과는 별도 기록과 함께 본다.

## 대상과 근거

- Vita ELF SHA-256 `cacabb7a5a8a83cc24d2425a73fc1536488ab7123fe28e1d7f9e4985a315a0cb`, IDA GUI instance `esa0`.
- `analysis_wait`가 finished=true/functions_added=0, 함수7,921개를 보고했다. minimal survey로 기존 입력 해시와 일치를 확인했다.
- IDB·원본을 변경하지 않았다. Native assembly 원문과 상세 로컬 조사 기록은 공개 제외 대상 `docs/evidence/p3-vita-vm.json`, `p3-vita-vm.md`에 있다.

## 파일 로딩과 명령 전달

`0x81069420`은 `e%02d_%03d_%03d.lin`을 구성하고 LIN buffer를 로드한다. u32LE header@4를 시작 PC로 사용하고 header@8을 bytecode 끝으로 보관한다. part count@0>1이면 header@8의 텍스트 section을 읽고, count 뒤 offset들을 section 시작 기준의 포인터로 변환한다. 이는 기존 P1 LIN section 경계 파서와 일치한다.

`0x8106C344`는 **BE16 opcode**를 읽고 PC를2 늘린다. opcode에서0x7000을 뺀 인덱스가0..79 범위인지 검사하고 `0x811F3458`의 handler 포인터를 호출한다. 현재 PC는 context+0x10, 명령 시작 PC는+0x14, LIN buffer는+0x20이다. handler가1을 반환하면 해당 전달을 마친다. 이것으로 원작 tick 빈도나 외부 호출 빈도까지 알 수는 없다.

handler가 null이면 `0x81194AA4`의 u32LE payload 길이 표만큼 PC를 전진시킨다. **이 표가 모든 명령의 완전한 길이 규칙은 아니다.** `0x81069B62`의 scanner는7030에서8bytes를 별도로 소비하고,7032/7033에서 조건식 handler를 호출한다. 따라서 단순한 `2+표 길이` 파서는 실제 명령 경계를 잘못 나눌 수 있다.

## 최소 실행부에 쓸 수 있는 관측

| opcode | Vita handler | 인자와 확인한 효과 | 구현 제한 |
| --- | --- | --- | --- |
| 7000 | 81074C52 | payload2bytes를 건너뛰고0 반환 | 원작 Vita handler가 인자 값을 사용하지 않음 |
| 7002 | 81074C72 | payload1byte를 건너뛰고0 반환 | 동일 |
| 7003 | 81074C92 | payload1byte를 건너뛰고0 반환 | 동일 |
| 7017 | 81075F9A | BE16 flag ID,u8 value.0이면 clear, 그 외 set | 특별 ID의 부수 효과를 제외하고 구현 가능 |
| 701A | 810740E0 | u8 work index,u8 operation,BE16 operand | 특별 work index의 부수 효과를 제외하고 구현 가능 |

7017은 word index=id>>5, bit=id&31로 `0x812AD784+0x548`부터의 비트 배열을 갱신한다. handler에서 추가로 확인한 특별 경우는 **clear0x7EF**, **set0x7F5**, **set0x518**이다. 각각 다른 전역 flag도 변경하므로 최소 실행부는 이 ID들을 명시적으로 거부하거나 해당 효과를 복원해야 한다. 인자는 BE16 unsigned이고 이 handler 자체에는 ID 범위 검사가 없다. 웹 구현은 자체 메모리 경계를 검사해야 한다.

701A는 `0x812AD784+0x488`부터의 int32 work 배열을 사용한다. operation0=대입,1=더하기,2=빼기,3=곱하기,4=정수 나누기다. 나누기는 operand>0일 때만 수행하므로0이면 기존 값을 유지한다. operand는 unsigned BE16이며 연산 결과는 원작32bit 의미를 유지해야 한다. **index0**은 결과를 추가로5bit 왼쪽 이동하고1을 반환한다. **index3**은 결과값0..3에서 다른 전역 상태를 변경한다. 최소 실행부에서 이 두 index를 제외하는 것은 보수적인 지원 범위다. 나머지 index에 별도 분기는 이 handler에서 발견하지 못했다.

## 아직 효과 전체를 실행하면 안 되는 명령

- **7001** (`0x81070A9E`): BE16 text index를 읽고 context의 텍스트 pointer table을 참조한다. 대사 표시, 제어 문자열, 전역 표시 상태 등 다수 부수 효과가 있어 단순 문자열 출력과 동일하지 않다.
- **7005** (`0x81074CB6`): BE16 movie ID,u8 mode. `movie_%03d.mp4`를 구성하고 플레이어를 시작한다. 대기 중 PC를 명령 시작으로 되돌리고1을 반환한다. 플레이어 완료에 따라 전진한다. mode2 및 mode>=10의 옵션, 스킵·복귀·다른 전역 상태의 의미는 아직 미완료다.
- **7025**: dispatcher의 특별 경우로 PC를 명령 시작에 두고 전역 bit0x2000을 설정한다. 종료/호출복귀 의미를 추가로 확인해야 한다.
- **7030** (`0x81071180`): 기본 payload는4개의 BE16 word이며 첫 word가 추가 명령 selector다. selector0x19는 `spfCHASER` 진단 문자열이 있는 `0x81069CAE`를 호출한다. 시작 스크립트의 `[0x19,1,0,1]`은 다른 전역 상태를 초기화하므로 임의 no-op로 처리할 수 없다. 일부 selector는 추가 block marker와 본문을 소비한다.
- **7032/7033** (`0x810698D4`): flag/work 조건식이다.7032는 BE16 flag ID,u8 comparison,u8 expected를 읽는다.7033는 BE16 work index,u8 comparison,BE16 constant와 조합자를 읽으며704F marker와 뒤따르는 skip 규칙이 있다. 비교 자체와 전체 제어 흐름 문법은 구분해야 한다.
- **7026** (`0x8107401A`): 3BE16을 읽고 객체 슬롯을 검색하는 `0x81069D86`을 호출한다. 이것을 스크립트 전환 명령으로 확정할 근거는 없다.

미지원 명령에서 위치·opcode·인자를 보존하고 실행을 멈추는 것이 현재 지원 계약이다. 길이를 아는 것과 게임 효과를 아는 것은 별개다.
