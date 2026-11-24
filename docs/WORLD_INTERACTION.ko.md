# 맵 트리거와 원작 사용 객체

2026-11-15. `world-interaction.ts`는 원작 EV8의 실제 영역과 LIN callback block을 연결한다. 시각 POST_OBJ에 임의의 대사를 붙이지 않는다. Steam IDA `demo`, EXE SHA256 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`, 분석완료 8,407함수/추가0을 확인했다.

## RECT00 → 같은 LIN의 7024

근거는 `evidence/lin-world/`의 `20AB00`, `074340`, `072F80`, `072D40`, `06DD30`, `0711B0`, `06C510`, `A8180`, `A8450`, `A7DD0` 원문이다.

- 타입31 RECT00은 섹션 [80,2480,12]를 runtime2572의 [0,80,2560]으로 zero-fill/min-copy한다. group/id는 +8/+10, 첫 corner XYZ는 +80/+84/+88, 둘째 corner는 +100/+104/+108, signed action은 +2560, flags는 +2568이다.
- EVENT64 flags&4인 EV를 로드하면 `A8180 → A8450`가 context의 영역 registry를 다시 만든다. LIN의 `7023 EVid → 701B end-label` 블록에서 `7024 group:u8,id:u8`를 찾고, 실제 EV RECT00와 결합해 **7024 다음 PC**를 callback entry로 삼는다.
- XY는 두 corner를 정렬해 inclusive로 비교한다. Z는 두 corner 평균과 playerZ 차이의 절댓값을 `<0.2f`로 비교한다. volume flag1이면 tolerance는1000이다. group99는 비활성이다.
- 영역 내이면 현재 LIN을 `AFA80` borrowed context로 실행하고 `7011`로 돌아간다. one-shot이나 E키 필수 조건을 새로 만들지 않는다. 실제 코드에서는 fade, player 준비, 모드, actor action 상태 등 추가 gate를 검사하므로 소유 runtime이 `allowed/busy`로 제공해야 한다.

API:

```ts
const interactions = new WorldInteractions(linFile);
interactions.registerEvent(eventId, evBytes, eventTable.flags);
const trigger = interactions.poll(playerXYZ, {allowed, busy});
// 소유 runtime이 현재 PC를 보존한 borrowed context로 trigger.entryOffset 실행
```

실제 식당 원본 `e41_000_000.lin`의 EVENT639는 RECT00 두 개지만 LIN이 연결하는 것은 group50/id1 하나다. entryPC643, bounds X[-26.8197689,25.4735279], Y[-14.3563452,43.4210815], Z0±0.2이다. group51/id1의 좁은 영역은 이 LIN에7024가 없으므로 callback을 만들지 않았다. 연결된 block은 work8/남은 적 수 등의 원래 조건에 따라 source 대사1–6과 상태 변경을 수행한다. 대사 자체는 새 문자열이 아니다.

## 702D의 실제 사용 객체

`09F1E0`은 EV/group/id를 읽어 `06C5D0`으로 group을 만들고 `06C240`으로 해당 **POST_ENM actor**를 찾는다. `045D00`은 actor+1392에 `045870` callback을 넣고 현재 LIN context 및 following701B 안의 callback entryPC를 저장한다. 따라서 대화/use 객체를 POST_OBJ 이름으로 추측하면 틀린다.

`WorldInteractions.registerActorUse(command, actor.position)`는 실제 실행된702D 명령을 받아 이 callback/skip PC를 읽는다. 장면 준비는 반환한 `nextOffset`으로 callback 본문을 건너뛰어야 한다. 미리 파일 전체의702D를 모두 등록하면 원작 조건 분기를 무시하므로 그렇게 쓰지 않는다.

`pollForUse(playerXYZ, nativeHeading, {allowed,busy})`는 실제 등록한 actor만 반환한다. `045870 → 05D530` 및 assembly를 대조해 다음 geometry gate를 구현했다.

- `atan2(playerY-targetY, playerX-targetX) - playerHeading`를 원작 [-π,π] 범위로 정규화한다. 원본 초기 global reject 구간은 [-115,+100]도이다. 플레이어가 target을 향하고 있을 때 target→player 벡터는 반대 방향이므로 이 reject 구간 밖에 든다.
- call `0459E1`이 float4를 xmm2에 준다. `05D530`은 **sqrt(4) >= 1033A0의 거리제곱**을 비교한다. 이를 임의의 반경2로 바꾸지 않았다. 유효 거리는 sqrt(2)다.
- JS port는 float32 연산 중간값을 보존한다. 초월함수의 native 비트 동일성은 보장하지 않는다.

소유 game actor/runtime이 confirm 입력과 player action flag100, 접근 중 카메라/turn을 제공해야 한다. `actor-use.ts`가 ordinary702D의 활성화 대기·callback 전 지연·script 진행 중 재진입 방지·복귀 뒤 cooldown을 추가로 처리한다(아래). candidate 선택만으로 inventory나 대사를 바꾸지 않는다. event-owner 전환용 useType1/2까지 포함한 `045870` 전체 상태 머신을 복원했다고 주장하지 않는다.

## Ordinary702D의 actor 상태

`ActorUseMachine`은 `045D00`이 설치하는 useType0에 한정한다. `045E00`이 useType1을 설정하는 별도 이벤트 모드 경로와 혼합하지 않는다.

```ts
const use = new ActorUseMachine(binding, {
 requestPlayerAction(binding, desiredHeading) { /* player action/turn 준비 요청 */ },
 activated(binding) { /* native045A64의 BD640 audio/task 효과 */ },
 enterBorrowed(binding) { vm.enterBorrowed(binding.entryOffset); return vm.contextDepth; },
 completed(binding) { /* 0589D0/player action 해제 */ }
});
const update = use.update(nativeDelta, {
 playerPosition, heading, confirm: confirmEdge, allowed, busy,
 activationReady, contextToken: vm.contextDepth
});
```

- confirm은 native 입력 edge를 전달한다. 접근/방향 판정에 통과하면 player action 요청을 한 번 보내고 `freezePlayer=true`로 대기한다. 소유자가 실제 준비/turn을 마쳐 `activationReady=true`를 주기 전에는 script를 시작하지 않는다.
- native actor+1384의 활성화에 해당하는 시점에 callback의 case0→case2 전환과 count15를 설치한다. 이때 `045A64`의 `BD640` 효과는 required adapter로 외부에 남긴다. 그 의미를 확인하지 않고 임의의 BGM 정지로 이름 붙이지 않았다.
- native `045BCC/045BDE`는 **감소 전 signed byte**를 비교한다. 따라서 초기값15 뒤 16번째 actor callback에서 source entry를 정확히 한 번 호출한다. 이 지연은 nativeDelta 비례 타이머가 아니라 callback sample 수다. 렌더 프레임 수가 아닌 시뮬레이션 actor 갱신에서 호출한다.
- borrowed context token은 `A42F0`의 현 문맥 인덱스에 대응한다. token이 달라지면 cleanup adapter를 한 번 호출하고 cooldown3840(native units)를 설치한다. cooldown은 delta32에서120번 감소한 그 sample에도 재활성화하지 않고, 다음 callback부터 eligibility를 다시 검사한다.
- 카메라/turn 속도는 아직 복원하지 않은 값이므로 이 class가 추측하지 않는다. UI가 즉시 방향 변경을 채택하면 port presentation 정책으로 기록해야 한다. 원작 phase1/6 turn 상태 및 special useType1/2의 phase4/5 이벤트 전환은 이번 class의 지원 범위 밖이다.
- player-action/delay/script 중 confirm을 반복해도 source block을 다시 호출하지 않는다. 게임이 일시정지돼 원작 actor callback 자체가 멈췄을 때에는 `update`를 호출하지 않는다.

## 원본 증거와 재현

`node tools/research/probe-world-interactions.ts`는 실제 설치본을 읽어 `cache/verification/world-interactions-native.json`을 쓴다. 이름에서 script나 위치를 추측하지 않는다.

| 원본 LIN | 맵과 실제 사용 callback |
| --- | --- |
| e41_000_000 | MAP99 식당. 702D 없음. corpse/fan/wall POST_OBJ16개를 무조건 click-to-talk 대상으로 만들 근거가 없다. 영역 스토리 callback만 확인했다. |
| e52_004_001 | MAP21 mp01_st00_04. EV729/group25/id1 CHARACTER96 rescue남자(ev10.bnc) [131.3716,46.59775,.07] → entry1684. EV729/group19/id1 CHARACTER104 rescue여자(ev11.bnc) [165.62334,65.07181,.07] → entry1796. callback은 실제 rescue flag와 player 제어 잠금 selector13을 변경하며 직접7001은 없다. |
| e99_000_001 | 원본 debug MAP25 mp01_cl00_01. EVENT4/group24/id1 CHARACTER84 모노쿠마키즈(mks00_body.bnc) [31.41467,38.59568,11.7] → entry1074. 원래 block의7015/7019/7001(text12)/700C/close/7011을 그대로 사용할 수 있다. debug 리소스는 일본어다. 원작 일반 한국어 story 완료와 구분한다. |

맵·캐릭터 생성은 원래 LIN 명령과 테이블로 처리해야 한다. 마지막 debug callback이 단순하다는 이유로 그 앞의703D/7041/7045–49 등 미지원 등록 명령을 noop으로 통과시키지 않는다. 이 문서는 해당 맵의 전체 진입이 완료됐다는 주장이 아니다.

검증: `node --test tests/runtime/world-interaction.test.ts tests/runtime/actor-use.test.ts` 8검사 통과, `npm run typecheck` 통과. 실제 식당/한국어 rescue/debug use source 모두 parser와 binding probe를 통과했다. 범위 경계, Z strict 비교, tall flag, group99, event registration 조건, 실패 원자성, callback body skip, front/back와 원작 거리제곱 비교를 검사한다. 상태 검사에서는 준비 미완료 대기·entry 단발 호출·15 old-counter·3840 cooldown을 확인했다. debug 원본의702D block과 같은 명령/텍스트ID12를 가진 독립 fixture를 실제 DialogueHost에 연결해 reveal→700C confirm→close→7011 borrowed 복귀까지 검사하며, 미지원 효과를 noop으로 통과시키지 않는다. UI/브라우저 검증은 통합 담당자가 별도로 수행한다.
