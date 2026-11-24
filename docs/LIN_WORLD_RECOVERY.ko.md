# LIN → 장면 실행 복원

갱신: 2026-11-14. **전체 게임 플레이 또는 LIN 의미 전체 복원 완료가 아니다.** 이전 독립 모델/맵 표시와 달리, 원본 LIN의 명령이 공통 World3D에 맵·배우·객체를 만든다. 아직 키보드/터치 이동·충돌·전투와 원본 AI 행동 실행은 연결하지 않았다.

후속 복원: [EV8 MSCRIPT와 LIN 문맥](EV8_MSCRIPT_RECOVERY.ko.md), [메인 연결 누락 점검](ENGINE_MAIN_AUDIT.ko.md). 공통 MSCRIPT 타임라인·이벤트 소유 LIN 스택·7029 시간 제어를 구현했다. 실제 EVENT68은 [0,6,0]으로 e00_006_000.lin을 호출하고 PC37의 미지원 BGM에서 정지한다. 7028 mode1 owner 전환과 브라우저 게임 루프 설치는 남았다. 이를 이벤트 전체 플레이 완료라고 보고하지 않는다.

## 실제 검증 결과

- Steam LIN 831개, Vita LIN 1,666개를 명령 길이·조건식·종단 정렬까지 전부 구조 해독했다. 실행 의미의 100% 복원과 구분한다. 보고서는 `cache/verification/lin-world-corpus*.json`; 재생성은 `node tools/research/probe-lin-world.ts [udg-vita-ko]`.
- Steam 디스패치 `1402FE4D0`의 80개 항목/69개 고유 비영 핸들러를 추출했다. `evidence/lin-world/dispatch.json`과 같은 폴더의 C 파일이 원문 근거다. 추출했다고 피호출 시스템까지 전부 분석했다고 말하지 않는다.
- 원본 `e41_000_000.lin` SHA256 `3c83bcbc5a4428b3d0526fc88613293a28a887ecf22f83c350a2f8c4e3de0440`: 명시적 진입 상태 `work4=102`에서 맵 99 → EV640/641 → 코마루 → 자식 문맥 복귀 → 부모 LIN의 객체 16개 → EV639 → 종단 PC1388까지 실행했다. 명령을 삭제하거나 미지원 효과를 건너뛰지 않았다.
- 다른 명시 상태 `work4=0, work7=1, work8=13`에서는 실제 `7027` 분기로 적 6개를 생성한다. CHARACTER64 ID23/60/61, PCHR body29/36/37, 공통 motion bank42로 해결되며 저장 clip/skeleton 연결을 검사했다. 모든 캐릭터 호환성을 뜻하지 않는다.
- 로컬 원본 파일 검증: `node tools/verify-lin-world.ts`. `lin-world-local.json`, `lin-world-active.json`에 입력 상태·실제 명령 PC·효과가 있다. 두 경로 모두 종단 대기가 기대 결과다. `7011` 하나를 만나서 임의로 완료 처리하지 않는다.
- 브라우저 `/game.html`: map99/player1/객체17개/PC1388/`boundary` 확인. `lin-world-browser.jpg`는 최신 화면이다. `/game.html?checkpoint=active`는 적 분기 진입 검증용이다. UI의 카메라는 임시 표시 정책이며 원작 카메라 컨트롤러 복원 증거가 아니다. Firefox·Safari 실기 검증은 이 변경에서 하지 않았다.

## 중요한 정정: 7036은 문맥 생성

Steam `1400A03A0` → `1400AFA80`, Vita `810741D4`를 대조했다. `7036`은 work값에 맞는 `7037` case를 **빌린 자식 문맥**으로 실행한다. 부모 PC는 end-label 뒤로 이동한다. 자식 `7011`은 부모로 돌아가며 부모의 후속 명령은 계속 실행된다. 처음에 PC94를 전체 장면 완료로 본 해석은 잘못이어서 수정했다. 현재 회귀 검사는 자식 work 변경 유지, 부모 후속 실행, 부모 EV 슬롯 복구까지 확인한다.

`LinMachine`은 최대 8문맥 범위의 같은 파일 borrowed return stack을 구현한다. 파일 call `7010`, 다른 context mode, 일반 이벤트 스케줄러 전체는 여전히 미복원이다. `ScriptSession`의 host는 700E 교체 뒤에도 유지하며, old context sidecar 슬롯은 정리한다. 기존 native projection의 live-resource 제한도 유지한다.

## 장면 리소스 연결의 근거

