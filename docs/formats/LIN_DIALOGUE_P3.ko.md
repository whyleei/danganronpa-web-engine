# LIN 대사 수명과 진행 장벽 — P3

작성: 2026-11-13. 이 문서는 Vita 원작의 정적 분석에서 확인한 대사 시작·표시 중·진행 대기의 관계다. 문자열을 순서대로 출력하는 UI를 원작 실행이라고 간주하지 않으며, 원작 tick·입력·글꼴 전체가 복원됐다는 뜻도 아니다.

## 근거와 범위

- 대상 SHA-256: `cacabb7a5a8a83cc24d2425a73fc1536488ab7123fe28e1d7f9e4985a315a0cb`.
- 재연결된 IDA Vita instance `c0yi`; analysis_wait finished=true/functions_added=0, 함수7,921개. survey hash는 이전 대상과 일치한다.
- 모든 이번 조사 응답은 호출 직후 `docs/evidence/p3-vita-dialogue-2026-11-13.json`에 누적 보존했다. 이 파일은 공개 제외 대상이다. 정적 assembly의 bounded 범위를 읽었으며 decompile·실행·IDB 변경은 하지 않았다.
- Vita opcode와 Steam의 명령 전달 의미가 유사한지는 교차 검증 대상으로 남긴다. 아래 전역 주소를 Steam 주소로 사용하면 안 된다.

## 상태 필드

| Vita 주소 | 관측한 사용 | 의미의 확정 범위 |
| --- | --- | --- |
| `811EFD50` | 7001이 선택한 텍스트 pointer 저장 | 현재 source text |
| `811EFD54` | 7001이0으로 초기화, 문자 처리 함수가 cursor 갱신 | UTF-16 source cursor |
| `811EFD58` | 7001이0으로 초기화 | 이후 전체 역할 미확인 |
| `811EFD6C` | prefix·문자 처리 출력, renderer 입력 | 표시 문자열 buffer |
| `811F0207` | 7001이1, source NUL 처리에서0; main에서 VM 호출을 차단 | reveal 처리 활성 |
| `811F0208` | 7001이1, normal 진행 수락에서0 | 대사 표시 활성 |
| `811F0204` | signed16 countdown; 양수이면7001이 PC를 복원하고 yield | 새 대사 시작 전 지연 장벽 |
| `811F01F8` | 700C가480 또는64 설정, shared delta로 감소 | 대사 대기 관련 timer, 단위 미확인 |
| `811F0200` | 문자 처리 간격·즉시 출력 분기 | text speed 관련 값, 전체 초기화 의미 미확인 |
| `811F01FC` | speed threshold에 도달 전 shared delta 누적 | 문자 처리 간격 누적기 |
| `811EB28C` bit`10` | 700C 설정, 진행 수락에서 해제 | 다음 진행 입력을 기다리는 장벽 |

`811F0204`와`811F01F8`의 감소 값은 `813181E0`에서 읽는다. 이 값의 시간 단위를 아직 규명하지 않았으므로480/64를 ms 또는 frame으로 치환하면 안 된다.

## 7001: 대사 시작과 yield

handler `81070A9E`는 BE16 text index를 읽고 PC를2byte 전진시킨다. 지연 countdown `811F0204`가 양수이면 PC를 이전 명령 시작(context+14)로 되돌리고1을 반환한다. 이 경우 텍스트 변경은 아직 일어나지 않는다.

지연 장벽이 없으면 context+24의 text pointer table을 index로 읽어 `811EFD50`에 저장한다. source cursor와 reveal/wait 누적값을 초기화하고 `811F0207=1`, `811F0208=1`로 만든 뒤1을 반환한다. **성공한7001은 PC를 다음 명령으로 전진한 상태에서 yield한다.** 대사 종료나 사용자 확인까지 handler 내부에 머무르는 구조는 아니다.

표시 문자열에는 조건별 prefix(`#l50#.`, `#l68#.`, 특별 모드의 다른 prefix 등), 제어 문자열, speaker 관련 상태, 위치/중앙 정렬, 외부 대사·음성 상태가 관여한다. 텍스트 pointer만 DOM에 넣는 것은 이 전체 효과를 재현하지 않는다.

## 표시 중: main이 VM을 호출하지 않음

main update `8106CB6A`의 `8106CF54`는 `811F0207`을 검사한다. nonzero이면 다음으로 `8106BC2E`를 호출하고 그 update의 VM 전달을 건너뛴다.

