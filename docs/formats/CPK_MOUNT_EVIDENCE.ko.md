# CPK mount와 중복 경로 조사

2026-11-17 후속: IDA `demo`의 Steam 입력 SHA-256을 확인한 뒤 B6B40→10D930→10CF80/10D190,1DD004/1DF9A0,1DC784를 재조사했다. table301488의a1..a5 순서와 priority234B04의 다섯0을 확인했다. 현재5개CPK TOC7,841개를 다시 읽어 인덱스의 offset/크기/압축과 대조했고 중복0개, act_hp_bat 경로 후보1개를 확인했다. 동률 priority의 모든 lookup 동작이나 일반 파일 fallback 이식 완료는 아니다. [HUD 자원 조사](../HUD_RESOURCE_RECOVERY.ko.md)와 cache/verification/native-hud-runtime.json에 원문·결과가 있다. 아래 연결 제한은11월13일의 과거 상태다.

조사일: 2026-11-13. 적용 대상: 현재 사용자의 Steam 설치본 `ha/a1.cpk`~`a5.cpk`.

## 관측

- 5개 CPK의 TOC에서 정규화한 전체 경로 7,841개를 비교했다. 정확한 경로 중복은 **0개**, 대소문자를 접은 경로 충돌도 **0개**다.
- 따라서 이 설치본의 직접 경로 조회는 CPK 간 중복 덮어쓰기 정책 없이 구성할 수 있다. 이는 TOC 목록의 사실이며 원작의 lookup 구현을 증명하지는 않는다.
- 원시 결과는 로컬 전용 `docs/evidence/mount-duplicates.json`에 저장했다. `tools/research/probe_cpk.py`의 plaintext UTF TOC reader를 사용했으며 payload는 해제하지 않았다.

## IDA 조회 제한

기존 GUI 인스턴스를 재조회하면 Steam `3yss`, Vita `842t`가 반환된다. 그러나 `analysis_wait(instance_id="3yss", timeout_sec=10)`가 다음 오류를 반환했다.

> Could not reach instance '3yss': Instance '3yss' input identity changed or could not be verified.

안정된 분석 상태를 확인할 수 없어 추가 disasm/decompile 요청을 보내지 않았다. IDB·설정은 수정하지 않았고 같은 요청을 반복하지 않았다. 기록은 `docs/evidence/mount-ida-status.json`에 있다.

기존 조사의 Steam CPK 문자열 포인터 table `0x140301488`와 참조 함수 `0x1400B6980`, `0x1400B6B40`는 재개 진입점으로 보존한다. 이 주소만으로 함수 의미나 mount 우선순위를 확정하지 않는다. 다음 IDA 조사에는 연결된 입력 파일 identity 확인/재연결이 선행되어야 한다.

## 제품 인덱서 정책

- 현재 데이터에는 중복 경로가 없으므로 중복 정책을 **오류**로 두어도 모든 항목을 표현할 수 있다.
- 이후 패치/언어 데이터에서 중복이 생기면 명시적인 profile 정책으로 해결한다. 원작의 last-wins/first-wins라고 이름 붙이지 않는다.
- 원작의 CPK mount 순서·파일 ID lookup·basename alias·fallback 디렉터리 탐색은 **미확인**이다. 원작 코드의 해당 경로 또는 런타임 trace로 추가 검증한다.
- Steam과 Vita 데이터셋을 동일 namespace에 함께 mount하지 않는다. 플랫폼별 프로파일을 분리한다.

이 문서는 중복 경로의 부재와 IDA 연결 제한을 기록한다. 원작 mount 우선순위 복원이 완료되었다는 의미는 아니다.