| 경로 | 근거와 구현 |
|---|---|
| 맵 | `A4300`이 7021에서 ID를 읽고, `085C70` → `BB080` → `B4CA0` → `B7010`. MAPS64 104바이트 row의 파일 포인터0, 그룹88, 이름96을 사용한다. |
| EV 로딩 | `7022/09E540` → `A8220` → `04EE90`. EVENT64 24바이트 row의 파일명0, flags8. 문맥당 슬롯4개. |
| EV8 구조 | `04B870`: 파일+264의 chunk 수, +268부터 40바이트 directory. 실제 chunk 이름과 파일 offset/size로 읽는다. |
| 바이너리 chunk | `06F0E0`: C0010000 header, +20 section 수, +24부터 offset/size 쌍. native field별 zero-fill 후 최소 크기만 복사한다. |
| 플레이어 | POST_PLY, runtime2604. `7026/09E6D0` → `A7AF0` → `06C980`. CHARACTER64 이름 → body/face/hair. |
| 적 | POST_ENM, runtime3152. `7027/09E790` → `06C5D0` → `06E350` → `06BCF0` → `075150/022920`. |
| 객체 | POST_OBJ, runtime2648. `701D/09E120` → `06C720` → `06EA50`. PCHR64 이름+152로 모델 선택. `06D7A0`의 field 배치는 단순 연속 복사가 아니므로 [0,80,2560,2632,2644,2592]로 복원한다. |
| 모션 | CHARACTER64 primary+26 → secondary24-byte row. body/face/hair bank는 +2/+4/+6. PCHR64 secondary48-byte row의 파일명0. 객체는 EV runtime+2600 이름 → secondary+16(`075070`), clip은 EV+2596. |

`scene-data.ts`, `lin-world-host.ts`를 공통 엔진에 추가했다. 비동기 맵/EV/배우 준비 중에는 같은 명령 PC에서 대기하고 한 번만 commit한다. 실패하면 원본 PC에서 정지한다. 맵·캐릭터·클립 파일명을 장면별 분기로 대체하지 않는다. `public/game.js`의 명시적 checkpoint 값은 새 게임 상태 복원이 아니며 현재 검증 진입 계약이다.

## AI의 현재 복원 범위

`140003C90`의 실제 결정 절차를 `ai-selection.ts`로 옮겼다. `077690`이 AIDataChoice/Char/Action을 로드한다. Choice는 characterId-5당 5열, Char는 여러 36바이트 row 테이블, Action은 132바이트 row이다. 조건을 통과한 뒤 거리 구간/상태 기준에 맞는 행동 그룹을 고른다. 그룹은 선행 확률3개 → 가중 선택5개 → 후행 확률3개로 실행 계획을 만든다. 난이도별 가중치는 12바이트 항목의 short+2/+4/+6, 행동ID는 short0, 인수는 u32+8이다.

실제 ID60/23/61의 Choice→Char table4 연결 및 원본 Action 그룹90/92 선택을 검사했다. 아직 perception/현재 행동/충돌/가시성 상태를 제공하는 actor 시스템과 virtual+512 행동 실행은 미연결이다. 외부 조건을 모르면 에러로 멈추며 임의의 chase AI로 대체하지 않는다. 로컬 검증에서 false를 넘긴 것은 명시적 시험 입력일 뿐 native 상태를 관찰한 값이 아니다.

## 남은 핵심 순서

1. 정상 새 게임/장면 진입의 초기 work/flag·캐시·모드/owner 상태와 전후 수명을 이어 복원한다. 현 checkpoint로 새 게임 완료를 주장하지 않는다.
2. 식당 진행 중 `7028`의 event ID68은 `e00_006_000.ev8`이다. MSCRIPT→LIN 소유 문맥과 타임라인은 공통 실행기로 복원했다. 다음은 `7028`의 fade/owner 모드 전환, BGM·영상·대화 host와 종료 뒤 원래 caller 재진입이다. 새 문서의 명시 상태 검증과 실제 게임 모드 진입을 구분한다.
3. EV639 `MP00_FR00_00_R0.ev8`의 RECT00 두 개와 이벤트 트리거, 원작 이동/카메라/충돌을 연결한다. 자유 카메라를 플레이어 이동으로 보고하지 않는다.
4. `03CF60/03D590/042B40`에서 AI 선택과 명령 큐로 이어지는 update, virtual+512의 실제 구현 및 motion ID 전환을 연결한다. 현재 애니메이션은 저장 key 재생이며 보간/이벤트/전투 판정은 미완료다.
5. 원작 material pass, 객체별 scale/rotation 전체, 가려짐/충돌용 모델, 화면 전환·음성·BGM·대화 reveal를 원작 의미로 연결한다. 현 브라우저 fade callback은 기록만 하므로 시각 fade 완료로 계산하지 않는다.

검증: 타입 검사·웹 빌드·전체116검사 통과. 렌더는 기존 uncapped rAF/적응 해상도와 공통 WebGL2 skinning을 사용한다. 비동기 준비를 마친 뒤 맵/객체를 일괄 등록하고 중간 등록 실패는 해제한다. 적 묶음 생성 실패도 앞서 만든 해당 묶음의 객체를 제거한다.

후속 MSCRIPT/자산 큐 수정 후 전체126검사와 빌드를 통과했고, 원본 식당 두 checkpoint의 PC1388 및 브라우저 기본 장면의 map99/player1/actors17을 재확인했다. 상세 범위·미연결 항목은 위 후속 문서에 있다.
