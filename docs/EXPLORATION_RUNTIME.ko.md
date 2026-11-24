# 이동·대사·원작 상호작용 연결

**과거 기록 — 실행 경로 철회(2026-11-15):** 사용자 지시에 따라 아래의 추정 카메라·입력·geometry 충돌·NPC 준비 adapter를 기본 실행에서 제거했다. 현재 game.html은 native 필수 의존성 미복원으로 정지한다. 아래 화면/이동 성공 수치를 현재 원작 재구현 완료 증거로 사용하지 않는다. [현재 지침](NATIVE_ONLY_RECOVERY.ko.md), [이동 감사](PLAYER_CONTROL.ko.md)를 우선한다. 검증된 LIN/음성/대사 모듈은 보존한다.

2026-11-15. 기존 `game.html`을 공통 시뮬레이션으로 연결했다. 독립 자산 표시 화면을 추가하지 않았다. **전체 새 게임, 전투·AI 또는 모든 물체의 사용 기능이 완성됐다는 뜻은 아니다.**

## 실행과 실제 확인

로컬 서버에서 `/game.html` → **플레이**. WASD/방향키로 플레이어 이동, Shift로 달리기, 드래그로 시점, E/Space/Enter로 사용 또는 대사 확인. touch 환경에는 이동 스틱과 사용 버튼이 있고 gamepad axes/버튼 입력도 받는다. 렌더는 기존 uncapped rAF와 적응 해상도를 유지한다. 시뮬레이션이 위치·충돌·script·모션을 갱신하고 렌더는 그 상태를 표시한다.

- Chromium157 실제 브라우저 키 입력24회를 수행했다. player1이 `[-12.37477,-7.17876,0]`에서 `[-12.37477,-6.20654,0]`으로 이동했으며 입력 sample에서 원본 walk clip7, 정지 후 idle1을 확인했다. 바닥 grounded=true, game error 없음. `cache/verification/playable-movement.json`, `playable-movement-0.png`.
- `/game.html?checkpoint=dialogue`는 명시적인 **대사 분기 QA 상태**다. 맵과 배우를 원본 LIN으로 생성한 뒤 첫 적1명이 처치된 진단 상태(work7=0/work8=15/work12=5)를 투입한다. 처치를 구현했다고 주장하지 않는다. 실제 RECT50/1 → 같은 LIN의 PC643 → selector0A source block → 한국어 `이 총… 대단해…!`와 실제 voice0/0/17을 재생했다. 실제 AudioBufferSource 종료로 voiceState=ended가 됐고 HUD fade-out 및 원래 PC1388 복귀를 확인했다. `playable-dialogue.json`.
- 기본 이동 상태도 전체 native boot가 아니다. 기존 진입 계약을 확대해 work4=102/work7=1/work8=13/work12=6으로 원본 맵99·플레이어·적6·장식16개를 생성한다. work7=1은 스토리 진행을 보류하는 명시 상태다. 렌더가 scene을 수동 조립하거나 미지원 명령을 건너뛴 것이 아니다.
- 자동 스토리 경로 `checkpoint=intro`는 별도 미완료다. 7028 mode1 진입·원본 영상 전달 adapter는 연결했지만 전체 owner 수명·다른 EV 객체와 후속 명령까지 검증하지 못했다. 전체 스토리 진행 성공으로 계산하지 않는다.
- Firefox는 설치된 실제 브라우저로 확인을 시도했지만 Windows Computer Use 도구가 **브라우저 URL 정책 검증 미지원**을 이유로 접근을 차단했다. 우회하지 않았다. Firefox·iPhone Safari 실기 성공을 주장하지 않는다.

## 공통 코드와 근거

