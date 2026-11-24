# 진행 상태

최신: [WORLD_MOTION](WORLD_MOTION.ko.md). CharacterObject 수명·CHARACTER64 본 부착·GPU skinning·모션 key 재생, PSM9 primary texture 맵을 연결했다. 모노쿠마/코마루·맵 내부/자유 이동을 브라우저 검증했고 전체109검사 통과. full native animation controller, LIN actor spawn, collision/AI는 미완료다.

최신 캐릭터 경로: [NATIVE_CHARACTER_3D](NATIVE_CHARACTER_3D.ko.md). `/scene.html`에 원작 en00 본체와 텍스처를 연결했다. native GPU packet·58node frame0·7개 draw·PCHR record29를 사용하고 shader35 cofs 보정을 구현했다. 전체104검사 통과. 원작 환경 재질·애니메이션·게임 객체 연결은 후속이다.

2026-11-14 최신: [엔진 호출 지도·공통3D 구현](ENGINE_RUNTIME.ko.md). 진입점/프레임/모드/LIN/모델 준비를 IDA로 추적하고 native 행렬·본 record 선택·부모 처리 순서와 공통 World3D/WebGL2 backend를 추가했다. 실제 모델 삼각형 렌더와 회전을 브라우저에서 확인했으며 타입 검사·웹 빌드·101검사 통과. 원작 material·animation·전체 boot는 미완료다. 이후 작업은 ENGINE_RECOVERY_DIRECTION 지침을 우선한다.

최신 후속: [P3 실행 세션](SESSION_RUNTIME_P3.ko.md) 추가. 실제 LIN의700E 파일 간 실행·비동기 준비 장벽을 제한된 host 상태에서 구현하고 브라우저 검증했다. 전체92개 검사 통과. 화면 전환 계산은 순수 모델까지 구현했으며 실제 장면·입력·전투 실행은 아직 미완료다.

갱신: 2026-11-13. P3 LIN 부분 실행부와 BNC 작은 geometry 경로를 추가했다. 사용자가 영상·PNG 동작을 확인했으며 브라우저/기기별 전체 검증은 별도다. [P2 기록](P2_DELIVERY.ko.md), [P3 지원과 제한](P3_FOUNDATION.ko.md).

MCP 재연결 후 초기화 selector19 슬롯 효과와 selector2E mode0의 제한된 상태 변경·yield를 구현했다. [초기화·후속 경로](formats/LIN_BOOT_P3.ko.md), [reset·전환](formats/LIN_RESET_P3.ko.md), [대사 장벽](formats/LIN_DIALOGUE_P3.ko.md)에 근거를 남겼다. 최신 Steam qxpq에서 분석 완료(8,407함수)·기존 EXE hash 일치 후 [700E host 계약](formats/LIN_TRANSITION_P3.ko.md)을 추가했다.

Astra 재검토와 우선순위 조정: [ASTRA_REVIEW.ko.md](ASTRA_REVIEW.ko.md). 텍스처 경계 오류 2개를 수정했고 BTX converter는 v2다. P2 최소 전달 계층 이후 P3의 짧은 실제 플레이 구간 복원을 우선한다.

## 완료

