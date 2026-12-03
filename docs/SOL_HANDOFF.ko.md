# Sol 인수인계

## 2026-12-01 시스템 단위 포팅

Steam CPK 전수 조사에서 LIN 831개, 명령 153,051개, opcode 68종, selector 70종의 프레이밍을 확인했다. EV8 1,166개의 디렉터리에서 청크 17종을 식별했다. 디렉터리 식별 범위와 별도로 `e03_014_000.ev8`의 Shift-JIS 오류와 `e17_012_000.ev8`의 프레임 범위 오류를 기록했다. LIN의 프레이밍과 실행 분류는 `src/runtime/lin-opcodes.ts`와 [전수 집계](../cache/verification/steam-engine-system-corpus.json)를 함께 사용한다. selector의 실행 범위는 같은 파일의 `7030` 항목에서 추적한다.

- `7006 → 09C410 → A8D00/A86D0`의 일반 Flash 슬롯을 기존 UI bank에 연결했다. `PARAMS64+40`의 파일명과 라벨, 한국어 texture swap, 비동기 대기, 정지 및 5 tick 뒤 해제를 처리한다. `A86D0`은 두 버튼 워드의 `0x4040` 조합에서 일반 재생률을 8배로 올린다. `116460`과 기본 키 표에서 `Shift+End`를 확인했고, 공통 입력 표본으로 연결했다. 실제 한국어 `chpt_1_end.pak` 집중 검사에서 `fl_wait` 도달 시간이 479 tick에서 61 tick으로 줄었고, 두 경우 모두 텍스처 9개를 반환했다. 특수 컷인과 도움말의 공유 슬롯 전환은 남았다.
- `7012 → 09D150 → A73F0/A7880`을 일반 LIN과 EV의 공통 UI bank에 연결했다. 활성 3개·전환 3개 슬롯, `B40A0`의 tick 기반 이동·알파, phase 3의 비동기 게시 및 LIN 대기, phase 5의 도형 제출, `A3130` 모드 해제를 처리한다. `7030/44`가 BUSTUPANM64 애니메이션 검색을 제어한다. 실제 한국어 CPK의 `e00_005_000.lin`과 `e00_020_000.lin`에서 `bustup_00_42.btx`의 위치와 UV 및 `fla_ef_001.pak`의 이벤트 도형·해제를 Node로 확인했다. 회귀 검사에서 교차 페이드와 취소 후 반환을 확인했다. 준비본 경로 계획이 BTX·PAK·테이블을 수집한다. `7014`의 추가 초상화 효과와 실제 화면 비교는 남았다.

- `701C → 09DF10 → AD090/AC530/ACEC0/ACF20`을 공통 그림 UI에 연결했다. 그림 슬롯 2개가 기존 `NativeTaskStack`과 `NativeUiResources`를 사용한다. 실제 Steam LIN 집계의 모드 0/1/2/4/5는 각각 준비 대기·숨김 로드·즉시 표시·페이드 해제·즉시 숨김 해제다. 모드 3은 Steam ASM을 기준으로 집중 회귀 검사했다. `e01_021_000.lin` 원본·준비본 명령을 집중 실행해 `pic_021.btx`와 키보드 그림 `pic_022_ky.btx`를 로드했고, 렌더 준비에서 슬롯 1 위로 슬롯 0이 80% 알파로 합성된 순서와 해제를 확인했다. 경로 계획의 멤버 누락 0건. `700F`의 전체 LIN 종료 대기 및 브라우저 화면은 미검증이다.
- `7013 → 09D640 → AAED0 → A3C96/11FA90`의 화면 색상 플래시를 LIN과 공통 UI 렌더 큐에 연결했다. 중복 명령은 원래 PC에서 대기하고, 초상화 tween과 페이드 조건을 통과한 후 알파를 32 단위로 증가·유지·감소시킨다. 텍스처 없는 960×544 논리 좌표의 quad를 모드별 bucket 4102/4108에 게시하며 `A3130`에서 활성 상태를 해제한다. 기존 Steam 집계에서 찾은 한국어 LIN 3개에 들어 있는 명령 5건을 Node에서 모두 실행했다. 짧은 플래시 3건은 각각 3 tick, 긴 플래시 2건은 각각 35 tick에 종료했고, 연속 재시도와 렌더 작업 준비에 텍스처 lease가 필요 없음을 확인했다. GPU 출력은 미검증이다.

| EV 청크 | 현재 호환 범위 |
| --- | --- |
| EVCAMPOS, EVCAMTRG | 레코드 해석 및 공통 모드 실행. Steam `074980 → 06F830/06F9F0 → 086E70`의 시간과 전역 카메라 좌표 게시를 EVENT147의 원본·준비본으로 확인했다. |
| EVTMDL | 레코드 해석 및 부분 실행. `0736D0 → 070280 → 074800`이 공통 actor와 모션에 연결한다. EVENT16에서 동일 actor의 clip 2→3과 phase 6 해제를 확인했다. `06DFA0 → 073000/073120`은 같은 EV의 모델을 빌려 부호 있는 본 인덱스를 사용한다. `074800`의 마스크 `0x100`과 `002D77/002DCD`의 카메라 방향 정렬을 월드 렌더 준비에 연결했다. EVENT67의 실제 billboard 모델 325·326에서 부모 본 −8을 보존했고, 원본·EV8 v4 준비본의 GPU 제출용 본 행렬이 Node에서 일치했다. 모델 task에 직접 표본을 넘긴 검사이며 GPU 픽셀과 전체 이벤트 실행은 미검증이다. |
| DSOMAP | `073690 → 075240/B4CA0 → B4B90`이 MAPS64의 +96 이름으로 별도 BNM을 준비하고 기존 맵·충돌 게시자에 전달한다. 워커 일시정지 중 다른 버퍼를 준비하고 활성 맵은 완료까지 보존한다. 실제 EVENT66의 원본과 준비본에서 맵 101→102가 게시됐고 PSM9 패킷 21개·충돌면 15,257개·actor 5개를 확인했다. `11D140 → 117090`이 비어 있는 PSB7 descriptor를 건너뛰는 조건에 맞춰 BNB 없는 맵의 overlay 비트는 렌더를 막지 않는다. 정적 BNB의 준비·맵 게시·UI 전 월드 제출을 연결했다. 실제 GPU 픽셀은 미검증이다. |
| DSOCHR | 부분 실행. `0735D0 → 0701E0 → 022920`이 공유 CHARACTER64 자원과 풀을 사용한다. `0749D0 → 0744E0/070BE0`의 모션 변경과 시간 지정 본 회전을 공통 pose에 적용한다. 실제 EVENT137의 원본·v4 변환본에서 같은 캐릭터 두 명과 부착 모델을 검증했다. `06FB90 → 002080 → 001540`은 이전 모션 표본과 몸체·부속 0의 마커 우선순위, PSM9 바닥 재질, PCHR ID별 매핑과 PARAMS 볼륨으로 공통 음원을 요청한다. EVENT66의 원본·준비본이 180 tick에 각각 6건을 요청했고 cue 75·151의 실제 파형을 확인했다. 사전 준비 계획은 랜덤·동시 트랙의 가능한 파형을 모두 포함한다. Node 집중 검사에서는 MSCRIPT 입력·진행과 브라우저 오디오 재생을 분리했다. |
| MSCRIPT, RECT00, POST_PLY, POST_ENM, POST_OBJ | 기존 부분 실행. 대표 실데이터를 검증했고 전체 레코드와 분기 동등성은 미확인이다. |
| POST_PTC | 부분 실행. `703C → A0750 → 06C850/06BE90`가 공통 월드 이미터를 시작하고 레코드 ID로 중지한다. `086B50 → 073920`의 준비와 `086FA0 → 086670 → 0709B0`의 자동 시작도 같은 생성 경로를 쓴다. `MP00_PR00_01_P0.ev8`의 실제 효과 45가 원본과 준비본의 자동 배치 집중 검사에서 각각 이미터와 입자 1개를 생성했고 공통 정리에서 해제됐다. EVENT643의 선택 group은 기존 LIN 검사에서 이미터 2개와 입자 최대 36개를 생성했다. EVENT643의 자동 배치에서 효과 23의 바닥 평면을 포함해 원본·준비본 각각 이미터 22개, 최대 입자 603개를 확인했다. EV와 효과 소유자의 정리 후 두 풀이 비워졌다. |
| POST_WCM | 부분 실행. 기존 `702B → 09EF60 → 06CCA0 → 06F1B0`에 이어 `086B50 → 073B00` 준비와 `086FA0 → 086670 → 070AF0` 자동 배치를 연결했다. 실제 EVENT209의 원본과 준비본에서 phase 0은 모델 420·표지 259를 준비하고 phase 2는 같은 actor/body/model을 공통 상호작용 후보로 게시했다. phase 6은 EV task를 해제했고 actor는 기존 월드 해제에서 반환됐다. `047FA0`의 실제 사용 입력 및 감시 카메라 구동은 남았다. |
| EVTSE | `074CC0 → 06ED80 → BD290/BD420`의 초기화·시간 지정 재생과 `06F6D0`의 레코드별 중지를 공통 오디오 owner에 연결했다. 실제 EV 3개를 원본·변환본으로 실행해 SOUND64의 두 이름 열, 큐 순서, 중지 요청과 ACB 파형 참조를 확인했다. 위치 감쇠·팬은 Node 집중 회귀에서 확인했다. 브라우저 음향과 원작의 활성 사운드 시트 제한은 미검증이다. |
| EVTCOLOR | `074E70 → 070110 → 06EE30`이 원작의 RGB 6개를 공통 렌더 상태에 게시한다. 기존 렌더러는 배경색을 소비한다. 실제 EV 2개에서 원본·변환본의 배경 및 조명 색상 시퀀스가 일치했다. 나머지 조명·안개 셰이더 소비는 남았다. |
| EVTPTC | 부분 실행. `073710`이 PTCL64를 준비하고 `074C10 → 070300/06FEE0`이 기존 월드 풀에 시간 지정 이미터를 배치한다. `06E700`의 좌표·방향·크기와 바닥 투영 분기를 연결했고 `0716B0`에서 중지한다. 실제 EV 두 개에서 축 모드 6의 효과 62를 바로 시작하거나 지연 시작하고, 최대 입자 2개 뒤 해제된 것을 원본·변환본으로 확인했다. 비제로 궤도 속도는 집중 회귀로 확인했다. BPE의 투영 이동 방향 회전은 공통 입자 풀에서 지원한다. 기존 Steam 이벤트 인벤토리의 EVTPTC 8개 파일·26개 레코드에는 본 부착 플래그가 없다. 실데이터에서 사용되지 않은 본 부착 분기는 미지원이다. |
| POST_TBX | 부분 실행. `072F60 → 072A50`의 2,632바이트 레코드를 공통 type 35 task에 연결했다. `702C → 09F040 → 06CB50`과 이벤트 자동 배치는 `0752D0`의 ITEM64 +40 배열에서 원본 바이트 이름을 대조한다. 실제 EVENT674 group 4의 이름은 ITEM64에 없으며 원작처럼 actor를 생성하지 않는다. 같은 실제 `702C`를 원본·준비본에서 실행해 저장 플래그 311에 따른 필터, ITEM64 한 번 로드, task 해제를 확인했다. 기존 집계에서 `702C`가 참조한 EV 38개의 TBX 84개 레코드에는 빈 이름과 이 미일치 이름만 있었다. ITEM64에 일치하는 레코드의 `06EFF0 → 0482D0 → 045420` 배치와 수집 `044CF0 → 05CE90`은 남았다. |
| PLIST | 디렉터리에서 유형을 식별한다. type 30 배열은 `072EE0 → 072340 → 071040`이 만들고 `06C180`이 event·group·id로 조회한다. `93400/93CE0`의 모드 초기화와 `7030/0F → B02B0`의 객체 배치가 실제 호출자다. 해당 소비 경로는 미지원이다. |

`FF9B0`과 `FE6B0`의 ASM에서 생성 위치와 표시용 이동 변위를 각각 같은 방향으로 회전하는 것을 확인했다. 패킷 `0x800`은 초기 무작위 회전만 결정한다. `104440`은 역순으로 지정한 위치 범위도 보간한다. 실제 CPK PTCL64 효과 185·186을 공통 입자 풀에서 집중 실행했다. 각각 5개 트랙에서 최대 9개 입자와 SPA atlas·blend 조합 4개가 나왔고, 중지 뒤 두 풀이 비워졌다.

`e50_011_001.lin`의 사전 변환 계획에 WCM 모델·텍스처와 표지 모델을 포함했다. Steam CPK에서 BNB 배경은 `data/_bg`에 있다. 해당 경로를 수정해 이 계획의 원본 멤버 누락 0건을 확인했다. 당시 WCM 집중 검사는 원본 BNM 충돌을 직접 사용했다.

BPE 패킷 `0x400`은 `FE6B0`의 카메라 yaw 기준 XY 평면에 제출한다. `0x1000`은 `FD920`이 보존한 이전 위치와 현재 위치를 `10EAC0`으로 투영한다. 이동이 0.1 논리 픽셀을 넘을 때만 roll을 갱신하며, 남은 움직임에서는 이전 roll을 유지한다. 기존 카메라 표본과 입자 owner를 공유한다. 실제 PTCL64 효과 61에서 최대 입자 20개, 회전 변화 및 중지 후 해제를 확인했다.

`FD920`의 `0x20`은 현재 emitter 좌표에 저장된 생성 오프셋을 더하고, `0x40`은 emitter heading을 다시 읽는다. 두 동작을 기존 입자 풀에 연결했다. 실제 PTCL64 효과 10·11을 이동·정지시키고 `0x20` 입자만 같은 거리만큼 이동한 뒤 해제되는 것을 Node에서 확인했다. 두 플래그를 함께 적용한 회전은 회귀 fixture로 검사했다. 일부 축·표시 형식과 GPU 출력은 남았다.

Steam `B69A0 → 1063B0 → 1173C0/1178C0`의 PSB7 정적 배경을 기존 맵 캐시로 준비한다. `11D140 → 117090`은 카메라 중심의 구면을 원거리 클립 안쪽에 두고 BNM 앞에 제출한다. 실제 BNB 19개에서 패킷 20개와 삼각형 9,872개, BTX 참조를 확인했다. 실제 맵 1→2 집중 검사에서 BTX 공유, 배경→BNM 제출 순서, 전환 준비 취소 후 텍스처 반환을 확인했다. 준비 경로는 `bnb-map` 원본과 PNG 변환 텍스처를 함께 수집한다. 애니메이션 PSB7, 빈 맵 상속, WebGL 픽셀 및 전체 맵 호환성은 미검증이다.

EV8 변환기 v7은 기존 v6의 EVTSE·EVTCOLOR·EVTPTC 레코드에 POST_TBX를 추가한다. 준비 저장소에서 이전 버전을 감지하면 기존 import 절차로 해당 artifact를 재생성한다. 런타임은 새 청크가 없는 기존 레코드를 읽을 수 있으며 WAV나 원본 CPK 바이트를 artifact에 추가하지 않는다. `071680/071650`은 원래 할당 세대를 대조하여 actor와 부속 슬롯을 해제한다. `B67A0`는 actor 해제 뒤 임시 모델·motion·effect와 공유 텍스처 참조를 정리한다. 웹에서는 비동기 구간에 해제된 EFFECT를 그리지 않도록 `B67A0`에서 해당 입자를 먼저 제거하고 `06AF70`이 나머지 풀을 초기화한다. EVENT643의 원본 `e42_000_000.lin` 명령으로 group 24의 효과 46과 텍스처 2개를 두 형식에서 준비했고, 중복 호출 뒤에도 같은 자원 참조를 유지했다. Node 집중 검사는 일반 부팅과 브라우저 렌더를 포함하지 않는다.

- `09F570`의 selector `06/1F/20/45`를 실제 shared save·boot·work에서 실행한다. `1F`는 A5590의 사전 처리와 본 실행이 같은 모델 선택 함수를 쓴다. `7031/A0250`은 canonical POST_OBJ의 serial을 대조해 기존 actor pool에서 해제하고 yield한다. 원본 후반 LIN과 EV871의 raw·변환 레코드 모두에서 삭제 및 stale 참조 거부를 Node로 확인했다. 활성 emitter가 달린 객체에는 별도의 해제 계약이 필요하다.
- 모드 전환 시 `BBE10 → 12A1E0/12A200`이 보존하는 값은 오디오 활성 상태가 아니라 화면 효과의 현재 강도다. 종료 전 1 tick으로 효과를 끄고 `0x1000`이 없으면 phase 1과 2 사이에 복구한다. 실제 BPE로 group 해제와 재준비 후 동일 효과 owner가 emitter를 다시 할당하는 것을 확인했다.
- 플레이어 상태 11의 `053FC0 → 107BB0/024260`은 clip 24와 part 4 서브트리, part 3 pitch, 공유 body/model의 heading, 상태 12와 무기 참조를 갱신한다. `0583C0 → 05B0D0/05B290`의 모드 2/3은 기존 카메라 history와 PSM9 충돌을 사용한다. `05B1C0/05B1CF`는 `10CE80`의 두 시간 인자에 동일한 값을 주며 0에서 일반 거리·줌, 비제로에서 조준 값을 선택한다. 모드 3은 본체 heading과 pitch 제한으로 거리를 보정한다. 실제 Steam CPK의 플레이어와 맵 101로 모드 2 거리 1.8·줌 2.2, 모드 3 거리 약 1.993과 무기 참조 일치를 확인했다. 조준 시작값과 모드 3 진입값은 집중 검사에서 공급했다.
- `05B255 → 032B70(weapon,1,0,0,1) → 034240/033240`의 조준 준비 판정을 phase 4에 연결했다. 공통 pose에서 총구 본 2를 읽고, `033D40` probe와 `FB350` 충돌 solver를 사용해 맵과 actor capsule로 표적을 제한한다. 맵 101과 실제 Steam 무기 데이터를 사용한 Node 집중 검사에서 9 tick 모두 유효한 총구·표적이 게시됐고 월드 충돌 `0x8804`, 상태 12 진입, 공유 body·무기 참조 일치와 cue 109 요청을 확인했다. 회귀 검사에서 capsule 포함·제외와 무기 해제 후 무효화를 검증했다.
- 상태 12의 `054480 → 05E3D0`과 상태 13의 `054760`을 공통 입력, 모션·pose·body와 연결했다. `05E50D/05E5F5`의 pitch·heading, `05E672`의 홀드 타이머와 방향별 clip 20–23, `054901`의 clip 27 종료 및 채널 복귀를 Steam ASM으로 확인했다. 실제 Steam 자원과 주어진 잠금 해제·입력값을 사용한 Node 집중 검사에서 모드 3, pitch·heading 변화, clip 22 및 비제로 이동량, 12 tick 뒤 상태 0 복귀와 cue 110 요청을 확인했다. 단계별 콜백 검사이며 게임 진행이나 브라우저 출력은 검증하지 않았다. 장착 스킬 18–21의 수치와 재장전은 남았다.
- `0582D0 → 032B70`의 일반 무기 phase 5 표시를 공통 모델·UI 큐에 연결했다. `032F2B/1020D0 → 119900/117A40`에 따라 pooled model 273을 총구에서 표적까지 늘리고, 무기별 U 오프셋과 depth-tested 가산 합성을 적용한다. actor 충돌 시 `033089 → 11FA90/11E330`의 8×8 표적 마커를 보낸다. 무기 3은 `032D5F`에 따라 레이저 대신 KOTODAMA 좌표·뒤집힌 UV를 사용한 조준점 5개를 보낸다. 실제 Steam CPK 모델과 아틀라스의 Node 집중 검사에서 렌더용 본의 끝점과 충돌 표적이 `1e-6` 단위 안에서 일치했다. 충돌체를 공급한 경우 표적 마커 1개, 무기 3은 조준점 5개를 준비했으며 HUD 억제·stale serial을 확인했다. GPU 출력과 무기 7의 `035270`은 남았다.
- `054480 → BD630`의 빈 탄창 분기와 `05F400@05FC7C/05FCF1`의 무기 선택 음원을 공통 오디오 owner에 연결했다. Steam CPK 플레이어에 단축키 2와 빈 무기 3을 공급한 Node 검사에서 동일 무기 actor의 슬롯 갱신, cue 61·0 요청, 탄약 0과 상태 12 유지를 확인했다. 실제 사운드 출력은 미검증이다.
- 무기 0의 `054480 → 0549A0/033510`을 상태 14, clip 28, 기존 탄약 저장소와 `C00B0` HUD에 연결했다. 모드의 `086100@086146 → 0323E0`에서 공통 actor 256·body·BPE 풀을 사용한다. `034690` 이동, 4/8회 substep, 벽에 닿은 body의 반환, 사거리 만료와 registry 해제를 처리한다. 실제 Steam 플레이어 및 맵 101을 사용한 Node 집중 검사에서 일반 탄약 3→2, 무한 플래그에서 탄약 유지, HUD `fl_shoot_0`, 벽 충돌 20 tick과 사거리 반환 41 tick, 최대 입자 30개, cue 84·85 요청을 확인했다. 조준 시작과 입력은 검사에서 공급했다. 새 준비본 계획에 PTCL64 10·11과 사격 음원이 포함된다. 나머지 무기, 특수 스크립트 콜백, GPU·오디오 출력은 남았다.
- `077690`의 KOTODAMA64 세 번째 테이블과 `0991A0/099280/099360` ASM을 대조해 장착 조합 보정을 복원했다. 기존 무기 테이블과 저장 상태에서 피해 보정, HUD 탄약 최대치, `054A94 → 022E20`의 사격 모션 속도를 계산한다. 실제 CPK에서 조합 2·3은 무기 0의 기본 피해 수치를 100→106, 최대치를 +4, 사격 채널 속도를 32→53으로 바꿨다. 실제 CPK Node 집중 검사에서 유한·무한 탄약과 상태 12 복귀도 확인했다.
- 일반 탄환의 class0 피격을 `0323E0 → 03FC20 → 0376A0`의 우선순위 큐, `03D880 → 0371A0/038870`의 모션·효과 요청, 다음 tick의 `02AA70` 체력 차감으로 연결했다. 실제 EVENT634의 POST_ENM actor, ENEMY64 피격 영역, 맵 101, 원본 모션을 사용한 Node 집중 검사에서 탄환은 접촉 후 반환됐고 HP는 다음 tick에 400→300이 됐다. 직접 넘긴 두 번째 접촉은 HP 300→200과 보조 clip 7을 재생했으며 타격 효과 쿨다운도 유지했다. 첫 반응은 clip 55, BPE 12, SE 94와 논리 큐 50024다. 준비 계획에 해당 자원과 class0의 기존 공격음을 포함했다. 약점·강화 반응, 치명타 후 사망, `017C10` 특수 표적, 오브젝트 분기와 03FC20 글로벌 명중 카운터는 남았다. `041C40`의 사망 해제에는 경험치, 유형별 보상, 저장 상태의 격파 목록 갱신이 필요하다.
- Steam `195262 → 195301`의 ACB 명령 2001은 big-endian 32비트 지연을 트랙 시간에서 차감한다. 각 트랙의 상대 지연을 하위 참조에 전달하고 기존 Web Audio 큐의 공통 시각에서 예약한다. 실제 강화 사격 SE 85는 정적 시트 큐 301이며, 파형 284를 0ms와 150ms에 두 번 참조한다. compact HTTP API의 M4A와 Range 응답 206 및 Node의 Web Audio 대역에서 한 번 디코딩, 두 시각 예약, 취소 후 두 소스 해제를 확인했다. BGM의 지연 시작, 후속 note 없는 트랙 대기, action/AISAC 및 파라미터 재생 효과는 미지원이다. 실제 브라우저 재생·청취는 미검증이다.