| 시스템 | 구현/원작 근거 |
| --- | --- |
| 이동·걷기/달리기 | `player-controller.ts`, [PLAYER_CONTROL](PLAYER_CONTROL.ko.md). CHARACTER64의 원본 속도·응답 필드, 0239D0 변환, idle1/walk7/run15. 실제 코마루 bank의 세 clip 검사. |
| 맵 접촉 | 동일 모듈의 MapCollision. 공간 격자·벽 sweep/sliding·바닥/경사/단차/낭떠러지. **렌더 geometry를 사용하는 명시적 port fallback**으로 native hidden collision·동적 판정은 남음. |
| 일반 대사 | `dialogue-host.ts`, [DIALOGUE_RUNTIME](DIALOGUE_RUNTIME.ko.md). 7001 reveal → 별도700C 대기 → 입력 수락 update를 소비 → 다음 update 재개. 화자/창·CLT 처리. 초상화·원작 glyph 전체는 남음. |
| 맵 HUD 대사 | 7030 selector0A/B2C30의 원본 inline voice/text block을 파싱하고 label 뒤로 진행. 일반 대사/700C로 바꾸지 않는다. 실제 음성 종료 전에는 완료로 위장하지 않음. |
| 음성/BGM/효과음 | `/api/sound`, `server/sound-cues.ts`, `game-sound.js`. SOUND64 → ACB Cue/Sequence/Track/Synth → AWB wave. 짧은 음성은 native AudioContext, 긴 media는 HTML/range. JP 음성 선택은 명시적 현재 adapter 정책이며 text locale과 독립. CRI parameter bytes는 보존하지만 DSP 전체는 미적용. HTML BGM loop timing은 sample 정밀 seamless 보장이 아님. |
| 영역 상호작용 | `world-interaction.ts`: 원본 EVENT flags&4, RECT00 ↔ LIN7023/7024의 entryPC. 현재 식당에서 진짜 자동 영역 callback을 실행함. |
| NPC 사용 | 같은 모듈의 실제702D 등록 → native 접근/방향 판정, `actor-use.ts` 준비/15 old-counter/단발 borrowed call/복귀/cooldown3840. E 버튼은 등록된 실제 사용 대상에서만 활성화. |
| 문맥·대기 | `world-script-runner.ts`: owned7010 파일 call/return과 borrowed 영역/NPC/switch 문맥을 합해 최대8개. `ScriptDelayHost`의 work0 countdown와 work3 text speed. 미지원 live700E 전환은 정지. |
| fade/게임 상태 | `fade.ts`: 실제 PARAMS palette와 양방향 fade. `gameplay-host.ts`: 원본 selector13 입력 잠금/해제, selector21 timer/work24, 실제 음성 대기99·BGM 비동기 준비. |

사용 시 플레이어를 향하게 하는 root adapter는 CHARACTER의 turn response와 idle motion을 사용한다. native 전체 player action/camera animation의 준비 신호를 완전 복원했다고 말하지 않는다. NPC class의 필수 activation 계약과 renderer의 표시 정책은 [WORLD_INTERACTION](WORLD_INTERACTION.ko.md)에 구분했다.

## 물체 사용의 현재 범위

식당 원본에는 클릭 대상702D가 없다. 시체·선풍기·벽16개는 이 파일의 사용 대상이 아니므로 임의의 대사나 아이템 효과를 붙이지 않았다. 여기서 확인한 대사는 원작 방 영역의 스토리/처치 반응이다.

실제 NPC 사용 등록은 한국어 e52_004_001의 rescue 남자/여자와 원작 debug e99_000_001의 모노쿠마키즈 데이터로 검사했다. 원본 debug NPC의 대사12와 같은 명령 구조를 actual DialogueHost에 연결한 회귀 검사는 사용→준비→대사 reveal→확인→창 닫기→7011 복귀까지 통과한다. **해당 다른 맵의 전체 브라우저 진입을 완료했다는 뜻은 아니다.** 그 LIN 앞부분의703D/7041/7045–49 등 미지원 객체 등록을 noop으로 통과시키지 않았다. 실제 물체 수집·파괴·문 상태와 인벤토리 등은 각각의 native handler 의존성을 이어 복원해야 한다.

## 실검증에서 고친 음성 오류

짧은 표본만 변환했을 때 드러나지 않았던 full voice 문제가 있었다. AWB의 다음 offset까지의 범위에는 alignment padding이 들어갈 수 있다. 이전 코드는 이를 HCA의 추가 packet으로 보내 FFmpeg의 strict decoding이 실패했다. `audio.ts`는 HCA header+declared frame count×frame size까지만 공급하며 손상 검사 옵션은 유지한다. 캐시 converter를 v4로 올려 구형 파생물을 재사용하지 않는다.

`node tools/verify-game-voice.ts`: source cue1517/wave4118 전체를 읽고 AAC mono48k 출력과 browser actual ended까지 확인했다. 선택 payload32,491bytes만 공급하며 전체 AWB를 메모리에 올리지 않는다. AAC 출력 duration2.026667초, ACB 원본2.006833초로 codec padding 차이도 기록했다. `cache/verification/game-voice-local.json`.

검증: 타입 검사, 웹 빌드, **159/159 tests 통과**. 이동/충돌5, 대사8, 영역/NPC 사용8, owned/borrowed 파일문맥4, sound cue3, HCA payload 경계, game sound 대기·timer 및 fade 역방향 검사를 포함한다. 입력·렌더·폰트·음성·충돌 전체의 원작 일치나 전체 게임 플레이 완료를 의미하지 않는다.