| 항목 | 결과 |
| --- | --- |
| 실행 도구 | Node 24.12+ native TypeScript CLI. TypeScript/Node 타입 버전과 lockfile 고정 |
| 데이터셋 | 로컬 source 설정, 언어/플랫폼/파일명 인코딩 분리, full SHA-256 fingerprint, JSON schema 초안 |
| CPK/UTF | 읽기 전용 인덱스. UTF v0/v1, 명시적 UTF-8/Shift-JIS, table obfuscation, 안전한 64bit 처리 |
| 압축 | CRILAYLA 역방향 해제와 크기·참조·확장 상한 검사 |
| 경로/캐시 | normalized member 경로, 원본 root 이탈 차단, 인덱스 참조 검증, actual TOC 대조, atomic 결과 기록, 파생물 hash 검증 |
| PAK/LIN | 명시적 중첩 자식 접근, LIN 선언 크기·null text·UTF-16과 확인한 명령 구조 해독 |
| BTX | SHTX 4/8bit·선형 RGBA, DR/GX3, DDS BC1/3의 지원 범위 PNG 출력 |
| 미디어 자료 | ACB nested table, AFS2 wave table, USM packet/metadata inspector |
| 영상 변환 | CPK 범위 stream → FFmpeg → H.264/AAC MP4, 명시적 audio track, faststart |
| 오디오 변환 | AWB 선택 wave range → FFmpeg → AAC M4A 또는 API의 PCM WAV. HCA cipher0/ADX 지원 범위 |
| 실패 처리 | 지원하지 않는 형식/키/track, 손상 입력과 초과 범위의 명시적 실패, 임시 파일 정리 |
| P2 전달 | 세션 단위 CPK TOC 재사용, assetId 일부 조회, 작업 준비 API, Range/HEAD/ETag/조건부 요청 |
| P2 작업/화면 | 변환 worker·중복 공유·상한·취소/제한시간·캐시 잠금/전송 보호, 한국어 기능 확인 화면 |
| P3 부분 실행 | native 근거의 일반 work/flag·조건·label jump·movie host 대기·boundary. 미지원 효과는 PC/상태 변경 전 중단 |
| P3 초기화 | selector19 슬롯 설정/해제, 명시적 nativeBoot/work/chaser 상태에서 selector2E mode0 변경과1update yield,7021 mode1 noop |
| P3 시간·렌더 | Vita float32 elapsed→delta 순수 모델,16667us 기준 simulation 분리 정책. 모델은 별도FPS 제한 없이 rAF 렌더, 측정 기반 자동 화질·원본DPR·고화질 선택 |
| P3 모델 | 좁은 BNC direct-pointer parser, 헬멧68정점/132삼각형, geometry JSON 전달과 WebGL 확인 코드 |

## 실제 설치본 근거

- Steam 7,841개 / Vita 9,571개 모든 목차 항목의 범위·압축 분류 인덱싱. 모두 full archive SHA-256 기록.
- Steam 압축 항목 5,277개, Vita 압축 항목 5,661개. unknown 분류 0개. 모든 자산을 해제한 것은 아니다.
- 통합 표본: Steam 20개 decoded member와 4GiB 초과 offset 읽기, Vita 11개 decoded member. 각 표본의 해제 크기·해시를 기록했다.
- 한국어 LIN 116개 text entry, FontDeco 3072×1536 PNG atlas. 실제 글리프를 시각 확인했다.
- USM 표본 12.012012초 MP4(1,819,737bytes). 원본 member 393,133,344bytes 중 약 13MB를 읽었다. 읽은 양은 backpressure에 따라 조금 달라지며 전체 압축률·성능 보장값은 아니다.
- AWB wave0 표본 2초 AAC/48kHz/stereo, 48,352bytes. 해당 ACB cue의 Sequence→Track→Synth→Waveform→AWB 참조를 조사했다.
- 변환 CLI의 실제 재요청에서 캐시 재사용을 확인했다.
- `npm run typecheck`, `npm run build:web` 통과, `npm test`86개 통과. reset의 정확한 필드·무변경 실패, clock7개와 렌더 정책6개를 포함한다. native 의미의 synthetic 검사와 실제 설치본 검증, 브라우저 렌더 검증은 구분한다.
- P2 실제 HTTP 표본: PNG 619,870bytes, 12초 MP4 1,818,297bytes, 2초 M4A 48,352bytes. 각 파일의 206/416/304/If-Range 불일치 200, 본문 hash와 준비 작업 공유를 확인했다. 재시작 후 캐시 재사용도 확인했다.
- CLI에서 조작된 assetId와 raw offset을 실제로 거부했고 출력 파일이 추가되지 않았다. Windows의 표본 변환 조기 pipe 종료는 FFmpeg 성공과 출력 프로파일 검사 후에만 수용한다.
- P3 실제 LIN은 Steam/Vita 각3개를 검증했다. 시작 파일 구조1,047개 전체를 읽고, 명시적 상태에서1,042개 실행 후 양쪽 모두 reset offset5223에서 yield(PC5233)한다. 다음 update는4명령 뒤700E offset5250에서 blocked이며 work4=101/work5=0이다. 대사 파일의 text count는 Steam116/Vita99로 다르다. 후속 e40_000_000도 실제 양 플랫폼 데이터가 동일함을 확인했다. 전체 게임 실행 성공은 아니다.
- P3 실제 헬멧 geometry JSON5,644bytes와 시작 LIN5,260bytes의 HTTP/compiled module 전달·실행부 중단 위치를 확인했다. [실제 브라우저 검증](P3_BROWSER_QA.ko.md)은 인앱 Chromium157에서 모델 표시·드래그·화질, 약120회/초 rAF와 유휴 렌더 중지, LIN yield/차단, PNG,12초 영상 재생·탐색·재열기, HTTP 검사를 통과했다. 전체 게임 벤치마크는 아니다.

