# 공통 문맥·EV task 수정 및 원작 분기 재검증
2026-11-16. INDEPENDENT_ENGINE_REVIEW의 소스·반례·원본을 대조하고 확인한 오류를 수정했다. 전체 요청의 후속 복원은 아직 남아 있다.

## 확인하고 수정한 오류
- 일반 A5DC0와700E 전용 후처리 분리: ScriptTransitionHost.commit의 purpose='load'는7B983C bit20000/76A610..76AF40 registry를 지우지 않는다. 기존 replace 기본값은 유지하므로 기존 검사도 유지한다. NativeScriptContexts.pushOwned root는load 경로, 중첩은AADD0의76A400=0을 반영한다. finishReplacement는09CD20 후처리로 명시했다.
- 비동기 frame 수명: pop한 frame은closing으로 표시한다. pending EV는pop이 먼저 중복dispose하지 않고 완료/실패한 로드가 자원을 해제한다. owned/caller frame identity를 모두 확인하므로 같은 depth가 재사용돼도 쓰지 않는다. prepare 실패와 취소가 겹쳐도dispose한다. pending script load도 frame 변경을 검사한다.
- 공통 owner: NativeScriptContexts가 globals와host에 유일하게 결합된다. NativeContextCommands는 별도EV Map/스택 없이 동일 owner로7022와7027을 처리하며 dispatcher barrier와A5590 prepass가 같은 명령을 사용한다. legacy WorldScriptRunner/EventScriptSession/LinWorldHost는 canonical globals와 함께 독립 소유자로 실행될 수 없도록 차단했다.
- 기존 runner의 자료/코어는 지우지 않았다. 이들을 모두 native scheduler adapter로 전환한 것은 아니며, legacy 독립 검증과 canonical 실행을 격리한 상태다. ScriptSession의 전체700E/UI/mode 전환과 native owned call/return 통합은 여전히 후속 의존성이다. 검사 harness의 초기 pop/load를 완전한700E 구현으로 보고하지 않는다.

## EV runtime task 복원
자료 converter를 재사용하면서 NativeEventTasks를 추가했다. 실제 source directory 순서대로272byte task slot을 만들고 type/chunk/event/group를 결합한다. 지원하지 않는 task factory/빈 record의 native 미해결 의미는 중단한다. prepare는 task 초기화 성공 이후에만 완료되어 context slot의 low-byte pending flag가 해제된다.

이번에 실제 vtable을 추적한 종류:
|type|종류|factory|virtual48|virtual104|
|---|---|---|---|---|
|21|DSOMAP|073CA0|040E80|074E70|
|31|RECT00|074340|0711B0|09B7B0|
|32|POST_PLY|074100|070F60|09B7B0|
|33|POST_ENM|073FB0|070FD0|09B7B0|

04F010의first-record/group,상태34/42,32*(end-start),record-index0 초기화를 반영했다. POST_ENM의 actor reference 배열과 signed-char count,RECT00의36byte compact volume,DSOMAP의현재record/상태/남은구간을 보존한다. manager는명시적인 owner 또는null fixture이며 실제loader가undefined manager로 진행하지 못하게 했다. 네 종류의 최종virtual8은09B7B0 leaf로 확인됐다. 이것을 임의성공callback으로 추정하지 않았다.

04F9D0의virtual32도 추적했다. POST_PLY/ENM은0701D0→virtual72→071710으로 task 메모리를 해제하고 actor 자체를 제거하지 않는다. RECT00도071710,DSOMAP은09B7B0다. 따라서 event dispose가 생성actor를 마음대로 삭제하게 구현하지 않았다. actor는공통 world 소유자의 객체이며 task 참조만 해제한다.

다른 chunk의 자료 해독 지원이 task 실행 지원을 뜻하지 않는다. MSCRIPT/DSOCHR/카메라/POST_OBJ 등의task factory는 아직 연결하지 않았고 명시적으로 중단한다. 네 종류의 초기화 복원도 시간 경과 task update 전체 복원을 뜻하지 않는다.

