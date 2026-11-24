# EV8 MSCRIPT와 LIN 문맥 복원

2026-11-14. 원작 코드와 바이너리를 근거로 공통 실행기를 추가했다. **7028 모드 전환 전체 또는 이벤트 플레이 완료가 아니다.** 기존 game.html의 3D 장면 루프에 이벤트 소유 모드를 설치하는 작업은 남아 있다.

## 근거와 구현

Steam IDA `mnyw`, EXE SHA256 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`. 아래 주소의 원문은 `evidence/lin-world/0x주소_0x주소.c`에 있다. 이번 의미 복원은 Steam 코드 기준이며 Vita에서 같은 이벤트의 시간 동작까지 대조한 것은 아니다.

| 원작 경로 | 복원한 내용 |
| --- | --- |
| CRT `20A9E0` → converter `2EA000` → `32A138` | EV 타입29 `OBJTYP_MSCRIPT`의 실제 converter. vtable+8 `073F40` factory, +16 `072F10` raw 변환. |
| `072F10` → `0721C0`, descriptor `06D440` | EV 배열 record의 C0010000 섹션 [80,6,1]을 runtime88의 [0,80,86]으로 zero-fill/min-copy. LIN 좌표는 +80/+82/+84의 LE16 세 개다. 편집기 CAS 이름으로 파일명을 추측하지 않는다. |
| `04F010` | 각 타임라인 객체의 count/stride/record를 설치하고 초기 callback의 bit20을 설정한다. |
| `086670` → `086F00` → `04ECD0` | 시작 pump는 bit40으로 script dispatch를 억제한다. 매 갱신 tick은 nativeDelta+1, 시간 단위는 프레임당32다. |
| `086E70` → `04ECD0` | 공유 activeCount/progressCount 갱신, freeze와 frame limit, 종료 sample 뒤의 객체 비활성화. native elapsed 계산은 gate counter clamp보다 먼저다. |
| MSCRIPT vtable `212EE8`, +104 `074DA0` | entry index가 증가하고 duration>32일 때 LIN을 호출한다. `318F38` 전역 프레임 guard로 한 native 프레임의 dispatch를 하나로 제한한다. 여러 이벤트는 `EventDispatchClock`을 공유해야 한다. |
| `074DA0` → `A5DC0` | 원본 좌표로 새 owned LIN 문맥을 생성한다. `EventScriptSession`이 공통 LinMachine을 사용하며 borrowed 7036/7011과 합쳐 최대8문맥을 검사한다. work/flag는 문맥 전환 뒤에도 이어진다. |
| `0865D0` → `A4770` | 타임라인 조기 대기의 조건은 **대화 플래그**다. 일반 LIN 또는 영상이 실행 중이라는 이유만으로 정지시키지 않는다. |
| `09EDB0` / 7029 | mode1은 freeze, mode0은 freeze 해제 및 frame limit 해제 요청이다. seek 명령이 아니다. 로컬 EV를 host가 먼저 처리하고, 이벤트 소유 mode1에서만 현재 EV owner fallback을 쓴다. |

`scene-data.ts`가 raw EV record를 읽고, `event-timeline.ts`가 시간을 평가하고, `event-script-session.ts`가 LIN 소유 문맥과 로딩 장벽을 관리한다. 세 모듈 모두 장면 파일명이나 대사 번호에 의존하지 않는다. 미지원 EV 객체가 섞여 있으면 타임라인 생성 전에 거부한다. 미지원 LIN 명령, 준비 실패, script replacement는 원본 PC/오류를 보존하고 정지한다.

## 실제 설치본 검증

`node tools/verify-event-script.ts` → `cache/verification/event-script-local.json`.

- EVENT64 ID68 → `e00_006_000.ev8`, SHA256 `e7bebfca2b55ed8cf39f89758c0684f8df92aacc4f877335244fdea14a6a9e47`.
- MSCRIPT 3 record의 구간은 0–29, 30–59, 60–89. 모두 script 좌표 **[0,6,0]**, gate=1이다.
- 공통 실행기가 `e00_006_000.lin`(SHA256 `dfdf7422a36283070c307ca9ad975f81740ed3babc391fbeb0f906da8e4288bf`)을 요청하고 flag0500 → work6 switch의 borrowed child까지 실행한다.
- 다음 원본 효과는 PC37의 `7008 FF 3C 00` BGM 정지다. 이 검증에는 BGM host를 주지 않았으므로 **여기서 blocked**가 정상 기대값이다. 다음 `7005`는 movie004다. 영상 완료를 가정하거나 BGM을 noop으로 통과시키지 않았다.
- 분석 중 섹션 경계를 눈으로 잘못 읽어 e06_001_000로 설명한 값을 실제 reader 검증으로 정정했다. 최종 구현과 보고서는 [0,6,0]만 사용한다.

상태 입력은 work/flag=0, dialogueBusy=false인 명시적 이벤트 소유 projection이다. native 이벤트 모드 `086FA0`이 work6을0으로 만드는 사실은 확인했지만, 그 모드 진입의 다른 초기화까지 이 projection으로 증명하지 않는다.

## 남은 연결

1. `7028 mode1/11`의 fade 완료 → `BBBF0(1,1,512/2560)` → 이전 owner 정리 → `086C40 phase0/2`의 자원 설치를 공통 게임 모드에 연결한다. 현재 EventScriptSession은 owner가 설치됐다는 계약으로 시작하며 이 단계를 대신하지 않는다.
2. 공통 BGM/영상/대화 host. 특히 event68은 movie004/005 뒤 세 번째 구간에서 BGM11, fade, special work0, 캐릭터·음성·대화 명령으로 이어진다.
3. MSCRIPT 이외 EV 객체와 7028 mode2/3/4, mode1 종료 뒤 `086970`의 원래 LIN 좌표 재진입과 자원 수명을 복원한다.
4. `ENGINE_MAIN_AUDIT.ko.md`에 적힌 actor callback·충돌·animation command 갱신을 렌더와 분리해 설치한다.

회귀 검사는 실제 바이너리 구조 경계, 시작 시 callback 억제, 대화 대기, gate와7029, 전역 프레임 guard, 비동기 로딩 대기, 문맥 복귀/work 유지, 미지원/실패 정지, 늦은 로드 취소를 검사한다. 원본 이벤트가 끝까지 플레이된 것으로 계산하지 않는다.

최종 검사: `npm run typecheck`, `npm run build:web`, `npm test` **126/126 통과**. `verify-lin-world.ts`의 기본/적 checkpoint도 각각 PC1388 boundary를 유지했다. 브라우저 IAB Chromium에서 game.html의 map99/player1/actors17/PC1388/ready=true를 다시 확인했다. 이 브라우저 검사는 기존 3D 경로 회귀이며 새 EV 소유 모드의 브라우저 완주 검사가 아니다. Firefox·iPhone Safari 실기는 이번에 검증하지 않았다.

이 회귀 중 cold-cache에서 texture 준비를 일시에 보내 서버 queue8 한도에 걸리는 HTTP429를 재현했다. `public/asset-client.js`에 준비 동시성4·동일 요청 통합·429 backoff·큐 취소를 추가했다. 서버 한도와 프레임 제한을 늘려 우회하지 않았다. 20개 동시 자산과 실패/취소의 HTTP 계약 검사3개를 추가했다. 브라우저 재실행에서 동일 중단이 사라졌다.
