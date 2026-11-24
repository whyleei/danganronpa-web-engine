# Steam 원작 엔진의 상태 계약과 웹 엔진 설계

2026-11-23. [원작 상위 실행 구조](STEAM_NATIVE_ENGINE_ARCHITECTURE.ko.md)를 기준점으로 삼고, 시스템 간 상태 전달과 생성·해제 경계를 우선 재검증했다. Steam 주소는 RVA, Vita 주소는 ELF 가상 주소다. **기존**은 앞선 원작 분석 또는 실제 자원 기록, **신규**는 이번 IDA 확인, 웹 대체안은 **설계 제안**이다.

IDA Multi MCP의 Steam `bit8`과 Vita `rrnv`를 조사했다. IDA 입력과 디스크의 SHA-256이 각각 Steam `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`, Vita `cacabb7a5a8a83cc24d2425a73fc1536488ab7123fe28e1d7f9e4985a315a0cb`로 일치했다. 신규 근거는 정적 분석이다. 원작 실행, 웹 런타임 변경, 새 통합 테스트 실행은 이번 범위에 포함되지 않았다.

## 1. 장기 설계를 바꾸는 신규 근거

### 모드, 보조 화면, 복귀 데이터

- **별도의 mode 1/submode 2.** `08AD20`은 phase 0에서 0x2CC8바이트 객체를 `0874F0`으로 생성해 `3411B8`에 게시한다. `0874F0`에서 `CMAPPRG_TENTACLE::CIfCTentacle`와 `CFLASH_CLEAR/CFLASH_GAMEOVER`의 vtable을 확인했다. `08AD7E → BBB50(F6AE0, owner)`의 worker는 객체 가상 `+8`을 호출한다. `075390`이 phase별 슬롯을 호출하고, phase 6은 가상 `+56`과 삭제 슬롯을 호출한 뒤 `08AD20`이 `3411B8`을 비운다. 이 모드의 진입·복귀 요청 조건과 플레이 규칙은 미확인이다.
- **일반 모드 내 보조 화면.** `B1CA0@B25E8 → 08DA10 → 933A0`의 한 스크립트 분기가 보조 객체를 설치한다. `933A0`은 `3411C0`의 기존 객체를 가상 삭제·메모리 반환한 뒤 교체한다. `086230 → 092E20 → vtable+0x40`은 mode phase를 전달한다. 별도로 `08D560`은 phase 3/4/5에 `+0x20/+0x28/+0x30`을 호출하고 phase 6에서 포인터를 비운다. `086230`에 두 번 보이는 `08D560(6)` 중 두 번째 호출은 비워진 포인터를 다시 확인한다. 메뉴 유형과 입력·정지 조건은 미확인이다. 보조 화면을 공통 모드나 HUD 수명과 합치면 교체와 종료가 달라진다.
- **이벤트 복귀는 선택된 actor를 새로 생성할 수 있다.** `A2F80`은 현재 LIN의 세 좌표를 `76A19C/A1A0/A1A4`에 기록한다. 월드 목록에서 `actor+4 & 0x100`이 설정되고 `actor+8 & 0x1000`이 해제된 최대 16개를 `76A1A8`에 저장한다. 행마다 actor 첫 signed16 값, `actor+64` signed16 값, 모델 위치 세 성분을 5개 DWORD로 기록한다. `086970`의 복귀 좌표 `7ECAD2/4/6`과 `A3130`이 해제하는 LIN context는 별도다.

객체 기록의 실제 소비자는 **`7021 → 09E3D0@09E4AB → A5A40`**이다. `2FE4D0`의 원본 dispatcher 표에서 7021 슬롯을 대조했다. `09E3D0`의 동일 맵 그룹·ready 분기는 `AFA80/A5590/A5B30` 뒤에 `A5A40`을 호출한다. `A5A40`은 LIN 세 좌표가 일치할 때 `BA520 → BCB10`으로 actor를 새로 생성·배치하고 `+64`를 복원한다. `045690`은 새 update callback `044D40`과 타이머·모션을 설치하며 RNG를 소비한다. 수량은 좌표가 일치하지 않아도 이 함수에서 0으로 지워진다. 어떤 캐시·복귀 조건에서 원작 EVENT64가 이 7021 분기에 실제 도달하는지는 별도 검증이 필요하다.

