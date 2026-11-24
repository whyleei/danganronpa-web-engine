# P3 첫 실행 기반

후속 구현: [ScriptSession/전환 host](SESSION_RUNTIME_P3.ko.md)는 빈 소유 자원 투영에서700E를 실행해 실제 후속 LIN까지 이어간다. 아래의700E 차단은 기본 단일 파일 진단에 해당한다. 실제 초기 상태/live 자원·palette·7021 mode2는 미완료다.

갱신: 2026-11-13. LIN 구조 파서·부분 실행부와 좁은 BNC geometry 경로를 구현했다. 전체 시작 장면, 대사 UI, 전투·카메라·애니메이션은 아직 실행되지 않는다.

재연결 후 [초기화 조사](formats/LIN_BOOT_P3.ko.md), [reset·전환 조사](formats/LIN_RESET_P3.ko.md), [대사 수명 조사](formats/LIN_DIALOGUE_P3.ko.md)를 추가했다. selector19 슬롯 효과와 selector2E의 mode0 상태 변경·yield를 구현했다. 현재 다음 차단은700E의 context·world 자원 전환이다.

## 화면에서 확인하기

실행 중인 서버를 종료한 뒤 `npm start`로 다시 시작한다. 새 `prestart`가 `npm run build:web`을 실행해 브라우저용 LIN 모듈을 `dist/web`에 만든다. 개발 도구가 없으면 먼저 `npm ci`를 실행한다. Linux 배포도 같은 빌드 산출물을 준비하면 된다. 직접 `node src/server.ts`로 실행할 때에는 `build:web`을 먼저 실행해야 LIN 확인 화면이 동작한다.

- `en00_helmet.bnc` 검색 → 선택 → 자산 준비: 지원한 실제 모델의 삼각형을 WebGL2 선으로 확인하고 드래그로 회전한다. 자동 회전과 자동 화질·원본 배율·고화질을 선택할 수 있다. 화면용 카메라로 file-local 좌표를 바라보며 원본 위치를 바꿔 저장하지 않는다. UV·재질·골격·애니메이션은 아직 복원하지 않아 사용하지 않는다.
- `e00_000_000.lin` 검색 → 선택 → 자산 준비: 원작 명령의 구조와 부분 실행 진단을 표시한다. **진단의 명시적 work/flag/chaser/nativeBoot=0 상태는 원작 새 게임 상태라는 주장이 아니다.** 첫 실행은1,042번째 명령인7030/2E를 처리한 뒤 offset5223에서 yield하고 PC는5233이다. 「다음 단계 확인」은 다음 update를 실행하며,4명령 후700E(offset5250)에서 blocked를 표시한다.
- `e00_000_100.lin`은 텍스트가 Steam116개/Vita99개로 다르다. 원작의 제어 명령을 실행하지 않고 문자열만 차례로 표시하는 방식을 게임 진행으로 제공하지 않는다.

Codex 인앱 브라우저(Windows Chromium157)에서 실제 모델 표시·드래그·화질 전환, 약120회/초 rAF와 유휴 렌더 중지, LIN yield/차단, PNG 표시,12초 영상 재생·탐색·재열기와 HTTP 검사를 확인했다. [브라우저 검증 기록](P3_BROWSER_QA.ko.md)에 범위와 관측값이 있다. Firefox와 iPhone Safari 실기기는 미검증이다.

## 원작 근거

앞선 조사에서 Steam/Vita IDA의 분석 완료·기존 입력 hash 일치 후 bounded disassembly를 읽었다. Steam dispatcher는 `0x1400A6EA0`, scanner는 `0x1400A2B40`, u32LE 길이 표는 `0x140216600`, handler 표는 `0x1402FE4D0`이다. Vita의 대응 주소와 원시 근거는 [LIN_NATIVE_P3](formats/LIN_NATIVE_P3.ko.md)에 있다.

| 효과 | Steam handler | 지원 경계 |
| --- | --- | --- |
| payload skip7000 /7002·7003 | 1400A0730 /14009C140 | 각각2 /1bytes |
| text7001 | 14009BE30 | BE16 text index 확인, 표시·음향·전역 효과 미구현 |
| movie7005 | 14009C160 | BE16 movie ID+mode. 부분 실행부는 mode0의 host 요청/완료 대기만 제공 |
| flag7017 | 14009D970 | 일반 bit set/clear.7EF/7F5/518 특별 효과는 거부 |
| work701A | 14009DCA0 | int32 대입/덧셈/뺄셈/곱셈/0 제외 정수 나눗셈. index0/3은 거부 |
| label7018 | 14009DA60 | 길이 표의2bytes를 건너뛰는 generic handler |
| jump701B | 14009DDE0 | BE16 label ID, 처음부터7018을 찾아 label 뒤로 이동 |
| condition7032/33 | 1400A0F70 | flag/work 비교. 지원한 조건식 뒤의 label-jump skip 형태만 실행 |
| extended7030 selector2E | 1400B0880 | 명시적 nativeBoot/work/chaser 상태에서 mode0의 확인한 필드만 변경하고1update yield. 다른 mode는 거부 |
| context7021 | 14009E3D0 | mode1의 효과 없는 반환만 지원. mode0/2는 context/cache host 미구현으로 거부 |

