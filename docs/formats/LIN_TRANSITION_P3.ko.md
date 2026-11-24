# 700E 전환과 다음 host 계약

작성: 2026-11-13. Steam IDA를 새로 조회한 instance `qxpq`에서 분석 완료와 기존 EXE SHA-256 일치를 확인하고 필요한 함수만 읽었다. 원작 실행·IDB 변경은 없다. 원시 응답과 계약은 로컬 `docs/evidence/p3-700e-*.json`에 보존했다. Vita 교차 근거는 [reset 조사](LIN_RESET_P3.ko.md)에 있다.

시작 파일의700E 인자는 BE16 `[40,0,0]`이며 다음 참조는 `e40_000_000.lin`이다. 현재 실행부는 이 명령에서 막힌다. 기존의 명시적 `NativeBootState`만으로 다음 효과를 표현할 수 없으므로 파일 교체로 대신하지 않는다.

## Steam에서 확인한 순서

1. handler `14009CD20`은 현재 context depth가8이 될 때까지 owner 처리 `14003F320`과 context pop `1400A5B30(false)`를 반복한다. **03F320은 객체 destructor가 아니다.** owner+28부터17개 pointer를 순회하며 nonnull 객체의 byte+CA1을0으로 만든다.
2. context pop은 depth를 올리고 소유 모드에 따라 진행 중 I/O의 완료·해제, text pointer table·LIN buffer·최대4개의 context 객체를 정리한다. 일부 context ID에서는 상위 context의 좌표를 복구한다. script flag bit14와 buffer pointer도 지운다.
3. singleton 정리 `140090CA0`은 객체가 있을 때 virtual destructor와 free를 호출하고 pointer를 지운다. handler는 script flag bit18과 owner+4를 지우며 bit15/17/25 관련 조건부 경로를 가진다. 이 조건들은 아직 지원하지 않는다.
4. 일반 loader `1400A5DC0`은 depth8일 때 전역 초기화를 수행한다. 그 뒤 depth를7로 내리고 새0xC90 context를0으로 만들며 ID와 `e%02d_%03d_%03d.lin` 파일을 설정한다. native 본문은 파일 buffer를 동기 로드하고 파서 `1400AADD0`에 전달한다. global state=1, delay=0 등의 쓰기도 있다.
5. handler는 남은 bookkeeping 배열을 초기화하고1을 반환해 한 update를 양보한다. 이전 파일의7025를 계속 실행하는 방식이 아니다.

전역 초기화에는 일반 script flag와 다른 상태도 있다. `1400E3520`은 stride0x128인 전역 객체 풀의 선택된 네 index에 field+120=1008/1009를 기록한다. `1400E3360`은 별도 양수 index에100A를 쓴다. index alias가 가능하면 원작의 쓰기 순서를 보존해야 한다.

두 컨테이너에 대한 `14010C6D0`은 먼저 `14010C580`을 호출한 뒤 container+0C count와+18 buffer를 읽고 +10 qword를0, count×16bytes를0으로 만든다. 본문은 container가 nonnull임을 전제로 한다.10C580의 의미와 여러 초기화 필드의 소비자는 미확인이므로 이를 optional no-op로 바꿀 근거가 없다.

## 다음 구현의 경계

다음 host에는 명시적인 context stack/depth, buffer·text table·4개 객체의 수명,17개 owner 객체의 활성 상태, singleton, script flags, 전역 풀과 두 컨테이너가 필요하다. 실제 초기 상태를 모르는 항목은 임의로0으로 만들지 않는다. 첫 지원 경로는 확인한 context mode0과 script flag bit15/17/25가 모두 꺼진 조건으로 제한하고 다른 경로는 변경 전에 거부한다.

브라우저의 비동기 전달을 위해700E에서 고유한 pending 전환을 만들고 다음 LIN의 fetch·형식 검증이 끝날 때까지 실행을 막는다. 이 준비 장벽은 이식 정책이다. 준비 실패는 기존 host 상태를 유지한다. 성공하면 검증한 자원 해제·초기화·새 frame7 설치를 순서대로 한 번만 적용하고 다음 update까지 양보한다. commit 도중 host 자원 처리가 실패하면 중단 상태로 들어가며 부분 정리를 재시도하거나 되돌렸다고 주장하지 않는다.

검사는 nonzero 상태의 정확한 쓰기/mask, 자원 정리 순서, 미지원 경로의 무변경 실패, 반복 polling의 중복 해제 방지, 다음 파일 준비 실패, commit 실패, frame7·PC·yield를 확인해야 한다. 성공 후에도7016/7021 mode2/7036은 별도 복원 대상이다.