## 7027 하위 경로와 독립 검토의 중요한 보완
NativeContextCommands.characters →06C5D0와06E350의type33/active/event/group/record enabled/id/manager eligibility 분기를 구현했다. 반환actor는동일NativeWorldActor/model/body identity를 유지한다. NativeCharacterSpawn의06BCF0는원본character name lookup/heading/설정모드/model-ready/record3120..3146 갱신/placement sidecar/0482D0 진입 순서를 처리하고 실제factory는필수 의존성으로 둔다.

**현재 사전 실행에서 actor를 실제 할당해야 한다는 해석은 정정한다.**
022920@14002293F는 world100000이면023500(character,1,0)을 호출하고null을반환한다. 0247F0는그앞에17개 cap 확인을 한다. 따라서 첫e40의A5590→7027은실제actor 생성이 아닌캐릭터자원준비를 요청하는 경로다. NativeCharacterWithPreload 커널과회귀검사로 이 분기를추가했다. 자원준비가 없는데null만 반환하지 않도록preload callback은필수다.

Astra의초기화·EV task누락·수명오류 지적은타당했다. 다만 처음throw하는7027을실제actor할당지점으로동일시해서는안된다. 이전개발보고도같은이유로보완한다. 다음중요의존성은현재 world100000 경로의**023500→B5390 모델/기타모션·효과준비**이며, 정상 world100000 해제뒤에는**022920→BA520/024F60와0247F0의상태/모션/등록**이필요하다.

## 검증
- 기존317검사를유지하고8개회귀를추가하여전체325개통과(skip0),타입·웹빌드통과.
- Astra반례의일반root로드 보존값131072/123,중첩76A400=0,lateEV dispose1회를검사한다. prepare중취소/실패,frame 재사용,중복owner거부도확인했다. 원래독립검토증거/반례스크립트는변경하지않았다.
- 실제CPK 첫LIN→A5590 root reload→맵101→borrowed e40→EV634/635/633의8개task 초기화와callback3개를연결했다. task type/그룹/record 수를 cache/verification/scene-activation-runtime.json에기록한다.
- 이번도구는공통NativeContextCommands의7027을실제호출하여06C5D0→06E350→06BCF0→0247F0/022920 world100000분기까지도달한다. 다음정지는**Native023500 character resource preload owner unavailable**다. 이전missing7027 handler와구별한다.
- 초기actor/UI/particle/audio 및event manager null은명시적인fixture다. 실제actor할당/전체boot/전체장면플레이/전체opcode동등성/브라우저기기호환완료를검증하지않았다. game gate는유지한다.
- public/session-check는이전범위의검사이며새core를서비스하도록서버allowlist를추가했다. 이번수정후브라우저실행검사는하지않았다. 실행중인서버는재시작해야새allowlist를읽는다.

## 원본 증거
docs/evidence/owner-task-recovery/에A5DC0,04F010,06C5D0,06E350,06BCF0,06CDA0 및각factory/초기화/해제함수,0247F0/022920/023500을MCP로저장했다. Registry32A050의전역BSS값을초기화완료값으로사용하지않고CRT initializer20A920/20AA00및type31/32초기화의객체→vtable→실제함수를추적했다.

## 남은 순서
1.023500의캐릭터별model/motion/effect 준비를공통자원cache에연결한다. 현재prepass에서actor를억지로만들지않는다.
2.정상생성022920/BA520/024F60/024120/022C80과0247F0의17개등록을기존actor/model/body/lifecycle에연결한다. synthetic actor를원작actor생성으로보고하지않는다.
3.공통owner를쓰는실제700E/7010/7011 및EV scheduler adapter,manager predicate/전체task update를복원한다.
4.086180/105280의정상pump·world update,미지원task와다른LIN의공통의존성을이어복원한다.

전체opcode범위숫자는올리지않았다. 새분기·초기화·한계가추가됐을뿐전체원작동등성검증은아니다.