7018은 재개 후 로컬 PE의 해당 handler를 읽고 x64 addressing을 해석해 일반 길이 skip임을 추가 확인했다. `tools/research/verify-lin-native.ts`는 **원래 분석본 SHA-256이 정확히 일치할 때만** 길이 표·handler 포인터·null slot과 해당 instruction tail을 대조한다. 새 disassembler나 원작 실행을 대신하지 않는다.

최신 Steam 재조회는 instance qxpq에서 분석 완료(함수8,407개)와 기존 EXE hash 일치를 확인했다. [700E host 계약](formats/LIN_TRANSITION_P3.ko.md)에 추가 근거를 정리했다. 앞선 Steam iaas/Vita c0yi의 초기화·대사·전환 disassembly도 호출 직후 로컬 JSON에 보존했다. 이전 셀의 메모리가 소실돼 원시 응답을 재저장하지 못한 범위는 `p3-steam-vm-observations.json`의 관측 요약과 구분한다. 다음 세션의 instance ID는 다시 조회한다.

## 코드의 계약

`src/formats/lin.ts`는 브라우저와 Node가 공유한다. 입력은 decoded member의 Uint8Array다. section count, declared size, offset과 UTF-16 종료를 검사하고 null text pointer와 중복 pointer를 보존한다. 잘못된 범위에서 다음0x70을 찾아 재동기화하지 않는다. P1 `inspectLin`도 이 파서를 재사용한다.

BE16 opcode와 payload 길이는 scanner/handler 근거를 사용한다. 길이 표는 handler가 null일 때의 skip과 scanner 기본 경로에 쓰이며 전체 문법이 아니다.7033은5byte 항목/06·07 조합자/704F 종료를 별도로 읽고,7032는4byte 조건 인자를 읽는다.7030은 native에서 확인한 selector19/2E/2F의8bytes를 구조상 지원한다. 실행은 selector19의 두 슬롯 설정/해제와2E의 mode0을 지원한다. selector2F와 그 밖의 미지원 selector,7036 block은 명시적으로 멈춘다.

`src/runtime/lin-machine.ts`는 명시적으로 제공한 상태를 복사한다. 현재 지원 용량은 work48개/flag2048bit이며 원작 save 전체 크기를 복원한 값은 아니다. selector19에는 chaserSlots2개가 필요하고,2E mode0에는 nativeBoot와 chaserSlots를 모두 명시해야 한다. 누락·미지원 mode는 변경 전에 blocked를 반환한다. mode0은 sentinelByte=255, work5/9=0, playerModelId=1, chaserSlots=0, mainFlags의0x100bit 해제, modeByte/auxiliaryByte/counter0/1=0만 수행한다. 일반 flag 배열과 다른 work를 초기화하지 않는다. PC를 다음 명령으로 옮기고 yield하며, 다음 run에서 재개한다. 조건식은 원작 관측대로 왼쪽부터 조합하고, jump 검색이 미지원 구문을 만나면 중단한다. 명령 수 예산으로 무한 loop가 브라우저를 점유하지 않게 한다.

movie 요청은 해당 PC에서 대기하며 일치한 host 완료 통지 후에만 전진한다. mode0 외 옵션·스킵·player global bit·음향/카메라 복귀는 미완료라 실제 게임 host에 아직 연결하지 않는다.7025는 PC를 유지하는 boundary 신호이며, 호출 stack 복귀나 게임 완주로 간주하지 않는다.7001 대사 UI와 특수 전역 효과도 blocked다.

`src/formats/bnc.ts`는 [BNC_P3](formats/BNC_P3.ko.md)의 좁은 direct-pointer 형식만 지원한다. server prepare의 `format:mesh`는 geometry JSON을 제공하고, candidate UV는 texture renderer에 사용하지 않는다. file-local 위치를 잘못된 skeleton pose로 보정하지 않는다. 전체 캐릭터나 animation parser로 확대해 해석하지 않는다.

UI의 mesh/LIN 파일 읽기는8MiB 상한을 두고 선택 변경·중지·백그라운드에서 fetch/GL resources를 정리한다. 서버 전용 converter는 `udg-server-derivative-v3-btx2-bnc1`이며 `.mesh` 파일도 캐시 예산·eviction에 포함한다.

## 시간과 기기별 렌더링