전략 변경 이후 Node 검사만 사용했다. 정적 HTTP 경로 누락으로 Steam 진입점에서 Flash·초상화·EV 모듈 6개가 404를 반환하던 문제를 수정했다. 빌드된 진입점에서 정적 import 그래프의 JS 응답을 따라가는 회귀 검사를 추가했다. 브라우저에서 확인할 항목은 그룹 전환 시 활성 화면 효과의 종료·재개, 두 도움말의 표시와 해제, DSOCHR 모션 효과음 재생이다. 조준 준비 변경은 모드 2 카메라와 조준점 판정 연결 후 화면과 입력을 확인한다.

## 복도 도움말과 비보존 맵 그룹 전환

Steam `09E3D0 → BBBF0(1,0,…)`의 다른 그룹 분기를 기존 mode queue에 연결했다. `BBE10 → B5170` 이후 이전 모드 phase 6, 두 맵 슬롯과 비영구 자원 정리, `A3130`의 LIN 해제 순서를 유지한다. 새 일반 모드의 phase 0에서 저장 좌표로 LIN을 열고 `A4300 → A5590 → BB080`을 실행한다. phase 2의 `0863E0 → BB310(-1)`에서 준비된 맵을 게시한다. `07EE80/07EFF0`의 기존 로딩 PAK와 텍스처를 공통 UI에 올린다. 로딩 화면의 원작 픽셀 비교는 하지 않았다.

실제 CPK 기반 Chromium 집중 검사에서는 복도 종료 시점의 맵 102와 스크립트 work를 설정하고 원본 `7021@25`를 실행했다. 동일 queue가 이전 mode와 LIN을 닫고 맵 99를 게시했다. 새 `e41_000_000.lin`의 PC387이 `work[22]`를 14→12로 바꿔 무기를 해제하고 무한 탄약 조건을 유지했다. 큐가 이어서 EVENT68을 설치했고 `e00_006_000.lin` PC42의 movie 4 요청까지 도달했다. 검사에서 이벤트 mode phase 3을 직접 갱신했으며 영화 종료와 복귀, 첫 사격은 이 검사에 포함하지 않았다. [집중 검사 기록](../cache/verification/chromium-chapter-group-focused.json)

정상 `game.html`에서는 카메라를 사용자 마우스 입력으로 문 방향에 맞춘 뒤 실제 이동 키로 복도에 진입했다. 처음 막힌 `e40_001_000.lin` PC1146은 `7030/0x42 → ADF80 → A9400`의 도움말 1이다. IDA의 텍스처·UV 행과 `A86D0`의 입력 장치별 atlas 선택을 기존 NativeGameUi에 연결했다. 이후 경로에서 사용하는 도움말 3도 같은 렌더·수명 경로에 연결했다. 실제 한국어 PAK 두 개의 집중 검사에서 프레임당 각각 10·17개 도형을 준비하고 창을 닫은 뒤 소유 텍스처 5개씩을 반환했다. 경로 계획에 로딩 PAK와 두 도움말 PAK를 포함했다. 현재 계획은 379개 요청, 원본 멤버 누락 0건이다. [도움말 집중 검사](../cache/verification/chromium-route-help-focused.json)

회귀 검사 493개, 타입 검사 및 웹 빌드가 통과했다.

## 2026-11-30 복도부터 첫 사격까지의 실행 경로

복도와 전투 진입 LIN을 실제 Steam CPK에서 읽고 EVENT64 테이블과 EV8의 MSCRIPT 참조를 따라갔다. 아래 위치는 분기 후보를 포함한 정적 조사 결과다.

| 구간 | 원작 의존성과 구현 범위 |
| --- | --- |
| `e40_001_000.lin` PC99·169 | `7030/0x28 → 09F570 → 12A200/12A660`의 tick 단위 색상과 스파크 발행을 복원했다. PTCL64 효과 120은 기존 자원 캐시를 사용하고, `FD470/FD920` 단계가 공통 입자 풀을 갱신한다. 기존 Renderer3D가 BPE의 키·SPA atlas 프레임과 색상 밴드를 제출한다. 확인한 world sprite 형식 외의 BPE 유형은 명시적으로 중단한다. |
| PC179·253 | `09C890 → 0580B0/BCFD0`의 일반 플레이어 즉시 BGM 변경과 `B37B0 → B3AD0`의 work24 타이머를 연결했다. phase 3의 자원 완료 확인이 같은 타이머를 다시 진행시키지 않는다. |
| PC585와 복도 출구 | `7009 → 09CA90`이 16비트 SOUND ID 635를 시작하고, ID 255는 `BD070`의 공통 효과 취소에 해당한다. 실제 ACB 반복 구간을 기존 Web Audio 버퍼 소스에 연결했다. |
| PC624·654·717·747·823·853 | `7030/0x2c → B2A80 → 06C330`이 기존 EV POST_OBJ 참조와 serial을 조회한다. 후속 LIN 인자 블록을 읽고 `A6C90`이 기존 actor callback과 motion channel 완료 비트로 다음 clip을 선택한다. |
| PC567·1282·1309 | `700E`가 `e41_000_000.lin`으로 들어가는 후보 지점이다. EVENT66·67과 RECT 진입 조건을 통과하는 실제 분기 순서는 별도 검증이 필요하다. |
| `e41_000_000.lin` PC25·387·405 | 맵102→99는 MAPS64 그룹 42→40이다. `09E3D0`은 좌표를 저장하고 동일 mode를 다시 queue 한다. `BBE10`의 비보존 정리, `085C70 → BB080`의 bootstrap, `0863E0 → BB310(-1)`의 게시가 필요하다. 맵99의 `0xA000` 1,151면은 `11D4E0 → 11BE90`에서 shader 25 및 fog_rate=0이 된다. 원본 DXBC에서 해당 색상 출력이 텍스처×정점색으로 정리됨을 확인해 기존 기본 셰이더로 연결했다. PC387이 `work[22]=12`를 써서 잠금 비트 2를 내리고 무한 탄약 비트 4를 유지한다. 이어 PC405에서 EVENT68을 요청할 수 있다. |
| 조준·첫 사격 | clip 24 준비, 모드 2/3 카메라, 일반 무기의 조준 표시와 상태 12/13을 연결했다. 무기 0의 상태 14, 탄약·HUD, 총구·비행 효과, 월드 충돌·해제와 class0의 일반 피격을 Node에서 확인했다. 약점·강화·사망과 오브젝트 피격, 나머지 무기와 정상 플레이 검증은 남았다. |

**집중 검증.** 실제 복도 PC99와 맵102의 배치 위치를 사용한 Chromium 검사에서 실제 BPE/BTX로 입자 draw 40회, 색상 밴드 draw 3회, 입자가 변경한 픽셀 4,775개를 확인했다. 종료 후 입자·emitter·GPU 텍스처는 0이다. 실제 PC179의 cue 41은 HTTP 206으로 받아 재생 상태를 확인했고, PC253 타이머는 9600→9568 후 정지 플래그에서 유지됐다. PC585의 효과 635는 반복 종료점 10초가 적용됐고 실제 7009의 ID 255가 소스를 정지시켰다. 맵99는 실제 자원으로 draw 22회와 비검정 픽셀 13,868개를 출력했다. 원작 화면과 직접 비교하지 않았다. Node에서 EV637 group4/id1의 실제 모델 512가 PC624 인자에 따라 clip 0→1을 실행하고 callback을 해제했다. 같은 태그의 stale serial은 거부됐다. [효과 검사](../cache/verification/chromium-bpe-focused.json) · [BGM·타이머 검사](../cache/verification/chromium-corridor-audio-timer-focused.json) · [효과음·맵99 검사](../cache/verification/chromium-corridor-sound-map99-focused.json)

**사전 변환 준비.** `tools/plan-steam-route.ts`가 LIN 8개, EV 12개, 맵 102·99, 배치 모델·모션·텍스처와 해석 가능한 음원을 CPK에서 추적했다. 기존 244개에 132개를 추가했고, `verify-prepared --prepared-cache ./cache`가 원본 CPK 없이 376개 artifact의 무결성과 누락 0건을 확인했다. 동영상 변형, EV 전용 UI, 실행 상태에서만 파생되는 자원과 EVENT68의 미해석 ACB action/AISAC 음원 두 지점은 audit에 기록했다. 실제 `game.html`의 compact 요청 목록이 추가로 확보되면 base plan과 병합한다. [분기·자원 조사](../cache/verification/steam-first-combat-route-audit.json) · [저장소 검증](../cache/verification/steam-first-combat-preflight.log)

**정상 실행.** Chromium 저용량 `game.html`에서 실제 키 입력으로 EV633 group1/id2 출구를 지나 `e40_001_000.lin` PC99의 효과 명령을 처리했다. 완료 root 9,836개 중 플레이 378개, 색상 밴드 draw 6회였다. PC585에서 중단된 이 실행의 월드 스파크 draw는 0회였다. 이후 효과음 경로를 추가하고 위 집중 검사에서 재생·정지를 검증했다. 후속 입력 재검사는 맵101 식당 출구 접근 중 PC653, `[-0.367,4.255,0.200]`에서 끝났다. PC585 이후 정상 진행은 다시 검증해야 한다. [복도 도달 기록](../cache/verification/chromium-corridor-committed-compact.json) · [효과음 연결 이후 입력 재검사](../cache/verification/chromium-corridor-audio-root-compact.json)

회귀 492개 및 타입 검사·웹 빌드가 통과했다. 정상 첫 사격 검증의 우선순위는 복도 RECT 분기와 EVENT 진입, 이어 원작 비보존 모드 전환과 맵99 게시다.

## 2026-11-30 class0 타격과 정상 출구 진입

Steam `039AC0:12 → 02A300(40) → 02BFE0`을 기존 class0와 모션 채널에 연결했다. `02BEC0`이 예약한 효과음은 `02AA70` 모션 마커에서 요청된다. `03D810 → 035A00 → 022E70 → 003250/0035C0`은 실제 CHARACTER의 두 본과 마커별 반경을 사용해 canonical BC380 피격 범위와 대조한다. `035A00`은 일반 플레이어에게 공격자와 피해 유형 7을 등록하고 state 1을 게시한다. 다음 플레이어 콜백의 `050220`이 비치명 피해를 저장 HP에 적용한다. 기존 `BED00/D0490`의 HUD가 동일 HP를 읽는다. 실제 CPK 집중 검사에서 적 clip 21의 `0x400000/0x401000` 마커, 플레이어 clip 65, HP·HUD 3→2, 반응 후 state 0 복귀를 확인했다. 테스트는 시작 위치를 배치하고 공통 서브시스템을 직접 틱했다. 렌더 프레임으로 집계하지 않았다.

효과음 ID 895, 158, 81과 플레이어 피격 음성 785의 실제 CPK 음원 조회가 HTTP 200을 반환했다. 실제 브라우저에서 들리는지는 별도 검증이 필요하다. 치명 피해·낙하 및 별도 피격 시각 효과는 남아 있다.

이전 문 앞 입력에서 자동 카메라가 측면 이동 기준을 계속 돌렸다. `W`만 눌렀을 때의 X=-1.318은 실제 문 옆 충돌 지형이었다. 맵101의 실제 PSM9와 동일한 플레이어 크기의 집중 충돌 검사에서 해당 X에서는 Y≈4.208에 걸리고, X=0.18에서는 Y≈11.487, Z=0으로 EV633 group1/id2의 RECT 범위에 들어갔다. 이 검사에는 동적 actor와 LIN 실행이 없었다.

Chromium 저용량 정상 `game.html`에서 게임 내 선택으로 자동 카메라를 끈 뒤 실제 방향 키를 사용했다. 같은 RECT가 Y≈11.566에서 callback PC624와 `700E@634`를 실행했고, 플레이어는 `e40_001_000.lin` PC25까지 도달했다. 완료 root 2,418개 중 플레이 340개. 이 브라우저 실행에서는 적을 피해 지나가 HP와 HUD가 3이었다. [충돌 검사](../cache/verification/class0-door-solver.json) · [타격 검사](../cache/verification/class0-strike-focused.json) · [Chromium 실행 기록](../cache/verification/chromium-class0-strike-compact.json)

후속 사전 변환 실행은 실제 복도 모델/텍스처와 공격음 변형을 포함한 검증 저장소 244개를 사용했다. `--prepared-cache`로 시작해 원본 CPK를 마운트하지 않았다. 처음에는 `flame_small.bnc` 빠짐으로 준비가 404에서 멈췄고, 자원 추가 후에는 PC91의 `7026`에서 이전 카메라 본체가 남아 차단됐다. Steam `05DB70`과 `BB310 → 0227E0`은 독립 카메라 본체를 유지하고 `06072F`는 다음 플레이어 생성 시 새 포인터로 덮어쓴다. 웹에서는 같은 순서로 새 본체를 게시하고 이전 풀 슬롯을 반환한다. 정상 LIN 생성이 실패할 때는 미완료 상태, 배우 부착물 및 그림자도 롤백한다.

수정 후 Chromium 사전 변환 `game.html`에서 맵102의 정상 `7026@91`이 플레이어 `[0.139,15.261,0.093]`를 게시했다. canonical `e40_001_000.lin` PC99에서 `7030/0x28`로 중단했다. 완료 root 2,575개 중 플레이 430개. HTTP 오류 0건이며 중단 후 actor/body/model/channel/GPU 텍스처가 모두 0이었다. 다음 원작 경로는 `09F570 → 12A200(60,1) → 12A900/12A660`이다. `12A660`이 색상·오프셋을 갱신하고 임계값을 넘으면 효과 120 `etc00_sparks.bpe`를 공통 효과 풀에 생성한다. `e41_000_000.lin` PC387과 무기 해제는 남아 있다. [사전 변환 실행 기록](../cache/verification/chromium-class0-corridor-prepared.json)

사전 변환 서버에서 공격 시작·모션 마커·타격·피격 음성 네 종류의 실제 CPK 유래 M4A가 HTTP 206으로 전달됐다. 회귀 491개, 타입 검사 및 웹 빌드가 통과했다. [음원 Range 검사](../cache/verification/class0-attack-prepared-sound.json)

## 2026-11-30 첫 전투까지의 경로와 class0 근거리 접근

