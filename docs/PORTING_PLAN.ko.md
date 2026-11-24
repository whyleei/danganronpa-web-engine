# 절대절망소녀 웹 포팅 계획

작성: 2026-11-13. 상태: P1/P2와 P3 LIN 부분 실행부·좁은 모델 경로 구현. 전체 게임 실행은 아직 미완료다. 사용자가 영상·PNG 동작을 확인했다. 최신 결과와 제한은 `PROGRESS.ko.md`/`P3_FOUNDATION.ko.md`, 실행 방법은 루트 `README.md`를 본다.

같은 날 Astra 재검토: `ASTRA_REVIEW.ko.md`에 P2의 최소 범위와 P3 실제 구간 복원을 앞당기는 순서, 캐시·영상 준비·MCP 최신 상태를 기록했다. 아래 단계별 계획에 그 우선순위 조정을 적용한다.

## 1. 목표와 확정 요구

- 첫 대상은 **단간론파 Another Episode: 절대절망소녀**. 다른 시리즈는 이 작품의 구현 경험을 얻은 뒤 순차 진행한다.
- 기본 데이터와 동작 기준은 사용자의 **한국어 Steam 설치본**. Vita판은 공통 로직·입력·리소스 형식 비교 자료다. 한국어 표시와 진행을 먼저 검증한다.
- 최초 데스크톱 타깃은 **Windows Firefox**, 모바일 타깃은 **iPhone Safari**다. 모바일 UI는 가상 스틱·버튼을 제공한다.
- 게임 로직과 렌더링은 브라우저의 JS/TypeScript 및 WASM에서 실행한다. 서버는 리소스 공급·변환·캐시와 선택적 저장 동기화를 맡는다.
- 로컬 PC에서 먼저 실행하고, 이후 Oracle Cloud로 같은 서버와 데이터 저장 구조를 옮긴다. 클라우드 전환 때문에 게임 코드를 다시 쓰지 않는다.
- 원작의 시나리오, 이벤트 순서, 전투 규칙, 조작 반응, 충돌, 카메라, 애니메이션, 음향 타이밍을 보존한다. 해상도·미디어 압축·터치 배치는 별도의 품질 설정으로 조절할 수 있다.
- GitHub 공개 대상은 코드·도구·문서다. 사용자가 자신의 설치본을 서버에 지정하는 구조이며 게임 원본과 변환 자산은 별도 저장한다.

