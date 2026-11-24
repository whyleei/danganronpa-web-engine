# 메인 연결과 누락 점검

2026-11-14. LIN/EV 복원 작업과 함께 메인에서 실제로 도달하는 함수와 현재 포트의 연결 여부를 재점검했다. **전체 함수를 빠짐없이 감사 완료한 문서가 아니다.** 이번에는 프레임·모드·EV 실행과 그 바로 아래 객체 갱신을 조사했다. 주소별 원문은 `evidence/lin-world/`와 기존 `evidence/engine-native/`에 있다.

## 확인한 메인 경로

`start → WinMain → 114040 → 114B50 → 1225F0`의 기존 지도를 유지한다. 새로 확인한 핵심은 `105280 → 002850 → 0028A0`이다. 기존 렌더 준비 `105380 → 002B70`만 옮겨서는 객체 행동과 충돌/animation 명령이 실행되지 않는다.

| 순서/주소 | 실제 호출과 조건 | 포트 대조 |
| --- | --- | --- |
| 초기화 `085810 → A3530` | 명시적 전역 초기값·pool·UI/resource·context sentinel 설치 | 일부 상태 projection만 있다. 빈 배열은 새 게임 초기 상태가 아니다. |
| 시뮬레이션 `105280` | 전역 일시정지 조건 뒤 native frame counter 증가, `002850`, 성공 시 `0028A0` | native-clock은 있지만 game.js는 그 step에서 저장 pose만 갱신한다. 이 전체 게임 단계는 미연결. |
| `002850 → BC2D0` | 모드 준비 중이 아니며 world flag10이 없으면 256개×1416바이트 actor pool을 순회. actor+52 활성, +1392 callback, flag32의10이 없을 때 호출 | 화면에 모델을 올린 것과 다른 게임 객체 갱신이다. actor callback 등록·호출이 없다. 이 callback이 각각 어느 actor class에 연결되는지는 후속 조사. |
| `002850 → BBA90(3)` | 현재 모드 phase3 호출 | 일반 `086230 → 0860B0 → A3DB0`; 이벤트 `086C40 → 086BC0 → 086E70`와 `A3DB0`. 새 EventScriptSession은 후자의 좁은 MSCRIPT/LIN 순서를 구현했으나 모드 dispatcher에 아직 설치하지 않았다. |
| `0028A0` 첫 순회 | 활성 객체의 +16 상태를 모아 대상 목록 생성. world200000/8000 및 pause flag에 따라 다음 순회 제어 | 해당 owner/상태 목록이 없다. |
| `0028A0` 객체 순회 | `FB350`의 위치·크기·이동 분할과 `F9AF0` 충돌 하위 경로 → 렌더 객체에 위치/회전 전달 → `1014B0` animation 명령 → `BC380` 본 기반 판정 좌표 갱신 | 원본 충돌 경로, animation command 처리와 판정 볼륨이 미연결. 저장 pose를 반복하는 MotionPlayer로 충족되지 않는다. `FB350` 전체 충돌 알고리즘은 후속 복원 대상. |
| `0028A0 → BBA90(4)` | 일반 모드 `086100`: 카메라/객체 관련 `0583C0`, `033100`, `040F80`, `0323E0`, `041A10`, `058100`, `041C40`, `031EB0` | 자유 표시 카메라가 이 controller를 대체한 상태다. 각 함수의 세부 계약·입력 소비를 더 복원해야 한다. |
| `105380 → 002B70 → BBA90(5)` | 렌더 준비/모드 표시. 일반 `086180`은 UI·script draw·world draw를 포함 | 공통 World3D/Renderer3D는 연결됐지만 native material·UI·효과 전체가 아니다. |
| 모드 종료 phase6 | `086C40`: 현재 EV owner 포인터 정리, `086520` 파괴. `086970`: 저장한 caller LIN 좌표 복구 후 이전 모드로 요청 | 새 EventScriptSession.stop의 로드 generation 무효화는 구현했으나 native mode 종료 전체 수명은 미연결. |

## 다음 구현에서 빠뜨리지 않을 것

- `7028`을 단순 Promise 완료 후 부모 PC 계속 실행으로 구현하지 않는다. mode1은 owner 전환이고 종료 뒤 caller LIN을 다시 진입한다.
- `BC2D0`의 actor callback이 만드는 AI/perception/이동 상태를 먼저 마련한 뒤 `003C90` 결정표와 행동 실행을 연결한다. 지금 결정표 코어만 있는 상태에서 임의의 chase controller를 붙이지 않는다.
- `1014B0`이 실제 animation command와 상태 bit를 평가한다. 원본 clip을 무조건 loop하는 현재 정책은 원작 종료/전환/이벤트 의미 복원 완료가 아니다.
- 기존 World3D geometry 공유 해제와 별도로 game actor·collision·EV·LIN owner 수명을 맞춘다.
- 위 단계와 일시정지/로드 장벽을 시뮬레이션에 설치하고, 렌더는 uncapped rAF 및 적응 해상도를 유지한다. 게임 갱신을 렌더 횟수에 종속시키지 않는다.

함수 이름이 없는 주소에는 확인한 메모리 효과·callee를 기록했다. 미확인 간접 호출의 대상을 추정으로 채우지 않았다. 새 기능을 연결할 때 각 행의 실제 호출을 회귀 검증하고 미완료 표시를 갱신한다.