- source는`811EFD50`, cursor pointer는`811EFD54`, output은`811EFD6C`다.
- force 인자는 현재 입력 word `81318528 & 4000`의 여부다. 물리 버튼 이름이나 모바일 버튼 대응은 아직 확정하지 않았다.
- 문자 처리 함수는 UTF-16 code unit을 읽고 source NUL에 도달하면 `8106BEEE`에서`811F0207=0`을 설정한다.
- 일반 문자 출력, 개행, 전각 공백, `<CLT...>` 제어 문자열, text-speed 값의 분기가 있다. force가 없을 때 단순한 임의 characters-per-second 설정으로 대체할 근거는 아직 없다.

따라서7001의 yield 이후 다음 opcode를 즉시 연속 실행해서는 안 된다. 원작의 다음 main update들은 reveal 처리를 진행하며, reveal 완료 전까지 명령 전달을 막는다.

## 700C: 별도의 진행 대기

700C handler `81075530`은 인자가 없는 별도 명령이다. `811EB28C`의 bit10을 설정하고, 관련 timer를 normal480 / bit10000 모드64로 설정한 뒤1을 반환한다. 일부 모드에서는 다음 명령704C를 살펴보고 bit20도 설정하지만 PC는 그 다음 명령 앞에 유지한다.

main은 reveal이 끝난 뒤 `8106D126`에서 입력 장벽 `8106BF3C`를 호출한다. 반환1이면 현재 update의 VM 호출을 건너뛰고, 반환0이어야 뒤의 dispatcher `8106C344`에 도달한다.

장벽 함수의 최소 관측:

1. bit10이 없으면 누적값 일부를 초기화하고0을 반환한다.
2. bit10이 있으면 기본적으로1을 반환하며 입력·skip·auto 관련 상태를 검사한다.
3. 특별 bit20/bit40 경로가 없을 때, `8131852A & 2000` 입력은 `8106C1EA`의 진행 수락 경로로 간다. 입력 word의 물리 버튼/edge 역할은 별도 mapping 검증이 필요하다.
4. normal mode 진행 수락은 bit10을 지우고`811F0208=0`으로 만든다. 부수적인 UI/음향 호출 뒤 현재 update에서는 여전히1을 반환한다. **다음 update**에서 장벽이 없어져 VM이 계속된다.
5. 다른 수락 경로에는 입력 word들의4040 조합,4000 held와 timer, auto 관련 flag·음성 검사 등이 있다. bit10000 모드에서는 다른 UI 종료 helper를 호출한다. 이것들을 일반 confirm 하나로 합쳐서는 안 된다.

reveal 중에는 위 장벽 함수 자체를 호출하지 않는다. reveal force에 쓰는 mask4000과 normal 진행 수락 mask2000을 근거 없이 같은 버튼으로 합치거나, 한 입력으로 reveal과 다음 대사 진행을 동시에 수행하면 원작과 다른 동작이 될 수 있다.

`8106E400`은`0207 || 0208`, `8106E422`는`(0207 || 0208) && bit10`을 반환하는 작은 predicate다. 대사 활성과 다음 입력 대기는 구분된 상태임을 뒷받침한다.

## 다른 관련 명령

- **7011** (`810758B2`): `81068E1C(0)`으로 현재 script context를 정리/상위 context로 복귀하는 경로다. 단순한 줄바꿈·대사 확인 명령으로 취급하면 안 된다. 특수 context에서 추가 callback을 등록하고1을 반환한다.
- **7015** (`81075E8E`): u8 speaker 관련 선택값을 읽는다. 값72는 표시 비활성 경로와 `-1` 저장, 그 외 값은 활성/변경 helper를 호출하고 speaker ID 전역`811F2BDC`에 저장한다. helper들의 실제 글자·초상화·음성 연동 전체는 미완료다.

## 후속 host 계약의 요구

아직 UI 실행부를 추가하지 않았지만, 다음 인터페이스는 위 수명과 맞아야 한다.

- `startText`는 text index와 명령 PC를 받고, 지연 장벽이 해제된 뒤 선택된 텍스트·speaker·control 상태를 게시하고 yield해야 한다.
- reveal 활성 동안 VM을 재진입시키지 않고 원작에서 근거를 얻은 시간/제어 문자열 처리를 별도로 진행해야 한다.
- `waitForAdvance`는700C에서 별도로 시작하며, reveal 완료와 사용자 진행 수락을 구분한다.
- `forceReveal`과`acceptAdvance`는 입력 mapping 근거가 확보될 때까지 분리한다. 수락한 같은 update에서 다음 명령까지 실행하지 않는다.
- 알 수 없는 control string, 특수 mode, 외부 대사/음성 장벽은 명시적으로 미지원 상태를 남긴다. 원작과 다른 기본값으로 조용히 통과시키지 않는다.

다음 미확인 영역은 shared delta의 단위, 입력 word mapping, 실제 초기 상태, auto/skip·음성 완료 조건, glyph mapping/advance/줄바꿈과 대사 표시의 시각 비교다. 이 문서는 해당 작업을 대체하지 않는다.
