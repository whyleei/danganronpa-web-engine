# 독립 검토: LIN 공통 엔진과 장면 활성화
검토일: 2026-11-16. 구현 코드는 수정하지 않았다. 검토용 증거와 재현 스크립트만 추가했다.

## 판단
원작 호출 관계를 따라 공통 엔진을 복원하는 큰 방향은 유지할 수 있다. 그러나 **현재 모듈이 이미 서로 연결 가능한 하나의 실행 엔진이라는 전제와, 다음 정지점7027만 구현하면 된다는 우선순위는 수정해야 한다.** 먼저 문맥 초기화의 실제 오류와 EV task/공유 소유권 계약을 바로잡아야 한다. 다음 기능 복원의 최우선 의존성은 7022가 호출하는04B870/04F010의 EV runtime task 초기화이며, 이 자료/수명 위에7027→06C5D0→06E350의 실제 actor 생성이 올라가야 한다.

## 독립 확인 범위
- IDA demo(game.exe)와5oal(Vita) 인스턴스 확인. 이번 semantic 재검증은 Steam에 한정.
- Steam085C70,A5DC0,A5590,A6EA0,09CD20,04B870,AADD0,04F010,086180,105280을 MCP로 새로 디컴파일했다. 결과: cache/verification/independent-review-native/.
- IDA auto_is_ok=True 확인. 09CEB3..09CEC9,04BB76..04BBE0 ASM도 직접 대조했다.
- PE SHA256 e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009,80 handler 주소/77 fixed layout 표 검사 재실행. Vita 길이표 대조는 저장된 증거를 이용한 검사이며 Vita 전체 의미의 독립 재검증이 아니다.
- 타입 검사와 전체317개 테스트 통과. 실제 CPK 장면 연결 도구도 기존처럼7027 미지원에서 멈추며 통과했다.
- 별도 counterexample3개를 작성해 실제 오류를 재현했다. cache/verification/independent-review-probes.ts 및 independent-review-counterexamples.json. 기존 성공 테스트의 기대값을 그대로 반복하지 않고 새로 읽은 원본 쓰기 범위와 비교했다.
- 이번 브라우저 재실행/원작 플레이 trace 대조는 하지 않았다. 이전 Chrome 결과는 참고 자료이며 이번 독립 원작 동등성 증거로 계산하지 않았다.

## 발견 1 — P1: 일반 LIN load에700E 전용 정리가 섞이고, 중첩 load의 초기화는 빠짐
위치: src/runtime/native-script-context.ts:39, src/runtime/script-host.ts:102–104.

문제 코드: pushOwned에서 depth8이면 host.commit(ids,file)을 사용한다. commit은7B983C bit20000과76A610부터8개 registry를 지운다. 반대로 중첩 pushOwned는 initializeNativeLinLoad만 호출하고76A400을 지우지 않는다.

원작:
- A5DC0@1400A5DC0는 일반 context load이며 AADD0@1400AADD0를 호출한다.
- AADD0는 텍스트 유무와 무관하게76A400을0으로 만든다(1400AAEA1/1400AAEBB).
- 7B983C와76A610..76AF40 정리는 **700E handler09CD20에서 A5DC0가 돌아온 다음** 발생한다. ASM14009CEB3 call A5DC0 →14009CEB8 and 7B983C,FFFDFFFF →14009CEC2/9 registry clear를 직접 확인했다.
- A5590의 pop→A5DC0 재로드가700E handler를 호출하는 것은 아니다.

재현:
- root pop/push 전에7B983C=131072,76A610=123을 넣으면 결과가0/0이다. A5DC0 단독 경로에서는 두 값 보존이 예상된다.
- 중첩 push 전에76A400=123이면123이 남는다. AADD0에서는0이어야 한다.

영향: 사전 실행의 reload와 owned call이 호출 이유에 따라 잘못된 전역 상태를 만든다. 빈 상태 시험에서는 모두0이어서 드러나지 않는다.
수정 방향: A5DC0 일반 load, depth8 공통 초기화,700E 전용 teardown/post-load를 분리하고 각 호출자가 정확한 효과만 실행하게 한다. 다만 브라우저 자원 준비를 미리 하는 것은 허용되며 공유 상태의 관찰 순서만 보존하면 된다.

## 발견 2 — P1: EV 자료 변환 완료가 원작 task 초기화 완료로 게시됨
위치: src/runtime/native-event-resource.ts:11, native-script-context.ts:48.

문제 코드: prepare()는 placements/animations/scripts/volumes 변환 후 resolve한다. loadEvent는 이를04B870 완료처럼 취급해 event.flags의 하위byte를0으로 만들고 callback 등록과 후속 prepass로 진행한다.