### Actor, 컨트롤러, pose

```text
0247F0 actor 생성·등록
  022920 / 024120 / 022C80 등으로 초기화
  [한 생성 분기] 018490 → 01DBF0 → 03F350(manager, actor, 13)
    가상 +0x58(actor, actor.work) → 관리자 +0x28에 controller 등록
  7EBC20[7EBCA8++]에 actor 게시

086100 일반 모드 phase 4
  040F80 / 041A10 / 041C40 → 같은 controller 관리자 갱신
  [해제] 0400D0 → controller에서 actor 참조 확보 → controller 삭제
    slot clear·개수 감소 → 024910(actor) → actor 정리
    manager+536 선택 인덱스 정리

0028A0 공통 월드
  FB350 → F9AF0 → F96A0 → F8D00 / F74C0 [조건부 지형 질의]
  body 위치 및 support 높이 → model
  1014B0 채널 갱신 → model+2에서 0x1000 제거 → BC380
    본을 요구하면 1082E0 → 1073B0 → pose 유효 비트 설정
  모델 렌더 준비 119900도 pose 유효 비트 검사
```

상위 보고서에서는 `0247F0`을 컨트롤러 등록 경계로 요약했다. 이번에는 **`7EBC20`의 17개 actor 참조와 `off2E36B0`의 17개 controller 슬롯이 별도**임을 확인했다. `3F762`의 가상 초기화 뒤 `3F771/3F776`에서 controller 참조를 게시하고 개수를 증가시킨다. 위 클래스 13은 직접 확인한 한 분기다. `0400D0`은 controller를 먼저 삭제하고 자신이 잡아둔 actor를 `024910`에 넘긴다. 카메라의 `05A870`도 이 관리자의 `040190/040230`을 읽는다. 두 등록부와 카메라가 같은 actor identity를 참조하는 구조를 유지해야 한다.

`002A54/002A5D/002A85`의 ASM에서 채널 갱신 → pose 무효화 → 판정 순서를 확인했다. TypeScript 월드에도 이 무효화가 있다. 남은 기능은 같은 model 상태의 평가·게시·소비 연결이다. 판정용 본 위치, 부착, 렌더 skin 행렬은 동일한 시뮬레이션 상태를 읽어야 한다. 부모 확인의 `model+232`와 렌더 보정 `108360`이 영향을 주는 특수 attachment·혼합은 미확인이다.

### 오디오, 동영상, 저장

- **오디오 handle 반환.** `002B70@002F18 → BDBA0`은 32개 슬롯을 검사한다. `12C490`이 재생 유효성을 검사하고 끝난 슬롯을 -1로 비우며 공간 음향 상태를 정리한다. 재생 중인 공간 음향은 `BDDF0 → 12C920 → 12C590`으로 갱신된다. `BD290`의 cue 시작과 `BD5A0`의 명시 정지, 이후 slot 반환을 별개로 모델링할 근거다.
- **동영상 완료·스킵·출력.** `BDBA0 → 10DEB0`은 `806018`의 하위 바이트를 읽고, 활성일 때 `10E140`을 호출한다. `10E140`은 CRI 상태 0(정지), 6(재생 끝), 7(오류)을 구분하고 `10E2F0`으로 처리한다. `80352C`의 비트 0x02000000과 `806018` 상위 word 0x0100이 스킵 분기에 관여한다. 영화 표면은 `11FA90`으로 제출되며 비활성 전환 뒤에는 `BDBA0 → 10E3A0`의 후속 작업이 있다.
- **동영상 중 VM.** `7005 → 09C160`은 Steam의 .usm 파일을 확인하고 시작한다. 재생 중에는 `context+20`의 명령 시작 PC를 `+16`에 되돌린다. 완료를 감지한 호출은 컨트롤러 게이트를 열고 월드 bit 0x10을 내린 뒤 yield한다. 옵션 2는 미디어 시작 대신 `760754=5`와 별도 플래그를 기록한다. 옵션 10 경계, 10으로 나눈 나머지, 이벤트 모드에 따른 플래그 차이를 확인했다. 각 옵션의 사용자 표시 의미와 시작 실패 뒤 복구는 미확인이다.
- **Checkpoint와 슬롯 저장.** `09A3D0/09A1C0`의 RAM 복사와 별도로 `0986F0 → 09B5B0 → 097F30`은 0x32860바이트 포장, 시스템·게임 버전 및 체크섬을 검사한다. `097F30`은 계산 앞뒤로 `1043A0/1042F0`을 호출해 RNG 상태를 보존한다. `0986F0`은 검증 성공 후 현재 데이터에 복사한다. `09B810`은 두 슬롯 파일을 `112BB0 → CreateFileW(CREATE_ALWAYS)/WriteFile`로 기록한다. `112BB0`은 기록 바이트 수 또는 실패 -1을 반환한다. 파일 간 rollback과 Steam Cloud는 미확인이다. 저장 장치를 바꿔도 검증 실패가 플레이 상태를 부분 변경하거나 다음 난수 소비를 바꾸면 안 된다.