Steam IDA Multi MCP에서 `game.exe` SHA-256 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`를 확인했다. 실제 LIN과 EV에서 `e40_000_000.lin` PC653 이후는 EV633 group1/id2 출구의 `700E@634`로 복도 `e40_001_000.lin`에 들어가고, 복도 스크립트가 `e41_000_000.lin`으로 전환하는 흐름이다. `e41_000_000.lin`의 `701A@387`이 `work[22]`를 14에서 12로 바꿔 무기 잠금을 해제하며 초기 무한 탄약 비트는 유지한다. 공개 RDB와 Extractor는 맵 이름과 포맷 참조에 사용했고, 현재 빌드의 동작과 상태 변경은 Steam IDA와 설치 CPK에서 확인했다. 외부 코드는 가져오지 않았다.

`09E120 → 06C720 → 06EA50`의 `701D`가 canonical EV task와 기존 모델·모션 캐시, actor/model/body 풀을 사용한다. 사전 준비는 자원만 요청한다. 일반 실행은 위치·방향·교체 모션을 적용해 월드에 등록하고 EV는 참조만 유지한다. `701E → 09E1F0 → 06C330 → BC740`은 같은 task의 객체를 찾아 공통 모션 채널을 갱신한다. 실제 Steam CPK의 복도 EV637과 원본·준비 EV8을 사용한 집중 검사에서 각각 객체 30개 생성, 모델 4종, 텍스처 2개, group4 clip 1 적용을 확인했다. EV 해제 후에도 actor가 월드에 남고, 월드 해제 후 actor/model/body가 모두 0으로 돌아왔다.

`03CF60 → 003C90 → 0363A0 → 03CF00`으로 기존 class0 컨트롤러의 행동 선택을 실제 AI BND에 연결했다. `003E13` 점프 테이블의 조건 5는 조건을 만족한 것으로 처리하지 않고 다음 행으로 진행한다. 행동 8/9는 `02A1F0 → 0277E0 → 027D70`의 초기 목표 및 재계산 간격, 바닥·객체 검사를 기존 `NativeMapCollision` 및 canonical world actor 순서에 연결한다. 행동 18은 `039AC0:18 → 0290F0 → 025AC0`과 sequence 29를 토대로 가까운 목표를 향해 정지 회전한다. 특수한 class0 분기, 공격, 피해·사망은 남아 있다.

`04FE33`과 `0517EF`의 무기 준비 입력을 공통 player 상태 11로 연결했다. 무기 잠금 상태는 기존 `work[22]`를 사용하고, 정지/이동 진입의 work bit를 구분한다. `107EF0`에 따라 같은 pose의 파트 4와 하위 관절이 보조 채널을 사용한다. `053FC0`의 clip 24 요청까지 코드에 연결했다. 조준 pitch, 모드 2 카메라, 발사, 탄약 처리와 피격 연동은 진행 중이다. 회귀 검사는 입력 상태 전이와 같은 pose의 채널 변경을 다루며 실제 무기 해제를 대신하지 않는다.

Chromium 158 저용량 `game.html`에서 정상 새 게임, 두 영상의 정상 종료, 실제 W 입력을 거쳐 맵101 `e40_000_000.lin` PC653까지 검증했다. root 2,644개 중 플레이 542프레임을 완료했다. class0 컨트롤러는 573번 갱신됐고, 같은 actor가 `[0.244,4.265,0.2]`에서 `[0.068,3.566,0.2]`로 움직였다. 무기는 잠금 상태였고 HP와 HUD는 모두 3이었다. 출입문 옆 벽에 닿은 마지막 위치는 `[-1.318,4.223,0.2]`였다. 이 경로에서 런타임·HTTP 오류는 없었다. 화면에서 플레이어·적·HUD가 표시됐다. 바닥과 천장의 검은 영역은 여전히 원작 대조가 필요하다. 영상은 검증에서 16배속으로 실제 `ended` 이벤트를 받았으며 LIN의 실행 위치나 무기 상태를 주입하지 않았다.

후속 방향 입력 검사에서는 플레이 1,401프레임, root 7,210개, class0 갱신 1,432회 뒤 `039AC0` 행동 12에 도달했다. 맵101, `e40_000_000.lin` PC653이며 출구 RECT는 아직 실행되지 않았다. 맵·캐릭터·UI draw는 각각 46,125 / 40,093 / 17,054다. 중단 이후 context depth 8, actor/body/model/channel 및 GPU 텍스처 수는 모두 0이다. `039AC0:12 → 02A300(40)`이 class0 sequence 40을 시작한다. `02BFE0`의 opcode 25가 `02BEC0`으로 cue 슬롯 4를 채우고, `02AA70`은 모션의 `0x1000` 마커를 받아 그 슬롯을 소비한다. 설치 CPK의 PARAMS64에서 `041380` 요청 50027과 50003의 class0 사운드 ID가 각각 895와 158이고, sequence의 semantic 23은 clip 21이다. 다음 작업은 이 시퀀스와 본 기반 공격 판정, 피해 전달을 기존 채널에 연결하는 것이다. 전투 효과음, 사격, 피해 또는 사망은 이 실행에서 발생하지 않았다.

사전 변환 검증 범위에서 206개를 재사용하고 AI BND 3개를 추가했다. 준비 저장소만으로 수행한 무결성 검사에서 209개 작업과 누락 0개를 확인했다. 이 버전의 통합 브라우저 검사는 Chromium 저용량에서 수행했다.

`npm test` 488개 통과, 실패 0개. 타입 검사와 웹 빌드 통과. [행동 18 Chromium 추적](../cache/verification/chromium-class0-native-facing.json) · [출입문 접근 화면](../cache/verification/chromium-class0-native-facing.png) · [행동 12 Chromium 추적](../cache/verification/chromium-class0-native-compact.json)

## 2026-11-25 Steam IDA 재검증과 카메라 입력

연결된 Steam IDA의 SHA-256이 로컬 `game.exe` 및 설치본과 일치했다. `A7DD0`의 `A6EA0` 호출 직후 부모 depth 복귀 분기가 다음 RECT 행으로 진행하고, `09CD20`의 depth<8 루프가 `A5B30(0)`으로 모든 슬롯을 해제하는 것을 어셈블리에서 다시 확인했다. `9f0f3f7`의 겹친 트리거 처리와 차용 LIN 해제는 이 경로의 회귀 테스트로 검증했다. 웹의 새 LIN 바이트 요청은 기존대로 슬롯을 해제하기 전에 시작한다. 실제 게임에서 출구 콜백으로 `700E`가 실행되는 검증은 남아 있다.

`05BF00 → 115C20`은 게임 입력 허용 상태에서 마우스 버튼 조건 없이 프레임 표본을 읽고, `116FF0`으로 커서를 중앙에 되돌린다. `113990`의 `CAMERA_SPEED` 기본값은 5, `09AE50`의 축 배율은 둘 다 1이다. 브라우저는 캔버스 안의 마우스 좌표 차이를 누적하고 tick당 한 번 기존 카메라에 공급한다. 잠금 없는 브라우저 커서의 이동 범위는 캔버스 경계까지다. Chromium 저용량 `game.html`에서 버튼을 누르지 않고 오른쪽으로 35 CSS px 이동하자 yaw가 1.850049→1.740093 rad로 바뀌었다. 실제 CPK 실행은 맵 101, `e40_000_000.lin` PC653, 완료 root 4,127과 플레이 1,954프레임을 기록했다. 여러 X 좌표에서 플레이어가 Y≈4.300까지 이동했으며, 출구 RECT의 Y≈11.485에 도달하지 않았다. 무기 잠금 해제와 실제 사격·피격은 미검증이다. [Chromium 실행 기록](../cache/verification/live-combat-audit/chromium-battle-compact.json)

공개 RDB·Extractor 자료는 경로와 포맷을 대조하는 데 사용했다. 현재 게임 BNC 경로의 wrapper, PSCa, 1,672바이트 draw record는 `B7800 → 108910 → 1188D0 → 119540`과 `117A40`에서 확인했다. ACB는 `05EEB0 → BD290 → 12C610 → 12AC10`에서 효과음 ID를 sheet와 cue로 변환해 CRI에 넘기는 경로를 확인했다. 기존 Cue 406의 실제 CPK 내장 wave 검증은 회귀 근거로 유지한다. CRI 내부 가중치와 랜덤 중복 방지 상태의 동등성은 아직 확인하지 못했다. 회귀 검사 486개, 타입 검사와 웹 빌드가 통과했다.

## 2026-11-25 전투 진입 조건과 실제 영역 콜백

Steam `09AE50 → 09B2F0`의 마우스 기본 마스크(조준 1, 사격 2)를 기존 tick 입력에 공급했다. 두 버튼을 동시에 누르는 경우와 한 tick에 소비되는 사격 edge를 분리했다. `04FAA0/0516D0`의 무기 잠금 조건을 유지한다. 실제 `e40_000_000.lin` PC361이 `work[22]=14`를 기록한다. Chromium 저용량 `game.html`의 맵 101에서 조준 hold 표본 36개와 fire edge 1개를 받았다. 무기 잠금 중에는 사격 마스크를 게시하지 않았다. 무기 model은 기존 본 31을 참조하며 카메라는 일반 모드 1, 탄약은 35, 체력과 HUD는 모두 3이다. 이 구간에서 무기를 지급하거나 입력 잠금을 해제하지 않았다.

`0860B0 → A3DB0 → A7DD0 → AFA80`에 따라 기존 RECT00 레지스트리에서 model XY·body Z를 조회하고 canonical LIN/EV 문맥에 같은 VM을 빌려 실행한다. EV633 group1/id1은 정상 입력 경로에서 PC560으로 진입해 `7030/0x42@585`를 호출했다. `09F570 → ADF80 → A8D00/A86D0 → ADB60`의 첫 안내 리소스 `help_000.pak`를 기존 NativeGameUi 및 렌더 배치에 공급했다. 실제 화면에서 걷기 안내가 표시됐고 `7011`로 PC653에 돌아왔다. 최초 안내의 입력·자원 경로를 연결했고 다른 안내 ID나 A7DD0의 미확인 특수 분기는 남아 있다. 실제 PAK를 사용한 집중 검사에서 `fl_out` 뒤 UI와 텍스처 5개가 해제됐다. Chromium 실행은 root 2,742개, 자유 플레이 341개, class0 갱신 372회, 최종 런타임 중단과 HTTP 오류 0건이다. 적의 접근·공격과 플레이어 또는 적의 피해는 이 실행에서 관측되지 않았다.

`058DE0(1)`의 save HP 조정과 `BED00 → D0490` HUD 변화를 같은 게임 상태에 연결했다. 실제 `act_hp.pak`를 사용한 별도 Node 검사에서 HP/HUD가 3→2→3→0으로 일치했고 `fl_komaru_hp_dmg`와 `fl_komaru_hp_heal`을 확인했다. 실제 적 공격을 발생시킨 검사는 아니다. 정상 진행에서 무기가 풀린 뒤 `053FC0 → 05B0D0` 조준 모션·카메라·본 그룹, `054480/0549A0 → 032B70/033510` 발사·판정, `038F60` class0의 접근/공격 가상 함수와 `050220` 피해 상태 진입을 연결해야 한다. IDA의 class0 vtable `20D188`에서 감지 `039480`, 시퀀스 `035990/03CF60`, 사망 반응 `0369E0 → 037D40` 경계를 확인했다.

공통 ACB 해석기는 weighted random과 random-no-repeat, 즉시 시작하는 복수 트랙과 중첩 참조를 지원한다. 게임 오디오가 내장 AWB의 선택된 wave를 기존 변환 worker에 요청하고 여러 AudioBuffer를 같은 시각에 시작한다. 실제 Cue 406에서 두 번 요청해 각각 내장 wave 2개와 HTTP 206을 확인했다. 사전 변환 검증 목록 206개 중 187개를 재사용하고 19개를 추가했다. 사전 변환 서버에서도 준비 wave 2개를 즉시 반환했다. 타이밍이 있는 ACB 이벤트 및 action/AISAC은 남아 있다. [CRI ADX Cue 타입](https://game.criware.jp/manual/native/adx2_en/latest/group__ATOMEXLIB__ACB.html)

화면의 검은 바닥·천장은 원작의 맵 material과 렌더 pass 비교가 필요한 그래픽 의존성이다. 이번 캡처에서 계속 관측됐고 원작과의 시각 대조는 하지 않았다. Firefox와 iPhone은 이번 변경을 재실행하지 않았다. 회귀 테스트 485개, 타입 검사 및 웹 빌드를 통과했다.

[Chromium 실제 CPK 실행](../cache/verification/chromium-combat-gates-compact.json) · [게임 화면](../cache/verification/chromium-combat-gates-compact-pccombat.png) · [실제 HUD 데이터 검사](../cache/verification/combat-health-real-pak.json) · [내장 AWB 검사](../cache/verification/combat-audio-real-cpk.json)

## 2026-11-25 ONESHOT, class0 적 갱신과 자유 이동

정상 `game.html`의 일반 mode 1/0에서 `7030/0x0A@427 → B2C30`을 실행하고 `e40_000_000.lin` PC653에 도달했다. ONESHOT은 `DialogueHost`의 공통 큐를 사용하고 `A3530/B2C30/AF2A0/AF430`을 기준으로 로컬 `ONESHOT.bnl`, `cicon_uv.bnu`와 텍스처·폰트·음성을 연결했다. 지속·페이드·큐 교체는 phase 3에서 clock을 소비하며 phase 5는 공통 UI batch에 도형과 글리프를 준비한다. 브라우저에서 한국어 자막과 초상화를 확인했다. speaker 0/line 0의 Web Audio 상태가 `pending → playing → ended`를 거쳤고 큐도 비워졌다. 원작 화면과의 직접 비교 및 실제 스피커 출력 청취는 수행하지 않았다.

`06D5C0` 복사 위치를 기준으로 POST_ENM의 512바이트 AI 명령 영역을 레코드 `+2602`로 바로잡고 준비 EV 형식을 PEV2로 갱신했다. 현재 검증 목록 187개 중 178개를 재사용하고 9개를 가져왔다. `086100 → 040F80 → 038F60`에서 class0의 배치·접지·방향, 현재 레코드가 요구한 AI 명령과 공통 모션을 연결했다. `041C40`은 기존 `024DA0` 모션 경로를 사용하며 joint0 basis, 판정, 렌더는 같은 모델의 pose를 참조한다. 실제 EV634 레코드 `[634,2,1]`의 적이 같은 actor/model/body를 유지한 채 545회 갱신됐다. 공격·피격 경로와 다른 class는 미검증이다.

`0590C0 → 0516D0 → 05EA20`의 플레이어 상태 2를 기존 입력·locomotion·body와 `024DA0`에 연결했다. `116460 → 116DE0`의 스틱 각도와 `05BF00 → 057C00`의 자동 카메라 보정을 Steam ASM으로 대조했다. Chromium 사전 변환 실행에서 실제 W·D·S 입력으로 플레이어 위치 `[0.5454,-5.5114,0.2000] → [-1.9947,0.6771,0.2000]`, 방향 `1.4661 → -2.6713` rad, 카메라 목표점 `[0.9299,-5.4011,1.5500] → [-1.8180,0.3182,1.5500]`을 확인했다. 걷기 clip 7이 진행되고 입력 해제 후 clip 1로 복귀했다. 벽 접촉 플래그가 설정된 뒤 S를 누른 여러 표본에서 좌표가 유지됐다. floor polygon은 5863에서 5880으로 바뀌었다.

최종 Chromium 사전 변환 실행은 맵 101과 actor 10개, root 2,617개(초기화 2,103, 자유 플레이 514), 활성 이동 입력 표본 496개다. 실데이터 저용량 모드에서도 앞선 변경으로 ONESHOT과 자유 이동을 확인했다. 최종 입력 각도는 사전 변환 Chromium에서 확인했으며 Firefox는 이번 변경에서 재검사하지 않았다. 기존 CDP 검증은 영상만 16배속으로 재생해 실제 `ended`를 받았으며 LIN PC와 페이드는 정상 root가 진행했다. `NativeGameState.checkpoint`는 게임 상태 바이트를 저장한다. 실행 중인 LIN, mode, actor 및 GPU 상태를 되살리는 브라우저 재개 지점으로 사용하지 않았다.

**남은 의존성.** 이 자유 이동 경로에 런타임 중단은 없었다. 발소리 요청이 도달하는 ACB 랜덤·다중 트랙 그래프는 기존 디코더에서 HTTP 422로 실패했다. ONESHOT 음성은 이 실패에 해당하지 않는다. 다음 플레이 범위는 실제 class0 공격 전이와 플레이어 조준·피격 경로다.

`npm test` 482개 통과, 실패 0개. `npm run typecheck`와 `npm run build:web`도 통과했다.

[Chromium 사전 변환 실행](../cache/verification/chromium-oneshot-locomotion-prepared.json) · [ONESHOT 화면](../cache/verification/chromium-oneshot-locomotion-prepared-pconeshot.png) · [이동 화면](../cache/verification/chromium-oneshot-locomotion-prepared-pcmovement.png) · [Chromium 저용량 실행](../cache/verification/chromium-oneshot-locomotion-compact.json)

## 2026-11-24 일반 모드 복귀 후 POST_ENM 배치

실제 `e40_000_000.lin` PC235의 7027은 EV634의 그룹2 레코드 1을 사용한다. Steam IDA의 `06C5D0 → 06E350 → 06BCF0 → 0247F0 → 022920` 및 `024120` 함수 테이블을 대조했다. state3의 actor callback은 `09B7B0`, 초기화는 `03E160 → 03DEA0 → 03F350`의 class0 분기다. `077690`이 불러온 `ENEMY64.BND` 행과 CHARACTER 주·보조 행을 읽는다. `023480`의 body 플래그, `03C6D0`의 클래스 초기화, `039A90 → B9F00`의 보조 모션 채널, `FB610` 바닥 확인, `022C80` 뱅크 바인딩을 기존 풀과 충돌 구현에 연결했다. `BCAA0`은 ASM에서 heading 쓰기로 확인했다. 이 레코드의 `0482D0`는 `048461`에서 배치 work를 참조하는 분기다.

EV task, world list 및 컨트롤러 슬롯은 같은 actor/model/body를 참조한다. 원작의 17개 actor 인덱스와 별개인 17개 컨트롤러 슬롯은 공통 actor 수명 관리자에 속한다. `0400D0 → 024910` 순서로 컨트롤러, 부착·그림자, 모델의 보조 채널과 body를 해제한다. 뱅크 준비 실패와 폐기된 EV task의 늦은 반환에는 등록 롤백이 있다. 현재 일반 class0의 확인된 초기화 분기만 연결했다. 실제 컨트롤러의 phase 4 갱신과 다른 클래스는 미구현이다.

Chromium 158과 Firefox 160의 사전 변환·저용량 모드에서 실제 `game.html`로 두 동영상 종료 후 PC427까지 도달했다. 네 실행 모두 맵101, actor 10개, state3 적 1개, EV 태그 `[634,2,1]`, 위치 `[0.2441,4.2647,0.2000]`이다. 사전 변환은 원본 없이 준비 저장소로 기동했다. 기존 변환 182개를 재사용하고 ENEMY64 멤버 한 개를 추가해 이 검증 범위에서 183개가 준비됐다. Firefox에서 W의 trusted keydown을 확인했다. 활성 이동 표본과 자유 플레이 프레임은 0이다. 새 적이 생성된 tick은 phase 3에서 중단됐다. 아래 캐릭터 draw는 앞선 프레임의 누적 제출이다. Firefox 종료 결과는 context depth 8, actor, 배치·컨트롤러 슬롯, body/model/channel, GPU 텍스처 0이다.

| 검증 | 완료 root | player 포함 | 자유 플레이 | 맵·캐릭터·UI draw |
| --- | ---: | ---: | ---: | --- |
| Chromium 사전 변환 | 2,049 | 5 | 0 | 13,950 / 689 / 8,163 |
| Chromium 저용량 | 2,178 | 5 | 0 | 21,825 / 2,224 / 10,350 |
| Firefox 사전 변환 | 1,927 | 5 | 0 | 7,695 / 530 / 11,040 |
| Firefox 저용량 | 2,111 | 5 | 0 | 17,505 / 1,272 / 9,504 |

**다음 차단점.** `7030/0x0A@427 → 09F570 → B2C30`의 ONESHOT이다. 기존 `DialogueHost`에 블록 해석과 큐가 있으며 현재 정상 mode root에 연결되지 않았다. PC437의 701B와 뒤따르는 음성·텍스트 메타데이터를 공통 해석기로 처리한다. Steam `A3530`에서 `data/_scr/ONESHOT.bnl`과 `cicon_uv.bnu`를 로드하고, `A3DB0 → AF2A0`에서 타이머·음성, `A3A80 → AF430`에서 글리프 및 초상 텍스처를 제출하는 경로를 확인했다. 이 표시·음성 수명까지 기존 UI·오디오 owner에 연결하는 것이 우선이다. 다음 phase 4에서 `086100 → 040F80 → 038F60`가 활성 컨트롤러를 처음 갱신한다.

회귀 480개, 타입 검사·웹 빌드 통과. Steam IDA Multi MCP `ij41`의 디컴파일·ASM과 원본 SHA256 `e06bf375…f009`을 확인했다.

[Chromium 사전 변환](../cache/verification/chromium-event65-freeplay-prepared.json) · [Chromium 저용량](../cache/verification/chromium-event65-freeplay-compact.json) · [Firefox 사전 변환](../cache/verification/firefox-event65-freeplay-4173.json) · [Firefox 저용량](../cache/verification/firefox-event65-freeplay-4185.json)

## 2026-11-24 독립 화면 제출과 EVENT65 동영상

`createRenderScheduler`의 rAF에서 기존 `RenderIndependentClock`으로 경과 시간을 누적한다. `SteamGameRoot.tick`은 Steam 32단위로 입력·mode/actor/LIN·물리·모션·UI 및 제출 준비만 수행한다. `render(alpha)`는 마지막으로 준비한 프레임을 rAF마다 제출한다. phase 3이 자료를 기다리면 기존 프레임을 다시 그리며 입력과 단계 갱신을 반복하지 않는다. 밀린 시간은 rAF당 최대 8스텝까지 처리하고 나머지 정수 스텝은 버린다. 백그라운드 복귀에서는 누산기를 초기화한다. 카메라와 world-space skin 결과의 강체 보정은 표시 전용이다. 맵·모드·객체 세대·배치가 달라지면 이전 위치와 섞지 않는다. joint/collision pose와 DPR 기반 WebGL 버퍼는 공통 구현을 유지한다. UI 작업의 GPU 텍스처는 마지막 제출 계획이 교체되거나 종료될 때까지 유지한다.

`SteamGameRoot/NativeWorldLoop` 결정론 검사에서 합성 60/120/144/240Hz 간격 모두 1초에 59 tick(16,667µs 양자), 같은 LIN 대기 해제, 입력 2회, UI 가산 상태, 물리 좌표 및 애니메이션 키를 얻었다. 실제 headless PC58 대화의 WebGL 구간에서 Firefox는 59.5–60.0 TPS / 52.0–108.9 FPS, Chromium은 59.4–60.8 TPS / 46.2–54.9 FPS였다. 이 값은 브라우저·호스트 측정으로 고주사율 물리 디스플레이에서의 실기 측정은 아니다.

공통 `game-movie.js`는 `HTMLVideoElement`에 기존 변환 URL을 직접 연결한다. 원본 B6C20 폴더 규칙으로 번호가 붙은 파일을 찾고, 브라우저가 보낸 `ended`나 허용된 스킵을 다음 LIN tick에서 `completeMovie`로 넘긴다. `09C160`, `10E140`과 `10DF10/20` ASM 근거에 따라 옵션 10 이상 및 이벤트 mode1/1의 스킵을 잠근다. 자동 재생이 거부되면 버튼을 활성화하고, 전송·디코딩 실패는 PC를 유지한 채 알린다. 스킵 허용·자동 재생 거부·디코딩 실패는 별도 어댑터 검사도 수행했다. 원본의 mode 2는 영상 재생이 아닌 별도 상태 명령이라 미연결이다. 현재 AV 변환에는 설치본 검증에 사용한 오디오 트랙 0을 선택한다. 원작 오디오 트랙 선택의 동등성은 미확인이다.

실제 331.431431초 `movie_000.usm`을 Chromium 사전 변환과 Firefox 저용량에서 재생했다. 처음은 정상 속도로 확인했고 종료 검증은 브라우저의 재생 속도를 8배로 올려 실제 `ended`를 받았다. 두 브라우저 모두 206, EVENT65의 Escape 무시, PC33 → 38, teardown의 actor/body/GPU texture 0을 확인했다. 별도 범위 요청 `1048576–1049599`는 206과 정확히 1024바이트를 반환했다. 기존 `GameplayHost`와 `createGameSound`에 EVENT65의 BGM41을 연결한 뒤 Chromium 두 로딩 모드에서 18.785452초 `movie_001`도 실제 종료했고 PC60 → 65로 재개했다. 두 번째 복귀에서 저용량 모드가 요청한 모션 BNC 세 개를 사전 변환 범위에 추가했다(182/182).

Steam `09F570` case 22와 `09A3D0`을 확인해 PC151의 저장 위치 초기화와 RAM checkpoint를 기존 `NativeGameState`에 연결했다. 같은 볼륨·ID의 이미 시작된 BGM 분기를 거친 후 새 플레이어를 정상 배치했다. 최종 Chromium 사전 변환에서 mode 1/0, map 101, `e40_000_000.lin` PC235, `7027 → 06C5D0 → BA520` 일반 actor 생성 콜백에서 중단했다. 플레이어 위치는 `[0.5454,-5.5114,0.2]`였고 입력 표본 290개 중 활성 이동 표본은 0개였다. 자유 플레이 0프레임, 중단 후 context depth 8과 actor/body/GPU texture 0을 확인했다. 마지막 연결 검사에서는 영상 16배속으로 실제 `ended`를 받았다. 회귀 478개와 타입 검사·웹 빌드가 통과했다.

[Chromium 영상과 일반 모드 복귀](../cache/verification/chromium-event65-freeplay-prepared.json) · [Firefox 첫 영상](../cache/verification/firefox-game-movie-4185.json) · [Firefox WebGL 주기](../cache/verification/firefox-raf-rate.json) · [Chromium WebGL 주기](../cache/verification/chromium-raf-rate.json)

## 2026-11-24 EVENT64 정상 일반 모드 복귀

Steam IDA에서 `086970 → A2B40(0) → BBBF0(previous, 0x400)`과 `BBE10 → B67A0 → 085B80`을 대조했다. 현재 EVENT64는 `A2B40` 진입 때 LIN context depth 8이고 MSCRIPT 목록에 state 1이 없다. 이 분기는 `A3130` 두 번을 같은 context owner에서 완료한 뒤 저장 좌표를 기록하고 mode queue를 요청한다. 활성 LIN을 빠르게 실행하는 분기, 아직 state 1인 MSCRIPT, 실제 event-only cache eviction은 명시적인 차단으로 남겼다. `B67A0`은 실제 모델·모션·효과 cache에 해제 대상이 없음을 검사한다. `085B80` body pool 초기화 후에는 이미 무효화된 카메라 body 참조를 버린다.

일반 모드 1/0은 `085C10/085C70`의 `0x400` 복귀 분기로 저장 좌표의 `e40_000_000.lin`을 다시 로드하고 `A5590`과 공통 HUD를 준비한다. phase 1/2에서 확인된 상태를 초기화하고 기존 `ScriptSession` 생성 경로와 동일한 actor·body·motion·map·UI 소유자를 사용한다. 이전 `transferred` 고정 latch는 mode queue와 `activeEvent`의 수명에 연동해, 새 VM이 PC16에서 영구 정지하던 오류를 수정했다. 활성 맵 101을 보존했고 `7021`의 `A5A40`에서 snapshot 수는 0이었다. 일치하는 비제로 snapshot의 actor 복원은 이번 실제 경로에 도달하지 않았다.

`e40_000_000.lin`이 플레이어를 재생성하고 PC379에서 EVENT65를 요청했다. 이어 `e00_001_000.lin`의 `7036@16`이 기존 실행기와 EV 리소스를 유지한 채 canonical borrowed context로 들어간다. `7005@33`의 movie 0 요청을 실제 정지점으로 표시한다. Chromium 사전 변환과 Firefox 저용량에서 각각 root 435/441프레임, 플레이어가 있던 root 4프레임, 자유 플레이 0프레임이었다. Chromium에서 확인 뒤 W를 누른 채 둔 결과 이동 표본 270개가 관측됐고 활성 이동 표본은 0개였다. 네이티브 전환 순서에서 자유 이동 시점에 도달하지 않았다. 두 실행의 정리 후 context depth 8, actor·body·GPU texture 0을 확인했다. 사전 변환 범위에는 EVENT65의 EV8·LIN을 추가했다(175/175).

웹 포팅 점검에서 `game.html`의 CSS 1024×580, DPR 2가 실제 WebGL framebuffer 2048×1160을 만드는 것을 Chromium에서 측정했다. 960×544는 UI와 카메라의 논리 좌표다. 현재 `steam-game.js`의 60Hz 게이트 안에서 `SteamGameRoot.tick`이 32단위 시뮬레이션과 화면 제출을 함께 수행한다. 고주사율 제출과 실제 60/120/144Hz 간 이동·타이머 검증은 남아 있다. `AdaptiveResolution`은 검사·미리보기 페이지에만 연결되어 있다. 모바일 입력 코드는 존재하지만 `game.html`의 컨트롤은 숨겨져 있다. iPhone Safari 실기기, 비한국어 게임 세션, Oracle 배포는 미검증이다. 이번 변경에서 렌더 스케줄러와 타이틀을 수정하지 않았다.

회귀 474개, 타입 검사, 웹 빌드가 통과했다. [Chromium 사전 변환 검증](../cache/verification/chromium-event-return-prepared.json) · [Firefox 저용량 검증](../cache/verification/firefox-event-return-4185.json)

## 2026-11-24 EVENT64 대화 화면과 카메라 선택

실제 `game.html`의 Firefox 160.0.1 및 Chromium 158 화면에서 PC58, 82, 234, 258을 캡처했다. 페이지 상태 바가 대사를 덮던 배치를 수정하고 캔버스의 960×544 비율을 유지했다. 한국어 CPK의 LIN 텍스트 인덱스 `0, 1, 4, 5`, 원본 비트맵 글꼴, CLT 색상 구분과 줄바꿈, 메시지창 배경 및 페이드 해제 후 표시를 확인했다. `7015@43`의 피연산자는 72이며 이 구간에 화자명이나 초상화 표시는 없다. `E33F0/E3270/E32F0/E3340`의 화자명 UV와 열기·교체·닫기를 공통 보호 슬롯에 연결했다. 화자명은 실제 `msg_name.pak`·`chr_name.bnu`를 이용한 별도 Node 자원 검사에서 도형 1 → 1 → 0과 해제를 확인했다. 같은 장면의 Steam 원작 화면과 직접 대조하지 않았다. 글꼴과 창의 밝기·투명도, 미검사 화자의 브라우저 표시, 초상화 및 음성의 시각·시간 동등성은 확인 범위 밖이다.

`7030/0x2D@261`의 점프 블록을 `readLinChoice`에서 공통 파싱한다. `7018@311` 뒤의 PC315에서 선택 입력을 기다린다. `B34B0`, `F2990`, `F2500`, `F31A0`을 근거로 `sys_pl.pak`의 배경·버튼·커서, `fl_in/fl_out`과 기본 오른쪽 선택을 연결했다. `078560` ASM의 내림차순 작업 정렬과 `11FA90`의 최신 노드 우선 소비를 함께 적용해 커서가 창 뒤에 가려지던 문제를 수정했다. 좌우 이동과 확인은 기존 root 입력과 `EventScriptSession`에서 처리한다. 왼쪽은 플래그 511을 세우고 `7030/0x46@345`에서 자동 카메라를 끈다. 오른쪽은 플래그를 지우고 `@327`에서 자동 카메라를 켠다. `09F570` case 70이 쓰는 `7B931A`를 기존 카메라가 함께 읽는다. LIN 반환 뒤 `F24A0`가 UI를 초기화했고, 이벤트 복귀의 다음 중단점은 `086D90 → A2B40(0)`이다. 이 함수의 남은 LIN 및 `318670` 목록 순회·정리 계약을 복원한 뒤 일반 모드 복귀를 검증한다. 선택지의 원작 캡처 텍스처 배경과 입력 효과음은 아직 미연결이다.

| 실제 game.html | 선택 결과 | 초기화·이벤트 root | 자유 플레이 | 맵 draw | 캐릭터 draw | UI draw |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Firefox 사전 변환 | 오른쪽 | 463 | 0 | 1035 | 209 | 6321 |
| Firefox 저용량 | 왼쪽 | 468 | 0 | 4050 | 209 | 6490 |
| Chromium 사전 변환 | 오른쪽 | 465 | 0 | 4590 | 209 | 6584 |
| Chromium 저용량 | 왼쪽 | 440 | 0 | 4185 | 209 | 5782 |

같은 `game.html`에서 키보드 입력으로 진행했다. 반복 프레임 수는 자원 준비와 입력 시점에 따라 달라진다. 네 실행 모두 중단 후 context depth 8, actor/body/GPU texture 0을 확인했다. EVENT64 사전 변환 manifest는 실제 `sys_pl.pak`과 `chr_name.bnu`를 더해 필수 항목 173개를 충족했다. 전체 회귀 473개, 타입 검사와 웹 빌드가 통과했다.

타이틀 쪽은 Steam IDA에서 `097550:3 → 10C700`의 시작 task 순서, `0977C0 → BBBF0(0,1,2)` 및 `097C90 → F3760`의 PAK 네 개, `097AA0 → BBBF0(1,0,164)`의 새 게임 전환을 확인했다. 실제 PAK에서 텍스처 31/12/1/5개와 LLFS 라벨이 열렸다. `startup_illegal_ha.btx`의 RGBA 픽셀은 헤더 선언보다 마지막 3픽셀이 짧다. `0974C0`와 `30A3CC/30A3D0`에서 확인한 원점의 960×544 제출 영역은 온전하므로, 확인된 포맷과 멤버에 한해 기존 PNG 변환기가 이 영역을 읽는다. 이 경로는 잘린 픽셀을 보충하지 않는다. 한국어 고지 960×544와 CRI 로고의 PNG 변환을 실제 CPK에서 확인했다. `0977B0`의 `movie_logo` 재생·종료와 시작 태스크, 타이틀의 `F57D0/F4B20` 메뉴 수명, 일반 모드 phase0에서의 새 게임 준비는 아직 root에 연결되지 않았다. 현재 사용자 페이지는 직접 초기화 경로를 제공한다.

[Firefox PC58](../cache/verification/firefox-game-4173-pc58.png) · [Firefox PC234](../cache/verification/firefox-game-4173-pc234.png) · [Firefox 선택지](../cache/verification/firefox-game-4173-pcchoice-left.png) · [Chromium 선택지](../cache/verification/chromium-game-compact-pcchoice-default.png) · [실제 LIN·화자명 자원 검사](../cache/verification/node-event64-visual-input.json) · [타이틀 자원 검사](../cache/verification/node-native-title-assets.json)

## 2026-11-24 공통 joint pose와 EVENT64 입력

`NativeModelPose`는 `107FE0`에서 확인한 208바이트 joint pool과 canonical model의 두 motion channel을 사용한다. BNC 키·부모 목록과 모션 행렬 코드를 재사용한다. `BC380` 어셈블리의 `-1` 로컬 단점 경로와 `108180` 본 좌표 경로를 각각 연결했다. 유효 비트 `0x1000`이 유지되는 동안 판정·`107140` 부착·GPU palette가 동일한 pool 행렬을 읽는다. 기본 PSCa 루트 및 실제 시작 모델이 사용하는 외부 bank/key 보간, child attachment, 정적 frame 0을 처리한다. `CharacterObject`는 외부 pose로 draw만 준비하며 게임 actor에 `MotionPlayer`를 설치하지 않는다. 특수 joint override, copied pose, 그림자 및 고유 재질 pass, 원작의 전체 culling 정책은 추가 복원이 필요하다.

Phase 4의 `0323E0/031610` 검사는 원작의 실제 96개 포인터/80개 attachment owner를 확인한다. 일반 actor가 존재한다는 이유로 막지 않는다. Phase 5에서는 `086180`의 시작 HUD 상태와 `07D590 → 0841F0/083F50/084160` child 사각형 변환, `D09A0` health 위치를 기존 UI에 연결했다. 기존 mode queue가 `7028@315` 전환을 완료했다. `0869F0/A47A0`의 일반 대기와 타이머를 같은 EV task stack에서 처리한다. 특수 스킵 명령은 도달 시 명시적으로 정지한다. `116F90` 쿼리는 기존 HUD·카메라와 동일한 Steam 데스크톱 입력 프로필 0을 조회한다.

**실제 game.html 검증.** Firefox 160.0.1과 Chromium 158의 두 로딩 모드 모두 38번째 tick에 첫 캐릭터 draw를 제출했다. pose 평가 21회, 판정 본 읽기 24회, 부착 16회, GPU palette 209개다. 브라우저 키 입력 네 번을 `700C`가 소비하여 `e00_000_200.lin` PC58 → 82 → 234 → 258 → 261로 진행했다. 플레이어가 있는 상태로 실제 root 두 프레임을 완료했지만 시작/전환 구간의 이동 입력은 잠겨 있었다. 아래 수치는 관측한 실행별 누계다. 비동기 로드와 실제 키 입력 시점에 따라 반복 프레임 수가 달라진다.

| 검증 | 초기화·이벤트 프레임 | 자유 플레이 | 맵 draw | 캐릭터 draw | UI draw |
| --- | ---: | ---: | ---: | ---: | ---: |
| Firefox 사전 변환 | 291 | 0 | 1125 | 209 | 4425 |
| Firefox 저용량 | 300 | 0 | 3285 | 209 | 4402 |
| Chromium 사전 변환 | 311 | 0 | 2925 | 209 | 4870 |
| Chromium 저용량 | 314 | 0 | 3510 | 209 | 5004 |

38번째 프레임에서 캐릭터 draw 전·후 framebuffer 해시가 바뀌었고 페이드 합성 전 Firefox 394,263px, Chromium 154,423px의 비검정 픽셀을 확인했다. 최초 캐릭터 프레임은 시작 페이드 합성 후 검정이다. EVENT64의 native fade-out-of-color 단계가 끝나 플래그·rate가 0이 된 뒤 실제 UI가 Firefox 225,293px, Chromium 88,165px을 출력했다. 모든 검사 종료에서 canonical context depth 8, actor/body/GPU texture 0을 확인했다. 기존 검사 및 pose 공유 회귀 472개, 타입 검사·웹 빌드 통과.

**다음 차단점.** `7030/0x2D@261 → 09F570 → B34B0` 선택지다. 기존 `camera-scene.ts` 미리보기에도 블록 읽기가 있으므로 범용 LIN 파싱 재사용 여부를 확인한다. Steam `B34B0 → F2DC0/F2D40/F2C40/F2B00`의 공통 선택 UI, 선택 결과 플래그와 LIFO task를 추적한다. 이번 작업은 Steam IDA Multi MCP `ij41`의 디컴파일·ASM 근거를 사용했다. REA의 IDA 제공자는 연결되지 않았다.

[Firefox 사전 변환](../cache/verification/firefox-pose-progression-4173.json) · [Firefox 저용량](../cache/verification/firefox-pose-progression-4185.json) · [Chromium 두 모드](../cache/verification/chromium-pose-progression.json)

## 2026-11-24 Firefox 초기화와 맵 101 제출

`game.js`는 클릭을 먼저 연결하고 Steam 런타임을 동적으로 불러온다. `game.html`은 기존 common root가 보고하는 초기화 단계, LIN 이름, PC, 활성 맵, 완료 프레임, 중단·정리 오류를 표시한다. 설치된 Firefox 160.0.1과 Chromium 158에서 실제 버튼 입력으로 HTTP 자원 요청과 root 실행을 확인했다. 기존 무응답은 재현되지 않았다. Chromium에서 런타임 모듈 요청을 차단했을 때 오류를 표시하고 버튼을 다시 활성화했다. Firefox의 기본 포트 4173에서도 같은 페이지에서 두 번 초기화해 동일한 중단점과 자원 해제를 확인했다.

Steam IDA에서 `002B70 → 11D140`이 `7EBBC0`의 primary/overlay 비트를 전달하고 `124B00`이 type 1을 `11BE90`으로 보내는 것을 확인했다. `11C160 → 11D4E0`은 면마다 최대 세 UV 레이어를 확인하고 packet을 네 pass로 분류한다. 맵 101에는 표현 가능한 base 5,805면과 additive 16면이 있고 나머지 두 pass의 작업, 애니메이션 작업 및 BNB overlay는 없다. `11BE90`, `126BF0` ASM, `120D10/1214B0`의 상태를 대조해 base에는 LEQUAL/깊이 쓰기와 SRC_ALPHA/ZERO, additive에는 깊이 비활성 및 ONE/ONE을 연결했다. 기존 PSM9 디코더, `NativeMapPublisher`의 활성 객체, `World3D`와 `Renderer3D`를 사용한다. GPU 리소스는 활성 맵에 결합하며 교체·중단에 해제한다. 추가 레이어, 다른 material packet, 동적 UV와 BNB overlay는 후속 의존성이다.

**실제 game.html 결과.** 양 브라우저의 사전 변환·저용량 모드가 공통 root에서 34번째 tick을 제출했다. `e40_000_000.lin` PC209까지 도달했으며 상태 1의 플레이어가 slot 0에 게시됐다. 활성 actor 9, 위치 `[0.5454002, -5.5113626, 0.2]`, 카메라 갱신 2회다. 완료 프레임은 초기화 37, 플레이 0이다. 맵 180 GPU draw, 캐릭터 0, UI 0, 페이드 35다. 맵이 렌더된 네 프레임은 각각 base 44, additive 1 draw를 제출했다. 페이드 합성 전 framebuffer에서 Firefox 919,123px, Chromium 359,831px의 비검정 픽셀을 읽었다. 확인한 최종 합성 프레임은 정상 시작 페이드로 검정이었다. 두 모드의 결과와 브라우저별 framebuffer 해시가 각각 일치했다. 독립 fixture는 PSM9 packet 분류 회귀에만 사용했다.

**다음 중단점.** tick 38 월드 갱신의 `BC380 → 1082E0`이 활성 body의 실제 관절 pose를 요구한다. 게임 플레이 버튼은 비활성이다. 브라우저 중단 경로에서 published 상태 1을 prefix 취소로 먼저 제거하던 순서를 고쳐 `05DB70`을 호출한다. 브라우저 세션 전체를 닫을 때에는 native 모드 종료 뒤에 남은 카메라 body도 해제해 context depth 8, actor/body/GPU texture 0을 확인했다. 전체 471 테스트, 타입 검사, 웹 빌드 통과.

[Firefox 저용량](../cache/verification/firefox-map-root-4185.json) · [Firefox 사전 변환](../cache/verification/firefox-map-root-4186.json) · [Chromium 두 모드](../cache/verification/chromium-map-root.json)

## 2026-11-24 게임 진입점과 Steam root 통합

`game.html`의 **게임 초기화**가 `steam-session.js`에서 실제 Steam CPK 세션을 구성한다. `session-check.html`도 이 팩터리를 쓰며, 직접 tick을 공급하는 기존 검사는 별도로 유지한다. 진입은 타이틀/Win32 부팅을 거치지 않는 현재 복원 범위의 새 게임 초기화다. 기본 설정 0, RNG seed 0, audio-disabled 경로 및 기존 초기 pool 프로필을 사용한다. 게임 플레이 버튼은 계속 비활성이다.

- `SteamGameRoot`는 `121B20`의 32 단위 입력·시간 샘플 → `002850` 큐/actor/phase 3 → `0028A0` 월드/phase 4 → I/O 경계 → `124B80` → `002B70` phase 5 → WebGL 출력 순서를 사용한다. `BBA50`이 busy일 때 actor/phase 3을 건너뛰는 반환을 기존 `NativeWorldLoop`와 연결했다. 일반 LIN/이벤트는 같은 `NativeModeQueue`와 `NativeScriptContexts`를 사용한다.
- `ScriptSession`의 `700E`가 실제 다음 LIN을 준비하고 이전 canonical slot을 pop한 뒤 교체한다. `7021`의 비동기 prepass가 빌린 context를 잠시 설치하므로 해당 명령은 같은 root tick에서 대기한다. 완료 확인 동안 같은 입력/clock과 actor 단계가 재소비되지 않는다. 일반 파일 준비와 모드 큐를 하나의 전역 대기로 만들지 않았다.
- `07F2D0`의 ready record와 `+293`에 따라 HUD resource 두 pass를 갱신하고, `BE790`의 새 게임 시작 분기를 그 사이에 실행한다. 움직이는 HUD 상태의 미복원 분기는 계속 오류로 남겼다. UI 도형·글리프는 phase 5에서 작업 목록을 만들고, 동일 tick의 공통 renderer가 framebuffer를 한 번 연 뒤 소비한다. `0024D0`의 배경 페이드는 실제 PARAMS 데이터의 색과 native alpha를 사용해 별도 draw로 집계한다.
- Steam `002850/0028A0` 및 `1225F0` 계약은 기존 분석을 사용했다. 재연결한 Steam IDA `ij41`에서 `105BF0/105840`의 방향·입력 edge, `BE790 → DB600/D09A0`와 `301988/30198C` 초기값, `104C00/085350`의 카메라 초기값, `121D70`의 초기 framebuffer 색을 대조했다.

**실제 게임 진입점 검증.** Chromium 158 저용량·사전 변환 모드가 모두 `e40_000_000.lin`에서 `7021@25` 완료, canonical PC30, 활성 맵 101에 도달했다. 양 모드 동일하게 입력 표본 34개, phase 3/4/5 각각 34회, `7021` 완료 확인 1회, 제출을 마친 초기화 root 프레임 33개, 페이드 GPU draw 31회, CPK 텍스처/모델 GPU draw 0회였다. 34번째 tick의 phase 5에서 **`11D140`의 활성 맵 packet 제출**이 막혔다. 이 tick은 프레임 완료에 포함하지 않았다. 중단 시 활성 actor 0, pose 소비와 정상 플레이 프레임 0이며, 종료 후 context depth 8, actor 0, GPU 텍스처 0을 확인했다. 페이지 예외·HTTP 실패 0.

Node에서는 별도 실제 CPK component 검사로 `700E@5250 → e40_000_000.lin PC16`과 같은 VM/work/context 수명 계약을 확인했다. 기존 Node·Chromium 개별 검사에서는 플레이어 callback과 EVENT64 PC53을 유지했다. 두 검사는 아직 실제 게임 root의 플레이어/이벤트 실행을 입증하지 않는다. 전체 테스트 470 통과, 실패/skip 0, 타입 검사·웹 빌드 통과. [실제 game.html Chromium 기록](../cache/verification/steam-game-root-browser.json) · [Node canonical 700E 기록](../cache/verification/steam-game-canonical-lin-node.json) · [Node 플레이어 회귀](../cache/verification/player-interaction-node.json)

**다음 의존성.** 활성 맵 101에서 `11D140`이 큐에 올리는 맵 pass를 `11C160/11D4E0`의 분기와 대조하고, 기존 `NativeMapPublisher`와 PSM9 도형·텍스처를 `World3D`에 연결한다. `11D140`은 활성 primary에 네 개의 type 1 항목을 만들고 조건부로 type 2를 추가하므로, 기존 primary mesh를 표시하는 것만으로 활성 맵 프레임을 완료 처리하지 않는다.

## 2026-11-23 상호작용 후보 수명과 실제 CPK 플레이어 콜백 반환

Steam `0482D0`은 actor의 flags8 bit 0 분기에서 work 0x98바이트를 복사하고 `046E70`으로 이동한다. `046E70`은 actor+1392에 `046E10`을 설치하고 body bit 0x8000을 세운다. `A4930`일 때 모션 1을 요청하며, `085AA0(2) → 10C6D0/10C830/10C7E0`으로 용량 8의 공통 task 슬롯에 actor와 `047FA0`을 바인딩한 다음 `046EEC/046EF7`에서 후보와 serial을 게시한다. `046E10`은 같은 actor의 work+163을 갱신한 뒤 해당 슬롯을 실행한다. 초기화와 미활성 분기를 복원했고, 실제 대화가 활성화된 `047FA0` 후속 task는 명시적으로 중단한다.

원본 PE에서 `7EBCB0/7EBCB8`은 디스크의 raw 범위를 벗어난 `.data`의 zero-fill 영역이다. 시작 슬롯은 비어 있다. `A7DD0`은 serial이 일치하는 후보의 actor+36 상태를 읽는다. `B1CA0`의 `B21FA → B2202 → B224A`는 serial 일치를 확인한 뒤 work의 첫 24바이트를 복사하고 같은 actor를 `BA850`으로 해제한다. `BA850`은 actor+52를 0으로 만든다. 공통 `NativeActorLifecycle`은 empty, live, released, stale을 구분한다. 슬롯이 재사용돼 같은 16비트 serial을 받더라도 이전 브라우저 콜백은 새 상태를 건드리지 않는다. 해제는 기존 body/model 풀과 task 정리를 사용한다.

`05EFA0`의 빈 슬롯은 정상적인 조기 반환이다. 살아 있는 후보의 거리·방향·serial 판정은 구현했다. 실제 prompt·대화 시작과 대체 입력은 아직 바인딩이 필요하다. 원작의 두 번째 입력 분기는 raw 포인터를 다시 읽으므로, 브라우저에서는 그 분기에서 해제되거나 serial이 틀린 후보의 활성화를 차단한다. `0482D0` 진입 API는 기존 배치 콜백에 연결했다. 현재 정규화된 POST_ENM 단일 레코드의 +3120 뒤는 32바이트만 남는다. 원작이 이 분기에서 읽는 0x98바이트가 실제로 확보되지 않은 경우에는 읽을 수 없는 바이트를 채우지 않고 중단한다. 활성 후보 등록·교체·해제의 검증은 별도 테스트다.

Node와 Chromium에서 실제 Steam CPK로 게시한 플레이어의 설치된 콜백을 공급 clock 32로 한 번 호출했다. 후보는 empty였고 flags8 bit 0인 활성 actor도 0개였다. 동일한 model·body·channel에서 대기 시간 0→32, 이동 상태 0, 모션 1을 유지했다. `05EFA0 → 05F400 → 024DA0 → 023B10 → 0590C0 반환`을 확인했다. 이때 world flags는 `0x800000`으로 실제 이벤트 전환의 입력 잠금 분기였다. `023B10` 이후 영웅의 charge timer, `BF5C0`의 기존 UI counter, 발소리 조건과 work 정리를 연결했다. 활성 audio·effect·controller 의존성은 각 분기에서 중단한다.

기존 `createGameInput`에 Steam `116460`에서 확인한 숫자열·키패드 단축키와 wheel 표본을 연결했다. 독립 회귀에서 `05F400`의 키보드 단축키가 canonical selection·HUD callback에 전달되는 것을 확인했다. 실제 CPK에서는 잠금 분기라 입력을 소비하지 않았다. 활성 wheel, 복합 d-pad·touch, 무기 선택 음원과 게임 root 입력 연결은 남아 있다. `1073B0`의 다음 의존성은 `107140`의 root·부모 행렬, `106C80`의 채널별 보간, `106810`의 MIP joint 분기 및 재귀다. 이번 검사에서 pose 소비는 없었다.

브라우저 검사는 기존 `session-check.html?player-update-check`를 사용한다. Chromium 158의 사전 변환·저용량 모드에서 Node와 같은 콜백 상태와 종료를 확인했다. 공급 clock으로 호출한 한 번의 actor 갱신은 게임 root 프레임으로 집계하지 않는다. 별도의 EVENT64 세션은 `e00_000_200.lin` PC53, UI 작업 준비 2개, GPU draw 0, root 완료 0이다. `game.html` Run은 비활성이다. 비교 기록은 `cache/verification/player-interaction-node.json`과 `cache/verification/player-interaction-browser.json`에 있다. 회귀 테스트 470개 통과, 실패·스킵 0. 타입 검사와 웹 빌드 통과.

## 2026-11-23 공통 플레이어 대기 모션과 024DA0

Steam IDA에서 `0596B9`가 actor+36의 이동 상태로 콜백을 선택하고 `0596C4`에서 `024DA0`을 호출하는 것을 확인했다. 이동 상태 0의 콜백은 `04FAA0`이다. 기존 `NativePlayerUpdate`에 연결한 `063D20`은 canonical chaser의 work+112 bit 8을 조건부로 지운다. 모델 heading을 플레이어 work+68/+72에 복사하고 +40/+44를 지운다. 모션 1의 대기 시간은 공유 RNG로 `1920 × (3 + RNG(0, 5))`를 초기화한다. 재생 중인 대기 시간이 임계값을 **초과**하면 `101DB0/101B90`으로 모션 200의 존재를 확인하고, 가능한 경우 기존 채널에 요청한다. `063E70`의 chaser bit 4 정리와 모션 200의 종료 bit에 따른 복귀도 유지했다. 이 경로는 별도 actor나 모션 상태를 만들지 않는다.

Vita의 `810483DC`에서 모션 200 분기를, `81048416` 주변에서 동일한 RNG 범위와 타이머 배율을 확인했다. Vita의 기본 모션은 0이고 Steam은 1이므로 Steam 값을 사용했다. Vita IDA에는 인접 함수가 한 디컴파일에 묶여 있어 분기 확인에는 어셈블리 주소를 사용했다.

`024DA0`의 `BC7A0 → 101BE0`는 모션 요청 ID와 별도로 `1014B0`이 게시한 키 목록을 읽어 동일 body의 수평 누적 이동량·수직 속도와 model heading을 갱신한다. Steam `BC740`은 재생을 요청할 때 기존 키 목록을 지우지 않는다. 채널 release와 pool reset에서는 브라우저의 빌린 참조를 해제한다. `023060`은 기존 `F8D00` 높이 조회에서 얻은 PSM9 polygon mask의 상위 nibble과 `BB3C0`이 이미 게시한 MAPS 색상·시간을 사용한다. 색상은 플레이어와 부착 모델에 함께 적용한다. 후속 `023B10`의 모델 bit 0x40도 같은 모델에 연결했다. 활성 상호작용·무기 선택과 `023B10` 이후의 `0590C0`은 명시적으로 중단한다.

실제 CPK 검사에서는 `7026`으로 게시된 플레이어의 pool callback에 공급된 검사 clock 32를 한 번 적용했다. `04FAA0`에서 이동 상태 0, 모션 1, 대기값 0→32를 확인했다. model·body·channel 객체가 모두 동일하다. 첫 실제 중단은 `05EFA0`에서 읽는 `7EBCB0/7EBCB8`의 상호작용 후보·serial 오너다. Steam의 `0482D0 → 046E70`이 이를 게시한다. `A7DD0`은 serial을 대조해 읽고, `B1CA0`의 분기에서는 serial이 일치하는 actor를 `BA850`으로 해제한다. 이 오너와 `05F400`의 입력·무기 선택 의존성이 다음 순서다. 실제 CPK 검사에서 `024DA0`에 도달하지 않았다. 별도 회귀 fixture가 원작의 world lock·work22 분기를 사용하여 `024DA0`과 `023B10`의 쓰기를 확인했다. `NativeWorldLoop` 테스트는 차단된 actor callback 뒤 phase 3이 실행되지 않고 동일 fault가 재시도에서 래치되는 것을 확인한다.

Pose의 `1082E0`은 model bit 0x1000을 검사하고 `107FE0`에서 기존 208바이트 joint chain을 순회해 scratch 슬롯을 준비한다. `1073B0 → 107140/106C80/106810`의 joint 계산과 소비는 미연결이다. 읽어 들인 모션 키나 `BC7A0` 이동량을 pose 계산으로 집계하지 않는다. 이번 검사에는 root 입력, 실제 GPU draw, 완성된 게임 root 프레임이 없으며 `game.html`의 Run은 비활성이다. 기존 EVENT64 검사에서 PC53 도달과 세션 해제를 확인했다.

Node의 별도 콜백 검사는 `node tools/verify-scene-activation-runtime.ts --player-update-check`에 있다. Chromium 158 저용량 서버에서는 기존 `session-check.html?player-update-check`로 동일한 중단과 상태를 재현했다. 페이지 오류 0, UI 작업 준비 2개, GPU draw 0, root 완료 0이었다. 두 검사 모두 게임 root 스케줄러가 직접 실행한 프레임과 구분한다. 사전 변환·저용량 자원 계층은 이전 구현을 사용한다. 결과는 `cache/verification/player-update-browser.json`과 `cache/verification/scene-activation-runtime.json`에 있다. 회귀 테스트 468개 통과, 실패·스킵 0. 타입 검사와 웹 빌드 통과.

## 2026-11-23 Steam 사전 변환 저장소와 저용량 로딩

서버 시작 시 두 모드 중 하나를 선택한다. 기본 `prepared`는 manifest와 준비 파일만 연다. `compact`는 고정된 Steam CPK 인덱스로 요청된 멤버 구간을 읽고 기존 worker에서 준비한다. 저용량의 서버 임시 캐시는 기존 제한인 512 MiB·256개를 유지한다. 두 모드가 같은 HTTP 계약으로 같은 산출물을 제공한다. 모드 선택은 서버 수명 동안 고정되며 바꾸려면 재시작한다.

```powershell
node src/cli.ts import --plan cache/verification/steam-event64-import-plan.json
node src/cli.ts verify-prepared --prepared-cache cache
npm start -- --prepared-cache cache
npm start -- --loading-mode compact
```

가져오기는 `cache/prepared-v1/<dataset>/manifest.json`에 데이터 세트와 원본 fingerprint, 준비 범위, 요청 옵션, 변환기 버전, artifact 키·크기·SHA-256, 알려진 참조 및 누락 목록을 기록한다. 완료한 파일을 검증하고 manifest를 원자적으로 갱신한다. 재가져오기에서 검증된 171개를 재사용했고 새로 복사한 파일은 0개다. 위 `verify-prepared`는 범위 전체의 SHA-256을 원본 설치와 독립적으로 확인한다. `api/status`의 `complete`는 manifest에 선언된 범위와 등록 상태를 가리킨다. 실제 파일 무결성은 요청 시 확인하며 전체 검사는 `verify-prepared`에서 수행한다. 원본 프로필 없이 시작하는 `--prepared-cache` 경로에는 CPK mount가 없다. 통합 회귀 테스트는 별도로 임시 CPK 파일을 이동해 준비 모드의 요청이 계속 동작하는지 확인한다.

실제 Steam 검사 범위는 171개다. 준비 LIN 3개는 원본 PC, bytecode, UTF-16 텍스트 표와 확인된 명령 경계를 보존한다. 준비 EV8(PEV1) 4개는 기존 디코더가 정규화한 chunk 순서, MSCRIPT, animation, 배치 및 RECT00의 레코드와 바이트를 보존한다. 실제 CPK 파일 4개의 원본·준비 경로 결과를 직접 대조했다. PNG 86개는 기존 변환기를 사용한다. `bin` 78개는 압축 해제한 멤버로, 저장소가 이를 제공해도 런타임에서 필요한 포맷 해독은 남는다. PAK/LLFS의 재생·텍스처 메타데이터, BNM/PSM9 맵·충돌, BNC의 pose·material 준비 형식과 전체 게임 참조 목록은 아직 구축되지 않았다. Manifest의 EVENT64 EV8→LIN은 확인한 참조를 계획에 명시한 사례다.

| Chromium 158의 실제 Steam 데이터 검사 | 자원 요청 | LIN·PC | UI 준비·제출 owner | GPU draw | root 프레임 |
| --- | ---: | --- | --- | ---: | ---: |
| 저용량 | 171 | `e00_000_200.lin` PC53 | 도형 1개·글리프 1개, 바인딩 완료 | 0 | 0 |
| 사전 변환, 원본 프로필 없이 시작 | 171 | `e00_000_200.lin` PC53 | 도형 1개·글리프 1개, 바인딩 완료 | 0 | 0 |

두 검사의 요청 목록, 마지막 LIN 명령, script flags, clock과 UI 준비 결과가 일치했다. 기존 `session-check.html`은 검사 코드가 시작 경로를 호출하며 정리 완료 표시까지 확인했다. 실제 CPK의 framebuffer와 게임 입력은 실행하지 않았다. 독립 렌더러의 픽셀 검사와 draw 4회는 이전 기록이다. `game.html` Run은 비활성이다. Steam IDA에서 `086230 → 0860B0/086100/086180`, `0590C0 → 024DA0`, `1082E0 → 1073B0`의 직접 호출을 재확인했다. 현재 공통 플레이어 갱신의 첫 미연결 callback은 `04FAA0`이며, `024DA0` 후속 플레이어 처리와 `1073B0` pose, root 입력 및 제출도 남아 있다.

별도 빈 저용량 캐시에서는 실제 Steam 인덱스 7,841개 항목 중 EVENT64의 EV8·LIN 두 멤버만 준비했다. 생성된 artifact는 두 개고, 각각 사전 변환본의 SHA-256과 일치했다. 이 검사는 멤버 요청과 변환 결과를 기록했으며 운영체제 수준의 전체 파일 I/O는 측정하지 않았다.

회귀 테스트 465개 통과, 실패·스킵 0. 타입 검사와 웹 빌드 통과. 검증 자료는 `cache/verification/steam-event64-import-plan.json`, `cache/verification/steam-prepared-ev8.json`, `cache/verification/steam-compact-cold.json`, `cache/verification/steam-loading-modes-browser.json`, `cache/verification/steam-loading-modes-tests.log`에 있다.

## 2026-11-23 CPK 입력과 LIN 런타임 로딩 분리

| 경계 | 현재 동작 |
| --- | --- |
| CPK와 인덱스 | `AssetRepository.create`가 서버 시작 시 각 archive의 TOC를 저장한 인덱스와 대조한다. 요청 시 원본 파일 상태를 확인한다. 게임 tick에는 CPK 파서 호출이 없다. |
| 서버 변환 캐시 | `JobManager`의 캐시가 비면 worker가 인덱스에 기록된 멤버 구간을 읽고 필요한 경우 CRILAYLA를 푼다. PNG·미디어·일부 mesh와 추출 binary가 fingerprint, asset ID, 변환 버전 기준으로 저장된다. 준비된 artifact는 digest를 검사해 재사용한다. 캐시 축출 뒤에는 다시 준비할 수 있다. |
| LIN | 새 `lin` 변환이 원본 LIN 헤더와 UTF-16 표를 읽고, 기존 PC가 유지된 bytecode와 해석된 텍스트 표, 명령 경계를 저장한다. 준비된 prefix 밖은 기존 파서의 오류 경로를 유지한다. 브라우저 세션이 동일 프로그램의 동시 요청과 재로드를 공유하며, PC/work/context는 기존 owner에 남는다. |
| 다른 런타임 자원 | EV8은 이벤트 resource 준비, PAK/LLFS는 UI load, BNM은 맵 준비, BNC는 캐릭터·모션 캐시 miss 시 디코딩된다. 이 계층은 아직 원본 멤버 형식으로 전달되고, 리소스 해제 후 재로드 시 다시 디코딩될 수 있다. |

Chromium 158 기존 `session-check.html`의 실제 CPK 통합에서 시작 LIN, `e40_000_000.lin`, EVENT64의 `e00_000_200.lin`을 준비 artifact로 각각 한 번 요청했다. VM과 canonical context가 PC53에서 일치했다. 서버를 재시작한 후 준비 파일 3개의 수정 시각이 그대로였고, 준비된 명령 수는 각각 1047, 122, 95였다. Node의 기존 실제 CPK 검사는 raw 소스 경로의 비교 기준으로 유지한다. 테스트 464개, 타입 검사·웹 빌드 통과, Chromium 페이지 오류 0.

원본 파일 없이 실행하려면 현재 캐시와 별도로 유지되는 importer manifest와 준비 artifact 저장소가 필요하다. 현 서버는 캐시가 있어도 원본 CPK를 먼저 마운트한다. 다음 변환 대상은 EV8의 실행 데이터와 LLFS/PAK의 재생 데이터·텍스처다. 기존 actor, EV, UI, GPU owner는 그 데이터를 받아 런타임 객체를 생성하도록 유지한다. 이후 BNM·BNC의 충돌·pose·material 필드도 검증된 범위부터 추가한다.

실제 CPK의 렌더 준비는 도형 1개와 글리프 1개, GPU draw 0, `game.html` root 프레임 0이었다. 실시간 입력 연결과 Run은 활성화되지 않았다. Steam IDA에서 `086230 → 0860B0/086100/086180`, `0590C0 → 024DA0`, `1082E0 → 1073B0`의 호출을 재확인했다. 일반 모드·플레이어·pose를 가진 root가 아직 준비되지 않았다.

실제 캐시 재사용 기록은 `cache/verification/prepared-lin-real-cache.json`, 회귀 로그는 `cache/verification/prepared-lin-tests.log`에 있다.

## 2026-11-23 실제 EVENT64 세션에 UI 제출 owner 연결

기존 브라우저 세션은 `stageUiGeometry`만 넘겼고, `NativeDialoguePresentation`은 독립 렌더 검사를 실행할 때만 연결했다. 이번에는 `NativeEventRuntimeMode`의 phase 0이 EV 준비 뒤 제출 owner의 lease를 기다린다. 준비가 끝나면 같은 mode가 실제 `DialogueHost` 상태와 `NativeGameUi`의 보호 창 도형을 넘긴다. 실패하거나 phase 6에서 종료하면 lease를 해제한다. 로드 중 취소됐을 때 뒤늦게 도착한 lease가 해제되고 canonical EV 문맥이 다시 게시되지 않는 회귀 검사도 추가했다.

`NativeUiResources`가 창과 CPK 폰트 atlas의 GPU 핸들을 같은 은행에서 관리한다. `NativeDialoguePresentation`은 로컬 `Font_Rule64.bnd`와 atlas table을 읽고 해당 은행의 atlas를 참조한다. 임시 ImageBitmap은 업로드 직후 닫는다. 종료는 EV와 폰트 lease, UI 은행, renderer 순으로 진행한다. 폰트용 논리 슬롯은 브라우저 은행의 슬롯이다. Steam 원래 할당 번호를 주장하지 않는다.

| 실제 CPK 검사 경로 | 작업 준비 | 제출 owner 바인딩 | GPU draw | 게임 root 프레임 |
| --- | ---: | --- | ---: | ---: |
| Node | 도형 1개 | geometry 검사 callback | 0 | 0 |
| Chromium 158 | 도형 1개 + 글리프 1개 | EVENT64 phase 0에서 준비 완료 | 0 | 0 |

Chromium의 `e00_000_200.lin` PC53, frame 23, delta 32에서 현재 창의 slot 12/bucket 4104와 실제 폰트의 slot 18/bucket 4105를 확인했다. 두 작업은 기존 `Renderer3D.prepareUiWork`에서 GPU 핸들·순서 검증을 통과한다. 실제 CPK 검사의 출력 분기는 `Native UI work prepared without an output surface`로 명시적으로 종료한다. 제출 영수증은 비어 있고 renderer의 draw 카운터는 0이다. Chromium 종료 시 UI/GPU 텍스처 수가 0으로 돌아갔다. 독립 도형·글리프 GPU draw 4회와 픽셀·블렌딩 검증은 이전 기록이다. 이번 실제 CPK 실행에서 합성 work를 제거했다.

Steam `086230`의 phase 3/4/5가 각각 `0860B0/086100/086180`을 호출하는 것과 `0590C0 → 024DA0`, `1082E0 → 1073B0`를 IDA에서 재확인했다. `game.html`은 검증된 일반 모드·플레이어·pose·입력 및 root 렌더 소유자가 필요해 Run 비활성을 유지한다. 실제 입력 바인딩과 root 스케줄링은 이번 검증 범위에 포함되지 않았다.

테스트 461개, 실패·스킵 0, 타입 검사와 웹 빌드 통과. Node 실행 기록은 `cache/verification/scene-activation-runtime.json`, 테스트 로그는 `cache/verification/event-ui-owner-tests.log`에 있다.

## 2026-11-23 공통 UI 최종 제출과 글리프 순서 검증

Steam `078440 → 078560`은 UI work를 order 기준으로 정렬하고, `078330 → 078460 → 11FA90`은 개별 도형을 버킷 머리에 넣는다. `A3A80 → AB9A0 → B8370 → B9610 → B91B0/B9430 → 11FBC0`에서 글리프는 묶음 안의 추가 순서를 유지한다. `B88B0`의 커서는 1/16 좌표이며 `AB9A0`이 정수 픽셀로 기록하고 양수 `76708C`를 차감한다. `122BC0`이 버킷 번호 순으로 링크하고 `124B00`이 새 노드부터 소비한다. Vita `8105DA34 → 81053FD4/81054202`에서도 도형·텍스트 작업 정렬과 제출의 분리를 확인했다. 큐 세부 순서의 기준은 Steam이다.

공통 `NativeEventRuntimeMode`에서 phase 3의 clock을 한 번 소비한다. 제출 owner가 바인딩된 경우 현재 글리프를 먼저 수집하고 cursor/hold를 기록한 뒤 LLFS 갱신과 제출을 호출한다. 호출이 실패하면 완료 영수증이 없다. `NativeDialoguePresentation.bindResourceSubmission`은 제공한 폰트와 기존 `NativeGameUi` geometry callback에서 받은 work를 공통 `Renderer3D`에 전달한다. `Renderer3D.prepareUiWork`는 버킷 오름차순, 같은 버킷의 노드 역순으로 구성하며 각 글리프 묶음의 내부 순서를 보존한다. `submitUiWork`가 그 결과로 기존 overlay draw를 호출한다. 표준 글리프와 표준 textured quad 경로이며 특수 `F2500`, outline 등의 미복원 분기는 명시적 오류로 남는다.

| 검증 경로 | 준비된 렌더 작업 | GPU draw | 게임 root 완료 |
| --- | ---: | ---: | ---: |
| 실제 로컬 CPK, Node·Chromium 158 | 1 | 0 | 0 |
| Chromium 158, 독립 도형·폰트 픽셀 | 4 | 4 | 0 |

실제 CPK는 `7001@49`의 대기를 마친 다음 PC53에 도달했고, 이어진 frame 23·delta 32에서 첫 글리프 1개가 표시 상태에 들어갔다. 같은 sample의 UI 제출 검사에서 texture slot 12, bucket 4104, order 2의 도형 1개를 확인했다. Chromium은 실제 텍스처를 GPU에 업로드하고 같은 큐 준비까지 실행했다. 독립 렌더 검사는 도형 3개 위 반투명 글리프 1개를 그려 framebuffer 픽셀 `[128,127,0,255]`를 읽었다. 실제 CPK 세션에는 최종 font/geometry 제출 owner를 바인딩하지 않아 PC53을 유지하고 명시적 오류로 끝난다. 세션 해제를 확인했다.

`game.html`은 Run 비활성이며 실제 입력 공급과 root scheduler 연결은 아직 없다. Steam root는 `1225F0 → 105280 → 002850/0028A0`에서 mode queue, actor, 물리·모션과 phase 3/4를 처리하고 `105380 → 002B70`의 phase 5 및 pose/render 준비 뒤 `121D70`에서 소비한다. 다음 필수 의존성은 실제 모드에 연결할 공통 폰트·최종 제출 owner, 이어 `086230` 일반 모드, `0590C0 → 04FAA0/024DA0`의 player callback, `1082E0 → 1073B0`의 pose 소비다. Root의 프레임 완료에는 이 단계와 실제 입력 및 자원 준비가 함께 필요하다.

실행 기록은 `cache/verification/scene-activation-runtime.json`, 회귀 로그는 `cache/verification/event-ui-submission-tests.log`에 있다.

## 2026-11-23 보호 UI 도형의 렌더 작업 변환

`NativeUiResources`가 선택된 메시지 창의 표준 텍스처 사각형을 live LLFS 레코드에서 읽는다. Steam의 `080CC0/084750 → 082250 → 0789A0`에서 확인한 활성·알파 조건, clip의 명시적 텍스처 슬롯 우선, `resource order + 2 * depth`, clip/shape 행렬과 색 곱, 1/16 좌표 단위와 `11E9B0`의 텍셀 안쪽 보정을 사용했다. `078560`의 내림차순 교환 순서를 적용한다. 텍스처는 같은 은행의 객체를 동기 소비 범위에서 참조한다. 별도 참조 수를 만들지 않는다. `078670`의 무텍스처 분기, 가산색·crop 등 특수 분기 및 다른 리소스 종류는 이 범위 밖이다.

PC53에 도달한 sample에서 실제 phase 5 callback을 호출해 geometry 준비를 검사한다. Node와 Chromium 158 모두 frame 22, delta 32, 도형 1개, texture slot 12, order 2를 기록했다. `EventScriptSession`의 직전 phase 3 sample과 일치한다. 실제 CPK의 PCM/이미지나 대사를 코드 또는 보고서에 복사하지 않는다. Chromium 세션 검사에서 공통 은행이 읽은 텍스처를 `Renderer3D`의 WebGL2 텍스처에 업로드하고, 도형 1개의 입력과 GPU 핸들을 확인했다. 같은 렌더러의 overlay draw는 독립 1×1 텍스처로 1회 실행하여 framebuffer 픽셀로 검증했다. CPK 도형의 GPU draw는 0이다. `session-check.html` 안의 분리된 검사이며 기존 게임 화면이나 전체 프레임을 게시하지 않는다.

Vita의 `8105DA34`에서도 정적/자식 갱신 뒤 도형 변환과 별도 최종 제출 호출을 확인했다. Steam 기준은 유지했다. 다음 의존성은 `A3A80 → AB9A0 → B8370/B88B0`의 대화 상태와 글리프 제출, `07F2D0 → 078440/078330 → 11FA90`의 공통 UI 제출이다. 현재 `NativeDialoguePresentation`은 미리보기 경로에 있고, 실제 root가 소유한 텍스트 및 geometry 제출로 아직 연결되지 않았다. 일반 모드·pose·물리·입력 바인딩을 포함한 `game.html` root의 Run은 비활성 상태다. 전체 게임 프레임 0, 실제 입력 공급 미연결.

테스트 460개, 실패·스킵 0, 타입 검사 및 웹 빌드 통과. 실제 CPK 상태는 `cache/verification/scene-activation-runtime.json`, 테스트 로그는 `cache/verification/event-ui-geometry-tests.log`에 있다.

## 2026-11-23 EVENT64 메시지 자원 갱신과 7001 재개

기존 `NativeGameUi`가 `DialogueHost`의 창 열기·닫기와 `NativeEventRuntimeMode`의 UI 갱신을 같은 `NativeUiResources`에 연결한다. `E33A0 → 080660/080490`의 일반 창 분기는 game flag bit 1에 따라 보호 슬롯 0/2를 선택한다. `07F2D0`의 UI 비활성 조건과 `2FCF68`을 적용한다. 선택된 보호 자원에서 `07D0F0/07D250`의 주 타임라인, `0847F0 → 07D590 → 0841F0`의 자식 타임라인 순환과 기본 사각형 배치를 갱신한다. 차감과 재생은 한 mode owner의 같은 phase 3 sample을 한 번만 소비한다. 자식 타임라인의 추가 변환·색·action 분기와 다른 UI 자원 클래스는 적용 경로를 더 확인해야 한다.

Node와 Chromium 158의 실제 CPK 검사에서 동일한 보호 레코드가 `fl_in`으로 진입해 첫 갱신 후 frame 5, `fl_wait` frame 18에서 정지했다. 자식 도형 depth 1이 기존 텍스처 슬롯을 참조하는 것도 확인했다. `7015@43`은 72(화자 없음)를 읽으므로 새 화자 창을 활성화하지 않는다. `7001@49`는 처음 phase 3에서 576을 읽고, 마지막에는 32를 읽은 채 같은 PC에서 yield한다. 복원된 UI 갱신이 이를 0으로 만든 뒤 다음 phase 3에서 실제 파일의 텍스트 인덱스 0으로 표시 상태를 시작했다. VM과 canonical context가 모두 PC53에 도달했다. 검사 결과에는 텍스트 인덱스와 상태만 기록한다. 독립 fixture의 입력·시간 경계 검증과 이번 실제 CPK의 타임라인·LIN 재개 검증은 별개다.

PC53까지의 세션 검사는 mode queue phase 3과 복원된 UI 갱신을 공급한다. PC53에 도달한 sample에서 전체 phase 5 callback을 호출해 남은 의존성을 확인하고 종료한다. `A3A80` UI 제출과 `07F2D0 → 080CC0/084750 → 078670/0789A0/082250`의 렌더 작업 변환 및 제출이 현재 중단점이다. 기존 `NativeDialoguePresentation`의 별도 미리보기는 이 공통 레코드에서 제출받는 경로가 없어 이번 세션에 연결되지 않았다. Root의 `086230` 일반 모드, `0590C0 → 04FAA0/024DA0` 플레이어, `1073B0` pose 소비 및 입력 연결도 남아 있다. `game.html` Run 비활성, 전체 게임 프레임 0.

Steam `07F2D0`과 Vita `8105F4BE`의 호출부에서 대화 UI 갱신 뒤 UI 자원 갱신(0/1 pass)이 이어지는 구조를 대조했다. Steam phase 3의 32 단위 시계와 기존 Vita 경과시간 모델은 구분했다. 실행 상태는 `cache/verification/scene-activation-runtime.json`, 회귀 검사는 `cache/verification/event-ui-tests.log`에 있다.

## 2026-11-23 EVENT64 대기 갱신 수정 및 통합 검증

`EventScriptSession`의 phase 3은 `DialogueHost.updateScript`를 호출한다. LIN이 읽는 `767098`은 여기서 차감하지 않는다. `NativeEventRuntimeMode`가 phase 3을 완료한 clock sample을 보관한다. Phase 5는 Steam `086C40`의 owner `+38 == 1` 조건 아래에서만 `A3C37–A3C42`의 signed16 양수 차감과 0 포화를 적용한다. 저장된 sample은 한 번 소비하며, 준비 중에는 소비하지 않는다. 비동기 LIN 준비에서 재개할 때는 중단했던 sample의 delta를 사용한다. Standalone `DialogueHost.update`의 결합 호출은 기존 소비자가 계속 쓸 수 있다.

Steam `121B20`이 쓰는 delta 32를 Node와 Chromium 검사에서 공급했다. Vita ELF에서도 `8106BC52`가 signed16 대기값 `811F0204`를 읽고, `8106E1B0–8106E1E0`이 별도 UI 함수 `8106DAB2` 안에서 `813181E0`을 차감하는 것을 확인했다. Vita delta를 쓰는 `810CE8CC`는 경과시간 계산 함수 `810CE656` 안에 있다. Steam 검사에 Vita 경과시간 계산을 적용하지 않았다.

Node와 Chromium 158의 기존 [세션 검사](../public/session-check.js)는 같은 공통 mode/session/DialogueHost와 공유 UI 자원·LIN 상태를 사용한다. 로컬 CPK의 `7028` mode queue가 완료되고 EVENT64가 자동으로 `e00_000_200.lin`을 실행했다. 두 검사에서 phase 3 직후와 UI 갱신 직후를 각각 확인했다.

| 지점 | phase 3 직후 | UI 갱신 직후 |
| --- | ---: | ---: |
| `7019@40` 열기 | 640 | 608 |
| `7015@43` 화자 | 608 | 576 |
| `7001@49` 첫 대기 | 576 | 544 |
| `7001@49` 마지막 대기 | 32 | 0 |

마지막 행은 기존 mode queue의 실제 phase 5 callback에서 차감한 값이다. 그 callback은 이어지는 UI 제출에서 명시적으로 중단한다. 앞 행은 같은 owner에서 복원된 타이머 부분을 직접 호출했다. 문맥과 VM은 마지막 phase 3까지 PC49를 유지했다. 그 다음 phase 3의 명령 진행은 독립 테스트 문자열을 사용해 확인했다. 같은 sample의 이중 호출, `+38 != 1`, 31에서 0으로의 포화, 음수 상태와 비동기 로드 재개를 회귀 검사했다. Chromium 세션 검사의 페이지 예외는 0이고 해제도 완료됐다. 전체 테스트 460개, 실패·스킵 0, 타입 검사와 웹 빌드 통과.

**전체 브라우저 게임 프레임은 0이다.** `game.html`의 Run은 비활성 상태다. `NativeWorldLoop.lastFrameComplete`의 범위는 world 갱신까지다. 실제 한 프레임은 mode/자원 준비, phase 3/4, 공통 플레이어·물리·pose, `002B70`의 phase 5와 UI·렌더 제출을 통과해야 한다. 현재 활성 EVENT64 phase 5의 정확한 중단은 `A3A80`의 대화 UI 제출과 `07F2D0`의 이벤트 UI 갱신·제출이다. 다음 복원 대상은 기존 보호 슬롯에서 `E33A0 → 080660/080490`의 표시·레이블 전환과 `07F2D0 → 079560/07D0F0/0847F0 → 080CC0/084750`의 자원 갱신·제출이다. 새 게임 root에서 EVENT64 이전에는 `086230` 일반 모드 갱신, `0590C0 → 04FAA0/024DA0` 플레이어 callback과 `1082E0 → 1073B0` pose 소비도 필요하다. 실제 사용자 입력 공급과 정상 프레임 스케줄러는 아직 연결되지 않았다.

Node 실행 기록은 `cache/verification/scene-activation-runtime.json`, 테스트 로그는 `cache/verification/event-phase5-tests.log`에 있다. 바로 아래의 PC40 및 phase 3 차감은 수정 전 감사 기록이다.

## 2026-11-23 EVENT64 공통 업데이트 경로 재검증

이번 검증은 기존 실행 엔진과 브라우저 진입점을 그대로 사용했다. Steam IDA `bit8`(`127.0.0.1:6345`, `game.exe`, image base `0x140000000`)에서 아래 호출과 메모리 쓰기를 재확인했다. Vita `rrnv`는 `127.0.0.1:6359`에 연결되어 있다. 아래 함수 주소는 Steam RVA다.

| 실행 경로 | 확인한 결과 |
| --- | --- |
| 로컬 CPK · Node 통합 검사 | `7028` queue가 완료되고 기존 LIN과 EV를 정리한 뒤, EVENT64의 MSCRIPT가 `e00_000_200.lin`을 연다. `7019@40`이 공유 대기값 640을 설정하고 `7001@49`가 VM과 canonical context 모두 PC49에서 yield한다. 끝에서 읽은 대기값은 576이다. 검사 코드가 `advanceBeforeWorld(32)`, `setClock(32, ++frame)`, `dispatchPhase(3)`을 직접 호출한다. `NativeClock` 호출, 사용자 입력, phase 5, 완성 게임 프레임은 각각 0회다. |
| 로컬 CPK · `session-check.html` · Chromium 158 | 기존 브라우저 검사는 고정 32를 공급해 phase 3을 직접 호출한다. Queue와 EV task가 동작하고 해제를 완료했다. 이 진입점은 `DialogueHost`를 주입하지 않아 `7019@40`에서 멈춘다. 검사 통과는 해당 중단과 해제가 기대값에 맞았다는 뜻이다. 완성 게임 프레임 0, 페이지 예외 0. |
| 브라우저 게임 진입점 · `game.html` · Chromium 158 | 캔버스에 `native-dependencies-unrecovered`가 표시되고 Run이 비활성화된다. `game.js`는 frame scheduler, world loop, mode queue, 입력, renderer를 초기화하지 않는다. EV 실행과 완성 게임 프레임은 0회다. Firefox와 Safari는 이번 검증 범위에 포함하지 않았다. |

원작은 `1225F0`에서 `121B20 → 105280`을 호출한다. 이번에 확인한 Steam `121B20`은 `802C9C`에 정수 32를 쓰고, `105280`이 이를 누적한다. 현재 `NativeClock`의 경과시간 계산은 Vita `810CE656/810CE8CC` 근거로 복원됐다. 브라우저의 Steam root에 어떤 clock 계약을 사용할지는 이 차이를 반영해야 한다. `105280`의 갱신 분기는 `002850 → BBA50 → BC2D0 → BBA90(3)`과 `0028A0 → BBA90(4)`를 호출한다. 이후 `105380 → 002B70 → BBA90(5)`가 별도로 실행된다. 웹의 `NativeWorldLoop.advance`는 caller가 공급하는 clock과 phase 3/4 hook을 받으며, `lastFrameComplete`는 이 world owner에서의 완료 상태다.

**확인한 순서 차이.** Steam `086C40:3 → 086BC0 → A3DB0 → 09BE30`에서 `7001`은 `09BE7D`의 비교로 `767098`을 읽고 대기한다. 같은 이벤트 모드의 `086C40:5`는 owner `+38 == 1`일 때 `A3A80`을 호출한다. `A3C37`이 `802C9C`를 `767098`에서 빼고 `A3C42`가 음수일 때 0으로 맞춘다. 현재 포트는 `EventScriptSession.update`에서 VM 실행 전에 `DialogueHost.update`를 호출해 같은 값을 phase 3에서 차감한다. 그래서 검사의 576은 phase 3에서의 두 차감을 확인한 값이다. Root 연결 시 여기에 phase 5 차감을 추가하면 중복 차감되고, phase 3에만 남기면 `7001`이 0을 관찰하는 시점이 달라진다.

기존 `NativeUiResources`가 준비 판정과 자원 수명을 소유하고, Node 실행의 `DialogueHost`는 공유 `7670A0/767098`을 참조한다. 물리 키·터치·게임패드는 `createGameInput`에 헬퍼가 있으나 게임 진입점에서 사용하지 않는다. `NativeEventRuntimeMode`에는 `takeDialogueInput`을 전달하는 경로가 있으나 현재 실제 CPK 실행에서는 공급자가 없다. Steam의 즉시 표시와 다음 진행은 각각 `A3DB0`이 `B9B00` 입력을 읽어 `AB620`에 전달하는 경로와 `A7050`의 입력 장벽을 기준으로 연결해야 한다. 기존 DOM 패널의 표시·입력 검사는 합성 샘플 범위다. `Renderer3D/World3D`는 미리보기에서 사용되고 `NativeDialoguePresentation`은 별도 검사에서 사용된다. 현재 게임 진입점은 이들을 게시하지 않는다.

**다음 의존성.** 동일한 mode owner에서 `086C40:5`의 UI 활성 조건과 `A3A80`의 공유 대기값 갱신을 복원하고, phase 3에서 그 차감을 제거할 수 있도록 호출을 분리한다. `NativeEventRuntimeMode`의 phase 5는 현재 `A3A80/F2500/UI event render phase unavailable` 예외를 낸다. 그다음 root에서 mode queue의 대기와 준비 재개, 입력 샘플, phase 3/4/5, 공통 UI와 렌더 게시를 연결한다. 전체 프레임에는 `0590C0` 후속 player update와 `1082E0 → 1073B0`의 pose 소비도 남아 있다. 기존 공통 owner와 게임 gate는 유지했다.

재검사에서 테스트 459개 통과, 실패·스킵 0. 타입 검사와 웹 빌드 통과. 실제 CPK 기록은 `cache/verification/scene-activation-runtime.json`, 전체 테스트 로그는 `cache/verification/root-loop-audit-tests.log`에 있다.

2026-11-23 후속. 실제 설치 CPK를 읽는 Node 통합 검사에서 `7028` mode queue 완료와 `A3130` 이전 문맥 해제를 거쳐 EVENT64의 MSCRIPT가 `e00_000_200.lin`을 실행했다. `7019@40`은 기존 `NativeUiResources`의 보호 슬롯에서 준비된 메시지 레코드를 조회하고 공유 `7670A0`의 열린 상태와 `767098`의 대기값 640을 기록했다. `E3190 → 080290`의 조건은 IDA ASM과 대조했다. 이 실행에서는 playback byte `+4`가 0이라 첫 조회에서 준비 조건이 충족됐다. PC43의 `7015`도 정상 실행했고, PC49의 `7001`이 남은 대기값 576으로 yield했다. VM과 canonical context의 PC가 모두 49였다. 종료 지점은 검사 범위의 끝이며 전체 게임 시뮬레이션 프레임은 0이다.

공통 mode owner는 지정된 `DialogueHost`와 입력 공급자를 기존 `EventScriptSession`에 전달한다. 이전에 추가한 `DialoguePanel`은 독립 웹 표시 컴포넌트다. 이번 실제 CPK 실행에서는 패널·원작 대화 렌더러·입력 fixture를 사용하지 않았다. 준비 실패 시 같은 PC에서 재시도하는 분기와 표시 완료/다음 진행 입력을 분리하는 동작은 기존 합성 테스트로 확인했다. 실제 대사 표시나 이벤트 복귀는 검증 범위 밖이다. `game.html`과 기존 브라우저 검사 경로에는 이 연결을 설치하지 않았다. 459개 테스트 및 타입 검사와 웹 빌드 통과. 실제 CPK 결과는 `cache/verification/scene-activation-runtime.json`의 `modeTransition.dialogueWindow`에 있다.

2026-11-23 대화 인터페이스 검증. 중단됐던 응답은 저장된 `09DA90` 및 `E3190` 디컴파일과 소스·테스트를 읽는 단계였다. MCP 재연결 뒤 Steam IDA 인스턴스 `rxep`의 입력 SHA-256이 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`임을 확인했다. `09DACF/09DAD4`에서 `640`을 저장하고 `09DB58 → E3190`의 준비 실패 뒤 `09DBA5–09DBAA`에서 이전 PC를 복원하는 ASM을 대조했다. 준비를 통과하면 `09DB64`에서 열린 상태를 기록한다.

