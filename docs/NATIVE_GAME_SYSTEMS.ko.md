# 원작 게임 시스템 복원 — 2026-11-16

최신 후속: [공통 월드·물리 복원](NATIVE_WORLD_PHYSICS.ko.md). 원본 PSM9 충돌 자료, `FB350/F9AF0` body/접촉·발판/단차·중력·가장자리 재시도, camera world query, 공통 `002850/0028A0` 갱신과 `BC380` volume을 추가했다. 기존 이동 커널은 같은 body 누산에 직접 연결한다. Chrome에서 실제 식당/이동 수치/모션을 사용하는 명시적 fixture를60회 갱신했다. 전체258검사 통과. 내부 구조는 브라우저에 맞게 변경할 수 있으며 원작 상태 변화·관찰 가능한 동작을 보존한다. **native boot·player mode·bone/HUD/EV 등 전체 연결은 여전히 미완료다.** 아래216검사·물리 미복원 문장은 이전 상태의 기록이며 현재 범위는 새 문서를 따른다.

현재 목표는 정상 플레이어 시점으로 이동·해킹총 조준/사격·체력 HUD·메뉴·적·대화·실시간 연출을 함께 실행하는 전체 게임이다. 사용자가 기능을 하나씩 설명해야 하는 방식으로 범위를 축소하지 않는다. `ENGINE_RECOVERY_DIRECTION.ko.md`와 `NATIVE_ONLY_RECOVERY.ko.md`의 추정 동작 금지를 유지한다.

**전체 플레이는 아직 미완료다.** `game.html`의 native 의존성 정지는 유지했다. 아래는 구현한 공통 코드와 실제 연결을 구분한 기록이다. 검증용 UI 재생, 모션 실행기 또는 데이터 해독을 전체 장면 플레이로 보고하지 않는다.

## 분석 대상과 코드