## 2. 전체 시스템의 상태와 수명

### 플랫폼·데이터·스크립트

| 시스템과 owner | 확인한 초기화 → 갱신 → 해제 | 원작에서 추가 확인할 경계 | 웹 대체 가능 범위 |
| --- | --- | --- | --- |
| 부팅·입력·clock. `114040/114B50`, 준비 바이트, root `1225F0` | 플랫폼·worker 구성 → `121B20`의 샘플과 입력 게시 → 모드·월드·렌더 호출 → 종료 시 작업·오디오·플랫폼 정리. | 타이틀 복귀, 포커스·장치 변경, Steam의 정지·가속 분기에서 tick과 입력 edge 정책. | 브라우저 시작, rAF, 장치 입력 어댑터. 프레임별 시뮬레이션 샘플과 edge 소비 계약을 유지한다. |
| CPK/I/O·캐시. mount/읽기 요청, map/character cache, 활성 맵 `804150` | `B6B40/10D930` → `10D7C0` → 캐시 준비·월드 게시 → `B5170` drain·`B64D0` 참조 해제. 이번에 `B5170`이 deferred를 지운 뒤 진행 슬롯을 재검사하는 것을 확인했다. | 동순위 CPK 충돌, 전환 플래그에 따른 캐시 보존, 실패·취소의 drain 순서. | 기존 사전 변환·저용량 provider. 비동기·세대 취소·참조 수명으로 I/O 구현을 대체하고 준비 완료와 활성 맵 게시를 구분한다. |
| Mode/task. `786270` 관리자, 활성 callback, 모드·보조 화면 각자의 객체 | `BBBF0` → 기존 phase 6·`A3130` → 새 phase 0/1/2 → phase 3–5. 신규 `3411B8` 모드와 `3411C0` 보조 객체 경계를 확인했다. | 세 번째 모드 진입·복귀, 보조 UI의 입력 잠금, 실패 및 캐시 보존 정책. | 기존 `NativeModeQueue`와 상태별 callback. worker와 vtable 대신 명시적 상태·완료를 사용한다. |
| LIN/EV. 소유/차용 slot, EV resource/runtime task, 복귀 기록 | `A5DC0/AFA80` 문맥 설치 → `A3DB0/A6EA0` dispatch·wait → `A5B30` pop. EV `04B870/04F010` → task/timeline → `04F9D0` 해제. `A2F80` 기록은 `A5A40`에서 소비한다. | 정상 이벤트 복귀의 `7021` 분기 선택, 차용 slot과 추가 EV factory, trigger 우선순위, opcode/`7030` 실행 효과. | 공통 VM의 PC와 context를 유지한다. 입력 대기, I/O, 부작용 후 yield, mode 전환을 구분하는 명령 결과를 사용한다. |

### 월드·조작·애니메이션