공통 `EventScriptSession`은 호출자가 제공하는 `DialogueHost`를 사용해 열린 상태, 텍스트 표시, 입력 대기를 처리할 수 있다. 별도 LIN 문맥 없이 기존 EV 갱신에 결합하며, 한 번의 입력은 한 단계에만 적용한다. `DialoguePanel`은 호출자가 제공한 컨테이너와 같은 호스트를 사용한다. `/dialogue-panel.css`를 연결한 뒤 `/runtime/dialogue-panel.js`의 패널을 마운트하고, 시뮬레이션에서 `session.update(delta, frame, {dialogueInput: panel.takeInput()})` 후 `panel.render()`를 호출한다. `session.stop()`과 `panel.dispose()`는 호출자가 종료 시 사용한다. 패널은 표준 DOM과 별도 웹 스타일을 사용한다.

실제 CPK 읽기 전용 검사에서 EVENT64가 참조하는 LIN의 명령 95개, `7019` 열기·닫기 2개, `7001` 텍스트 참조 9개의 구조와 제어 표기 해독을 확인했다. 결과에는 PC·모드·텍스트 인덱스만 기록한다. 공통 대화의 상태·입력·표시는 독립 작성한 샘플로 검증했다. Chromium 158에서 표준 DOM 패널 표시, 전체 표시와 진행의 분리, 닫기와 해제를 확인했다. 기존 실제 게임 경로의 `7019` PC40과 전체 프레임 0의 기록은 그대로다. `cache/verification/event64-resource.json`, `dialogue-panel-browser.json`, `dialogue-panel-tests.log` 참고. 전체 테스트 459개, 타입 검사, 웹 빌드 통과.

