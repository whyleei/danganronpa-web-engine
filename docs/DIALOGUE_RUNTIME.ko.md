# 공통 LIN 대사 실행기

2026-11-15. `src/runtime/dialogue-host.ts`는 장면 이름·텍스트 번호에 의존하지 않는 정상 모드 대사 host다. `LinMachine`의 7011 복귀를 가로채지 않는다.

## 연결 계약

1. 공통 LIN host에서 `dialogue.execute(command,vm)`을 호출한다. 지원 명령은7001·700C·7019 mode0/1·7015 및7030 selector0A의 일반 ONESHOT block이다. 다른 효과는 undefined로 다음 host에 전달한다.
2. 시뮬레이션 tick마다 VM을 실행하기 전에 `dialogue.update(nativeDelta,{forceReveal,advance})`를 호출한다. `hold=true`이면 그 tick에서 VM을 호출하지 않는다. reveal 종료/진행 수락 tick도 hold한다.
3. 화면은 `visible`, `speakerId`, `text`, `runs`, `revealing`, `waiting`, `canAdvance`, `revision`을 읽는다. text/runs는 markup을 제거한 표시 값이다. `fullText`는 전체 표시 문자열, `sourceText`는 원본 제어 문자열 포함 값이다.
4. 확인 버튼은 reveal 중 forceReveal, 대기 중 advance를 별도 입력으로 전달한다. 한 edge로 표시 완료와 다음 대사 진행을 동시에 수행하지 않는다.
5. `busy`는 reveal 또는 현재 대사 active 상태다. 이벤트 타임라인의 dialogueBusy callback에 연결한다. `readFlag`는 외부 입력 장치 쿼리를 임의로 고정하지 않는다.
6. 맵 위 ONESHOT은 별도 HUD다. `new DialogueHost({oneShotTicks:decodeDialogueTiming(paramsBytes),onOneShotVoice(entry){...}})`로 설치한다. `currentOneShot.text/runs/speakerId/opacity`를 표시하고, 실제 음성 ended/error를 `completeOneShotVoice(serial,'ended'|'failed')`에 전달한다. oneShotBusy는 일반busy와 분리하며 VM을 대화 대기로 바꾸지 않는다.

## 원작 근거

기존 `formats/LIN_DIALOGUE_P3.ko.md`의 Vita assembly와 Steam 디컴파일을 대조했다. Steam 대상 SHA256 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`. 새 원문은 `evidence/dialogue-runtime/`, 기존 원문은 `evidence/lin-world/`에 있다.

- `09BE30` 7001: text pointer를 선택하고 reveal/active를 모두1로 만든 뒤 yield. `767098>0`이면 원래 명령 PC로 복원한다.
- `A3DB0 → AB620`: reveal 중에는 LIN dispatch를 하지 않는다. `A3530`은 textSpeed `767094=1`을 설치한다. speed>=32일 때 native delta 누적을 기다리고, 일반 문자는 한 번에 하나, 개행과 전각 공백은 같은 호출에서 이어 처리한다. 0속도와 force는 끝까지 표시한다.
- `09CC00` 700C: 별도 진행 장벽과 정상 모드480 timer. `A7050`의 정상 확인 edge가 장벽/active를 지운 뒤에도 그 update에서1을 반환한다. auto/held/skip 경로를 일반 edge와 합치지 않았다.
- `09DA90` 7019: mode1에서640 초기 지연, 정상 window-ready가 아니면 원래 PC에 대기. mode0에서 window와 대사 대기를 닫는다. mode2의 별도 popup/task 경로는 미지원으로 정지한다.
- `09D810` 7015: 값72는 speaker 비활성/-1, 그 외 byte는 native speaker ID로 보존한다.
- `A0F70` 7032의2706/2707/2709는 `116F90` 입력 장치 결과0/1/2 비교다. 대사 활성 flag가 아니므로 이 host에서 반환하지 않는다.
- `09F570 case10 → B2C30`: following701B로 end label을 찾고, block 안7007/7009를 voice/sound metadata로 모은 뒤7001 source를 전체 표시한다. 부모 PC는 end label 뒤로 이동한다. speaker76의 random table은 미지원이다. 최대8개 대사를 보관하고 mode1은 기존 큐를 교체한다.
- `A3530`: ONESHOT 시간은 PARAMS64 첫 배열의+872 값과32×(+928/+932)로 설치된다. 실제 설치본 timing은[296,5760,7680]이다. 텍스트의 newline 수0/1/2로 선택한다.
- `AF2A0`: 초기 duration 동안 native delta를 빼고 음성을 한 번 시작한다. 이후 음성이 재생 중이면 남아 있고, 종료 뒤 alpha4096에서4×delta씩 감소시킨다. 미디어 host가 없거나 error이면 음성 종료를 꾸며내지 않으며 HUD를 pending/failed로 유지한다. 여러 HUD의 원작 slide 위치/동시 transition은 CSS로 완전복원하지 않았다.

## 표시 정책과 남은 범위

CLT 숫자/중첩은 보존하고 sourceColor를 출력한다. 브라우저용 yellow/blue/accent/normal은 CSS 표시 역할이며 원본 palette·glyph metrics·portrait·speaker 이름 테이블의 완전 복원을 의미하지 않는다. UTF16 surrogate pair는 브라우저 표시에서 깨지지 않도록 한 glyph로 묶는 포트 정책이다. 네이티브 한 code unit씩 표시와 비트 단위 동일하지 않다.

Unknown control은 원본 PC에서 정지한다. 자동 진행·스킵·음성 종료·backlog·special mode·native UI task 전체는 아직 미지원이다. 원작 resource speaker ID를 CHARACTER64 ID와 같다고 가정하지 않는다.

검사: reveal/700C/확인 수락의 갱신 분리, force 입력의 이중 진행 방지,640 지연과window-ready 재시도, speed32/개행/공백/CLT, 잘못된 원본 대사의 비변경 정지, ONESHOT sourceblock 소비와 실재 음성 종료 장벽, PARAMS64 relocation/scaling을 검증한다.