| 시스템과 owner | 확인한 초기화 → 갱신 → 해제 | 원작에서 추가 확인할 경계 | 웹 대체 가능 범위 |
| --- | --- | --- | --- |
| Actor/world. canonical actor, pool과 월드 순서, serial | `BA520/B9C20` 할당 → pool 순서 `BC2D0`와 월드 순서 `0028A0` → `BA850/B9D00` 무효화와 unlink. | 순회 중 생성·제거, attachment, 상호작용, slot 재사용 및 stale 참조. | 기존 pool·목록의 서로 다른 뷰와 ID/generation으로 표현한다. |
| Player. 게시 `7EBC08`, actor 상태/work, 무기·HUD·카메라 참조 | `7026 → 024A10/060180` → `0590C0 → 04FAA0 → 024DA0` 등 → `05DB70` 상태 종료 후 공통 파괴. 기존 CPK에서 후보 없음·입력 잠김의 반환을 확인했다. | 활성 입력, 무기·조준·피격·사망, 대상 우선순위, 전환 뒤 조작 재개. | 입력 드라이버를 기존 상태에 연결한다. player 이동·조준 상태와 표시용 avatar 상태를 따로 복제할 필요가 없다. |
| Enemy AI. controller manager와 actor 목록, class/work | `03F350`의 class 초기화와 등록 → `040F80/041A10/041C40` → `0400D0` controller 삭제·`024910` actor 해제. | 클래스별 탐지·공격·피격·nav, actor callback과 controller update의 연결, `02BFE0` 명령 전체. | 자료 기반 class 상태 머신을 사용할 수 있다. 시뮬레이션 단계, 난수 소비, 전투/모션 요청의 의미는 보존한다. |
| Physics/collision. body·support, 활성 지형 및 질의 자료 | body 선택 → `FB350/F9AF0` 및 `F96A0` 접촉·높이 → 위치·ground를 model에 전달 → actor 또는 맵의 수명 경계에서 해제. | 이동 지형, 투사체·공격 판정, 마스크 별 접촉, 지원체 참조 무효화. | broadphase·자료 배치·벡터화를 최적화한다. 접촉 결과·바닥 선택·대상 순서 동등성이 확인된 질의에 한해 다른 solver를 쓸 수 있다. |
| Animation/pose. 모델의 bank/channel, joint 결과, parent | bank 바인딩 → 채널 진행 → pose 유효성 제거 → 본을 요구하는 판정과 렌더에서 평가 → model 해제 시 참조 반환. | root motion의 body 전달, 2채널 혼합, EV bone callback, `108360` remap과 attachment 수명. | decode한 자료와 공통 pose 결과를 재사용한다. WebGL skinning과 게임 판정이 같은 joint 상태를 읽는다. |
| Camera. history, 추적 대상, 후보와 출력 행렬 | `060F80` 대상/heading/history → `086100 → 0583C0/05A870` mode와 충돌 → `124B80` 출력 행렬. | actor unlink·전환 시 대상 무효화, 별도 연출의 history/입력 권한, mode별 질의. | 공통 카메라 상태와 행렬 어댑터. controller·world 후보를 공유하고 대상의 유효 수명을 검증한다. |

### UI·출력·영구 상태