2026-11-23 재검증. 이전 `0783A0` 정지 기록은 현재 코드보다 오래됐다. 실제 설치 CPK를 사용하는 기존 Node 통합 검사에서 `7028` queue가 정상 완료됐다. 기존 `e40_000_000.lin`은 PC320에서 정지하고, 기존 모드 phase6의 UI 정리 다음 `A3130`에서 해당 문맥과 부모 EV 634/635/633을 해제한다. 새 `086C40` owner는 깊이 8에서 생성된다. EVENT64에서 읽은 EV8의 MSCRIPT task가 같은 `NativeScriptContexts`를 통해 `e00_000_200.lin`을 로드하고 PC40의 `7019`에서 중단된다. 전환 뒤 보호 UI 5개와 텍스처 6개가 남고, 기존 맵과 캐릭터 캐시 참조는 유지된다. 전체 시뮬레이션 완료 프레임은 0이며 이벤트 복귀는 실행되지 않았다. 검사 harness가 초기 환경과 mode/EV phase tick을 제공하고 오디오 비활성 분기를 사용한다. 이번 확인은 Node에서 수행했다. 기술적 중단점은 `7019 → 09DA90`의 대화창 경로다.

UI 자원 초기화 실패 시 이번 시도에서 준비한 레코드만 회수하도록 수정했다. 보호 핸들은 준비 완료 후에 게시하고 실패 후 재시도를 허용한다. 기존 BGM 단위 검사는 `decodeLinInstructions`를 사용하도록 정정했다. 읽기 전용 CPK 검사도 실제 EV의 LIN 참조를 따라가도록 확장했다. EVENT64[64] → `e00_000_200.ev8` → `[0,0,200]`의 LIN 명령 95개를 구조적으로 검증했다. 검증 기록은 `cache/verification/event64-resource.json`, `scene-activation-runtime.json`, `event-continuation-tests.log`에 있다. 테스트 458개, 타입 검사, 웹 빌드, 원본 PE 호출 지점 검사가 통과했다.

