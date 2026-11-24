# 원작 시간 누적과 렌더 주기 — P3

작성: 2026-11-13. Vita IDA의 정적 코드에서 delta를 쓰는 두 위치를 찾았다. 원시 근거는 `docs/evidence/p3-reset-vita-2026-11-13.json`에 있다. Steam 시간 생성 경로와 실제 실행 결과는 별도 교차 검증이 필요하다.

## 확인한 시간 입력

동적 생성 함수`810CE656`은`sceKernelGetProcessTimeWide`를 호출한다. 이 clock이 microsecond 단위라는 것은 VitaSDK의 process-time Core 선언과, 같은 Wide 함수를 performance counter로 사용하면서 frequency를1,000,000으로 선언한 SDL의 Vita backend로 대조했다. Wide 자체의 VitaSDK 주석은 단위를 생략하므로 두 자료의 범위를 구분한다. [VitaSDK processmgr header](https://raw.githubusercontent.com/vitasdk/vita-headers/master/include/psp2/kernel/processmgr.h), [SDL 공식 Vita timer 구현](https://raw.githubusercontent.com/libsdl-org/SDL/SDL2/src/timer/vita/SDL_systimer.c).

원작에서 timer들이 읽는 정수 delta는`813181E0`다. 초기화 시 쓰기는`810BF900`, 매 update 재계산은`810CE8CC`다. exact data-xref의 store를 조사한 결과이며, 임의 base-register alias를 통한 모든 write가 없다는 증명은 아니다.

## 생성 공식

세 개의 이전 elapsed sample을 float32로 저장한다.

| 주소 | 역할 |
| --- | --- |
| 811F834C | h0, 가장 최근 sample |
| 811F8350 | h1 |
| 811F8354 | h2, 가장 오래된 sample |
| 8131813A | signed16 speed tuning 값 |
| 8119415C bit0 | normalized delta의 cap 선택 |

현재 sample을 포함한 **4개 구간**의 moving window다. 원작 history 저장소가4개인 것은 아니다. 함수의 frame counter가0인 분기에서는 h0/h1/h2를 모두16667.0으로 준비한다.

`f32`는 각 연산 뒤 float32 반올림, `trunc`는0방향 정수 변환이다. 정상적인 순방향 clock 입력의 동작은 다음과 같다.

```text
dt = clamp(signedLow32(now - previous), 1667, 66668)
sum = f32(f32(f32(h0 + h1) + h2) + f32(dt))
sum = f32(trunc(sum))
normalized = f32(sum / f32(66668))
[h0,h1,h2] = [f32(dt), oldH0, oldH1]

if signedSpeed != 128:
    factor = f32(signedSpeed * f32(1/128))
    normalized = f32(factor * normalized)
normalized = min(normalized, capBit ? f32(3) : f32(6))
units = trunc(f32(f32(normalized * f32(32)) + f32(0.5)))
```

관측한 순서는 elapsed clamp →4개 합 → 정수화·float32 재변환 → normalization → speed → upper cap →32배 양자화다. speed 뒤에 cap을 적용하며 별도의 lower cap은 찾지 못했다. speed의 native 읽기는 signed16이므로 전체 이식이 아닌 최소 구현이 음수 speed를 지원하지 않는다면 조용히0으로 바꾸지 말고 지원 범위 오류로 처리한다.

16667us가 계속 들어오고 speed128이면 delta는32다.33334us가 계속 들어오면64다. timer에480을 쓰는 코드를 무조건480ms로 해석할 수 없는 이유다. 기본 단위 관계는 약32units/16667us지만 위 clamp·평균·양자화로 실제 구간별 결과가 달라진다.

## 초기화와 경계

- 초기 clock 설정 함수`810BF824`는 조건에 따라 정수 delta를32 또는39로 설정하고 float 정규화값을delta/32로 저장한다. 이 초기값 선택의 설정 의미는 아직 미확인이다.
- 동적 clock 함수의 첫 호출에서는 이전 process time을 현재 시각으로 맞춘 뒤 차이를 계산한다. 따라서 그 호출의 raw elapsed0이1667로 clamp되며, 나머지3개16667 history와 합쳐 첫 동적 값은25가 된다. caller가 elapsed sample만 주는 순수 모델은 이 bootstrap을 시간 입력 adapter와 구분한다.
- 원작은 low32 차이를 사용한다. 긴 중단이나 역행한 시각을 웹에서 그대로 주는 정책은 별도로 결정해야 한다. pause/resume 시 중단 시간을 흘려 게임이 진행되지 않도록 준비/정지 장벽과 clock adapter를 함께 설계한다.
- float32 연산과 정수 양자화를 생략하면 경계에서 원작과 다른 값이 나올 수 있다. ARM의 VMLA를 웹 구현에서 임의의 double 연산 하나로 합치지 않는다.

## 무제한 렌더링과 게임 진행의 관계

렌더 횟수를 game tick으로 그대로 세지 않는다. 프레임 표시를 제한하지 않더라도 게임 timer는 경과 시간과 위 native 단위를 기준으로 진행해야 한다. 브라우저 FPS가 높아져 대사·전투가 빨라지는 구현은 이 공식과 다르다.

다만 원작의 정수 delta 자체도 sample마다 양자화한다. 원래와 다른 임의 update cadence에 공식을 적용하면 작은 누적 오차가 생길 수 있으므로, render callback 주기와 native update cadence를 분리하는 정책은 실제 원작 실행의 update 빈도와 함께 비교해야 한다. 이번 정적 공식만으로 모든 주사율에서 게임 동작이 일치한다고 보장하지 않는다.

## 구현한 순수 모델과 이식 정책

`src/runtime/native-clock.ts`의 NativeClock은 위 연산 순서와 float32 반올림을 구현한다. 입력 elapsed는0..INT32_MAX 정수 microseconds, speed는0..32767만 지원한다. extendedCap=false는3,true는6을 선택한다. reset은 세 history를16667로 되돌리며 첫 process-clock bootstrap은 caller가 명시적 elapsed0으로 전달한다.

RenderIndependentClock은16667us 기준 quantum을 누적하고 simulation callback에 native delta를 전달한다. 이는 웹 이식 정책이며 원작의 고정 tick을 입증한 결과가 아니다. 렌더링은 별도의 모든 rAF에서 이전/현재 상태를 alpha로 보간하도록 설계한다. 실제 게임 host 연결과 보간은 아직 구현하지 않았다.

기본 catch-up은 호출당8step이다. 넘는 정수 quantum만 droppedUs로 보고하고 보간용 나머지는 남긴다. host는 rounded absolute timestamp의 차이를 전달해야 하며, pause/resume에는 reset과 이전 timestamp 폐기가 필요하다. callback 내부의 reset/재귀 advance는 거부하고, callback 예외는 현재 step을 소비한 채 남은 시간을 보존한다.

7개 clock 검사가 통과했다.60/120/144/240Hz의1초 absolute timeline은 모두59완료 step과16647us 나머지,1888native units로 같았다. 렌더 프레임 수를59개로 제한한다는 뜻은 아니다.16667us quantum이1/60초보다 조금 크므로 나머지를 버리거나 매초 강제로60step으로 맞추지 않는다.