| 시스템과 owner | 확인한 초기화 → 갱신 → 해제 | 원작에서 추가 확인할 경계 | 웹 대체 가능 범위 |
| --- | --- | --- | --- |
| UI. 자원/texture work, 대화·HUD 상태, 보조 화면 | `079A90` boot → `A3A80`의 표시/대기 및 `07F2D0` pass 0/1 → `07F540` 렌더 동기화·자원 반환. 보조 객체는 별도 교체·삭제된다. | 모든 보호 슬롯, 메뉴 focus·입력 잠금, UI 복귀, LLFS 자식·라벨. | 기존 자원·대화·HUD 재사용. 시뮬레이션을 유지하고 도형·글리프의 준비 및 묶는 방법을 최적화한다. |
| Renderer. view, 작업 버킷, 모델·텍스처 ref, 표면 | `110D40` 장치/표면 → `119900` 및 UI `11F200/11FBC0` → `121D70/124B00` → Present. 신규 `11F030`은 type 12 작업을 시작하고 `11F1C0`은 배치 개수를 게시한다. | backend 타입별 depth/alpha/blend, 동률 정렬, 특수 view, 비동기 해제. | WebGL과 draw queue. 정렬·blend·pose·자원 수명을 보존하는 한 D3D slot·payload 크기·메모리 배치를 바꿀 수 있다. |
| Audio. cue/bank, handle, 공간 음향 | `BD820` 초기화 → `BD290` 재생 → `BDBA0` 검사·갱신·반환 → `BD5A0/BDB50` 중지·종료. | BGM/음성/효과 우선순위, 두 모드에 걸쳐 유지할 소리, cue 실패와 32 슬롯 경쟁. | Web Audio와 기존 스트림을 사용하되 재생·중지·반환 상태를 게임에 전달한다. |
| Movie. VM 대기와 world flag, 미디어 장치 상태, 제출 표면 | `09C160/10DF60` 시작 → `BDBA0/10E140` 업데이트·스킵 및 출력 → `10E2F0/10E3A0` 해제 → VM 재개. | 전체 옵션·실패·skip, 일반/이벤트 동작과 재진입 표시·사운드. | 브라우저 디코더·stream·표면. 완료 이유와 취소가 root에 도달하고 문맥이 재개되는 순서를 유지한다. |
| Save/checkpoint. 현재 상태, RAM 복사, 슬롯 작업, 파일 staging | `09A3D0/09A1C0` checkpoint → `098480` 작업 → `0986F0/097F30` 검증·게시, `09B810/112BB0` 슬롯 I/O. | 파일 필드·마이그레이션·실패·타이틀 복원, Steam 가져오기가 필요할 경우 포장 규약. | 웹 슬롯 저장은 IndexedDB transaction 후보로 두고 런타임 상태와 직렬화를 분리한다. |

## 3. Vita ELF 교차 분석

| 질문 | Steam 기준 | 이번 Vita 근거 | 계약 |
| --- | --- | --- | --- |
| tick 생산 | 관찰한 `121B20` 분기는 정수/float 32, 정규화 1을 게시한다. | `810CE656`이 `sceKernelGetProcessTimeWide`와 history로 샘플을 산출한다. `810CE8CC`가 정수 `813181E0`, `810CE8D4`가 float를 기록한다. `810BF900`은 초기화 store다. | 샘플을 소비하는 공통 인터페이스를 두고 Steam과 Vita의 생산 방식은 별도로 유지한다. |
| 대화 대기 | `09BE30`이 읽고 `A3A80`이 `767098`을 0으로 포화 차감한다. | `8106BC2E` 안의 `8106BC52` 부근에서 `811F0204`를 읽는다. `8106DAB2` 안의 `8106E1B0–8106E1E0`은 signed16 로드, `813181E0` 차감 및 0 포화다. | VM 읽기와 표시 단계 차감은 공통이다. 같은 frame sample을 전달하고 차감 중복을 막는다. |
| movie | `09C160`이 ID·mode, .usm과 옵션 2 및 10 이상 분기를 사용한다. | `81074CB6`에서 `movie_%03d.mp4` 및 옵션 2와 10 이상 분기를 확인했다. | VM 명령과 플랫폼 decode를 분리한다. 모든 옵션·스킵 분기가 동일한지는 미확인이다. |

## 4. TypeScript의 누락과 유지할 구조