최신(2026-11-17 7028/mode 후속): **[7028와 공통 mode queue 복원](EVENT_MODE_RECOVERY.ko.md)**을 먼저 읽는다.7028@315의 fade/재시도·A2F80 snapshot·BBBF0 shared mode1/1·기존 NativeTaskStack LIFO를 연결해 **e40_000_000.lin PC320**까지 정상 yield했다. 이전mode1/0을 보존하고 BBA50가 기존LIN/countdown을 멈춘다. 실제 queue의 old086230(6)→BAF00→정상05DB70→기존UI level fl_stop까지 실행했고 **07F540→0783A0 texture-work 정리에서 중단**한다. 새086C40/EV task는 아직 시작하지 않았으며 fullSimulationFrames=0이다. 전환 전actor9/model12/body3, 중단 시player=null/actor0/model0/body1/UI20/texture39; context depth7/부모EV3 유지,A3130 미도달. 독립 component tick/flag주입/수동clearPlayers를 연속 검사에서 제거했고 종료 시에만context/EV task까지 정리한다. event64=e00_000_200.ev8→MSCRIPT[0,0,200]은 정적확인일 뿐 실행증거가 아니다. **448검사(skip0),타입·웹빌드·실제CPK·rawPE·Chromium pass**,전체opcode분류13/27/40 유지. 다음은0783A0/B5820의 공통texture-work 참조와07F540 정상root 해제→BBE10/A3130→086C40(0/2) task lifecycle이며 EventScriptSession의 canonical 동시소유 guard는 유지한다. 소유4174 세션19288. 아래PC315 정지는 이전 기록이다.