원작04B870:
-14004BA58 이후 chunk마다272byte runtime task 저장소를 만든다.
-14004BB80의 virtual factory로 task를 생성한다.
-14004BBA1→04F010이 event ID/group/자료를 결합하고 virtual+48 및 virtual+104 상태 초기화를 호출한다.
-14004BBDD가 각 활성 task의 virtual+8 초기화를 호출하고 공통 manager/owner를 결합한다.
-06C5D0는 이 runtime task의type33,활성 플래그,event/group,record enable 등을 읽은 뒤06E350으로 actor를 만든다.

현재 data converter에는 이 task state/lifecycle이 없다. 주석에는 한계가 써 있지만 호출 계약은 성공으로 진행한다. 따라서 '원작 의미상 처음 빠진 기능은7027'이라고 할 수 없다. **현재 도구가 처음 throw하는 곳이7027일 뿐**, 그보다 앞04B870 의존성이 일부 생략돼 있다.
수정 방향: 자료 해독 완료와 runtime 준비 완료를 구분한다. native 의미상 ready를 게시하려면 지원 chunk의 task factory/초기 상태/registry/수명 owner가 필요하다. 미복원 task는 명시적 gate로 두거나, 해당 branch에 효과가 없다는 원본 증거를 따로 확보한다. 데이터 decoder 자체를 폐기할 필요는 없다.

## 발견 3 — P1: 여러 context/EV 스택이 별개이며 구형 host에 잘못된 성공 경로가 남음
위치:
- world-script-runner.ts:10/16/20/31 자체 frames와 createHost/resetContexts
- event-script-session.ts:26/37 자체 stack 및 개별 contextDepth
- native-script-context.ts:16 공유C90/frames
- lin-machine.ts 자체 PC/borrowed return stack
- lin-world-host.ts:18/32/33/38 자체 events Map와 borrowedEvents

원작A5DC0/AFA80/A5B30/A8220는 공통760750 depth와760760 문맥/소유 ancestor를 사용한다. 현재 각각의 클래스가 다른 스택을 세며 새 owner로 위임하는 통합 계약이 없다. shared work/flag를 전달한다고 context/resource 수명이 공유되는 것은 아니다.

특히 구형 LinWorldHost:
-7021 mode2에서 mapId===id이면 return {yield:true}. 같은 맵이어도 원작09E3D0은 BB310/AFA80/A5590 등을 수행하는 조건이 존재한다. 새 NativeMapTransition에는 그 경로가 있지만 구형 host가 앞서 명령을 소비하면 생략된다.
-borrowed pop은 과거 events Map snapshot으로 되돌린다. 원작A8220은 matching owned ancestor에 새EV를 넣어 child pop 이후에도 유지한다. 새 NativeScriptContexts와 서로 다른 의미다.
-구형 snapshot/worldFlags도 공통 NativeGameState checkpoint/world의 단일 owner에 자동 연결되지 않는다.

이는 현재 game.html에서 실제 플레이 중 발생했다고 주장하는 오류는 아니다. game.js는 실행 gate이며, 독립 모듈/검사 경로에 남아 있는 연결 위험이다. 그러나 '나중에 그냥 연결하면 된다'는 전제는 틀리다.
수정 방향: 공통 context/EV owner를 하나로 정하고 기존 runner는 scheduling adapter로 위임한다. 구형 LinWorldHost의 겹치는7021/7022/borrowed 처리를 제거하거나 legacy fixture 전용으로 격리한다. 공통 actor pool/list/model/body도 생성→갱신→해제까지 같은 identity를 사용해야 한다.

## 발견 4 — P2: 비동기 EV load 중 pop하면 뒤늦은 자원이 해제되지 않음
위치: native-script-context.ts:33/47.

pop은 f.io만 기다리고 loadEvent의 create/prepare 작업은 기다리지 않는다. loadEvent에는 context generation/cancellation 검증도 없다.
재현: create Promise를 보류 → ctx.pop() → create resolve. 결과는 'Native script context resource owner missing', dispose 호출0회다. 소유 문맥은 이미 제거됐으므로 늦게 생긴 자원은 해제되지 않는다. 현재 직렬 prepass에서는 발생을 피하지만 범용 비동기 engine으로 연결할 때 안전하지 않다.

원작 대응 지점은 A5B30의 pending IO/EV 해제와04F9D0이며, 이 반례는 원작 scheduler 재현이 아니라 브라우저로 바꾸면서 생긴 수명 문제다.
수정 방향: frame별 모든 pending 작업을 수명에 결합하고 pop/cancel 시 settle 또는 invalidate한다. 뒤늦게 완료한 자원은 반드시 dispose해야 한다. 실패 중 depth/ownership이 바뀌는 경우의 재시도 계약도 정해야 한다.

## 발견 5 — P2: 80 opcode 분류는 보수적이지만 실행 경로별 분류와7030 전수 의미 감사는 부족
src/runtime/lin-opcodes.ts의 local13/partial27/unimplemented40은 manifest에 정의된 분류다. 이번 PE 확인으로80주소와 길이표 identity는 맞았지만, 이 숫자가 모든 handler 하위 동작을 검증했다는 뜻은 아니다. local13의 generic skip/null-table/leaf 분류는 검토한 범위에서 큰 문제를 찾지 않았다. 7034/7035와 전체 leaf 의미를 이번에 전부 다시 증명한 것은 아니다.