**이 작업의 핵심은 원작 엔진 동작의 재구현이다.** EXE/eboot를 그대로 WASM으로 자동 변환하는 단계는 없다. Emscripten은 C/C++ 등의 소스를 컴파일하므로, 바이너리에서 확인한 의미를 새 코드로 구현해야 한다. 디컴파일 결과도 그대로 빌드 가능한 원본 소스는 아니다. [Emscripten 공식 설명](https://emscripten.org/docs/introducing_emscripten/about_emscripten.html)

현재는 전체 완주 가능성이나 개발 기간을 확정할 근거가 부족하다. 모델·애니메이션·이벤트 VM·전투 중 어떤 부분이 어려운지는 아래 단계의 실제 구간 검증으로 판정한다. 리소스 뷰어나 영상 재생만 완성한 상태를 게임 포팅 완료로 간주하지 않는다.

## 2. 직접 확인한 근거

조사 범위와 세부 주소는 `RESEARCH_FINDINGS.ko.md`, 로컬 원시 기록은 `evidence/`에 있다. 원작 실행이나 브라우저 플레이 검증은 아직 하지 않았다.

| 대상 | 확인 결과 |
| --- | --- |
| Steam 실행 파일 | x86-64, IDA 함수 8,406개. 작업 폴더 파일과 설치본 SHA-256 일치. D3D11·DirectInput·Steam API import 확인 |
| Vita 분석 파일 | ARM-32 ELF, IDA 함수 7,921개. SceGxm·SceCtrl·SceTouch·SceAvPlayer 관련 import 이름 확인 |
| Steam 설치본 | 파일 8개, 10,276,888,642 bytes. `ha/a1.cpk` ~ `a5.cpk` |
| Vita 설치본 | 파일 140개, 2,547,195,218 bytes. CPK 1개와 외부 MP4 101개 등 |
| `a1.cpk` | 1,709개 항목. BNC 947, PAK 331, BNM 188 등. 모델·동작 자료 분석 대상 |
| `a2.cpk` | 3,929개 항목. BTX 3,927개, PAK 2개 |
| `a3.cpk` | 2,072개 항목. EV8 1,166개, LIN 831개, 폰트 등 |
| `a4.cpk` | 30개 항목. ACB 14, AWB 14, ACF 2 |
| `a5.cpk` | 101개 USM, 7,485,689,240 bytes. P1 movie_000 표본은 MPEG-1/ADX이며 H.264/AAC 변환 검증. 나머지 전체 코덱 조합은 미확인 |
| Vita CPK | 9,571개 항목. Steam과 일부 파일명·형식 공유, 구성은 다름 |
| 압축 | 일부 항목의 `CRILAYLA` magic을 확인. 저장 크기와 해제 크기가 다른 항목 다수 |
| 플랫폼 비교 | LIN 1개, EV8 1개의 저장 바이트 해시가 양 플랫폼에서 일치. BTX 1개, BNC 1개는 불일치. 전체 호환의 근거는 아님 |
| 영상 표본 | Vita `movie_000.mp4`: H.264 Constrained Baseline, 960×544, AAC-LC 48kHz stereo. 브라우저 재생 여부는 아직 미검증 |

CPK 6개의 목차 수와 헤더 파일 수가 일치하고, 모든 목차 항목의 파일 범위가 각 CPK 내부에 들어가는 것을 확인했다. 파일 확장자는 분류 단서이며 내부 형식 전체를 해석했다는 뜻은 아니다.

## 3. 권장 구조

```mermaid
flowchart LR
  A[사용자 게임 데이터\nCPK 및 필요 외부 파일] --> B[읽기 전용 인덱서]
  B --> C[형식별 변환 작업]
  C --> D[버전·해시 기반 파생 캐시]
  B --> E[로컬 또는 클라우드 서버]
  D --> E
  E -->|manifest · 개별 자산 · HTTP Range| F[브라우저 자산 관리자]
  F --> G[JS 게임 런타임 + WASM 계산 모듈]
  G --> H[WebGL2 · Web Audio · HTML video]
  I[키보드 · 마우스 · 패드 · 터치] --> G
```

### 역할과 초기 기술 선택

| 계층 | 초기 선택 | 결정 기준 |
| --- | --- | --- |
| 클라이언트 | TypeScript, 가벼운 빌드 도구 | 상태·입력·자산 관리와 디버깅을 쉽게 유지 |
| 렌더링 | Three.js WebGL2 + 필요한 전용 shader | 원작의 스키닝·알파·외곽선·재질·후처리를 작은 장면으로 검증 후 고정 |
| 게임 동작 | 명시적 상태 머신·스크립트 인터프리터 | 원작 opcode와 상태 전이를 근거로 구현 |
| WASM | C/C++ + Emscripten | 복원한 충돌·수학·파서 등 경계가 명확한 계산부. 이식 전후 같은 fixture로 비교 |
| 작업 분리 | Web Worker + transferable buffer | 무거운 파싱·변환이 입력과 프레임을 막지 않게 함 |
| 서버 | Node.js/TypeScript의 HTTP 서비스 | Windows 로컬과 Linux 클라우드에서 같은 API·설정 사용 |
| 오프라인 도구 | Python, 필요시 native decoder, FFmpeg CLI | 변환은 브라우저 게임 루프 밖에서 수행 |
| 저장 | IndexedDB + 파일 내보내기/가져오기 | 클라우드 동기화는 선택 기능. 캐시와 세이브의 수명 분리 |

Three.js는 그래픽 백엔드 후보이지 원작 엔진 대체품 전체가 아니다. 기존 물리 엔진의 기본 캐릭터 컨트롤러로 원작 이동·피격을 대체하지 않는다. 필요 라이브러리는 해당 동작의 적합성을 먼저 시험하고, 부족한 부분만 직접 구현한다. [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html)

처음부터 WebGPU, SharedArrayBuffer, WASM pthreads를 필수 조건으로 삼지 않는다. Worker 기반 단일 스레드 WASM 경로를 먼저 확보한다. 공유 메모리가 필요한 시점에는 HTTPS/secure context 및 COOP/COEP를 함께 설정하고 별도 fallback 빌드를 유지한다. [SharedArrayBuffer](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer), [Emscripten pthreads](https://emscripten.org/docs/porting/pthreads.html)

### 서버 저장물

1. `sources/`: CPK 등 사용자의 원본. 읽기 전용으로 취급한다.
2. `index/`: archive/member 위치, 원본 fingerprint, 플랫폼·언어·빌드 정보.
3. `derived/`: 브라우저용 변환 결과. 원본·변환기 버전·출력 설정으로 키를 만든다.
4. `manifests/`: scene별 필수·선행·선택 자산과 의존성. 버전과 콘텐츠 해시로 고정한다.
5. `saves/`: 사용 시 별도 백업. 파생 캐시 정리 대상에서 제외한다.

**CPK만을 원본 저장물로 삼을 수는 있지만 파생 캐시는 허용하는 편이 성능에 유리하다.** 매 요청마다 이미지를 다시 변환하거나 영상을 실시간 인코딩하는 구조는 기본안에서 제외한다. Vita 미디어를 사용하는 프로파일은 외부 MP4도 원본 입력에 포함해야 한다. Steam CPK만으로 필요한 자산이 충족되는지는 P1에서 확정한다.

파일 경로를 프런트엔드에 노출하거나 임의 파일 경로를 받는 API 대신, 등록된 datasetId/assetId를 사용한다. 7.49GB짜리 CPK가 있으므로 파일 offset에 signed 32-bit 연산을 쓰지 않는다. 바이너리의 64-bit 필드는 BigInt로 읽고, JS Number로 변환할 때 안전 정수 범위를 검사한다.

### 이미지·모델·오디오·영상

- **텍스처:** 원본 GPU 압축을 그대로 사용할 수 있는지 조사한다. 안 되는 형식은 오프라인 변환한다. UI/한글 글꼴은 선명도·알파를 보존하는 PNG 또는 lossless WebP 우선; 3D는 KTX2/Basis와 품질 비교한다. 원본의 색공간·mipmap·premultiplied alpha 여부를 유지한다. 전부 RGBA로 전개하여 브라우저에 적재하지 않는다. [KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html)
- **모델:** glTF/GLB를 중간 형식 후보로 사용하되, 원작 전용 재질·애니메이션·충돌·이벤트 정보를 sidecar로 보존한다. OBJ 출력 성공은 애니메이션 복원 성공이 아니다.
- **효과음:** 필요한 짧은 소리만 Web Audio buffer로 디코딩하고 동시 재생을 제한한다. cue ID, loop start/end, 볼륨·피치·타이밍을 유지한다.
- **음성/BGM:** ACB/AWB에서 실제 codec과 cue 참조를 먼저 조사한다. 긴 오디오는 스트리밍을 우선하고, 정확한 루프가 필요한 BGM은 별도 루프 검증을 통과한 경로를 사용한다.
- **영상:** 브라우저가 실제로 재생할 수 있으면 원본 전송 또는 remux만 한다. Steam USM은 내부 코덱·트랙을 조사하여 demux/remux 가능성을 판단하고, 필요할 때만 인코딩한다. FFmpeg 하나로 모든 CRI 형식이 처리된다고 가정하지 않는다.
- **미디어 기본 프로파일:** H.264/AAC MP4를 첫 호환성 후보로 두고 `canPlayType`, `MediaCapabilities` 및 실제 샘플 재생으로 결정한다. Firefox와 Safari의 장치별 결과에 따라 대체 프로파일을 추가한다. [MediaCapabilities](https://developer.mozilla.org/en-US/docs/Web/API/MediaCapabilities/decodingInfo)
- **영상 전송:** 우선 `<video src>`와 HTTP Range. MP4는 필요시 `faststart` remux로 메타데이터를 앞쪽에 둔다. `206`, `Content-Range`, `Content-Length`, suffix/open-ended range, 잘못된 범위의 `416`, HEAD 및 ETag를 검증한다. 미디어를 통째로 `fetch().arrayBuffer()`한 뒤 Blob으로 재생하지 않는다. [HTTP Range](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Range_requests), [FFmpeg MP4](https://ffmpeg.org/ffmpeg-formats.html#mov_002c-mp4_002c-ismv)
- **적응형 스트리밍:** 외부망 테스트에서 필요성이 확인되면 HLS 등 세그먼트 기반 프로파일을 추가한다. 최초 로컬 버전에는 별도 스트리밍 플랫폼을 요구하지 않는다.
- 영상 종료·스킵·seek·재시도 시 이벤트가 한 번만 진행되도록 미디어와 스크립트 상태를 함께 관리한다. 자막과 음성 동기, 원작의 영상 전후 전환을 비교한다.

### 실행 분기와 선행 로딩

분기에 도착한 뒤 요청을 시작하면 네트워크·변환·GPU 업로드 지연을 감출 수 없다. 원작의 스크립트/맵 이동 그래프를 분석해 아래 정책을 적용한다.

1. `required`: 현재 구간의 조작·충돌·주요 화면에 필수. 준비되기 전 구간 진입을 확정하지 않는다.
2. `next`: 가까운 이벤트나 연결 구역, 다음 영상의 초기 구간. 대사·이동 시간에 선행 로딩한다.
3. `optional`: 멀리 있는 고해상도 자산·낮은 확률의 분기. 대역폭·메모리 여유가 있을 때만 받는다.
4. 분기가 정해지면 불필요한 요청을 취소하고 우선순위를 재조정한다. 되돌아갈 구역은 짧게 유지한다.
5. 압축 다운로드, CPU 디코딩, GPU 업로드를 각각 제한한다. 다운로드가 끝났어도 한 프레임에 모든 texture를 올리지 않는다.
6. 메모리 cache는 명시적 예산·참조 수·LRU로 관리한다. 디스크 cache도 quota와 버전별 무효화를 처리한다.
7. cache miss 변환은 서버의 제한된 작업 큐에서 처리한다. 플레이 가능 구간의 필수 변환물은 시작 전에 준비한다.
8. 모든 네트워크 환경에서 무중단을 보장할 수는 없다. 준비 부족 시 게임 상태를 안전하게 멈추고 진행도를 보여주며, 진행 플래그를 임의로 건너뛰지 않는다.

구간 manifest는 필요한 부분만 가져온다. 전체 CPK나 전체 게임의 manifest를 최초 화면에서 내려받지 않는다. 장면 의존성은 정적 추출 후 실제 실행 trace로 보완한다.

## 4. 언어와 플랫폼 데이터

- 엔진에는 `ha` 문자열이나 특정 CPK 절대 경로를 박아 넣지 않는다. dataset profile에 플랫폼, 빌드, textLocale, voiceLocale, archive mount, 글꼴, 영화·cue 매핑을 둔다.
- 한국어 설치본으로 글꼴 atlas·문자 코드·줄바꿈·선택지·자막·저장된 진행을 먼저 검증한다. 시스템 글꼴로 대체하여 원작 배치가 달라지는 것을 기본 동작으로 삼지 않는다.
- 다른 언어판은 사용자가 그 언어의 데이터를 등록하고 새 manifest를 생성한다. 파일명만으로 언어를 확정하지 않는다.
- 언어별 ID/스크립트/폰트 차이는 어댑터로 흡수한다. 단순 CPK 교체 지원은 해당 프로파일의 fixture가 통과했을 때만 지원 목록에 올린다.
- 한글 패치의 변경 범위와 패치 버전은 현재 미확인이다. 원본과 개조본을 구별할 fingerprint가 필요하다. 음성 언어와 텍스트 언어는 별도 설정한다.
- Steam/Vita의 스크립트 표본이 같더라도 전체 데이터를 혼합하지 않는다. Vita 영상을 낮은 품질 대안으로 쓰려면 장면 ID·길이·음성·자막 대응을 먼저 검증한다.
- 웹 세이브는 version/dataset fingerprint/game state를 포함하는 독자 형식부터 시작한다. 원작 세이브 가져오기는 형식 분석 뒤 추가하는 별도 범위다.

## 5. Firefox와 iPhone Safari

- 키보드·마우스, Gamepad, 터치가 하나의 `Move / Look / Aim / Fire / Interact / Switch / Menu` action map을 생성한다. 실제 action 종류·hold/press·deadzone은 원작 조사로 확정한다.
- iPhone은 왼쪽 이동 스틱, 오른쪽 시점 영역과 조준·발사·상호작용 버튼을 기본안으로 한다. 연속 이동+조준+발사 동시 입력과 손가락별 pointerId를 처리한다.
- UA 문자열만으로 모바일을 판정하지 않는다. 터치 기능·pointer 특성·사용자 선택으로 오버레이를 활성화한다. 패드 사용 중에는 숨길 수 있다.
- pointer capture, pointercancel, focus loss, orientation 변경 때 눌림 상태를 해제한다. 조작 영역에만 `touch-action: none`을 적용한다. safe-area와 브라우저 주소창 크기 변화를 반영한다. [Pointer Events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events)
- Safari는 첫 시작 버튼의 사용자 동작에서 오디오를 활성화하고, 영상에 `playsinline`을 사용한다. `play()` 거부·일시정지·백그라운드 복귀를 처리한다. 최초 한 번의 탭으로 이후 모든 미디어 재생이 보장된다고 가정하지 않는다. [WebKit 미디어 정책](https://webkit.org/blog/6784/new-video-policies-for-ios/)
- 탭이 숨겨지면 게임 시간과 오디오를 일관되게 멈춘다. 복귀 때 경과 시간을 한꺼번에 simulation에 밀어 넣지 않는다. WebGL context loss에는 자산 재업로드와 체크포인트 복구 경로를 둔다.
- iPhone 메모리 제한을 고정 숫자로 단정하지 않는다. 텍스처 크기·render scale·캐시 상한을 낮춘 프로파일부터 측정한다. 저장 실패·eviction에 대비해 세이브 내보내기를 제공한다. [WebKit 저장 정책](https://webkit.org/blog/14403/updates-to-storage-policy/)
- Windows의 Firefox 테스트나 자동화 WebKit 테스트를 iPhone Safari 실기기 합격으로 대체하지 않는다. 실제 iPhone 모델/iOS/Safari 버전을 기록한다.
- PC의 `localhost` 서버는 휴대폰의 localhost가 아니다. 로컬 iPhone 테스트에는 LAN 주소와 신뢰 가능한 HTTPS 설정을 준비한다. LAN 공개 바인딩은 명시적 개발 옵션으로 분리한다.

## 6. 단계와 합격 기준

| 단계 | 구현·조사 범위 | 다음 단계로 넘어갈 조건 |
| --- | --- | --- |
| P0 사전 조사 | 설치본, IDA, CPK 목차, 영상 표본, 설계 | **이번 작업에서 완료.** 실행 동작 분석은 별도 |
| P1 데이터 접근 | 완전한 CPK 인덱스, CRILAYLA, nested PAK, fingerprint, 변환 CLI 기반, 한국어 글꼴/미디어 표본 | 작은/큰/압축/비압축 자산 읽기 검증; 범위 오류 차단; 한글·텍스처·음성·영상 표본을 설명 가능 |
| P2 브라우저 전달 | 로컬 서버, scene manifest, Range, capability probe, viewer, 캐시 | Firefox와 iPhone Safari에서 한글 UI·샘플 영상·오디오 재생, seek·취소·재요청 성공. 초기 요청이 전체 게임 크기에 비례하지 않음 |
| P3 게임 의미 복원 | LIN/EV8 해석, 상태·이벤트 dispatcher, 자산 ID, 한 장면 모델·스키닝·카메라 | 선택한 원작 구간의 opcode/조건/타이밍을 근거와 연결; 미지원 opcode는 주소·상태를 보고하며 명시적으로 중단 |
| P4 첫 플레이 구간 | 원작 한 구간의 이동·조준·공격·적·충돌·대사·영상 전환·체크포인트; 계산부 WASM 통합 | 같은 초기 상태/입력으로 원작과 결과 비교. 시작→전투→이벤트→저장→재로드를 두 타깃에서 반복 성공 |
| P5 전체 콘텐츠 | 장별 이벤트, 적·보스, 특수 조작, 퍼즐, 수집, 메뉴, 효과, 저장 포괄 | 모든 챕터 진행·분기·실패·재시도·엔딩 체크리스트 통과. 알려진 미지원 기능 공개 |
| P6 성능·배포 | 선행 로딩 고도화, iPhone 장시간 시험, Linux 배포, HTTPS, 인증, 백업, 외부망 | 로컬/클라우드가 동일 manifest·API로 실행; 자산 hash 검증; 네트워크 지연·복구·재접속·기기 발열 시험 |

P2의 브라우저 재생과 P3의 동작 분석은 일부 겹쳐 진행할 수 있으나, 런타임은 검증된 opcode부터 구현한다. 전체 바이너리의 모든 함수를 먼저 디컴파일하는 방식은 피한다.

P4에서 선정할 구간은 원작에서 실제로 확인한 짧은 연속 플레이 구간이다. 서로 무관한 리소스를 모아 만든 임의 장면은 완료 기준에 포함하지 않는다. 시간 단위 일정은 P4의 난도와 실제 처리량을 확인한 뒤 산정한다.

### 원작과의 일치 검증

- 기준 fixture마다 원본 fingerprint, 장면/세이브, 난이도, 입력 시퀀스, 시작 상태를 고정한다.
- 이벤트 변수·HP·탄약·적 상태·분기 결과 등은 정확 비교한다. 부동소수 좌표·영상·음향은 원작 관측을 바탕으로 허용 오차를 문서화한다.
- 시간 진행은 원작 tick·타이머를 조사한 뒤 고정 simulation step과 렌더링 보간으로 설계한다. 무조건 60Hz라고 가정하지 않는다.
- 화면 비교에는 좌표계, depth, blending, texture alpha, UI 위치, 글꼴 누락, 카메라 FOV를 포함한다.
- 충돌/이동을 라이브러리로 바꾸는 경우에도 계단·경사·벽·조준·피격 fixture가 통과해야 한다.
- 저장/로드는 같은 상태로 재개되는지 확인한다. 비동기 로딩과 영상 종료가 이벤트를 중복 발생시키지 않아야 한다.

### 성능 목표: 초기 가설이며 측정 후 확정

- 데스크톱은 가능한 경우 60fps, iPhone은 안정적인 30fps를 첫 목표로 둔다. 렌더 fps를 바꾸어 게임 시간이 달라지면 실패다.
- 선택한 전투 구간을 10분 이상 재생하며 frame-time p50/p95/p99, long task, stall 횟수, 요청 bytes, cache hit, decode/upload 시간을 기록한다.
- 같은 구간을 반복 왕복해 JS/WASM/GPU 자산이 계속 누적되지 않는지 확인한다. iPhone은 장시간 발열과 탭 복귀도 시험한다.
- 로컬·느린 모바일망 가상 조건 모두 cold/warm cache를 구분한다. 플레이 구간용 변환물이 준비된 상태의 끊김과 최초 준비 시간을 별도로 보고한다.
- 구체적인 GPU 메모리·대역폭·첫 진입 시간 상한은 대상 iPhone과 P2/P4 측정 뒤 정한다. 확인하지 않은 성능 수치를 보장하지 않는다.

## 7. 로컬에서 Oracle로 옮기기

- `SOURCE_ROOT`, `CACHE_ROOT`, `BIND_HOST`, `PORT`, 외부 base URL을 설정으로 분리한다. 클라이언트는 상대 URL과 manifest를 사용한다.
- 개발 UI와 API는 같은 origin 경로로 제공한다. production build도 같은 계약으로 배포하고 MIME(`application/wasm` 포함), Range, cache header를 유지한다.
- 변환은 가능하면 현재 PC에서 수행해 결과를 서버로 복사한다. 서버가 x86-64인지 ARM64인지와 무관하게 읽을 수 있는 파생 포맷을 사용하고 native 도구는 아키텍처별로 준비한다.
- Linux 컨테이너 또는 재현 가능한 실행 스크립트를 준비한다. 입력 데이터는 읽기 전용 volume, 캐시와 세이브는 별도 volume이다.
- 원격 공개 시 HTTPS와 단일 사용자 접근 인증을 붙이고, Range 요청에도 인증이 적용되게 한다. 대용량 영상을 애플리케이션 메모리에 모두 읽지 않는다.
- Oracle 계정/실제 quota/디스크/대역폭/CPU를 받은 뒤 부하 시험한다. Free Tier의 실시간 인코딩 속도나 자원 확보를 전제하지 않는다. [Oracle 공식 안내](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
- 이관 순서는 **같은 manifest로 Linux 로컬 검증 → 파일/캐시 업로드와 해시 확인 → 서버 설정 → 두 브라우저 접속 → 저장 백업·복구 시험**이다.

## 8. 구현 효율과 재사용

- 이후 시리즈와 공유할 후보는 asset 서버, 압축·아카이브 도구, 미디어 전달, input action map, save infrastructure다. 게임별 VM·전투·맵·렌더 규칙은 `games/udg`에 둔다.
- 첫 작품 구현 전에 전 시리즈 범용 엔진을 설계하지 않는다. 두 번째 작품에서 실제로 공통임이 확인된 코드를 분리한다.
- 조사마다 관측/가설/미확인을 구분하고 바이너리 hash·주소·fixture를 기록한다. 함수 전체 dump 대신 특정 기능의 entry→state change→출력 경로를 따라간다.
- 기존 공개 도구는 버전·라이선스·실제 출력 품질을 확인한 뒤 재사용한다. 후보: [Danganronpa Another Tool](https://github.com/Liquid-S/Danganronpa-Another-Tool), [Ultra Despair Extractor](https://github.com/ContinualDissapointment/Ultra-Despair-Extractor). 후자는 스스로 WIP와 Vita layout·복잡한 모델의 제한을 명시하므로 완성된 모델/애니메이션 파이프라인으로 취급하지 않는다.
- 조사용 프로브는 제품 파서가 아니다. production parser는 경계 검사·잘못된 입력·변환 실패·중단 복구까지 구현한다.
- 다음 모델은 `SOL_HANDOFF.ko.md`부터 읽고 P1의 작은 작업 단위로 진행한다. 수행하지 않은 테스트를 완료 표시하지 않는다.

## 9. 남은 정보와 위험

현재 계획을 멈출 질문은 없다. 다음 사항은 해당 단계 전에 확인한다.

| 항목 | 확인 시점과 영향 |
| --- | --- |
| iPhone 모델과 iOS 버전 | P2 실기기 검증 전. 텍스처 예산·최소 지원 버전·화질 프로파일 결정 |
| 한국어 패치의 변경 범위 | P1. 텍스트/폰트만인지 executable/script도 바뀌었는지 fingerprint와 표본으로 조사 |
| 변환 캐시용 여유 디스크 | 대량 변환 전. 표본으로 크기를 추산한 뒤 전체/장별 변환 결정 |
| LIN·EV8 opcode와 native gameplay 비중 | P3. 단순 스크립트 플레이어만으로 게임이 실행된다고 가정하지 않음 |
| BNC/애니메이션/맵 충돌의 미해석 필드 | P3~P4. 최초 구간에서 해결하지 못하면 콘텐츠 확장 전에 조사 범위를 재설정 |
| USM/ACB/AWB 실제 codec·track 대응 | P1. 사용할 decoder·remux·transcode 경로 결정 |
| 원작 세이브 호환 | 독자 웹 세이브 후 별도 작업. 이번 필수 목표에 포함하지 않음 |

장기 목표의 완료는 원작 전체를 두 타깃에서 플레이할 수 있고 콘텐츠·상태·저장 검증을 통과한 때다. 이번 산출물의 완료는 이 계획과 재현 가능한 사전 조사 기록까지다.