최신(2026-11-17 카메라·월드 후속): **[카메라·정상 EV 배치·후속 실행](CAMERA_WORLD_RECOVERY.ko.md)**을 먼저 읽는다.060F80 heading/history와0583C0→05A870→05BF00을 기존 camera/collision/actor owner에 연결해 **정상7026@89 반환·실제06C980 EV 배치**를 통과했다. 현재 e40 PC315의 **7028 event64/mode1**에서 중단한다. player slot0/state1/위치[.5454002,-5.5113626,.19999999], 방향1.4660766, 카메라 초기화2회. actor9/model12/channel13/body3/joint366/motionSet3/UI20/texture42 유지.1014B0 bank/channel 갱신과05DB70 정상 exit도 공통 owner에 연결했으며 camera body의 native 잔존을 검증했다.0590C0는04FAA0 idle state와후속tail, 실제1073B0 pose 소비·전체 프레임은 미완료다. chaser는첫 LIN의 실제빈슬롯 반환이며live063230 완료가 아니다. BBA90 callback phase3/4 누락을 수정했고비동기phase3 준비 중원래clock으로한프레임을중단/재개한다. **432검사(skip0), 타입·웹빌드·실제CPK·Chromium pass/오류0/HTTP실패0/teardown=true**. 실제full-frame=false, game gate/Firefox/Safari미검증 유지. IDA v5vn/원본hash재확인, noa32c분석제외. 소유4174 세션58646. 아래060F80 정지는이전 기록이다.

최신(2026-11-17 공통 UI/player 후속): **[공통 UI boot와 정상 player 게시 복원](UI_BOOT_PLAYER_RECOVERY.ko.md)**을 먼저 읽는다. 079A90의 Jeno/level/Monokuma root·20 PAK·BCT·main binding/배치와 BFEA0/C07B0·탄수/소지 상태를 연결했다. 060180의 공통 조준 actor/body·CG3개·타이머·전역 쓰기,022B80 요청과022DD0의 실제 directory-absent 반환,022C80의 motion set/bounding을 복원했다. **024BEA에서 canonical player slot0/state1 게시, 정상7026 PC89는060F80 camera에서 정지**한다. actor9/model12/channel13/body3/joint366/motionSet3, UI20/texture42. EV 최종 배치·실제 world/player update·정상05DB70 exit·전체 UI frame/render는 미완료다. 늦은 BCT 재게시, 비동기 continuation 조기 완료와 실패한 pointer 준비 재시도 누락을 수정하고 같은 owner/pool로 정리했다. **408검사(skip0), 타입·웹빌드·실제CPK·rawPE·전수LIN 감사·Chromium157 pass/오류0/HTTP실패0/teardown=true**. 전체 opcode/게임/Firefox/Safari 동등성 주장은 없다. 다음은060F80→0583C0→05A870의 공통 camera/bone/collision 의존성이다. 소유4174 세션44126. 아래 BFEA0/state0 정지 기록은 이전 상태다.

최신(2026-11-17 HUD 후속): **[HUD 자원·초기화 복원](HUD_RESOURCE_RECOVERY.ko.md)**을 먼저 읽는다. act_hp_bat의 이미지1/LLFS선언4/HUD table+10 읽기를 경로·CPK·PAK·ASM·할당기까지 대조했다. mode1 reset의 tag29 경로에서 원작 guard `mem_chk!`의 word656D를 읽는 것이며 이미지나 행을 늘리지 않았다. 미확인 인접 메모리는 중단한다. 공통UI owner/health80-byte root·CF460·main배치/제거·BECC0/BF590을 연결했고 **현재 정상7026@89는 BFEA0 탄종UI에서 정지**한다. state0/player미게시/actor5/model8/channel9/body2/joint351을 유지한다. FlashTexUV64 UV119/binding484의 앞153행 중152참조를 실제 후속7PAK과 별도 검증했다. 전체079A90 완료는 아니다. FS/FF의 BGRA 해석 오류와 FF 미지원을 수정하고 기존 한국어 대화 재열기도 검증했다. **385검사(skip0), 타입·웹빌드·실제CPK·Chromium157 pass/오류0/HTTP실패0/teardown=true**. 다음은079A90의 다른root/자원/상태 등록과 BFEA0→C07B0의 실제 의존성이다. canonical context/actor/body/cache 유지, 별도UI frame executor·성공noop 없음. game gate/Firefox/Safari 미완료 유지. 소유4174 세션15592. 아래D0BE0 정지와366검사는 이전 기록이다.

최신(2026-11-17 후속): **[정상 플레이어 생성·상태 진입 복원](PLAYER_CREATION_RECOVERY.ko.md)**을 먼저 읽는다. 정상7026@89 `[635,50,1]`을 공통 pool/list에 연결해 actor5/model8/joint351 생성, 부착·그림자와 초기 collision 배치,060180의 이동 work/추가채널/카메라 body/방향 벡터/공통 callback stack 생성까지 실제CPK·브라우저 검증했다. 현재 channel9/body2이며 **D0BE0의 실제 HUD root786810 owner에서 정지**한다. stateId0/player미게시/PC89 유지, 최종EV배치와 플레이 완료가 아니다. actor serial+52와 stageFlags+32의 혼동을 수정하고 같은 lifecycle/world identity와 취소·재사용·전체해제를 검증했다. 기존337+29=366검사(skip0),타입·웹빌드·PE·전수831/1666검사통과,Chromium157 pass/오류0/HTTP실패0/teardown=true. 다음 필수 의존성은 **085C70→079A90→CFA80의 HUD boot와060180 후속equipment/HUD/bone/motion/camera**다. native state1 exit는05DB70이며063EB0과 혼동하지 않는다. 전체 opcode/boot/game/Firefox/Safari 동등성은 미완료,game gate 유지. 소유4174 세션81536. 아래 「actor 미생성」과337검사 기록은 이전 상태다.

최신(2026-11-17): **[캐릭터 자원·효과·플레이어 사전 준비 복원](CHARACTER_PRELOAD_RECOVERY.ko.md)**을 우선 읽는다.023500의요청순서/hero분기/추가의존성,B5390/B7800 model·texture와B6340 motion,PTCL64/B75F0/100C10/1011E0 effect준비를구현했다. 기존decodeNativeBnc/BncAnimation과공통context/task를재사용하고async7027이자원준비를기다리게했다.A7AF0의world100000 player/chaser prepass도연결해실제CPK에서model19/motion7/effect7/texture40 준비,A5590 reload와부모문맥복귀까지완료했다.**다음중단은정상7026@89의player할당/배치(A7AF0→024A10→022920→BA520)**다. 실제actor를아직만들지않는다.325+12=337검사통과,타입·웹빌드통과,Chrome pass/오류0/HTTP실패0.원작전체boot/frame/GPU·particle·full108910/Safari/Firefox동등성은미검증이며game gate 유지.소유4174새서버session98659.아래023500정지점과이전검사수는과거기록이다.

최신 수정(2026-11-16): **[공통 문맥·EV task 수정](OWNER_TASK_RECOVERY.ko.md)**을 우선 읽는다. 독립 검토의 일반A5DC0/700E 초기화 혼동·중첩76A400 누락·late EV 누수를 수정했다. canonical NativeScriptContexts와 NativeContextCommands가 같은EV를 소유하며 legacy 독립runner의 동시소유를 차단했다. DSOMAP/RECT00/POST_PLY/POST_ENM의 실제factory/04F010/해제vtable을 복원하고 실제CPK task8개·callback3개까지 확인했다. 기존317+8=325검사 통과. **현재7027은원작022920의world100000 분기 때문에 actor를만들지않고023500 자원preload 뒤null을반환해야한다.** 이 분기를확인·구현해 다음정지는023500 preload owner다. 기존0247F0 즉시actor할당 우선순위를정정한다. 전체actor생성/runner adapter통합/boot/게임은미완료. 아래이전정지점·검사수는과거기록이다.

최신 후속(2026-11-16): **[장면 사전 실행·문맥 소유권·맵 활성화 복원](SCENE_ACTIVATION_RECOVERY.ko.md)을 먼저 읽는다.** AFA80은 해제가 아니라 C90 borrowed context 복사다. A5590의16개 opcode별 사전 검색/party 복원/pop·reload, shared EV4slot/owned ancestor/IO·dispose, A8450의 조건부 영역 callback, BB310 actor·particle 정리와 BB3C0 환경/marker/navigation 게시 코드를 추가하고 NativeMapTransition에 실제 연결했다. actual first LIN root prepass→map101 활성화→e40 EV634/635/633 데이터와 callback3개(PC494/560/624)까지 Node/Chrome 검증했다. **현재 정지는 바깥7021@25 안쪽의 A5590 7027@235 actor handler**다. EV 자료 변환은 full04B870 task 초기화가 아니며 시작 orchestration/700E pop·load는 명시적 검사 harness, 빈 UI/actor/particle·audio disabled fixture다. 전체boot/장면/게임·Vita 실행은 미완료,game gate 유지. 다음은7027/09E790→06C5D0→06E350→024340/024A10 actor factory를 기존 model/body/motion에 연결하고7026/701D에 공통 적용한다. 타입·웹빌드·전체317검사(skip0),실제map101/157게시,PE표·전수831/1666집계,Chrome오류0/HTTP실패0. 분류local13/partial27/unimplemented40 및 관측미지원33은 유지. 소유4174 세션22515. 아래297/282개검사와 이전 중단 지점은 과거 기록이다.

최신 후속(2026-11-16): **[초기 맵·공통 LIN 검색·자원 준비 복원](NATIVE_MAP_RESOURCE_RECOVERY.ko.md)을 먼저 읽는다.** 이전 PC25 설명을 정정한다: e40 실제7021 `[0,101,2]`는mode2이며 원작085C70는 A4300→**A5590 actor/resource prepass**→085AC0→BB080으로 초기 맵을 준비한다. A5590는 단순 reader 복구가 아니다. native map2slot/serial worker/last-write deferred/BAE70 완료 반영,MAPS64/texture parameter/shared bank,7021 mode0 및 mode2 상태·callback 순서,공유조건/RNG/metadata를 사용하는AFB60 scanner를 구현했다. 실제 맵101/157의geometry·collision·BTX를 기존 모듈과 연결하고 초기 맵101의48개 ImageBitmap까지 Chrome 검사pass/오류0. **현재도 PC25 mode2의 실제 activation/context owner에서 정지하며 전체boot/게임은 아니다.** 7034/7035는양쪽ASM으로zero-payload return0확정: 구조80entry확인,실행local13/partial27/unimplemented40;관측68중미지원33은유지. 타입·웹빌드·전체297검사통과(skip0). 다음은 A5590 prepass와BB310/B4B90의공통actor·EV·renderer publish,실제modequeue이다. 소유4174 서버세션87875. 아래282/258개검사와이전서버번호는과거기록이다.

최신 후속(2026-11-16): **[LIN 실행 전수 감사와 새 게임 경로](LIN_EXECUTION_AUDIT.ko.md)를 먼저 읽는다.** 설치 Steam831/Vita1666 LIN의 구조 해독은 실행 완전 복원이 아니다. 원본 dispatcher80개를 분류하면 local11/partial27/unimplemented42이며 관측68종 중33종은 실행 미지원이다. [전수 opcode/selector 표](LIN_OPCODE_COVERAGE.generated.ko.md)와 cache/verification/lin-full-corpus-audit.json에 모든 파일·조합·원본 handler/직계 의존성을 기록했다. native097AA0→BBBF0 queue→085C10→085C70→A5DC0(0,0,0)로 첫 e00_000_000.lin을 확인했다. title105와 구분한다. 099A90의 실제 PARAMS/LEVEL/KOTODAMA 초기 저장 상태와 기본 flag100개, 동일 save/checkpoint/work/flag/global view, 특수 flag 부작용, 공유 RNG/조건식, work countdown/text speed, fade handler/pump를 복원·연결했다. 실제 CPK 첫 LIN의 resetPC5223→700E5250→e40 fade31회→**PC25 7021mode0 미복원 정지**를 Node/Chrome에서 검증했다. HUD/trophy/compositor와 빈 UI/resource owner는 명시적 시험 fixture이며 native boot/전체 플레이가 아니다. 다음은 BAF90→B4E30의2slot map/resource 준비 owner, BBBF0/BBC70 queued mode와 실제 UI/font/pool 생성, live context 수명이다. 소유4174 서버는 세션20599; 사용자4173과 구분한다. 아래258/216/182검사와 서버 번호는 과거 기록이다.

최신 후속(2026-11-16): **[공통 월드·물리 복원](NATIVE_WORLD_PHYSICS.ko.md)을 먼저 읽는다.** 사용자가 원작과 같은 내부 구현을 강제하지 않는다고 명시했다. 브라우저 구조/자료/할당을 최적화하되 상태 변화와 관찰 가능한 동작을 보존한다. 원본 PSM9 collision grid/planes, body floor/contacts/solver(FB350/F9AF0), native camera collision, shared actor/model/body world loop와 BC380 volume을 구현했다. 기존 이동 커널과 같은 pending/position을 연결했다. 실제 식당 맵·CHARACTER64·PARAMS64·코마루 모션의 Chrome 기능 검증60회, 오류0개. **body 크기/flags/history와 후속 particle/effect callback은 시험용이다. 전체 게임/boot/player mode/bone pose/LIN 장면을 실행한 증거가 아니다.** 타입·웹 빌드·전체258검사 통과. 소유4174 서버 세션99075,4190 QA는 검사 후 종료한다. 아래216/182검사·이전 서버 세션은 과거 기록이다. 다음은 실제 player 생성→공통 actor/body 상태, 모션 bank/bone owner, 카메라 mode/입력과 HUD/대화/EV/메뉴를 같은 실행 owner에 연결하는 작업이다. 구현되지 않은 시스템을 성공 noop으로 채우지 않는다.

최신(2026-11-16): [원작 게임 시스템 복원](NATIVE_GAME_SYSTEMS.ko.md)을 먼저 읽는다. 사용자 목표는 플레이어 시점·체력·해킹총·조준/사격·설정·적·대화·실시간 연출을 포함한 전체 게임이다. 이번에 native 일반 모션 채널, 적 행동 queue/word 실행기와 클래스별 모션 표, EV camera curve/캐릭터 모션 선택·timeline callback, 원작 대화 PAK/한글 atlas 렌더러와 LIN 표시 연결, 플레이어 총/팔찌 테이블·체력/메뉴 gate를 구현했다. 실제 EV 이름→CHARACTER6→en00_anm.bnc로 모노쿠마 Wait1→clip36→종료 대기를 검증했고, 한국어 일반 대화의 닫기/동일 화자 재열기를 Chrome에서 검증했다. 이름표 native UV2배 경로 누락을 찾아 수정했다. **전체 게임 플레이·조준/사격·설정 실행·native boot는 미완료이며 game.html의 native 의존성 정지는 유지된다.** 새 검증 UI를 인게임 성공으로 계산하지 않는다. 타입 검사·웹 빌드·전체216검사 통과. 소유4174 세션78001,4190 검증 서버 종료. 이전182검사 숫자는 과거 상태다. 다음은 위 문서의 플레이어/물리/카메라 owner 연결이며, 진단 페이지 확장을 완료 목표로 삼지 않는다.

최우선(2026-11-15 사용자 재지시): [디컴파일 근거만 사용하는 복원](NATIVE_ONLY_RECOVERY.ko.md)을 먼저 따른다. 아래 exploration 실행 보고는 **과거 상태**다. 원작 근거 없는 카메라·입력 투영·렌더 mesh 충돌·NPC 준비 추정 경로를 철회했고, 현재 game.html은 필수 native 의존성 미복원을 표시하며 실행을 정지한다. [이동 감사](PLAYER_CONTROL.ko.md), [카메라 복원](NATIVE_CAMERA_RECOVERY.ko.md), [출력 보존 성능 수정](PERFORMANCE_NATIVE_AUDIT.ko.md)을 읽는다. 이동·linked-actor 후처리와 카메라 파라미터·보간·행렬·전역 publish를 순수 커널로 복원했다. 전체 player/controller나 native camera 완료는 아니다. 다음은 실제 접촉 pointer graph, FB350/F9AF0 물리 lifecycle과 카메라021DC0/0217E0의 candidate/world query를 복원하는 것이다. 특히 렌더 mesh/근접 객체를 원작 충돌 자료/linked actor로 대체하지 않는다.

현재 검증: 타입 검사·웹 빌드·전체182개 검사 통과. Komaru 실제 pose117개/부착 skin240프레임은 최적화 전과 바이트 동일. Chrome headless에서 회전 중 CPU p95 1.3→1.1ms였으나 rAF 최대50ms 간격은 남았으므로 프레임 드롭 해결 완료가 아니다. game gate/scene profile 검증 결과는 cache/verification/native-only-gate-browser.json과 native-model-browser.json. 소유 서버4174, 세션71044. 사용자4173은 별개다. Firefox/iPhone Safari 실기기는 미검증이다.