Steam IDA `demo`, `game.exe`, image base `140000000`, SHA256 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`. 주소는 이 빌드의 RVA다. 원문은 `evidence/native-motion`, `native-ai`, `native-scene`, `native-dialogue`, `native-player`에 보존했다. 확인한 동작을 문서로만 남기지 않고 다음 공통 모듈에 구현했다.

| 시스템 | 구현 | 원작 경로 | 남은 연결 |
| --- | --- | --- | --- |
| 일반 모션 채널 | `src/runtime/native-motion.ts` | `BC740`, `1014B0`, `101D50`, `101CE0`, `1013D0` | 주/보조 bank 해석, signed-header 분기, bone 보간과 command 소비자 |
| 적 선택/행동 | `ai-selection.ts`, `native-enemy-ai.ts`, `native-ai-sequence.ts`, `native-enemy-motion-tables.ts` | `003C90`→`0363A0`→`03CF00`→행동 생성→`02BFE0`→`02BBB0`→`042EE0/042CF0`→`022B80/BC740` | 실제 감지/판정, 클래스별 override, 경로 이동, 공격·피격·충돌, 나머지 행동 opcode |
| 실시간 연출 | `scene-data.ts`, `event-timeline.ts`, `event-script-session.ts`, `native-event-animation.ts` | `04F010/04ECD0`, `0744E0`, `074980`→`06F830/06F9F0`→`06BB40`→`10BF20/10BAE0` | `7028` 이벤트 mode 전체, DSOMAP/DSOCHR 생성·변환·bank·bone override·정리 owner |
| 대화 | `dialogue-host.ts`, `dialogue-window.ts`, `public/native-dialogue-view.js` | `09D810/09DA90`→`E32F0/E3270/E3340/E33A0`, `07D0F0/07D250`, `0789A0/11E9B0`, 원작 font table/rules | auto/skip/backlog, alternate window, child timeline 전체, UI owner 전체와 인게임 합성 |
| 플레이어 표시/메뉴 진입 | `native-player-presentation.ts`, `scene-data.ts` | `024F60`, `05D620/05D680`, `058770`, `CF840/CFF50/D0490` | 실제 actor·체력 owner, HUD movie symbol/texture binding, 조준 카메라·raycast·발사·코토다마, pause/settings 메뉴 상태 머신 |

## 모션과 적 행동의 의미

PSCa key의 frame, 원본 duration word와 terminal high bit, command bits, 이동 XYZ, parameter20을 보존했다. 무조건 반복하는 미리보기 `MotionPlayer`를 native 실행기로 취급하지 않는다. integer/floating delta, 채널 speed, pause/hold/end flags와 key merge 순서를 복원했다. `9999`는 무기한이며 초나 FPS로 해석하지 않는다. EV 재시작 `101D50`은 일반 요청 `BC740`와 다른 초기값/마스크를 사용한다.

선택 함수의 before/choice/after 행동을 나중에 한꺼번에 실행하면 RNG 소비 순서가 달라진다. `select`에 동기 emit 경로를 추가했다. `0363A0` case11은 난수를 뽑지만 결과를 버리고 command10을 넣는다. queue가 가득 찬 경우에도 이 난수는 소비한다. command queue는64개, history와 signed16 변수는 각각8개다.

`042CF0`의 클래스별/공통 변환표20개, **556개 pair**를 PE와 독립 대조했다. 중복 semantic ID는 첫 항목이 우선이다. 클래스14가19의 뒤쪽을 공유하는 원본 배치를 임의로 정리하지 않는다. 클래스22는35개 정상 행 뒤 sentinel 없이 RTTI가 시작한다. 알려진 행은 구현하고, 미일치 시 원본 메모리의 임의 영역을 복사하거나 다른 적 모션으로 대체하지 않고 정지한다.

`02BFE0`는 LIN과 별도의 int32 단어 실행기다. 모션26..31, 종료 대기11, delay8/9, float timer 대기10, yield2, 종료0/75를 구현했다. `02BBB0`의 같은 모션 재사용/완료 후 재요청, 본체 hold/merge flag와 연결 부품 두 개의 서로 다른 flag 쓰기를 보존했다. 이동/공격 opcode는 아직 미지원이며 정지한다. 전체 전투 AI가 아니다.

실제 EV가 참조한 CHARACTER 이름→ID6(ノーマルモノクマ)→PCHR29(`en00.bnc`)와 `en00_anm.bnc`를 해결해 Wait1 variant2의 semantic40→clip36 요청, native 채널 진행, terminal flag에 따른 대기 해제와 opcode75 도달을 검사했다. 초기 상태와 class0은 감사 도구가 명시한 값이며 native boot/감지 성공으로 계산하지 않는다. 결과는 `cache/verification/native-systems-local.json`이다. 초기 감사에서 CHARACTER5를 적이라고 가정해 `pl02_body_anm.bnc`를 선택했던 오류는 철회했다. 실제 EV의 이름 참조로 해결하도록 도구를 수정했고, 그 이전 실행은 모노쿠마 검증 증거로 사용하지 않는다.

## 플레이어·총·HUD·설정

CHARACTER64 ID1의 실제 부품은 다음과 같다. accessory는18/20의 model과22/24의 bone 쌍이다. 임의의3byte 묶음으로 읽지 않는다.

| 부품 | 모델 | 부착 bone |
| --- | --- | --- |
| 본체 | `pl00_body.bnc` | 본체 |
| 얼굴 | `pl00_ac_face.bnc` | 8 |
| 머리 | `pl00_hair.bnc` | 8 |
| 해킹총 | `pl00_weapon00.bnc` | **31** |
| 팔찌 | `pl00_bangle.bnc` | **58** |

다섯 실제 모델을 모두 decode하고 body/face/hair 모션 bank를 확인했다. 총을 임의 위치에 두거나 총 전용 모션을 만들어 붙이지 않았다. 실제 생성·플레이어 state·pose owner에 연결하는 작업은 남아 있다.

체력은 원작 `p_hp_on_%03d`, 피해/회복 symbol과 label, `CFF50` gauge frame 계산을 구현했다. HP6을 임의 초기값으로 주지 않는다. 원작 health movie5개는 `act_hp_bat`, `act_hp`, `act_bat_gauge`, `act_bat_gauge_red`, `act_bat_pl`이며, 첫 패키지만 language load kind28이고 나머지는27이다. 현재 설치본의 언어 폴더는`ha`다. 폴더명이 곧 모든 배포판의 한국어를 뜻하지는 않는다.

설정 파일은 현재 설치본의 `data/_flash/ha/system_option.pak`이며29프레임과4개 텍스처를 해독했다. 파일의 일부 placement에 additive color가 있어 현재 sampler는 정지한다. 이를 빠뜨린 설정 화면을 활성화하지 않았다. `058770`은 pause/inventory 소유자 `D2F60`의 요청 gate다. 브라우저 설정 팝업으로 대신 구현하면 안 된다. settings 경로는 `DEFC0/DF040`→`E0410`, 실제 descriptor base는`23A810`이다.

후속에서 `FB350`→`F9AF0`의 이동 commit과 camera candidate/world query를 공통 코드로 구현했다. 남은 것은 실제 생성된 actor의 dimensions/flags/소유자 graph, live map transform과 player/camera mode·조준·사격·메뉴 owner 연결이다. 새로운 fixture 검사를 정상 native boot로 계산하지 않는다. `aim_gunsight.btx` 문자열의 발견만으로 플레이어 조준점을 확정하지 않는다.

## 대화와 브라우저 검증

원본 `msg_pl.pak`, `msg_name.pak`, `msg_icon.pak`의 LLFS-v3와 팔레트 텍스처, `chr_name.bnu`, `Font_Rule64.bnd`, 실제 font atlas/Unicode table을 사용한다. 대화창·이름표를 CSS/시스템 폰트로 흉내 내지 않는다. normal text 좌표51,455와 font rule50, 이후 CLT의 원작 rule을 사용한다. Font ID2는 **FontKids**다. 현재 지원하는 대사 rule에서 실제 참조하는 font atlas만 준비하여 다른 font의 선행 전송·디코딩을 줄였다.

UI action header는 표준 SWF가 아닌4byte(opcode byte, length u16+2)다. native owner pump와 렌더를 분리하고, `NativeUiPlayer`가 stop/seek/replay를 실행한다. UI 전체 scheduler를 복원했다는 뜻은 아니다. 같은 화자 ID를 유지해도 창을 닫은 후에는 이름표를 다시 열어야 하는 `09D810/09DA90`의 활성 flag를 수정했다.

브라우저에서 발견한 이름표 잘림을 원문으로 수정했다: `07E8C0`가 name movie의 byte294를1로 설정→`0789A0`가 primitive bit800 설정→`11E9B0`가 **UV만2배**로 변환한다. 화면 geometry를2배로 하면 안 된다. 같은 함수의 texel inset +.8/−.4도 반영했다. `nativeUiTextureRegion`과 전용 회귀 검사가 있다. PAK member 끝의16byte 미만 zero alignment도 픽셀 데이터로 취급하지 않도록 수정했다.

`tools/verify-native-dialogue-browser.ts`는 소유 검증 서버4190이다. 실제 `e00_005_000.lin`의 open/speaker/text/close 명령을 선택해 UI host에 재생하고, 닫은 후 같은 화자로 재열었다. 전체 LIN을 실행하거나 world command를 생략한 성공으로 계산하지 않는다. native boot·3D 배경·오디오·전체 컷신을 검증하지 않는다. 현재 결과: 본문`저, 저기…`, source PC84, 재열기 true, window frame18, name frame11. 이름 전체를 시각 확인했고 page error/console error는0개다.

현재 증거는 `cache/verification/native-dialogue-replay.json/.png`, REA evidence `ev_a8cad4b1d86ed521bea732961d4fdd0bc3280cfc6dbfd06a865f5bb333af6bd0`다. Chrome headless 검증이다. Firefox와 iPhone Safari 실기기는 여전히 미검증이다. 기존 Firefox 조작 경로의 정책 제한을 우회하지 않는다.

## 영상이 아닌 EV 연출

설치본 EV8 **1,166개**는 `EvtMaker` plaintext 구조이며 이 표본에 별도 복호화는 필요하지 않았다. inventory는 `cache/verification/event-animation-inventory.json`이다. `e00_003_000.ev8`에는 맵1개, 캐릭터 track2개(1+3레코드), camera position/target 각2레코드와 MSCRIPT가 있다.

공통80byte와 객체별 binary section을 runtime layout으로 재배치했다. XYZ/보조2값 curve의 constant/two-key/cubic 평가, native easing과 minimum time을 구현했다. DSOCHR body/face/hair/accessory2개 슬롯의 선택 mask·반복/정지·모션 재시작을 구현했다. 특정 bone override가 필요하면 실제 callback을 요구한다. 없을 때0으로 대체하지 않는다.

기존 MSCRIPT clock에 animation setup/initial/before/terminal callback을 연결했다. delta+1, elapsed 계산과 shared gate clamp 순서, freeze, script frame guard를 보존한다. 실제 EV의 모든 decoded animation record에 terminal callback이 도달하는 것을 검사했다. **이 검사는 recording callback이며 맵·캐릭터 owner를 실행한 장면 검사가 아니다.** DSOMAP/DSOCHR 생명주기와 mode7028은 계속 필요하다.

## 다음 실행과 검증

`npm run typecheck`, `npm run build:web`, `npm test`; 실제 설치본 검사는 `node tools/verify-native-systems.ts`, `node tools/research/verify-enemy-motions.ts`, `node tools/research/probe-player-ui.ts`다. 마지막 검사는 성공한 패키지 decode와 미지원 additive color를 함께 기록한다. 현재 지원 한계를 숨겨 모두 성공했다고 계산하지 않는다.

최종 갱신: 타입 검사·웹 빌드·전체 **216개 검사 통과**(`cache/verification/native-systems-tests.log`). 실제 모노쿠마 모션 검사는121 owner update 뒤 opcode75에 도달했다. 소유4174 서버(실행 세션78001)에서 새 runtime 모듈과 대화 backend·game.html의 HTTP200을 확인했다. 별도4190 UI 검증 서버는 검사 뒤 종료했다. 제품 서버4173을 종료하거나 변경하지 않았다. 원작 bootstrap이나 플레이 화면이 완성됐다는 의미는 아니다.

이 작업에서 새 FPS 제한이나 추정 chase/controller/collision fallback은 추가하지 않았다. 전체 장면의 기기별 성능 최적화와 iPhone 재생 검증은 정상 player/world 연결 뒤 필요하다. 다음 작업은 새 진단 페이지 확장 대신 위 플레이어/물리/카메라 owner를 복원하고, 모션 bone 보간·HUD·대화·EV를 공통 메인 루프에 연결하는 것이다.
