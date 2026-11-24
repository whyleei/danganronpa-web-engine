# HUD 자원·초기화 복원과 다음 실행 의존성

최신 후속(2026-11-17): [공통 UI boot와 정상 player 게시 복원](UI_BOOT_PLAYER_RECOVERY.ko.md)을 우선 읽는다. 079A90 공통 root/자원/바인딩과060180·022C80을 거쳐024BEA player 게시까지 진행했다. 현재 PC89/state1/player=공통slot0, 중단은060F80 camera다. 활성 actor9/model12/channel13/body3/joint366/motionSet3, UI20/실제texture42. 408검사와 실제CPK·Chromium 검증 통과. 전체 UI frame/render·EV 최종 배치·world update·정상05DB70 exit는 미완료다. 아래 BFEA0/D0BE0 및 state0 기록은 해당 이전 단계의 사실로 보존한다.

2026-11-17. 현재 Steam `game.exe` SHA-256은 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`이다. IDA `demo`의 입력 해시와 어셈블리를 확인했다. 중간 identity 오류 이후 재연결도 확인했다. 아래 주소는 이 실행 파일의 RVA다. Vita HUD 동등성, 전체079A90, 정상 플레이어 진입 완료를 검증한 기록이 아니다.

## 불일치의 원인

`act_hp_bat.pak`을 잘못 골랐거나 PAK에서 이미지를 빠뜨렸다고 볼 근거는 없다. **PAK에 든 이미지 수, LLFS 선언 수, HUD가 읽는 테이블 위치가 서로 다르다.** 원본 코드도 한 행짜리 테이블의 바로 다음 word를 읽는다.

| 실제 CPK 경로 | PAK 이미지 | LLFS 선언 | 원작07E420의 텍스처 행 |
|---|---:|---:|---:|
| `data/_flash/ha/act_hp_bat.pak` | 1 | 4 | 1 |
| `data/_flash/act_hp.pak` | 0 | 6 | 6 |
| `data/_flash/act_bat_gauge.pak` | 0 | 1 | 1 |
| `data/_flash/act_bat_gauge_red.pak` | 0 | 1 | 1 |
| `data/_flash/act_bat_pl.pak` | 3 | 3 | 3 |

전체 체력 자원의 실제 이미지 소유 수는 **4개**다. 다른 UI의 이미지 없는 LLFS는 CF460에서 첫 자원의 atlas를 빌린다. 같은 atlas를 참조한다고 이미지 소유 수를 늘리지 않는다.

1. **경로 결정:** `CFED0 →080190 →B6C20`. 상수237C10의 첫 파일은 kind28이고, B6C20은 언어 byte를 더한다. 언어3에서는 table301320의 kind31 `_flash/ha/`가 된다. 나머지는 고정 kind27 `_flash/`다. `nativeFlashResourcePath`에 이 구분을 구현했다. 현재 검증의 언어3은 명시한 fixture이며, 전체 settings boot를 실행했다는 뜻은 아니다.
2. **CPK:** `B6B40 →10D930 →10CEF0 →10CF80/10D190`은 table301488의 `ha/a1.cpk`부터 `a5.cpk`까지 순서대로 bind 완료를 기다린다. priority 입력234B04의 다섯 byte는 모두0이다. `1DD004`가 binder+32에 값을 쓰고 `1DF9A0`가 비교·재연결한다. 일반 파일 조회는 `10DDC0/10DA40 →1DC784`의 공통 binder804278과 완성된 경로를 사용한다. `1DC784`에는 binder 조회 실패 후 일반 파일 경로 처리도 있다. 이 fallback이나 동률 우선순위를 전부 이식했다는 뜻은 아니다.
3. **실제 선택 검증:** 다섯 CPK의 현재 TOC **7,841개**를 다시 읽어 인덱스의 offset/크기/압축 정보와 대조했다. 대소문자를 접어도 중복0개다. `act_hp_bat.pak` 후보는 `ha/a1.cpk`의 위 경로 하나뿐이다. 현재 자료에서는 CPK 간 우선순위가 이 파일의 이미지 수를 바꿀 수 없다. 파일 SHA-256은 `02be7476c09183ac14b60c474359b0113bb33148cd13401bf343350c78b7e979`이다.
4. **PAK:** 기존 `nativeUiPak`과 원작079420/0793D0/079450을 대조했다. 해당 PAK은 LLFS와 SHTXFS, 총2개 member다. LLFS는22,592바이트이며 atlas는1024×64다. 별도 이미지가 숨어 있는 형식으로 해석하지 않았다.
5. **컴파일:** `07FD90@07FEA3`의 `lea r8d,[rbx-1]`가 물리 이미지 수1을 `07F0F0`의 세 번째 인수로 전달한다. 디컴파일된 호출의 인수가 생략되어 있으므로 ASM 확인이 필요하다. `07F0F0@07F1E2`는 resource+40에 이 값을 쓴다. `07E420@07E58C`는 값이FFFF일 때만 LLFS 선언 수로 대체하고, `07E5B5`에서 **10바이트 한 행**을 할당한다. 선언4로 확장하면 원작과 달라진다.
6. **HUD 참조:** `CF460@CF4E1`은 table+0, `CF4E4`는 **table+10**을 signed word로 읽는다. 후자는 두 번째 유효 이미지가 아니다. `115440`은 tag<30 또는 강제 pool일 때 FC4A0을 사용한다. `FC4A0@FC5DF..FC61A`는 요청 크기 바로 뒤에 `30A390 →23EF08`의 **`mem_chk!`** 8바이트를 쓴다. 따라서 이 경로의 읽기 값은 `0x656D`다.
7. **해당 할당 경로:** 새 게임의 mode1 진입은 `BBE10`의 program!=0, transition flags&600==0 조건에서 `003170 →115500(29)`를 실행한 뒤 table3018E8의 `086230 →085C10 →085C70 →079A90`으로 이어진다. `085350`의 이전 기본 tag32와 구분한다. 회귀 harness는 전체 mode boot를 실행하지 않으므로 **이 호출 근거에서 나온 tag29를 명시적으로 제공한다.** tag32의115520 경로에는 같은 tail 보장이 없다.

구현은 한 행과 실제 이미지 하나를 유지한다. `readTextureWord`는 입증된 pool 할당에서만 guard word를 읽고, 그 값을 이름별 설정에 그대로 보존한다. **텍스처25965를 생성하거나 slot1을 slot0으로 바꾸지 않는다.** 인접 메모리를 알 수 없는 정책에서는 오류로 중단하고 준비한 자원을 해제한다. `textureSlot(1)`은 계속 범위 오류다. 이는 일반 네이티브 heap을 에뮬레이션한 구현이 아니라 확인된 tail 읽기만 재현한 것이다. 이 값이 이후 표시 경로에서 어떻게 처리되는지는 native renderer 의존성이며, 모든 캐릭터·체력 모드의 표시 동등성은 미검증이다.

주요 원문은 [texture-count-asm.txt](evidence/hud-boot-recovery/texture-count-asm.txt), 같은 디렉터리의07FD90/07F0F0/07E420/CF460/115440/FC4A0/003170/BBE10 원문과 [원본085C70](evidence/lin-audit-20261116/0x140085C70_0x140085C70.c)이다. CPK 조회·bind 함수도 같은 증거 디렉터리에 보존했다.

## 실제 구현과 소유권

- `src/runtime/native-ui-resource.ts`: 기존 LLFS/PAK decoder를 재사용한다. resource296, clip216, shape148, texture binding10, name cache48의 동일 저장소를 컴파일·갱신한다. handles1..59와 UI texture slots12..203을 한 `NativeUiResources`가 소유한다. character204..395 fallback은 아직 명시적 중단이며 기존 character cache에 별도 텍스처를 중복 등록하지 않는다.
- `NativeHealthHud`: CFA80의 실제80-byte root와 CFED0의5개 handle을 등록한다. CF460의67개 이름별 texture/UV 설정, 심장6개 확장, UV 배수·순서·표시·scale를 반영한다. beta scale은 ASM의 **1001/1000**이다. D0BE0은 이 root를 직접 사용한다. BECC0의 D03B0/CFB10과 CF940/CFD00, BF590의 D00B0/D0460/CFF50에서 현재 hero/no-partner 경로까지 연결했다. 최대 심장09A2E0과 최대 배터리09A280의 PARAMS 위치·skill bits를 분리했다. 없는 skill 자료는 성공값으로 대체하지 않는다. CF840 표시 변경은 기존 `nativeHealthHudVisibility`를 재사용한다.
- `seekLabel`: 080490/084C50의 reset 후07EBD0처럼 이전 frame의26/28을 재생한다. main timeline의 clip 생성084ED0·행렬084D20, 사각형 그룹 교체081F30·행렬081E70·색081D50/081DE0, 제거07E310/083CA0을 동일 버퍼에 적용한다. Action을 과거 frame까지 실행하지 않는다. 이름 설정은 생성되는 실제 clip에 복사된다. 별도의 `NativeUiPlayer` 실행 객체나 외부의 성공 replay callback을 만들지 않는다. **child placement0841F0 및 일반 frame pump/render는 미완료**다.
- 084DE0은 ASM에서 frame 첫 tag의 ID/길이를 캐시한다. 이를 평범한 가변 길이 tag 순회로 바꾸지 않았다. [child-shape-count-asm.txt](evidence/hud-boot-recovery/child-shape-count-asm.txt)와 혼합 tag 반례를 추가했다.
- 기존 canonical `NativeScriptContexts`, `NativeContextCommands`, actor/model/body pool 및 player task owner를 유지한다. Node와 브라우저의 정상7026은 같은 state-entry/health owner를 사용한다. HUD 준비가 state1 성공이나 player 게시를 대신하지 않는다.

UI 준비는 직렬화하고 준비 중 레코드와 완료 레코드를 구분한다. 실패·해제 도중 돌아온 이미지도 한 번만 닫으며, 이미 존재하는 다른 UI handle은 유지한다. 해제 시 실제 texture reference와 binding을 해제하고 child/name 저장소를 내려놓는다. 이것은 **부분 초기화 취소와 강제07F850 해제**이며, 보호된 전역 handle 정책·일반05DB70 상태 종료·전체07F540 종료를 완성한 것은 아니다.

## 이어서 복원한 공통 자료와 디코더 오류

`077690@077EDB →B4640("FlashTexUV64.BND")`가7EC208/7EC218/7EC228을 만든다. 새 `NativeFlashTable`은 원본 bytes를 빌려 UV119개와24-byte binding484개, 세 번째 구역의 위치·수185를 읽는다. **세 번째 구역의 실행 의미는 미복원**이다. `bindNativeMainHudTextures`는079A90의079B46..079C1E에 해당하는 **앞153행만** 처리한다. null1개를 제외한152개 참조를 기존 UI owner에 연결했다.

213B30의 실제7개 PAK을 같은 UI owner에 추가해 이 부품을 별도로 검증했다. 이는 이전 CDBE0/CDC30, D1B90/D1BD0, F5B00/F5B50 및079A90의 후속 inlined 초기화를 생략한 **분리된 연결 검사**이며, 정상 게임 실행에서 BFEA0를 통과한 증거가 아니다. 실제 `act_ktdm.pak`은 LLFS 선언34, 이미지/행10개다. 다른 파일에서도 두 수가 다르므로 하나로 강제하지 않는다.

이 과정에서 기존 UI decoder의 두 문제를 고쳤다. `127ED0`은 `FS/FF`를 DXGI87(BGRA), `Fs/Ff`를 DXGI28(RGBA)로 사용한다. 기존 코드는FS를RGBA로 복사했고 FF를 거부했다. 기존 decoder를 확장하여 browser RGBA로 변환하고, 직접색 FF/Ff 및 크기 exponent를 처리했다. [ui-texture-formats-asm.txt](evidence/hud-boot-recovery/ui-texture-formats-asm.txt)에 근거를 보존했다. 잘못된 색 순서를 전제한 기존 합성 테스트의 기대값도 수정했다. 선택적인127BF0 palette effect는 별도 상태이며 아직 연결하지 않았다.

45,438,908바이트인 탄종 PAK을 검증하기 위해 **로컬 검증 reader의 해당 호출만**128MiB 상한을 사용한다. 기본32MiB와 서버 정책은 일괄 확대하지 않았다. 이 큰 PAK 전체를 모바일에 보내는 제품 경로를 완성한 것은 아니다. 실제 boot 연결 시 기존 서버 변환·캐시와 PAK별 이미지 전달을 결합해야 한다.

## 검증 결과와 한계

- 기존366개와 추가19개, **전체385개 테스트 통과**, skip0. 타입 검사·웹 빌드 통과. 추가 검사는 실제 수 구분, 미확인 인접 메모리 거부, 이미지 준비 실패, 늦은 완료, handle 재사용, HUD 취소, 무관한 UI 보존, reference 해제, signed16 overflow, 첫 tag stride,153행 경계와 색 순서를 포함한다.
- `node tools/verify-native-hud-runtime.ts`: 실제 다섯 CPK TOC·체력5 PAK·공통 BND·후속7 PAK 검증. 정상 체력 이미지4개, 분리된 main binding152개, 실패 경로까지 포함한 실제 image 준비 결과38개를 중복 없이 해제했다. [결과](../cache/verification/native-hud-runtime.json).
- `node tools/verify-scene-activation-runtime.ts`: 첫 e00 사전 실행/재로드 → 맵101 → e40 사전 실행/재로드 → **정상7026@89 `[635,50,1]`** → 공통 actor5/model8/channel9/body2/joint351 → 실제 health root·배치 재생·체력·배터리 갱신 → **BFEA0 필수 중단**. stateId0, player=null, PC89 유지. [결과](../cache/verification/scene-activation-runtime.json). 별도의 최종 EV 배치 부품 검사를 VM 성공으로 계산하지 않는다.
- Chromium157의 같은 실행 검사 pass, page/console error0, HTTP 실패0, teardown=true. [결과](../cache/verification/hud-browser-final.json). 공통 UI decoder 변경으로 기존 대화도 실제 한국어 LIN의 열기→닫기→같은 화자로 다시 열기를 검사했다. window18/name11, 오류0. [결과](../cache/verification/hud-dialogue-browser.json), [화면](../cache/verification/hud-dialogue-browser.png).
- 브라우저 실행 검사는 명시된 fixture를 사용한 공통 실행 연결 검사다. screenshot이나 테스트 통과는 네이티브 HUD의 픽셀·시간 동등성을 뜻하지 않는다. Firefox/iPhone Safari, 일반 UI animation pump·renderer, 전체 boot·게임·모든 opcode 동등성은 이번에 검증하지 않았다. `game.html`의 native 의존성 중단을 유지한다.

## 다음 중단과 우선순위

현재 실제 VM 중단은 **`Native BFEA0 kotodama UI owner unavailable`**다. BF590은 equipment 생성이 아니라 health/battery refresh이며 이번에 현재 경로를 통과했다.

1. **079A90의 공통 boot 등록을 이어 복원한다.** 먼저 CDBE0/CDC30(56-byte786720 root, PAK3개와 `act_jeno_01fever.bct`), D1B90/D1BD0(16-byte786860 root/level-up), F5B00/F5B50(88-byte786A20 root/PAK4개/UV)를 같은 owner로 연결한다. 그런 다음213B30의7개 자원, 구현한153행 binder와 후속 UV·입력 장치별 설정·상태 초기화를 순서대로 실행한다. main handle만 임의로 생성해079A90 완료로 게시하지 않는다.
2. **060180@0608C7의 BFEA0 →C07B0**, BF5C0/C1020/BE560/CF840를 복원한다. 공통 FlashTexUV64 자료는 준비되었지만 byte2FCF68,3366D0 handle군,786608/614 등의 실제 boot 상태가 필요하다. C07B0의05E390 소지/해금 조회,080780 색 설정, 실제 label seek와 child/frame owner를 이어 추적한다. 입력을 임의의 true나 빈 handle로 채우지 않는다.
3. 이후060180의035010,033D40/032350 weapon/bone 상태,022C80 motion bank,060F80 camera 및024BEA player 게시로 이어간다. 일반 state exit05DB70·장면 전환과 취소의 수명을 함께 검증한다.

소유 로컬 서버는4174(세션15592), 사용자4173은 변경하지 않았다. 대화 검사용4190은 검사 뒤 종료했다. opcode 분류(local13/partial27/unimplemented40)는 이번 UI 부품 복원만으로 상향하지 않는다.