최신(2026-11-15): [이동·대사·상호작용 연결](EXPLORATION_RUNTIME.ko.md)을 먼저 읽는다. game.html에 플레이어 이동·걷기/달리기 모션·맵 geometry collision fallback·한국어 HUD/일반 대사·실제 음성·원작 영역/NPC callback 실행기를 연결했다. Chromium 실제키입력 이동 및 실제voiceended 검증, 전체159검사 통과. 초기상태는 명시적 exploration checkpoint이며 full nativeboot/AI전투/모든물체사용이 아니다. 식당시체/선풍기는원작702D대상이아니며가짜사용대사를붙이지않았다. NPC근접·준비·원작15callback대기·문맥복귀·3840cooldown은실행기/데이터로검사했으나다른NPC맵전체브라우저진입은미완료. Firefox WindowsCU는URL정책지원미비로차단됐으므로지원검증을주장하지않는다. 소유서버4174, 사용자4173과구분.

최신 후속(2026-11-14): [EV8 MSCRIPT 복원](EV8_MSCRIPT_RECOVERY.ko.md)과 [메인 누락 점검](ENGINE_MAIN_AUDIT.ko.md)을 먼저 읽는다. MSCRIPT runtime88, delta+1 시간 평가, dialogue gate·7029, 공유 native frame guard, 이벤트 소유 LIN 로드·8문맥 범위·work/flag 유지까지 공통 코드로 구현했다. EVENT68의 실제 좌표는 [0,6,0]→e00_006_000.lin이며 PC37 BGM에서 정지하는 원본 증거가 있다. 7028 mode1 전체 수명/브라우저 이벤트 모드 연결은 아직 없다. 메인105280의 phase3 actor callback/LIN → 충돌/animation command → phase4 경로가 현재 game.js에서 빠진 것을 확인했다. 이를 저장 pose 반복으로 대체하지 않는다. 브라우저 cold-cache HTTP429는 공유 asset-client의 4개 준비 슬롯·중복 통합·취소 가능한 backoff로 수정했다.

최신(2026-11-14): [LIN → 장면 실행 복원](LIN_WORLD_RECOVERY.ko.md)을 먼저 읽는다. Steam831/Vita1666 LIN 전부 구조 해독, Steam 80항목/69핸들러 추출. 원본 식당 LIN이 MAPS/EVENT/CHARACTER/PCHR 테이블로 맵·코마루·객체16개를 생성하고 종단PC1388까지 실행한다. 7036이 빌린 자식 문맥을 만드는 명령임을 Vita와 대조해 수정했으며 PC94의 자식7011을 전체 완료로 계산하지 않는다. 별도 명시 상태에서 적6개와 원본 모션 연결도 확인했다. AI 결정표 실행 코어를 추가했으나 실제 이동·충돌·전투·EV8 MSCRIPT 실행/새 게임 초기화는 미완료다. `/game.html`과 도구/증거/후속 의존성은 해당 문서에 기록했다. 전체 플레이 완성이라고 보고하지 않는다.

최신: [객체·모션·맵 연결](WORLD_MOTION.ko.md). CharacterObject/본 부착·GPU skinning·저장 key motion·PSM9 맵 경로를 구현했다. 모노쿠마/코마루와 식당 맵 내부를 브라우저 확인,109검사 통과. 코마루 부품은 CHARACTER64 record1의 body bone8에 부착한다. native LIN spawn/AI/collision·motion transition 전체는 미연결이다. 다음 담당자는 문서의 한계를 유지하고 독립 확인 화면을 전체 게임 실행으로 계산하지 않는다.

최신 캐릭터 구현: [원작 모노쿠마 3D](NATIVE_CHARACTER_3D.ko.md). `/scene.html`에서 en00 본체를 표시한다. native GPU packet·PCHR texture binding·frame0 hierarchy·shader35 cofs 보정을 복원했다. 7개 draw/58node/2976삼각형. 104검사 통과. 다음은 animation/GPU skinning·게임 객체 연결이며 단색 helmet 확인을 완료 목표로 되돌리지 않는다.

최신 구현(2026-11-14): [엔진 호출 지도·3D 런타임](ENGINE_RUNTIME.ko.md). IDA ngmj에서 PE entry→WinMain→프레임→모드/LIN·모델 준비 경로를 추적했다. 공통 transform/pose 선택/model pipeline/World3D/WebGL2 삼각형 backend를 추가하고 기존 표시 경로에 연결했다. 타입 검사·웹 빌드·101검사 통과. 전체 boot·원작 material/animation은 미완료이며 다음 의존성은 해당 문서에 기록했다.

최우선 수정(2026-11-13): [실행 흐름 중심 개발 지침](ENGINE_RECOVERY_DIRECTION.ko.md)을 먼저 따른다. 사용자는 장면별 실험의 반복을 중단하고 진입점/메인 루프/초기화에서 실제 LIN 호출로 이어지는 엔진 복원을 요구했다. 아래의 과거 다음 작업보다 이 지침이 우선한다. `CameraSetupScene`은 제한적 검증용이며 공통 엔진 완성이 아니다.

최신 후속: [실행 세션 구현](SESSION_RUNTIME_P3.ko.md)을 먼저 읽는다. ScriptSession/ScriptTransitionHost로 제한된 빈 자원 상태에서 실제 시작 LIN→700E→e40 후속 실행을 브라우저에서 확인했다. 전체92개 검사 통과. 다음은 실제 초기/live 자원 상태와7016 palette/renderer·7021 mode2 연결이다. 기본 단일 파일 진단과 새 session 지원 범위를 구분한다.

갱신: 2026-11-13, P3 첫 기반 추가 후. 먼저 README.md, PROGRESS.ko.md, P3_FOUNDATION.ko.md를 읽는다. 사용자에게서 영상·PNG가 잘 동작한다는 확인을 받았다. 브라우저/기기 이름은 명시되지 않았다.

이후 MCP 재연결 분석으로 selector19의 동행 슬롯 효과와 selector2E mode0의 제한된 상태 변경·yield를 구현했다. 추가 우선 문서는 formats/LIN_BOOT_P3.ko.md, LIN_RESET_P3.ko.md, LIN_DIALOGUE_P3.ko.md, TIMING_NATIVE_P3.ko.md다. 현재 시작 파일은1,042개 실행 후 reset offset5223에서 yield(PC5233)하고, 다음 update에서4명령 뒤700E(offset5250)에 막힌다.

같은 날 Astra가 직접 코드/MCP를 재검토했다. `docs/ASTRA_REVIEW.ko.md`의 수정 결과와 조정된 실행 순서를 함께 읽는다. P2 최소 전달 뒤 P3 실제 구간 복원을 우선하며 자산 뷰어 확장에 치우치지 않는다.

## 사용자 요구

- 첫 작품은 절대절망소녀. 한국어 Steam판 우선, Vita판은 비교 자료.
- 언어와 엔진은 분리하고 다른 언어의 CPK를 사용자가 제공할 수 있도록 설계.
- 데스크톱 Firefox, 모바일 iPhone Safari. 가상 스틱과 버튼 지원.
- 최종 게임 실행은 브라우저 JS/WASM. 서버는 리소스 공급·변환·캐시 담당.
- 로컬 PC부터 구현하고 Oracle 서버로 이관 가능하게 구성.
- native 미디어 재생, 필요한 구간만 공급, 선행 로딩과 streaming.
- 원작 동작 보존을 만족하면 라이브러리 사용 가능. 미확인 로직을 임의로 채우지 않는다.
- 별도 프레임 제한 없이 렌더링하며 장치의 DPR·GPU capability·측정 여유에 맞춰 화질을 조절한다. 렌더 횟수에 따라 게임 진행 속도가 달라지지 않게 한다.

## 완료한 P1 기반

- Node 24.12+ native TypeScript CLI, 개발 의존성 버전과 package-lock 고정.
- src/assets/: UTF v0/v1, CPK 읽기 전용 인덱서·bounded member 접근, CRILAYLA.
- src/dataset.ts: 로컬 설정, full archive SHA-256, dataset fingerprint, assetId, 중복 정책, index/실제 TOC 대조.
- src/formats/: 지원 BTX/DR/GX3/DDS→PNG, LIN UTF-16LE 텍스트, 명시적 nested PAK, ACB/AWB/USM 검사.
- src/media.ts와 audio.ts: 원본 CPK range를 FFmpeg stdin으로 stream하여 MP4/M4A 변환. track/wave 선택은 명시적.
- src/cache.ts와 cli.ts: 입력·변환기·옵션·도구 버전 기반 파생 캐시, 출력 hash 검사, atomic 기록.
- schemas/: local config/full index 계약, 아직 생산자가 없는 scene manifest 초안.
- tools/verify-local.ts: 실제 사용자 설치본의 대표 자산 검증. 공개 fixture에는 게임 데이터를 넣지 않는다.

P1 검사: 실제 Steam 7,841개와 Vita 9,571개 목차 인덱싱. Steam 20개/Vita 11개 member 압축해제 및 Steam 4GiB 초과 offset 읽기 재검증. Astra 수정: DR 정확히 4단계 허용, SHTXFf 헤더 높이와 payload 일치 강제, BTX converter v2.

한국어 LIN 116개 text entry, FontDeco 3072×1536 PNG와 한글 glyph 시각 확인. MPEG-1/ADX USM→H.264/AAC 12초, HCA→AAC 2초 표본 변환과 캐시 재사용 성공. 전체 게임 자산 변환·브라우저 플레이를 완료한 것은 아니다.

## 추가한 P2 기반

- `npm start`: 기본 http://127.0.0.1:4173, 같은 LAN iPhone 확인은 `--host 0.0.0.0`.
- src/server.ts + src/server/: 검증한 CPK/TOC 세션 재사용, assetId 조회, bounded 변환 worker, 준비 상태 API, 완성 파생 파일 Range/HEAD/ETag/If-Range 전달.
- public/: 한국어 반응형 자산 선택·native 미디어 확인, WebGL2/WASM/오디오/포인터 probe, 전달 검사와 JSON 저장. 실제 게임 화면은 아니다.
- 변환 1개/대기8/decoded64MiB/게시128MiB/완성캐시512MiB, 실행 중·최근30초 파일 보호, 캐시 writer lock. 총 RSS와 임시 디스크의 엄격한 상한은 아니다.
- media/audio API는 네 번째 옵션에 signal/timeoutMs, 실제 child 종료·정리 지원. CLI 영상 converter v3/음성 v2, 서버 캐시는 served-v1의 독립 버전이다.
- TypeScript 통과, synthetic/HTTP/worker 테스트 55개 통과. 실제 Steam PNG/MP4/M4A 표본의 HTTP206/416/304/200과 hash, 공유 작업, 재시작 캐시 재사용 확인.
- Computer Use가 Firefox URL 정책 enforcement 미지원으로 UI 조작을 중단했다. Firefox 실재생과 iPhone Safari 실기기는 미검증이다. 제한을 우회하거나 다른 브라우저 합격으로 대체하지 않았다.

## 현재 로컬 상태

P3 추가: `src/formats/lin.ts`/`src/runtime/lin-machine.ts`/`boot-state.ts`/`native-clock.ts`, `bnc.ts`, 관련 tests, `public/model.js`/`performance.js`/`script.js`. `npm start`는 prestart에서 build:web을 실행한다. 공용 브라우저 모듈은 dist/web, HTTP 전달은 allowlist다. 전체86개 테스트·타입 검사·웹 빌드가 통과했다. clock7개와 렌더 정책6개를 포함한다.

LIN은 native BE16 opcode·길이 표와 별도 조건식 문법을 사용한다. 일반 work/flag·조건·jump·movie host 대기/boundary, selector19 슬롯 효과와 selector2E mode0을 부분 구현했고 특별 효과는 막는다. 시작000은 명시한 nativeBoot/chaserSlots를 포함한 상태에서 reset offset5223을 실행해 yield하고 PC5233으로 전진한다. UI 「다음 단계 확인」은 다음 update를 실행하며700E offset5250에서 blocked다. reset은 확인한 필드·work5/9·chaser만 바꾸고 일반 flag 배열을 지우지 않는다.7021은 mode1 noop만 지원한다. 대사100은 offset46의7001에서 멈춘다. UI 진단의 명시적0 상태는 원작 초기 상태가 아니며 장면 전체를 실행하지 못한다.

BNC는 en00_helmet68정점/132삼각형의 좁은 직접 포인터 형식만 지원한다. prepare format:mesh → geometry JSON5,644bytes. UV는 후보라 쓰지 않고 WebGL wireframe으로 확인한다. 원작 pose/재질/애니메이션은 미복원이다. 인앱 Chromium157에서 실제 표시·드래그·화질 전환·약120회/초 rAF·유휴 렌더 중지를 확인했다.

[브라우저 검증 기록](P3_BROWSER_QA.ko.md): 위 모델 외 LIN yield/blocked, PNG3072×1536,12초 영상 재생·탐색·재열기와 HTTP 검사가 통과했다. 기존 사용자 서버와 별도4174 서버·격리 캐시를 사용하고 테스트 서버는 종료했다. Firefox와 iPhone Safari 실기기는 미검증이다.

렌더 scheduler는 자동 회전 중 모든 rAF를 소비하고30/60FPS gate를 두지 않는다. 정지 화면은 입력·크기·화질 변화 때만 그린다. 자동 화질은 실제 GPU/CPU 측정과 간격을 비교하며 원본 배율은 DPR2 고정 상한이 없고 고화질은1.5배 supersampling을 요청한다. GL capability·추정 attachment 예산은 적용한다. UI 통계는250ms마다 갱신해도 렌더는 제한하지 않는다. 세부 계약은 RENDER_PERFORMANCE.ko.md에 있다. 기기별 전체 장면 성능이나 iPhone Safari 검증을 뜻하지 않는다.

NativeClock은 Vita의 elapsed clamp·이전3개+현재 sample·speed·cap·정수 양자화를 float32 순서로 구현했다. RenderIndependentClock의16667us 기준 누적과 alpha/droppedUs는 웹 이식 정책이며 원작 fixed60Hz의 증명이 아니다. 아직 실제 게임 host에는 연결하지 않았고 pause/resume에서 reset·중단 시간 제외가 필요하다. Steam 생성 경로와 원작 실행 update cadence도 추가 대조해야 한다.

검증: `node tools/verify-p3-local.ts`, `node tools/verify-p3-server-local.ts`(별도 cache/ephemeral port, 기존 사용자 서버를 종료하지 않음), `node tools/research/verify-lin-native.ts`(정확한 Steam EXE hash 요구). 기존 Steam20/Vita11 표본도 새 LIN inspector로 재검증했다.

- dataset.local.json: 사용자 설치 경로. 공개 제외.
- cache/index/: Steam/Vita full index와 SHA-256.
- cache/derived/: PNG/MP4/M4A와 변환 metadata.
- cache/served-v1/: 서버 파생 캐시·변환 근거 metadata·실행 중 lock. 서버 프로세스가 종료된 뒤 다음 실행에서 stale PID lock을 회수한다.
- cache/verification/: 실제 설치본 검사 보고서와 짧은 media clip.
- docs/evidence/: P0/P1 원시 조사 기록·로컬 표본. 공개 제외.

assetId는 platform + 상대 archive 경로 + archive SHA-256 + normalized member 경로로 만든다. 일부 파일명이 Shift-JIS이므로 archiveEncoding을 명시한다. 잘못된 UTF-8을 대체 문자로 숨기지 않는다.

## 다음 작업

1. P3: [LIN_TRANSITION_P3](formats/LIN_TRANSITION_P3.ko.md)를 읽고700E의 명시적 ScriptHost 자원 투영부터 구현한다. context stack/depth·I/O·buffer·객체 수명·owner17개 활성 상태·singleton·flags·전역 풀·두 컨테이너가 필요하다.03F320은 destructor가 아니라17개 객체의 byte+CA1을0으로 만든다. 파일 준비 실패는 기존 상태를 유지하고, 성공 후 확인한 정리·새 frame7 설치를 한 번만 commit하고yield한다. reset mode0과selector19는 반복하지 않는다. 후속e40_000_000은7016/7021 mode2/7036이 필요하다. 대사7001의reveal장벽과700C입력대기를 구분하며7011은context복귀다.
2. 인앱 Chromium의 모델/LIN/미디어 확인은 P3_BROWSER_QA에 기록했다. Firefox/iPhone의 seek·취소·복귀·멀티터치는 별도로 검증한다. 다른 브라우저 결과를 해당 기기의 전체 합격으로 확대하지 않는다. 실제 구간 의존성이 확인되면 scene manifest·분기 prefetch·준비 장벽을 연결한다.
3. 형식 확장: Steam title_bg.btx SHTXFf는 해석한 행 크기보다 payload가 12bytes 부족하여 거부한다. Vita의 일부 untagged SHTX도 미지원. 원작 graphics loader의 근거를 얻기 전 임의 패딩/절단하지 않는다.
4. 최대 크기 자산 메모리·서버 자원 실측, pause 중 장기 자산 pin과 브라우저 자산 수명 관리. UI의 256KiB 범위 읽기만으로 native 미디어 캐시 재사용을 보장하지 않는다.
5. P4 이후: 실제 연속 구간의 이동·조준·전투·충돌·대사·영상 전환·저장/재개, 이후 챕터 확장.

폰트 atlas와 문자열을 읽었지만 glyph mapping·advance·줄바꿈은 미구현이다. 전체 cue/loop·음성 track 언어·영상 종료/스킵 의미도 미완료다. ACB cue0의 정확한 Sequence→Track→TrackEvent→Synth→Waveform→AWB 참조는 formats/AUDIO_PIPELINE.ko.md에 있다.

## IDA 상태

최신 Steam MCP는 qxpq이며 분석 완료(8,407함수)와 기존 EXE hash 일치를 확인했다.700E 추가 근거는 docs/evidence/p3-700e-*.json과 [host 계약](formats/LIN_TRANSITION_P3.ko.md)에 있다. 앞선 Steam iaas/Vita c0yi 분석 완료·hash 일치와 bounded 응답도 보존했다. 그 전 count0 시점과 실행 셀 메모리 소실은 과거 상태다. 새 세션에서는 다시 list한다. Steam dispatchA6EA0/scannerA2B40/lengthtable216600/handlertable2FE4D0(주소에는140000000base), Vita dispatch8106C344. 원작 실행/IDB 변경은 수행하지 않았다.

P0 당시 Steam instance 3yss, Vita 842t였다. 매번 다시 조회한다. P1 list_instances는 성공했으나 analysis_wait(3yss)는 input identity changed or could not be verified로 거부됐다. 반복/우회하지 않았고 IDB·설정·원본을 변경하지 않았다.

Astra 재검토: Steam 7l0q / Vita esa0에서 analysis_wait finished=true, survey hash 일치를 확인했다. Vita sub_810D03A4는 플래그에 따라 port0/1 sceTouchRead를 호출한다(0x810D041A/0x810D0448). 게임 행동 매핑은 미확인. Steam 0x1400B6B40 decompile은 결과 없이 대기를 종료했으므로 정상 완료로 기록하지 않는다. 내부 작업 상태부터 확인하고 요청을 누적하지 않는다.

원작 mount first/last-wins 규칙은 미확인이다. 현재 데이터셋에는 중복 경로가 없어 duplicatePolicy:error로 전 항목을 표현한다. formats/CPK_MOUNT_EVIDENCE.ko.md 참고.

기존 GUI를 재사용하고 list→analysis_wait/status→필요 범위만 분석한다. full hash와 경로는 RESEARCH_FINDINGS.ko.md에 있다. 이전 조사 주소는 의미를 확정한 함수명이 아니라 진입 후보다.

- Steam archive table 0x140301488, 참조 함수 0x1400B6980 / 0x1400B6B40.
- Steam texture 후보 0x1400972D0.
- Vita movie 후보 0x81074CB6, touch import 0x81176928 / 0x81176938.

## 효율과 검증

- 질문 하나→근거→최소 구현→해당 검증→상태 갱신. 전 함수 decompile·전 asset dump·전체 JSON 반복 출력은 피한다.
- 원작 tick을 조사 전 60Hz로 가정하지 않고 TypeScript/WASM에 규칙을 중복 구현하지 않는다.
- raw/media range는 실제 TOC와 index를 대조한 뒤 읽는다. 지원하지 않는 형식/opcode를 조용히 무시하지 않는다.
- 짧은 clip은 전체 영화와 다른 cache key를 쓴다. metadata가 손상되면 파생물을 재검증/생성한다.
- Windows FFmpeg 조기 stdin 종료는 EOF/EPIPE 모두 가능하다. sample 요청 + FFmpeg exit0 + 출력 프로파일 검증 때만 허용한다.
- 실제 iPhone이 없으면 실기기 미검증으로 남긴다. Windows WebKit이나 모바일 화면 크기를 Safari 합격으로 취급하지 않는다.
- 변환 의미가 바뀌면 converter version을 올리고 필요한 검증을 실행한다.

## 추천 후속 프롬프트

README, PROGRESS, P3_FOUNDATION과 LIN_TRANSITION_P3/LIN_RESET_P3/LIN_DIALOGUE_P3/TIMING_NATIVE_P3를 읽고 P3 native 복원을 이어가. IDA를 새로 조회하고700E의 명시적 ScriptHost 자원 투영·준비실패 무변경·한번만commit·yield를 연결해.03F320은17개owner객체의byte+CA1을0으로만들며destructor가아니야. selector2E mode0은 이미 상태변경/yield를 지원하며 mode>0은 미지원이야. 대사host의reveal/advance장벽과7011context복귀를 보존해.0 초기 진단은 원작 새게임이아니야. 렌더 rAF는 제한하지말고 simulation/clock을 분리해.16667us 기준은 이식정책이지 원작 고정tick 근거가아니야. 실제 구간 의존성에서 manifest·분기 prefetch를 도출해.