## 미완료와 제한

1. `title_bg.btx`의 SHTXFf는 header/payload 관계가 불명확하여 명시적으로 거부한다. Vita의 일부 SHTX variant도 미지원이다. 전체 텍스처 포괄 검증은 아직 없다.
2. EV8·BNC 일반 골격/다중 모델·원작 shader·이동/전투/충돌은 미복원이다. BNC는 작은 삼각형 형식만 지원하며 UV는 후보 상태라 renderer에 사용하지 않는다.
3. 텍스트 entry와 font atlas를 읽었지만 코드포인트/글리프 매핑·줄바꿈·메뉴 배치는 미구현이다.
4. 영상의 모든 track 언어·자막·종료/스킵 동기, 전체 영화 변환 및 모든 오디오 cue/loop 검증은 미완료다.
5. 원작 mount priority는 미확인이다. P1의 IDA identity guard 오류 이후 Astra 재검토에서는 두 인스턴스의 조회·분석 상태·survey 및 Vita 입력 함수 disassembly가 성공했다. Steam mount decompile 결과는 받지 못했다. 현재 Steam 데이터에는 중복 경로가 없어 기본 error 정책으로 모든 자산을 표현한다.
6. 인앱 Chromium157 검증을 마쳤다. Firefox 자동 검증 제한과 iPhone Safari 실기기 미검증 상태는 유지한다. scene manifest·분기 prefetch·WASM·게임 입력 매핑은 남아 있다.
7. selector19와2E mode0은 명시적인 상태 투영에서 실행한다. reset은 일반 flag 배열·다른 work를 지우지 않으며 mode>0/7은 미지원이다.700E 전환과 대사7001의 전체 host 효과는 아직 blocked다. 원작 새 게임 상태·호출 stack을 복원하기 전 실제 장면 진행으로 연결하지 않는다. 현재 MCP 재연결로 양 플랫폼 추가 분석을 완료했고 매 호출 raw 응답을 보존했다.
8. NativeClock은 확인한 Vita float32 계산을 구현했다. RenderIndependentClock의16667us 기준 누적·제한된 catch-up은 웹 이식 정책이며 원작 고정 tick의 증명이 아니다. 실제 게임 host의 pause/resume·simulation·보간 연결은 남아 있다. [시간 근거](formats/TIMING_NATIVE_P3.ko.md), [화질·무제한 렌더 정책](RENDER_PERFORMANCE.ko.md)을 참고한다. 좋은 장치에서는 DPR과 측정 여유를 활용하지만 전체 게임 장면의 기기별 성능을 보장한 결과는 아니다.

다음은700E를 위한 명시적 ScriptHost 자원 투영과 전환 준비·commit 장벽이다. owner helper03F320은 destructor가 아니라17개 객체의 byte+CA1을0으로 만드는 효과다. context·I/O·객체 소유권·전역 풀·컨테이너를 파일 교체만으로 생략하지 않는다. 이후 대사 host와 해당 구간의 실제 의존성에서 manifest·분기 선행 로딩을 연결한다. MP4는 완성 후 게시하고 Range로 전달한다.

## 로컬 기록

- `dataset.local.json`: 사용자의 설치 경로. 공개 제외.
- `cache/index/`: 전체 dataset index.
- `cache/derived/`: 검증된 hash-keyed 파생물과 도구/입력/옵션 메타데이터.
- `cache/served-v1/`: 서버 전용 파생 캐시·metadata·실행 중 writer lock.
- `cache/verification/`: 설치본 통합 검사 보고서, 미디어 clip.
- `docs/evidence/`: P0/P1 원시 조사 기록. 공개 제외.
- `schemas/scene-manifest.schema.json`: P2/P3 생산자가 아직 없는 초안. 전체 인덱스와 별도 계약.