| 검토 결과 | 현재 코드 근거 및 결정 |
| --- | --- |
| **실제 진입점 조립 누락** | `game.js`는 Run을 비활성화한다. `session-check.js`의 old mode callback은 phase 6만 처리하고 새 factory는 mode 1/submode 1만 받는다. 이 entry를 그대로 승격하면 일반 모드 phase 3/4/5와 보조 화면, 타이틀·이벤트 복귀가 누락된다. 실제 진입점에서 기존 owner를 조립한다. [game.js](../public/game.js) · [session-check.js](../public/session-check.js) |
| **준비 대기와 단계 진행의 충돌 가능성** | `NativeModeQueue`는 pump와 준비 task가 구별된다. `NativeWorldLoop.advance`는 `preparation.pending`에서 pump 전에 반환할 수 있다. 여기에 모드 준비 전체를 연결하면 전환의 진행을 막을 수 있다. 원작의 큐, 명령 재시도, UI 진행 대기 및 월드 수행 조건을 별도 계약으로 연결한다. [native-mode-queue.ts](../src/runtime/native-mode-queue.ts) · [native-world-loop.ts](../src/runtime/native-world-loop.ts) |
| **VM 중복 방지 장치는 이미 존재** | `NativeScriptContexts`는 globals당 단일 owner와 차용/소유 EV를 구분한다. `WorldScriptRunner`는 canonical globals와 함께 사용되면 거부한다. 일반 `ScriptSession` 교체에서 live slot 처리에 제약이 있고 이벤트 mode는 non-MSCRIPT를 중단한다. live context 교체·복귀와 추가 task factory를 채운다. [native-script-context.ts](../src/runtime/native-script-context.ts) · [script-host.ts](../src/runtime/script-host.ts) · [world-script-runner.ts](../src/runtime/world-script-runner.ts) · [native-event-runtime-mode.ts](../src/runtime/native-event-runtime-mode.ts) |
| **복귀 기록의 쓰기와 소비 사이 누락** | `NativeEventMode.snapshot`은 원작의 16행 선택과 좌표를 공통 script storage에 기록한다. 기존 map 전환·검사 경로에서 `A5A40`의 조건부 소비·actor 재생성을 확인하지 못했다. 기록 사본을 새로 만들기보다 canonical actor factory와 기존 맵 전환에서 같은 기록을 소비한다. [native-event-mode.ts](../src/runtime/native-event-mode.ts) · [native-map-transition.ts](../src/runtime/native-map-transition.ts) |
| **적 등록부는 같은 객체를 참조** | 기존 pool·player의 body/model은 공유된다. `NativePlayerUpdate`는 사용 중인 controller가 있는 조회 분기를 명시적으로 실패시키는 곳이 있다. 시퀀스/모션 변환 일부는 이미 존재한다. 원작 두 등록부를 같은 actor의 별도 인덱스로 연결하고 책임을 구분한다. [native-actor-pool.ts](../src/runtime/native-actor-pool.ts) · [native-player-update.ts](../src/runtime/native-player-update.ts) · [native-enemy-ai.ts](../src/runtime/native-enemy-ai.ts) · [native-ai-sequence.ts](../src/runtime/native-ai-sequence.ts) |
| **게임 pose와 미리보기 재생 상태의 중복 위험** | `NativeModelMotion`, world 무효화, `actorBounds`의 pose hook이 있다. `CharacterObject.play`는 자체 `MotionPlayer`와 pose buffer를 갖는다. 실제 같은 게임 actor에 두 owner가 연결된 버그는 확인하지 않았다. 미리보기 상태는 그 경계에 두고 공통 계산을 재사용한다. [native-model-motion.ts](../src/runtime/native-model-motion.ts) · [native-actor-bounds.ts](../src/runtime/native-actor-bounds.ts) · [character-object.ts](../src/runtime/character-object.ts) |
| **UI 준비와 최종 제출 사이 누락** | 실제 CPK 기록은 UI 준비 2, GPU draw 0, root 0이다. `World3D.render`는 `Renderer3D.begin`에서 clear한다. phase 5 즉시 draw와 직결하면 앞서 그린 UI를 지울 수 있다. 준비된 작업과 texture ref를 한 framebuffer 제출 경계까지 유지한다. [World3D](../src/runtime/world3d.ts) · [Renderer3D](../src/runtime/renderer3d.ts) · [Chromium 기록](../cache/verification/player-interaction-browser.json) |
| **오디오·영화·영구 저장의 root 계약 누락** | `game-sound.js`는 일부 재생·해제를 구현한다. `NativeGameState.snapshot/restore`는 메모리 계약이다. 실제 root의 cue handle·영화 대기·슬롯 저장 연결은 확인되지 않았다. 공통 root가 미디어 결과를 소비하고 별도 저장 계층이 검증된 스냅샷을 받게 한다. [game-sound.js](../public/game-sound.js) · [native-game-state.ts](../src/runtime/native-game-state.ts) |

**유지한다.** 공통 자료 공급, 단일 canonical context, 공유 actor/body/model, phase별 world 처리의 기존 구현, 맵·자원 cache와 UI 렌더 owner는 재사용한다. **수정한다.** root 조립, mode/VM의 완료·실패·취소, controller와 보조 화면의 수명, 단일 canvas 제출과 media/save 어댑터를 연결한다. 관찰 계약은 입력·게시 상태, 소비 순서, 실패·해제의 결과로 문서화한다. 주소마다 TypeScript 함수를 만드는 방식은 유지보수 기준으로 삼지 않는다.

