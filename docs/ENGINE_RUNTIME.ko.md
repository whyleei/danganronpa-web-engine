# 엔진 호출 흐름과 3D 런타임

갱신: 2026-11-14. Steam EXE SHA-256 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`. IDA ngmj에서 8,407함수, 분석 완료·추가 0을 확인했다. 앞선 qxpq와 동일 파일이다. 근거는 `evidence/engine-native/`의 디컴파일과 `call-map.json`이다.

## 확인한 호출 지도

| 단계 | 함수/호출 |
| --- | --- |
| PE 시작 | `1401F0320 start` → `__tmainCRTStartup` → `WinMain`(call `1401F0477`) |
| 플랫폼 시작 | WinMain → `140114040` 플랫폼 초기화 → 성공 시 `140114B50` 메시지 루프 |
| 게임 초기화 | `140114040` → 동기 `140105240` 또는 CInit2Thread → `140085810`. 후자는 archive `B6B40`, 모델 관련 초기화 `77…/78…`, script `A3530`, 모드 요청 `BBBF0(0,0,0)` 등을 순서대로 호출한다. 스레드 경로 전체는 미복원이다. |
| 프레임 | `140114B50` → `1401225F0`. 활성 상태·시간차를 확인하고 `121B20`, `105280(1)`, `10D7C0`, `105380(1)`, `121D70` 순서. 마지막에 swap-chain vtable+64 호출. 다중 window 분기도 존재한다. |
| 게임/모델 준비 | `140105380` → `140002B70`. 이 함수는 timeline `0767A0`, 모드 callback `BBA90(5)`, 모델 목록 준비 `1084C0` → `118970` → `119900`, 후속 작업을 호출한다. `0767A0`은 일반 모드 dispatcher가 아니라 timeline 목록 처리다. |
| 모드와 LIN | `140085C10` → `BBB50(085C70,0)`가 데이터 준비 스레드를 만들고 callback을 등록한다. `085C70`은 `A5DC0` script 교체와 `A3DB0` update를 호출한다. `A3DB0`에서 대기·자원·입력 상태를 검사한 뒤 `A6EA0` LIN dispatch를 호출한다. |
| 렌더 제출 | `140121D70`은 D3D constant/buffer 설정, target/depth clear, 내부 렌더 처리와 command 목록 dispatch를 수행한다. WebGL backend는 이 플랫폼 계층을 교체한다. |

모드 callback의 정확한 활성화와 데이터 준비 스레드 완료 장벽, 새 게임 메뉴에서 `085C10`까지의 연결은 추가 추적이 필요하다. 위 지도는 정적 호출 근거이며 실행 trace가 아니다. 아직 전체 boot를 브라우저에서 실행한 것으로 보고하지 않는다.

## 이번에 구현한 공통 코드

- `model-transform.ts`: `10F4A0`의 row-vector affine 곱셈, `10EEF0`의 XY/Z scale·음수 Euler·두 회전 순서·translation. native scalar float32 연산 순서를 보존한다. JS 삼각함수와 native cosf/sinf의 비트 일치까지 보장하지 않는다. GLSL에는 동일 배열을 column-major로 올려 전치된 연산 관계를 사용한다.
- `selectPoseRecords`: `107FE0`의 signed link 순서로 208-byte 본 풀 record를 선택한다. chain 종료 후 마지막 예약 record를 채운다. 이 함수는 애니메이션 평가기가 아니며 실제 스켈레톤 렌더에 아직 연결하지 않았다.
- `model-pipeline.ts`: `002B70`의 모델 목록 순서, flag 2/4 및 pause 조건, 부모 의존 지연과 최대 10회 처리. 해결 못한 의존성은 결과로 반환한다. 특수 모드 0x210000의 별도 동작은 이 pass 밖에 있다.
- `world3d.ts`: 공통 모델 instance, local/world 행렬, 부모 world 관계, 공유 geometry 참조·해제, 준비 후 draw 제출. bone 번호별 부착은 아직 지원하지 않는다. 모드/게임 시스템에서 이 객체를 소유하도록 구성했다.
- `renderer3d.ts`: WebGL2 indexed triangles, world/view-projection, depth test/write, geometry GPU upload·release. 16/32-bit index를 받는다. 현재 material pass는 단색이며 원작 shader·texture·normal·blend 의미의 복원은 남았다.
- `public/model.js`: 독립 shader 코드를 없애고 공통 World3D/Renderer3D를 사용한다. 기존 자산 화면은 backend 검증 입구다. 게임 시작 경로의 연결이나 플레이 구현을 대신하지 않는다. preview의 정규화·정사영은 표시 정책이다.

원작 BNC parser는 기존 좁은 형식 그대로다. 이번 변경으로 캐릭터 전체, 맵, 가중 skinning 또는 원작 재질을 읽을 수 있게 된 것은 아니다. 원작 `107140`의 본 attachment, `106810`의 계층/애니메이션, `119900`의 material packet과 shader를 후속 복원해야 한다.

## 검증과 바로 다음 의존성

타입 검사·웹 빌드·전체101검사 통과. 새 검사6개는 transform 합성·회전·pose fallback·부모 순서·cycle·공유 geometry 수명을 확인한다. IAB Chromium에서 실제 en00_helmet 68정점/132삼각형 표시와 회전, GPU 타이머·자동 화질, 오류 로그 없음까지 확인했다. Firefox/iPhone Safari는 미검증이다.

다음은 모델 로더에서 런타임 model +40 포인터의 구조가 만들어지는 경로를 추적해, BNC node descriptor와 bone transform/재질 packet을 연결하는 것이다. 동시에 `A3530`의 명시적 초기값과 외부 config/resource 의존성을 공통 script 초기화에 옮겨야 한다. `A3530`은 0x9CD0 clear 뒤 depth=8, sentinel·여러 nonzero 필드·외부 설정·여러 리소스를 설치하므로 임의의 빈 ScriptHost를 원작 boot로 사용할 수 없다.