`src/runtime/native-clock.ts`의 NativeClock은 Vita에서 확인한 microsecond clamp·이전3개와 현재 sample의 평균·speed·cap·정수 delta를 float32 연산 순서대로 계산한다. 음수 speed와 잘못된 elapsed를 조용히 보정하지 않고 거부한다. 원작 첫 동적 호출의 elapsed0 입력은 별도 adapter의 책임이다. Steam 시간 생성 경로와 실제 원작 update 빈도는 아직 교차 검증하지 않았다. [시간 조사](formats/TIMING_NATIVE_P3.ko.md)를 참고한다.

RenderIndependentClock의16667us 기준 누적은 웹 이식 정책이다. 렌더 횟수에 따라 정수 delta의 양자화 누적이 달라지지 않도록 simulation을 분리하며, alpha와 초과 catch-up의 droppedUs를 돌려준다. 원작이 고정60Hz였다는 근거가 아니며 아직 실제 게임 host에는 연결하지 않았다. pause/resume의 reset과 중단 시간 제외도 host에서 연결해야 한다.

`public/performance.js`와 `public/model.js`는 애니메이션 중 모든 requestAnimationFrame에서 그리며 별도30/60FPS 제한을 두지 않는다. 자동 회전은 경과 초를 사용한다. 정지 화면은 입력·크기·화질 변경 때만 그린다. 자동 화질은 실제 GPU/CPU 측정과 프레임 간격을 비교하고, 원본 배율은 DPR2 상한 없이 장치 DPR을 요청하며, 고화질은1.5배 supersampling을 요청한다. GL capability와 추정 attachment 예산에 따른 크기 제한은 계속 적용한다. 실제 호출 주기는 브라우저·디스플레이·부하에 따른다. [렌더링 정책](RENDER_PERFORMANCE.ko.md)에 자원 수명과 측정 범위를 기록했다.

## 검증과 실제 제한

- `npm test`86개, TypeScript 검사, 웹 모듈 빌드가 통과했다. 슬롯·reset·LIN 구조/조건·movie wait/예산 외에 clock7개와 렌더 정책6개를 포함한다. 자동 검사는 실제 기기 성능이나 전체 게임 실행의 검증이 아니다.
- `node tools/verify-p3-local.ts`: Steam/Vita 각3개 LIN, 실제 헬멧 모델을 읽었다. 새 inspector로 기존 Steam20/Vita11 표본도 다시 검증했다.
- 시작 파일 양쪽 모두1,047개 명령의 구조 전체를 읽었다. 명시적 상태에서 첫 run은1,042개를 처리해 reset offset5223에서 yield(PC5233)한다. 다음 run은4명령 뒤700E offset5250에서 blocked다. work4=101/work5=0과 reset 결과를 실제 Steam/Vita 데이터에서 대조했다. 실제 원작 실행 관측이나 전체 장면 플레이를 뜻하지 않는다.
- e00_000_100의 구조 prefix는 Steam884개/Vita753개 뒤 trailing bytes에서 멈춘다. 종료 padding 전체 규칙은 아직 확정하지 않아 버리지 않는다. 진단 실행은 offset0x2E의7001에서 멈춘다.
- `node tools/verify-p3-server-local.ts`: 사용자 서버와 별도 cache/ephemeral port를 쓴다. 실제 모델 JSON5,644bytes/68정점/132삼각형과 LIN5,260bytes 전달, 부분 요청, compiled JS 모듈 전달 및 compiled 실행부의 중단 위치를 확인했다. 이 검사는 Node/HTTP 검증이며 브라우저 WebGL 렌더 검증은 아니다.

## 다음에 복원할 구간

다음은 [700E 계약](formats/LIN_TRANSITION_P3.ko.md)에 따른 명시적 ScriptHost 자원 투영이다. context stack/depth·buffer·객체 수명, owner의17개 객체 활성 상태, singleton·script flags·전역 풀·두 컨테이너를 표현해야 한다. owner helper03F320은 destructor가 아니라 nonnull 객체17개의 byte+CA1을0으로 만든다. 파일 준비 실패는 기존 상태를 유지하고, 성공 시 확인한 정리·새 frame 설치를 한 번만 commit한 뒤 yield하는 장벽이 필요하다. reset mode0 구현은 반복하지 않는다.

후속 `e40_000_000.lin`은 양 플랫폼에서 동일하며7016/7021 mode2/7036이 추가 필요하다.7001 대사는 reveal 완료까지 VM을 막고700C 진행 대기는 별도 처리하며7011은 context 복귀다. font/control·음성·특수 mode까지 연결해야 실제 장면으로 진행할 수 있다. EV8·골격/애니메이션·충돌·전투도 미확인이다. 해당 구간의 실제 의존성에서 manifest·분기 prefetch·준비 장벽을 도출한다.
