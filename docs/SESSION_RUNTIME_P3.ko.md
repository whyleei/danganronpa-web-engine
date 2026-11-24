# P3 실행 세션 구현

2026-11-13 후속 작업. 에셋 확인 기능 확장을 중단하고 게임 실행부를 진행했다.

`src/runtime/script-host.ts`는700E의 다음 LIN 참조를 받아 준비 장벽을 세우고 실제 파일을 검증한 뒤 실행 컨텍스트를 교체한다. work/flag/chaser/nativeBoot를 이어받으며, 전환한 update 안에서 후속 명령을 실행하지 않는다. pending 중 중복 요청을 만들지 않고, 실패 시 이전 VM과 host 상태를 유지한다. 취소 후 늦게 도착한 응답은 폐기한다. 미지원 명령은 session을 blocked 상태로 멈춘다.

ScriptTransitionHost는 Steam700E/A5DC0의 일반 경로를 저장 위치별 상태 투영으로 구현했다. 컨텍스트 depth와 전역 mask,17개 owner 활성값, 선택된 pool의32bit 필드, 두 컨테이너 초기화, frame7의 코드·텍스트 offset과 bookkeeping 초기화를 포함한다. native 포인터를 JS 객체로 가장하지 않는다. live 객체·native 할당·pending I/O·singleton·borrowed mode·특수 script flags는 변경 전에 거부한다. 즉, 현재는 **명시적인 빈 소유 자원 투영**만 지원한다. 원작 초기 상태를 복원한 결과가 아니다.

이번 MCP 재조회에서 Steam qxpq/Vita apj6의 분석 완료와 기존 hash 일치를 확인했다. 미확인이었던 Steam10C580은 container+8을0으로 만들고 count(+C)×8bytes의 첫 배열을 지우는6개 명령이었다.10C6D0은 이어 cursor(+10)를0, 두 번째 배열(+18)의 count×16bytes를 지운다. 이 효과를 실제 코드로 구현했으며 배열 뒤쪽은 보존하는 검사를 추가했다.

브라우저 실행 검사는 `/session-check.html`에서 수행한다. 이 페이지는 내부 통합 검사이며 게임 화면이 아니다. 실제 Steam 시작 LIN에서 reset yield→700E→서버 준비→실제 e40_000_000 LIN 설치→7016에서 중단하는 경로가 Chromium에서 pass=true였다. 후속 파일은2part header라 시작 PC가16이며, 최초 검사에서12로 고정한 잘못된 기대값을 발견하고 파일의 bytecodeOffset을 사용하도록 고쳤다. work4=101, host depth7, 다음 파일 요청1회를 확인했다. 기록은 `cache/verification/p3-session-browser.json`과 같은 이름의 JPG다.

`src/runtime/fade.ts`에는 Steam2630/24D0에서 복원한 한 방향 화면 전환 계산도 추가했다. 실제 palette를 인자로 받고 native delta×128/rate의 정수 진행량과0..128 alpha, 완료 시 bit22/23 처리를 구현한다.7016 dispatcher와 renderer에는 아직 연결하지 않았다. palette를 검은색으로 추정하거나 이 계산만으로 화면 전환이 완료됐다고 주장하지 않는다. 원시 근거는 `docs/evidence/p3-session-fade-*.json`에 있다.

검증: 전체92개 검사 통과, 타입 검사·웹 빌드 통과. 이후 pool 필드 폭을 native32bit로 대조 보완한 뒤 관련6개 검사·타입 검사·빌드와 브라우저 경로를 재검증했다. 실패·취소·입력 변조 중단, 한국어/null text pointer와 서로 다른 header offset을 포함한다. Firefox·Safari와 실제 원작 플레이 비교는 미검증이다.

다음 구현은 실제 초기 host 상태·live 자원 sidecar와7016의 palette/합성 연결,7021 mode2의 resource table·소유권 경로다. 기존 단일 LIN 진단은 기본적으로 scriptHost를 활성화하지 않으므로 계속700E에서 멈춘다. 장면 세션은 ScriptSession 경로를 사용해야 한다. 전체 게임은 아직 플레이할 수 없다.