tools/audit-lin-corpus.ts:55–56은 관측 selector 합집합을 만들고 a/13/16/19/21/2e/2f라는 하드코딩 목록만partial로 표시한다.
-새 A5590의1F 등 사전 처리,AFB60의4D/4E/4F metadata 처리는 같은 표에 나타나지 않는다.
-반대로 '코드 어딘가 partial'인 것과 현재 boot 실행 경로에 그 handler가 연결된 것은 다르다. 현재 scene harness handler Map에는7022만 있다.
-미관측 selector는 명령문 수준의 case/default·하위 호출·대기·종료 감사가 아니라 별도 숙제로 남아 있다.

수정 방향: opcode/selector×dispatcher/prepass/scanner×submode×필수 owner×검증 증거의 행렬을 만든다. '자료 해독', '실행 handler 일부', '공통 경로 연결', '원작 trace 동등성'을 별도로 기록한다. 더 큰 지원 개수를 만들기 위해 분류를 올리지 않는다.

## boot부터world까지: 일치하는 부분과 비어 있는 부분
085C70의A5DC0→(조건부A3DB0)→A4300→A5590→085AC0/BB080 순서는 현재 검사 코드가 대체로 따라간다. AFA80의borrow 의미,16개 prepass 표,mode2 호출 순서는 원본과 일치한다.

그러나 실제 engine root는 없다:
- public/game.js는 버튼을 비활성화하며 초기화를 실행하지 않는다.
- tools/verify-scene-activation-runtime.ts:15는700E 결과를 받은 뒤 직접pop/push([40,0,0])한다. ScriptSession의 실제700E 경로는 새 owner가 살아 있으면 validate에서 멈춘다.
- shared NativeWorldLoop를 이 scene 실행기에 붙인 코드가 없다. 105280의002850→0028A0,manager callback과086180의BAE70/EV/LIN pump를 하나의 game owner가 운영하는 상태가 아니다.
- 실제 map/texture 데이터를 읽어도 actor는 비어 있고,audio disabled,UI/compositor는fixture다.

따라서 '부분 호출 경로를 실제 파일로 검증'은 타당하지만 'boot→월드 갱신 연결 완료'는 타당하지 않다. 기존 최신 문서가 fixture와전체 미완료를 명시한 점은 적절하다.

## 테스트 및 개발 방향
317검사 통과는 기존 커널/자료/fixture 회귀 안정성의 증거다. 원작 실행 trace에 대한 동등성 검사는 아니다. 이번처럼 같은 구현을 전제로 한 tests가 통과하면서 일반load/전역 초기화 차이가 남을 수 있다. 새로운 회귀는0초기값 외에 비제로 상태,일반load 대700E,owned/borrowed nested return,동일맵 재활성화,지연load 취소,EV task 상태 변화까지 포함해야 한다.

최근 검토 범위는 이미 식당만이 아니다. 첫e00/e40과map101/157,전체LIN corpus census는 의미 있는 확대다. 다만 실제 실행은 첫7027 이전에서 멈추며,두 맵의navigation0개/빈actor로 일반 월드 실행을 검증할 수는 없다. synthetic navigation 검사가 있다는 사실과 실제data 경로 검증을 구분해야 한다.

새 진단 화면/독립 runner를 계속 늘리는 작업은 줄이고, 한 게임 owner에 기존 코어를 연결하는 데 집중하는 편이 좋다. 렌더/물리/해독기를 다시 만들 이유는 이번 검토에서 찾지 못했다. 광범위 엔진 재작성도 권하지 않는다.

## 권고 순서
1. A5DC0/AADD0와700E 효과 분리 및 비동기frame 수명 오류 수정. 공통 context/EV owner를 하나로 정하고 구형 중복 성공 경로를 격리.
2. **04B870→04F010 EV runtime task/상태/owner**를 지원 chunk부터 복원. 자료만 준비하고 native-ready로 진행하지 않도록 계약 수정.
3. 그 위에7027→06C5D0→06E350→actor factory를 복원. 실제 class/state/모델/body/모션/등록/해제를 공통 pool/list에 연결. 이후7026/701D도 같은 기반 사용.
4. 기존317커널 테스트를 유지하면서 unified owner에서700E/7010/7011과동일맵 활성화를 검증하고,086180/105280 갱신 경로에 연결.
5. opcode/selector별 실제 연결 상태를 갱신하며 다른LIN 공통 의존성으로 확대.

모든 하위 함수를 미리 완전 분석해야 한다는 권고는 아니다. 첫7027 바로 앞에서 실제로 필요한 초기화와 소유권부터 닫아야 한다는 판단이다.