## 5. 조사와 구현의 별도 우선순위

### 전체 엔진 호환성 조사

| 순서 | 조사 범위와 종료 기준 |
| --- | --- |
| **1. 모드 전환과 세션 재진입** | 확인한 `A2F80/A5A40`의 적용 범위를 실제 이벤트 종료·스킵·일반 복귀에서 검증한다. `08AD20` 요청자, 보조 화면 입력 잠금과 context 실패·취소를 연결한다. 어떤 owner의 상태를 보존·재생성·해제하는지 설명할 수 있어야 한다. |
| **2. 실제 플레이·전투** | controller 클래스와 actor 수명, player 무기·피격·사망, 상호작용, 이동 support, 투사체와 본 소비를 확인한다. 대표 전투·맵 교체에서 요청→body/pose→판정과 출력의 상태 trace를 확보한다. |
| **3. LIN/EV 실행 범위** | 형식 인식, 일부 실행, 원작 동작 일치, 전체 게임에서 도달을 개별 기록한다. `7030`과 EV factory를 공통 의존성·부작용·실패 단위로 조사한다. |
| **4. 화면·미디어·영구 지속성** | 오디오·movie 실패/스킵, UI 보호 슬롯과 정렬, 영구 저장·잘못된 데이터·타이틀 복원, 특수 모드를 완료한다. 첫 프레임에서 호출되지 않아도 전체 호환성의 완료 기준에 포함한다. |

### 첫 정상 브라우저 프레임

1. 실제 진입점에서 한 세션에 기존 공급·큐·LIN context·입력·월드를 구성한다. 관찰한 Steam 시간 계약을 사용하고 하나의 샘플을 각 phase에 공급한다.
2. 실제 도달한 일반 mode·actor·body·채널·판정 pose·카메라를 연결한다. 일반 mode와 EVENT64를 같은 root가 교체해 실행한다.
3. 실제 자료의 렌더 제출과 화면 출력을 검증한다. root 시뮬레이션 완료, GPU draw, 화면 결과, 활성 입력과 전환 후 해제를 별도로 기록한다. Run은 유효한 게임 경로가 준비된 뒤에만 활성화한다.

## 6. 확인 범위와 재현 주소

| 근거 | 범위 |
| --- | --- |
| **Steam 신규 디컴파일** | `08AD20/0874F0/F6AE0/075390, 092E20/08D560/08DA10/933A0, A2F80/09E3D0/A5A40/045690, 0247F0/018490/01DBF0/03F350/0400D0, 05A870, F96A0, 0028A0/108360, 11F030/11F1C0, BDBA0/10DEB0/10DF60/10E140/10E2F0/10E3A0/09C160, 097F30/0986F0/112BB0`의 본문 분기와 필드. |
| **Steam ASM·xref** | `08AD7E` worker 호출 및 `075409` 삭제 간접 호출, `2FE4D0`의 7021 테이블 항목과 `09E4AB/A5ACA/A5B15` 복귀 기록 소비, `03F762/03F771/03F776` 초기화·게시, `002A54–002A85` pose 무효화·판정, `002F18` media 갱신, `112BF1/112C37` 파일 I/O. |
| **Vita 직접 교차 확인** | `810CE656/810CE8CC/810BF900` 시간, `8106BC2E/8106DAB2/8106E1B0–8106E1E0` 대기 읽기·차감, `81074CB6` movie 이름·옵션. |
| **이전 근거 사용** | PE→WinMain→root의 상위 트리, Steam clock 생산, 모드 전환·canonical context 기본 흐름, EVENT64의 파일 매핑·PC53 및 두 모드 검증 결과. [원작 상위 보고서](STEAM_NATIVE_ENGINE_ARCHITECTURE.ko.md) · [Node 기록](../cache/verification/player-interaction-node.json) · [Chromium 기록](../cache/verification/player-interaction-browser.json) |

이번 조사로 전체 시스템의 접점과 계약을 정리했다. 모든 원작 분기나 브라우저의 정상 게임 프레임은 검증 범위에 포함되지 않았다.
