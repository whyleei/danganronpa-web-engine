# Steam game.exe 원작 엔진 아키텍처

2026-11-23. Steam 원본을 대상으로 한 정적 역공학이다. 이 문서에서 부팅과 프레임 순서는 바이너리의 분기와 호출 관계를 뜻한다. 원작 프로세스에서 프레임을 계측하거나 브라우저 통합을 다시 실행한 기록은 없다. TypeScript의 모듈 이름과 설계는 마지막 절에서만 비교한다.

## 1. 대상과 증거

| 항목 | 이번에 확인한 값 |
| --- | --- |
| IDA Multi MCP | `bit8`, Steam `game.exe`, metapc-64, 포트 6345. 별도 `rrnv` 인스턴스는 Vita ARM32였다. |
| 바이너리 식별 | 로컬 `game.exe`의 파일 SHA-256과 IDA 입력 SHA-256이 모두 `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009`이었다. |
| 주소 표기 | 이하 주소는 Steam 이미지 베이스 `140000000`을 뺀 RVA다. 예를 들어 `1225F0`의 IDA 주소는 `1401225F0`이다. `+144`처럼 적은 객체 필드 오프셋은 십진수다. 플래그 마스크는 16진수다. |
| 증거 구분 | **D**는 이번 IDA 디컴파일, **A**는 이번 ASM·호출 위치·바이너리 테이블 확인, **R**은 기존 분석이나 CPK 기록 재사용이다. 함수의 역할명은 관찰한 동작에 붙인 설명이다. |

저장 문서는 시작 주소와 교차 참조를 찾는 데 사용했다. 간접 호출은 테이블 슬롯이나 로드 명령으로 해석할 수 있는 경우만 연결했다. 아래 호출 트리는 선택된 경로를 기록하며, 조건부 호출과 별도 스레드 경계는 해당 줄에 적었다.

## 2. 프로세스 시작과 모드 진입

```text
1F0320 PE entry
  1F0324 security cookie 호출 → 1F032D에서 1F0334 CRT로 점프
  1F0334 CRT → 1F0477에서 0F6310 WinMain 호출
    0F6B80 Steam 시작 조건 검사
    114040 플랫폼·창·그래픽 초기화
      110D40 → 111510 → D3D11CreateDevice
        DXGI swap chain을 82C1A0에 게시
      121670 / 126CA0 ... 플랫폼·그래픽 경로
      105240 [동기 분기]
      CInit2Thread 생성 → 115370 [별도 스레드 분기]
        115377 가상 슬롯 0 → 113980 → 105240
    114B50 Win32 메시지·프레임 루프 [114040이 0 반환한 경우]
      메시지 처리 또는 초기화 스레드 상태 확인
      114D5B → 1225F0 [실행 조건 충족]
      WM_QUIT → 125F30 → 10E110 → 085300 → 플랫폼 종료
    0F6BA0 Steam 종료 처리

105240 엔진 초기화 [두 플랫폼 시작 분기의 공통 진입점]
  085810
    104BE0 arena 준비
    B6B40 파일·아카이브 시작
    BBAC0 → BB9A0 모드 관리자·task stack 준비
    07FC50 UI 상태 준비
    timeGetTime → 104170 RNG 초기화
    077690 → 0780D0 → 097ED0 순차 호출
    A3530 스크립트 상태 초기화
    F2930 → 06B280 → BD820 오디오 초기화 → 105620 순차 호출
    BBBF0(0,0,0) 첫 모드 요청 → 12A140
```

**초기화 게시와 실패.** `114040`의 `82649A` 분기가 동기/스레드 경로를 고른다. 동기 경로는 `105240` 호출 뒤 `806066=0`, `833CB8=1`을 기록한다. 스레드 경로에서는 `8264D8`에 0x38바이트 객체를 게시하고 `806066=1`을 설정한다. `1149F3`이 넣는 vtable `2400C0`의 첫 슬롯이 `113980`이며, 그 함수는 `105240`으로 점프한다. `115370`은 가상 호출 뒤 `_endthreadex(0)`을 호출한다. 따라서 worker 종료 코드와 엔진 성공은 구별해야 한다. `114B50`은 `GetExitCodeThread`의 259를 대기로 처리하고, join·핸들 해제 뒤 준비 바이트를 게시한다. 시작 오류에는 별도 상태 `806020/806028`이 있다. `105240`은 `085810<0`이면 -1을 반환하며 캐릭터 텍스처 카운터 `802B24`도 검사한다. **D+A**

**부팅 수명.** `085810`이 32 MiB 작업 블록 세 개를 `786A60`, `786A68`, `Block`에 둔다. `104BE0`의 arena 포인터 `7EBB18`에서 `BBAC0`이 176바이트 모드 객체를 할당한다. `A3530`은 `760750`에서 0x9CD0 영역을 비우고 `760750=0x0801`, `767094=1`을 기록하며 스크립트 task stack과 `ONESHOT.BND`, `BUSTUPANM.BND`를 준비한다. `114B50` 종료 경로의 `085300`은 `BBA90(6)`, `BBC30`, `A3A70`, `F2EB0`, `0023A0`, `BDB50`, `1153B0`을 순서대로 호출한다. `114B50`은 이후 플랫폼 자원·COM·작업 블록을 정리한다. `085350`은 `104C00@105195`에서 별도로 호출된다. 상위 초기화 함수의 연속 주소만으로 `085810`의 하위 함수로 분류할 수 없다. **D+A**

### 2.1 모드 관리자와 task 계약

| 구성 요소 | 호출·상태 계약 | 범위 |
| --- | --- | --- |
| `BBBF0(mode, submode, flags)` | 새 모드는 `7EBBAC/7EBBB0`, 이전 모드는 `7EBBB8/7EBBBC`, 전환 마스크는 `7EBBB4=flags\|1`에 기록한다. `BBC70`이 `BC290, BC210, BC1C0, BC220, BC230, BC280` 순서로 **push**한다. 실행은 stack top 기준이다. | D+A |
| `10C7E0 → 10C700 → 10C7A0` | 레코드는 16바이트이며 callback과 `+8` 초기화 여부를 저장한다. top의 phase 0이 0을 반환하면 초기화 완료를 기록하고 phase 1로 진행한다. nonzero는 다음 pump까지 유지한다. pop은 phase 2 정리를 호출한다. 같은 기구를 모드, 시작 화면, 스크립트·이벤트 내부 작업에 사용한다. | D+A |
| `786270` / `BBA90(phase)` | 모드 관리자 `+0`이 전환 stack, `+144`가 모드 callback, `+152`가 활성 바이트다. 활성화 전에는 일반 프레임 phase 전달이 제한된다. `BBA90`은 확인 후 callback으로 tail dispatch한다. | D+A |
| 기존 모드 → 새 모드 | `BC220 → BBE10`에서 활성 모드 phase 6을 호출하고 잔여 actor를 정리한다. 플래그 0x600 등의 조건이 맵·캐릭터 관련 정리에 영향을 준다. `BBF4B`에서 `A3130`으로 이전 LIN을 해제하고, `BBF91–BBF9F`에서 새 callback을 표에서 읽어 저장한다. `BC1C0`이 phase 0을 호출하며 `BC210 → BBCE0`이 데이터 worker 완료를 처리한다. `BC290 → BC090`은 phase 1, 선택적 화면 단계, phase 2를 호출한 뒤 전환 마스크를 0으로 하고 활성 바이트를 1로 만든다. | D+A |
| 데이터 worker `BBB50` | 함수와 인자를 `786278/786280`에 두고 `786268`의 CThread_Datset을 관리한다. `0978B0`은 이 스레드 객체의 가상 슬롯 0을 호출한다. `BBCE0`이 worker 객체를 수거한다. 프로세스 초기화의 `CInit2Thread`와 별도다. | D+A. 모든 fallback 조건은 미확정. |

`3018E8`의 행 포인터와 행의 실제 64비트 값을 읽었다. `3018A0`의 mode 0/sub 0은 `097550`, sub 1은 `097C90`이다. `3018C0`의 mode 1/sub 0,1,2는 각각 `086230`, `086C40`, `08AD20`이다. 따라서 시작 로고, 타이틀, 일반 게임과 이벤트가 하나의 전환 관리자에서 교체된다. **D+A**

### 2.2 새 게임의 LIN과 일반 모드 활성화

```text
BBBF0(0,0,0) → 097550 [시작 화면의 mode 0/sub 0]
  phase 0 → 0970E0 [CMAPPRG00_START, +80 stack] → 0972D0
  phase 2 → 0978D0 [시작 task들을 stack에 등록]
  phase 3 → 10C700 → ... → 0977C0 → BBBF0(0,1,2)
BBE10 → 097C90 [타이틀의 mode 0/sub 1]
  phase 3 @097CA4 → 097AA0 [전환 중이 아니고 새 게임 선택]
    7B9360/786A90 초기화 → 099A90 등 → 7EAAC3=0
    BBBF0(1,0,164)
BBE10 → 086230 [일반 mode 1/sub 0]
  phase 0 → 341190에 1바이트 상태 게시 → 085C10
    [체크포인트 분기] 09A1C0 → 03F850 → A34E0
    BBB50(085C70,0)
      [새 게임 확인 경로] A5DC0(0,0,0,0) → A3DB0 → A4300 → A5590
      [복귀·다른 좌표] 저장된 좌표와 플래그에 따라 다른 분기
  phase 1 → 7EBBC4=0
  phase 2 → 0863E0 → 일반 모드 활성화
```

`097AA0`은 `7EBBB4` 및 메뉴 결과를 검사한 뒤 현재 상태·체크포인트 각각 0x32768바이트를 초기화한다. `085C70@085CC8–085CD7`은 RCX와 RDX를 0으로, R8D를 `7EAAC3`의 부호 확장 값으로, R9D를 0으로 넘긴다. `A5DC0`의 경로 생성과 함께 확인한 첫 요청은 `e00_000_000.lin`이다. 기존 검증에서 나중에 나타나는 `e40_000_000.lin`과 구분된다. 시작 worker가 `A3DB0`을 직접 부르는 발판이 있으며 이후에는 모드 phase가 VM을 구동한다. 위 순서는 새 게임 분기의 정적 도달 경로다. **D+A**

## 3. 원작 프레임과 출력 완료

```text
114B50 Win32 pump
  1225F0 [833CB8 준비, 833CB9 정지 여부, 상위 시간 샘플 검사]
    121B20 [clock·입력·렌더 작업 버킷 설정]
      105B30(1) → 105BF0 [입력 샘플] / 122BC0 [버킷 선택]
    105280(1) [simulation, 802BE7/802BE8 등 조건]
      002850
        BBA50 → 10C700 [전환 작업이 있으면 이 단계에서 소비]
        BC2D0 [전환 작업과 movie 플래그 조건 충족 시 actor callback]
        BBA90(3) [전환 작업이 없을 때]
      0028A0 [002850 반환이 음수가 아닐 때]
        월드 body 목록 → FB350 물리 → 1014B0 채널 → BC380 판정 범위
        BBA90(4) → FD470 / FD920 / 12A900 [각자 별도 조건]
    10D7C0 아카이브와 진행 중 I/O pump
    105380(1) → 002B70 [제출 준비]
      124B80 [카메라 전역·view에서 행렬 계산] → BBA90(5) [모드의 작업 적재]
      1084C0 → 118970 → 119900 [조건부 모델 작업·pose 준비]
    121D70 [작업 데이터 전달, 화면별 렌더]
      124990 조건부 플랫폼·movie 쪽 경로
      124B00 → 작업 종류 1..12별 backend callback
    12279B [82C1A0, IDXGISwapChain::Present(1,0)]
```

1. `121B20`은 관찰한 Steam 분기에서 정수 delta `802C9C=32`, float delta `802CA0=32.0`, 정규화 `802CA4=1.0`을 한 번 게시한다. `105280`은 조건에 따라 `802C90`의 하위 frame 번호와 상위 clock 누계를 바꾼다. `105B30`은 장치 입력 갱신, 패드 슬롯 선택을 한다. 장치별 모든 디바운스·백그라운드 입력 정책은 이번 범위 밖이다. **D+A**
2. 전환 pump가 호출되면 `00287A`가 `002894 xor eax,eax`로 분기해 actor·phase 3을 건너뛴다. `105363 jns`는 그대로 `10536D call 0028A0`으로 간다. 물리·채널·phase 4의 실행 여부는 이어지는 `0028A0`의 별도 월드 조건에서 정해진다. `BBA50`은 당해 pump에서 마지막 task를 꺼낸 경우도 1을 반환한다. **D+A**
3. `1225F0`은 시뮬레이션 호출 뒤 `10D7C0`과 렌더 단계를 별도로 진행한다. `802C13`의 상위 바이트가 1보다 크면 `802C15`에 view 번호를 기록해 `105380/121D70`을 반복한다. `121D70`은 UI 작업 배열의 80바이트·96바이트 레코드를 복사하는 두 경로를 갖고, `124B00@124B42`는 연결 리스트에서 형식별 함수를 호출한다. `110D40@110F32`의 DXGI 생성 호출이 출력한 swap chain은 `82C1A0`에 저장된다. `12279B`는 그 객체의 `+0x40` 슬롯에 `EDX=1, R8D=0`을 전달한다. 생성 경로와 COM 슬롯을 대조해 이 호출을 `Present(1,0)`으로 식별했다. 모든 그래픽 백엔드 슬롯·멀티뷰·특수 패스는 미확인이다. **D+A**

**첫 정상 프레임의 기준.** 일반 모드 활성화 뒤 적용되는 phase 3, 월드·pose, phase 4, phase 5 준비, backend 소비 및 출력 경계를 한 root 실행으로 추적한다. 호출하지 않는 조건부 분기는 해당 플래그와 함께 표시한다. 전환 중 출력만 한 루프, 시뮬레이션 완료, 렌더 작업 큐 생성, 실제 출력을 별도로 집계해야 한다. 이번 조사는 원작의 완료 경계를 찾아냈고, 특정 원작 프레임을 디버거에서 통과했다고 집계하지 않는다.

## 4. LIN/EV와 일반·이벤트 모드

### 4.1 LIN 디스패치와 요청 전달

| 원작 경로 | 직접 확인한 데이터와 수명 |
| --- | --- |
| `A3530 → A5DC0 → B6C20 / 10DDC0 / 115440 / 10DA40 / AADD0` | `760760`부터 깊이마다 0xC90바이트 context가 있다. `760750` 상위 바이트가 현재 slot을 고른다. 로드는 slot 초기화, 이름 해석, 크기 질의, 버퍼 확보·읽기, 문맥 설치를 거친다. `AFA80`의 메모리 입력도 별도 분기로 존재한다. **D+A** |
| `A3DB0 → A6EA0` | VM 전에 task·I/O·플래그·대기 조건을 확인한다. `A6EA0`은 context `+16` 진행 PC와 `+20` 직전 PC를 구분하고 big-endian opcode를 읽는다. `A6F1B–A6F38`에서 `op-0x7000 <= 0x4F`를 확인하고 함수 포인터를 호출한다. 빈 슬롯 길이는 `216600`에서 읽으며 handler `AL==1`은 yield 분기로 간다. `7025` 재시도 분기는 PC 및 스크립트 비트 0x2000을 함께 처리한다. 80개는 표의 주소 범위이며 각 슬롯과 `7030` selector의 의미는 별도 검증 대상이다. **D+A** |
| `A3130 → A5B30` | pop은 진행 중 파일 요청을 기다려 반환하고, 렌더 동기화 뒤 문맥의 UI·텍스처 참조를 해제하며, 소유한 EV와 빌린 EV를 분기해 처리한다. `A3130`은 모드 경계에서 이를 호출해 기존 VM context와 관련 전역 상태를 정리한다. 현재 모드 callback을 바꾸는 일과 문맥을 비우는 일은 같은 전환 안의 별도 단계다. **D+A** |
| `7021/7022` 맵·자원 요청 | 기존 명령 분석과 이번에 확인한 `BACE0/BAE70`은 맵 요청, 완료 확인, 활성 맵 게시가 분리됨을 뒷받침한다. 이번에는 모든 맵 명령 분기와 scene selector를 재검증하지 않았다. **R(명령 의미)+D(공통 캐시 경계)** |
| `7026 → 09E6D0 → A7AF0` | 새/기존 플레이어와 플래그에 따라 `024A10`, `06C980` 배치, `060F80` 카메라, `024340` chaser 관련 호출이 갈린다. `024A10@024BEA`에서 `7EBC08`에 actor를 게시한 뒤 위치 구조의 `+4` float로 `060F80`을 호출한다. VM의 요청과 이후 actor callback은 별도 호출이다. **D+A** |
| `7027 → 09E790 → 06C5D0 → 06E350 → 06BCF0` | placement의 actor ID·파라미터·참조를 전달한다. `06BCF0`은 등록 분기에 따라 일반 actor 또는 컨트롤러 생성 경로 `0247F0`을 사용하고 위치·방향·상호작용 후보를 연결한다. 이후 선택된 객체는 월드 또는 컨트롤러 루프에서 소비된다. **D+A.** 모든 EV factory는 미확정. |
| `09E540 → A8220` / `7028 → 09E860` | 전자는 EV를 context에 바인딩하는 경로다. 후자의 일반 모드 분기는 event ID, 복귀 좌표, 전환 플래그를 기록해 모드 요청을 게시한다. `09E860`에는 별도 event 경로도 있어 모든 `7028`을 `(1,1)` 교체로 해석할 수 없다. **D+A** |
| `7001 → 09BE30` / `A3A80` | `7001`이 보는 UI 대기 `767098`은 `A3A80@A3C37/A3C42`의 phase 5에서 `802C9C`를 빼고 0으로 포화한다. `A3DB0` 자체가 차감하는 `7B9738`은 별도 카운터다. phase 3의 읽기와 phase 5의 쓰기가 뒤집히면 경계 프레임에서 VM 재개가 달라진다. **D+A** |

### 4.2 한 root에서 일반 모드와 EVENT64 관리

```text
일반 086230
  phase 3 → 0860B0 → A3DB0 [조건부] → A6EA0 → 7028 → 09E860
    7ECAD0 event ID, 7ECAD2/4/6 복귀 좌표, 7ECAD8 초기화
    A2F80 상태 보존 → BBBF0(1,1,0x200) [해당 이벤트 분기]
  phase 4 → 086100 [카메라·컨트롤러 등]
  phase 5 → 086180 [맵 완료·추가 LIN 분기·UI]
  phase 6 → 08D560(6) → BAF00 / 07F540 [상태 존재 시] → 상태 clear
          → 08D560(6)
모드 관리자 BBE10
  기존 phase 6 → actor·선택적 자원 정리 → A3130 → 새 callback 설치
이벤트 086C40
  phase 0 → 086430 [48바이트 객체, 341198에 게시]
    BBB50(0866E0, owner) → 0866E0 → 0865F0
      04EE90(event ID) → I/O 준비 → 04B870 → 086B50 → 7ECAD8 게시
  phase 2 → 086FA0 [이벤트 내부 task를 등록]
  phase 3 → 086BC0 → 086E70 / A3DB0 → 내부 task pump
  phase 4 [이 모드의 추가 갱신 없음, 공통 월드 조건은 별도]
  phase 5 [owner+38==1] A3A80 → [owner+39] F2500 → 07F2D0(0/1)
  복귀 task → 086D90 → 086970 → BBBF0(이전 mode/submode,0x400)
  phase 6 → 7ECAD8=0 → 086520 → 341198=0
```

**이벤트 객체와 LIN 시작.** `04B870`은 EV 조각을 식별해 runtime task의 factory를 호출한다. `04F010`은 `task+16`의 가상 객체 `+48`에 metadata를 전달하고 `+104`에 entry와 `32*(end-start)`를 넘기는 초기 실행 경로를 가진다. `086BC0`은 `owner+37` 입력 정리, `+36` 실행 상태, `+39` 분기를 확인한다. `086E70/075340`에서 MSCRIPT의 `074DA0`으로 이어지는 경로는 entry 교체, 길이와 `318F38` 대 `802C90` frame guard를 확인한 후 `A5DC0`을 부른다. `086520`은 EV 소유 데이터를 `04F9D0`으로 정리하고 객체를 반환한다. **D+A**

**EVENT64의 자료 증거.** ID 64의 실제 CPK 매핑은 `e00_000_200.ev8`이며 MSCRIPT가 `[0,0,200]`을 요청한다. 이 매핑은 실제 자원 검사 기록에서 재사용했다. 반면 그 데이터를 처리하는 worker, phase, 가상 함수는 이번 IDA에서 확인했다. `A2F80`의 상태 저장과 `086970`의 좌표 복구를 이전 LIN PC의 일시정지·재개로 모델링하면 동작이 달라진다. 이전 context는 `BBE10→A3130`에서 이미 해제됐다. **R(파일 매핑)+D+A(경로)**. [이벤트 모드 자료 기록](EVENT_MODE_RECOVERY.ko.md)

## 5. 독립 서브시스템과 소유권

### 5.1 데이터 준비, 월드와 게임 객체

| 시스템 | 초기화·갱신·해제 근거 | 경계와 미확인 사항 |
| --- | --- | --- |
| CPK mount와 이름 검색 | `B6B40 → 10D930(301488,234B04,5)`이다. 테이블에는 `ha/a1.cpk`부터 `ha/a5.cpk`가 있고 우선순위 표의 처음 다섯 바이트는 0이다. `10D930`은 binder 정보 `8042A0/8042A8`, count `804298`, mount 상태 `804274` 및 요청 표를 초기화한다. `10CEF0 → 10CF80 / 10D190`에서 mount·poll한다. `10D14C movsx edx, byte ptr [rcx+rax]` 뒤 `1DD004`를 부른다. `10DDC0 → 1DC784`는 등록된 이름을 크기로 질의한다. **D+A** | 값이 같은 CPK 간 충돌 시 승자, 모든 loose-file fallback은 미확인이다. |
| 읽기 요청 | `8042C0`에 120바이트 슬롯 60개다. `1225F0 → 10D7C0 → 10D260`이 상태 1 읽기, 2 poll, 4 중지, 5 마무리 분기를 `10D2F0/10D470/10D540` 등으로 분기한다. consumer가 결과 버퍼를 가져가고 `10D800`으로 요청을 반환하는 사례가 EV·LIN·checkpoint에 있다. **D+A** | CRI 내부 압축 알고리즘 전체와 경쟁 시 요청 정책은 조사하지 않았다. |
| 맵·캐릭터 캐시 | `BACE0`은 두 맵 슬롯 `7EC25C/260`을 확인해 hit-ready 0, loading -2, 기타 pending -1, miss 1을 구분한다. `086180 → BAE70 → B4EC0`은 준비 결과를 확인한다. 활성 충돌 맵 포인터는 `804150`이다. `B5170`은 deferred `76B710/718`을 비우고 진행 작업을 정리한다. 캐릭터의 `023500 → B5390 → B6D00 → B7800`은 선택 표·은행과 파일 읽기를 연결한다. `B6340`에는 추가 motion 파일 읽기 분기가 있다. `BB310`은 actor를 정리하고 `B4B90`으로 이어지며 `B64D0`은 텍스처·은행 참조를 해제한다. **D+A** | `BBE10`에는 캐시 보존 분기가 있다. 어떤 리소스가 모든 mode 조합에서 남는지 전수 검증하지 않았다. |
| Actor·body·model | `BA520 → B9C20 / BA030 / BA3E0`에서 actor를 가져와 body/model을 연결한다. `BC2D0`은 `7EBB58`의 256슬롯 pool을 돌며 actor `+52` serial, `+1392` callback, `+32`의 억제 비트를 확인한다. `0028A0`은 별도의 월드 연결 목록을 따라 `actor+16` body를 선별해 `7EC280` 작업 배열을 만든다. `BA850 → BA2D0 / 108090 / B9D00`은 모델과 body의 해제, serial 무효화 및 unlink를 담당한다. **D+A** | VM 레코드나 캐시 레코드와 actor identity는 서로 다르다. 모든 특수 actor registry·할당 실패 처리는 미확인이다. |
| 플레이어 | `024120`의 상태 테이블 `2DEA98/2DEAB8`이 상태 1의 update `0590C0`, init `060180`을 고른다. `0596B9`는 이동 상태 테이블을 호출하며 `2E4300`의 상태 0 엔트리가 `04FAA0`이다. 그 뒤 `0596C4 → 024DA0`과 하위 `023B10` 등이 이어진다. 후보 등록 `0482D0 → 046E70`은 body flag와 참조·serial을 설정한다. `A7DD0`은 `7EBCB0+52`를 `7EBCB8`과 대조한다. `0227E0`은 상태 exit 뒤 `025280`/공통 파괴를 호출하고, state 1 exit `05DB70`에서는 task·GPU 참조·오디오 종료 호출이 따로 있다. **D+A** | 이동·조준·피격·상호작용 모든 분기와 무기 상태표는 전수 조사하지 않았다. |
| Enemy AI와 컨트롤러 | `086100@086141/086152/086163`은 `off2E36B0`에 대해 `040F80/041A10/041C40`을 부른다. 17개 controller 참조가 관리자 `+40`부터 있고, `041C40`은 가상 `+0x98`, controller `+16`의 actor를 통한 `024DA0` 조건부 호출, 가상 `+0x220`을 거친다. actor ID 81은 그 `024DA0`에서 제외된다. 해제는 controller 지연 필드 `+3228` 등의 조건을 거쳐 `0400D0`으로 간다. `0247F0`이 등록 경계다. 대표 분기에서 `042B40@042C9A → 003C90`, `025590@0255DB → 02BFE0`을 확인했다. 후자는 `+704`의 actor와 정수 명령을 소비하고 종료 opcode 75를 처리한다. **D+A** | 공통 actor callback과 phase 4 controller는 두 업데이트 경로다. 대표 AI 클래스의 판단·명령 실행을 확인했다. 모든 적의 탐지·길찾기·공격·전투 수치와 가상 함수는 미확인이다. |

### 5.2 물리, pose, 카메라와 UI·렌더

| 시스템 | 원작 근거와 상태 흐름 | 경계와 미확인 사항 |
| --- | --- | --- |
| 물리·충돌 | `0028A0@0029FD → FB350 → F9AF0`. 선별한 body 배열, 개수, 활성 충돌 자료를 solver에 전달한다. 지형 조회는 `F8D00 → F6F60/F6E60`에서 폴리곤 질의를 수행한다. 이후 root는 `1014B0` 채널 갱신과 `BC380` 판정 범위로 이어진다. `FD470/FD920/12A900`은 phase 4 뒤의 별도 경로다. **D+A** | 모든 solver 모드, 이동 지형·투사체 판정 및 효과 수명은 미분석이다. |
| Motion과 pose | `1014B0`에서 model `+40` PSCa, `+48/+56` 채널, `+64` 은행, `+552` 보조 쪽을 읽는다. 채널 `+16` 명령과 `+32` 결과 키를 갱신한다. `BC380 → 1082E0 → 1073B0`은 판정용 본이 필요할 때 pose를 요구한다. `107FE0`은 model `+212`와 `802B80/88` joint pool로 208바이트 노드들을 엮는다. `1073B0 → 107140 / 10F290 / 106C80 / 106810`은 부모·루트·보간·계층을 계산하고 joint `+144` 등에 결과를 남긴다. `119900@119E10/E37/E44`의 렌더 준비도 `107FE0/108360/1073B0`을 사용한다. **D+A** | 채널 advance와 pose 평가는 별도다. 판정과 렌더가 같은 pose 기구를 호출한다. 특수 joint 분기와 scratch 재사용 수명 전체는 미확인이다. |
| 카메라 | `024A10 → 060F80(float)`은 actor heading, 카메라 목표 `2E4508`, 설정·초기값 `7EBBEC/7EBBD0/7EBBD4`에서 네 history 슬롯을 채운다. `A24F0(500)` 및 `7EBC10` 조건에 따라 별도 추적 대상을 선택한다. `086100 → 0583C0`에서 mode별 분기가 실행된다. `05A870`은 `040190/040230`의 컨트롤러와 충돌 조건에 따라 `057620` 또는 `05BF00`으로 간다. **D+A** | 1인칭·연출·특수 충돌 회피 모든 카메라 mode는 미확인이다. |
| UI 부팅과 생명주기 | `079A90`에서 `CDBE0/CDC30`, `D1B90/D1BD0`, `F5B00/F5B50` 자원·초기화 호출 순서를 확인했다. `3366A0`은 296바이트 UI 슬롯 표를 가리킨다. `07F540 → 125F30 → 0783A0 → B5820`으로 작업 참조를 먼저 반환한다. 이후 1..59 슬롯의 보호 플래그·목록을 검사하고 `+208`의 texture ID 참조를 감소·무효화한 뒤 자식·배열을 해제한다. **D+A** | 개별 HUD 전체, `079A90`의 모든 분기와 리소스 별칭은 미확인이다. |
| UI 도형 및 글리프 제출 | `07F2D0(0)`은 `078420`을 부르고 슬롯의 활성 `+2`, pass `+293`을 검사한다. 갱신·평가 뒤 `080CC0/084750`을 거치며 pass 1 종료에서 `078440 → 078150`으로 작업을 정리한 뒤 `078330 → 11F200`으로 제출한다. 별도 사각형 경로 `078460@0784AD → 11FA90`은 그룹과 타입 5 작업을 게시한다. `A3A80 → AB9A0`은 `B8370 → B9610` 글자 배열 처리 후 `B88B0`으로 위치 결과를 읽는다. `B9610 → B91B0 → B9430 → 11FBC0`에서 글리프 작업을 적재한다. `B88B0`은 좌표 getter다. **D+A** | `078330`의 일반 도형과 `11FA90`의 사각형은 다른 큐 입력 형식이다. 두 형식과 글리프가 같은 backend 소비 단계로 합류한다. 모든 블렌드·동일 버킷 타이브레이크는 미확인이다. |
| 렌더러 | `122BC0`은 view별 버킷 영역을 설정한다. `11F200`은 `806078/806080` 여유와 96바이트 payload 개수 `8340B8`을 확인하고 `806088` 버킷에 링크한다. `11FA90/11FBC0`의 80바이트 계열은 `83408C/834090`과 `11E9B0`을 쓴다. `121D70 → 124B00`이 실제 backend callback을 구동하고, root가 DXGI `Present(1,0)`을 요청한다. 모델 쪽은 `119900`에 pose·재질/작업 준비가 있다. **D+A** | 원작 framebuffer 계측과 모든 GPU state·depth·정렬 분기는 미확인이다. |

### 5.3 오디오, 동영상, 저장

| 시스템 | 원작 근거와 상태 흐름 | 경계와 미확인 사항 |
| --- | --- | --- |
| 오디오 | `085810 → BD820`에서 `12C960`, `SOUND.BND` 관련 준비, `12BEC0/12C250/12C380`, `BDA10`을 호출한다. `BD290`은 ID·시트 슬롯과 유휴 핸들을 확인해 `12C610`으로 재생하고 실패 시 -1을 반환한다. `BD420`은 위치 처리 후 이 경로를 사용한다. `BD5A0 → 12C8D0`은 중지, `BDB50 → 10E110`은 해제 쪽이다. phase 5 `105380`에도 `10E6F0` 호출이 있다. **D+A** | voice/bus 구조 전체, fade·스테레오 및 middleware 내부 mixer는 미확인이다. |
| 동영상 | `7005 → 09C160`이 번호와 옵션을 context에서 읽고 경로 계열 `movie_%03d` 및 `.usm`으로 존재를 확인한다. `126E70/126E90/126E60`으로 재생을 설정하고, 대기 분기에서 VM PC와 movie 월드 bit 0x10을 변경한다. `126E20` 완료 판정 후 script 상태와 0x10을 해제한다. `002850`이 이 동안 actor step을 억제할 수 있고, `121D70 → 124990`에 movie 상태를 판독하는 출력 분기가 있다. **D+A** | 모든 옵션·자막·오디오 동기·재생 실패 처리의 동등성은 미확인이다. |
| Checkpoint 및 저장 파일 | `09A3D0`은 현재 `7B9360`에서 체크포인트 `786A90`으로 0x32768바이트, `09A1C0`은 반대로, `099860`은 별도 `3427E0`으로 복사한다. `098480`은 저장 관련 stack `3427B8`을 구성하고 `802BE8\|=0x20`을 설정한다. `098A90`에서 checkpoint 복사와 저장 UI 단계 `09B810`이 모두 보인다. `09B810@09B95A`는 로컬 읽기 `112AE0`, `09B9C4/09B9EA`는 슬롯 경로 `09B490`으로 정한 두 파일에 `112BB0 → CreateFileW/WriteFile`을 호출한다. `0986F0 → 09B5B0 / 097F30`은 0x32860 포장 데이터의 크기와 버전 바이트를 검사하고 성공 시 `7B92B0` 쪽으로 복사한다. **D+A** | RAM checkpoint와 파일 저장 구조가 구별된다. 모든 슬롯 파일 스키마, 실패 복구·원자성, Steam Cloud 동기 여부는 미확인이다. |

### 5.4 상태 소유권 요약

| 상태 | 생성·게시 | 사용·해제 |
| --- | --- | --- |
| 프로세스·프레임 clock·출력 | `114040/114B50 → 1225F0/121B20`, 준비 비트와 clock 전역 | 모든 mode가 읽는다. pause·전환·present 상태는 서로 다른 조건이다. |
| 모드와 대기 작업 | `BBAC0`의 `786270`, `BBBF0`가 요청과 stack 게시 | `BBA50/BBA90`, 이전 phase 6과 새 phase 0/1/2의 수명 경계를 관리한다. |
| Script context / EV | `A3530/A5DC0`의 context, `086430/0865F0`의 event owner 또는 `A8220`의 context 바인딩 | 동일 EV 참조가 공유될 수 있다. `A5B30`의 소유·차용 분기와 `086520`의 해제 경로가 실제 책임을 구분한다. |
| 맵·actor·model·body | 파일/캐시가 자료를 준비하고 맵을 게시한다. `BA520` 계열이 runtime 객체를 만들고 player `7EBC08` 또는 controller에 참조를 게시한다. | VM이 생성·변경을 요청한 뒤 actor callback, controller, physics, pose 소비자가 같은 actor를 사용한다. actor unlink/serial 무효화와 캐시 해제는 별개 단계다. |
| Joint와 카메라 | 모델/pose 작업 pool에 본 결과를 기록한다. 카메라는 별도 history와 추적 actor 참조를 가진다. | 판정·부착·렌더가 joint 결과의 소비자다. 카메라가 이를 읽는 조건과 actor 제거 시 참조 무효화는 추가 확인 대상이다. |
| UI·GPU·오디오 | UI 슬롯이 자원 참조를, 작업 큐는 제출할 payload를 가진다. 오디오는 시트와 재생 핸들을 분리한다. | backend 소비 또는 동기화 경계 후 텍스처를 해제한다. 오디오 종료는 actor 상태·모드·프로세스 경계에서 각자 호출된다. |
| 현재 상태·저장 | 현재 work/flag, 체크포인트 사본, 파일 입출력 버퍼 및 슬롯 선택 상태가 별도다. | 재시작은 checkpoint 복구를, 영구 저장은 별도 stack·파일 포장·파일 출력을 사용한다. |

## 6. TypeScript 엔진과의 대응

아래는 원작 조사 뒤 현재 소스와 기존 실제 CPK 기록을 대조한 결과다. 자료 공급·부분 실행·완전한 root 프레임은 서로 다른 검증 범위다.

| 원작 역할 | 현재 TypeScript 경로 | 확인된 범위와 차이 |
| --- | --- | --- |
| `114B50/1225F0` root, `121B20` 입력·clock | [game.js](../public/game.js), [game-input.js](../public/game-input.js), [NativeClock](../src/runtime/native-clock.ts) | 입력 어댑터와 시간 모듈이 있다. 실제 게임 진입점은 Run을 비활성화하며 root 세션을 만들지 않는다. 테스트가 공급한 32 단위 샘플과 브라우저의 정상 frame sample은 구분된다. |
| I/O와 자원 준비, `BACE0/BAE70` 맵 | [asset-client](../public/asset-client.js), [prepared-store](../src/server/prepared-store.ts), [native-map-cache](../src/runtime/native-map-cache.ts), [native-map-publish](../src/runtime/native-map-publish.ts) | 실제 Steam 두 모드의 공통 자료 계약과 EVENT64 일치가 기존 기록에 있다. 원작의 mount table과 I/O 슬롯을 이식할 필요는 낮다. 맵 준비 완료와 월드 게시 순서는 유지해야 한다. |
| 모드 queue 및 root phase | [native-mode-queue](../src/runtime/native-mode-queue.ts), [native-mode-cleanup](../src/runtime/native-mode-cleanup.ts), [native-world-loop](../src/runtime/native-world-loop.ts) | queue와 월드 단계의 구성 요소가 있다. `managerBusy`는 actor·phase 3을 막는 데 쓸 수 있다. 단, I/O 준비와 전환 task pump를 공통 `preparation.pending`에 묶으면 root가 먼저 반환할 수 있다. `lastFrameComplete`는 월드 단계의 완료 신호다. |
| LIN/EV 및 화면 대기 | [LinMachine](../src/runtime/lin-machine.ts), [ScriptSession](../src/runtime/script-host.ts), [NativeScriptContexts](../src/runtime/native-script-context.ts), [NativeEventRuntimeMode](../src/runtime/native-event-runtime-mode.ts), [EventScriptSession](../src/runtime/event-script-session.ts) | 이벤트의 실제 EV8→LIN과 PC53 도달은 확인 기록이 있다. 일반 mode와 이벤트 mode는 한 VM·context를 쓰는 방식으로 접합할 수 있다. 일반 `ScriptSession.prepare`의 교체 경로는 살아 있는 canonical context와의 연결을 명시적으로 해결해야 한다. 기존 진단용 스택은 서비스 경로와 격리한다. |
| Actor·player·controller | [native-actor-pool](../src/runtime/native-actor-pool.ts), [native-player-update](../src/runtime/native-player-update.ts), [native-enemy-ai](../src/runtime/native-enemy-ai.ts), [native-ai-sequence](../src/runtime/native-ai-sequence.ts) | 실제 CPK actor의 `0590C0` 계열은 입력 잠김·후보 없음에서 같은 body/model/channel로 반환했다. phase 4 controller 전체와 실제 입력에 따른 player 상태·무기 전환은 root에서 입증되지 않았다. |
| Physics·camera·pose | [native-body-solver](../src/runtime/native-body-solver.ts), [native-camera](../src/runtime/native-camera.ts), [native-model-motion](../src/runtime/native-model-motion.ts), [native-actor-bounds](../src/runtime/native-actor-bounds.ts), [model-transform](../src/runtime/model-transform.ts) | map/body·motion·camera의 구현과 검사가 있다. 원작처럼 한 모델 상태의 pose를 판정과 렌더 양쪽이 소비하는 root 경로는 미검증이다. 미리보기 [CharacterObject](../src/runtime/character-object.ts)가 독립 재생 상태를 만들 수 있으므로 게임 actor의 재생 상태로 중복 사용하면 안 된다. |
| UI phase 5, render work→표시 | [NativeUiResources](../src/runtime/native-ui-resource.ts), [DialogueHost](../src/runtime/dialogue-host.ts), [공통 대화 표시·브라우저 어댑터](../public/native-dialogue-view.js), [World3D](../src/runtime/world3d.ts), [Renderer3D](../src/runtime/renderer3d.ts) | 실제 CPK는 창 1·글리프 1 및 제출 owner 바인딩을 확인했다. GPU draw 0, root frame 0이다. 기존 독립 GPU draw 4회와 픽셀 확인은 브라우저 출력 기구 자체의 증거다. `World3D.render`가 `begin`에서 clear하므로 phase 5 즉시 draw와 연결하면 순서에 따라 UI가 지워질 수 있다. |
| 오디오·동영상·저장 | [game-sound.js](../public/game-sound.js), [sound-cues](../src/server/sound-cues.ts), [게임 상태](../src/runtime/native-game-state.ts) 및 서버 미디어 공급 경로 | 일부 자료·일반 상태 모델이 있다. 한 root에서 오디오 handle, movie의 VM blocking, 슬롯 저장·재진입 수명까지 이어지는 동작은 이번에 확인하지 못했다. |

기존 기록의 `0590C0` 호출은 만들어진 actor callback에 샘플을 직접 전달한 검사였다. 사전 변환과 저용량 모두 `e00_000_200.lin`의 실행·context PC53이며 Chromium 기록은 준비 2, GPU draw 0, root frame 0이다. 코드에서 Run gate도 확인했다. 기존 회귀 로그는 470개 통과다. 이번 작업은 그 기록을 읽고 원작 호출을 다시 분석했으며 테스트나 브라우저 검증을 재실행하지 않았다. [Node 기록](../cache/verification/player-interaction-node.json) · [Chromium 기록](../cache/verification/player-interaction-browser.json) · [기존 회귀 로그](../cache/verification/player-interaction-tests.log) · [이전 웹 아키텍처 검토](ENGINE_ARCHITECTURE_REVIEW.ko.md)

### 6.1 첫 프레임에 필요한 연결과 설계 판단

1. **하나의 root와 두 모드 callback을 연결한다.** `game.html` 진입 맥락에서 모드 관리자, clock sample, 입력, 공통 world를 묶는다. 일반 phase 3은 일반 LIN을 구동하고 이벤트 phase 3은 기존 `NativeEventRuntimeMode`를 구동한다. 둘은 같은 context manager와 자원 공급자를 사용한다. 전환은 callback 교체와 이전 context 해제의 순서를 유지한다. 모드가 로딩 중이라고 해서 queue pump와 모든 공통 단계를 막으면 `002850/0028A0`의 관찰 가능한 분기가 사라진다.
2. **월드가 플레이어와 pose를 실제로 소비하도록 연결한다.** root의 actor pool 순회가 `0590C0`의 유일한 호출 경계가 된다. 일반 phase 4의 controller 호출은 별도로 유지한다. 채널 advance, 필요 시 판정용 pose, 카메라, 모델의 skin palette를 같은 model 상태에서 읽는다. JavaScript에서 joint pool의 실제 메모리 레이아웃을 재현할 필요는 없다. 유효 기간·dirty 여부와 consumers가 보는 결과는 보존한다.
3. **UI와 world를 같은 표시 단계에서 제출한다.** phase 5에서 대기·타임라인을 갱신하고 도형·글리프·모델 작업을 frame에 기록한다. renderer가 캔버스를 한 번 열고 확인된 버킷·블렌드 규칙의 필요한 부분을 사용해 제출한다. 독립 패널이나 미리보기의 draw 횟수는 이 경로의 성공 기준에서 제외한다. 작업이 소비되거나 취소될 때까지 자원 참조를 보유한다.
4. **검증 경계를 따로 기록한다.** 실제 시작 경로에서 일반 모드의 한 루프, 이어지는 7028 queue의 이전 context 해제와 EVENT64의 적재·VM 실행, 각 모드의 실제 입력·출력을 기록한다. wait 종료 프레임 및 mode 복귀는 독립 사례다. 첫 프레임에서 실행하지 않는 특수 성능 경로와 기타 적·무기·movie·저장 분기는 전체 플레이 검증으로 남긴다.

**유지할 부분.** 두 자원 모드의 공통 provider, 단일 script context, 공유 actor/model/body/channel, UI 자원 owner와 renderer를 유지할 근거가 있다. **수정할 부분.** 실제 root의 단계 접합, I/O 완료와 전환 상태의 구별, 일반 LIN 교체 수명, phase 5의 작업 적재와 framebuffer 소비 경계가 우선이다. Steam 주소별 모듈 수를 늘리기보다 호출 계약이 실제로 달라지는 위치에 코드 경계를 둔다. Win32 message pump, worker 스레드 객체, CRI 요청 테이블, GPU 가상 함수는 정상 브라우저 기구로 대체할 수 있다. 브라우저 스케줄링의 효율화는 게임 tick, work/flag, 동일 tick의 UI 차감 순서를 바꾸지 않는 조건에서 가능하다.

## 7. 직접 분석 범위와 남은 질문

| 증거 범위 | 이번 조사에서 확인한 주요 함수 및 위치 |
| --- | --- |
| **새 IDA 디컴파일 · 프로세스·root** | `0F6310, 114040, 115370, 114B50, 105240, 085810, 085300, BBAC0, 097550, 0978D0, 0977C0, 097C90, 097AA0, 085C10, 085C70, 1225F0, 121B20, 105B30, 105280, 002850, 0028A0, 105380, 002B70, 121D70, 124B00`. |
| **새 IDA 디컴파일 · mode/VM/I/O** | `BBBF0, BBC70, BBA50, BBA90, BBE10, BBCE0, BC090, BBB50, 10C700, 10C7E0, 10C7A0, A3530, A5DC0, A6EA0, A3DB0, A5B30, A3130, 09E540, 09E6D0, 09E790, 09E860, 086230, 086C40, 086BC0, 086E70, 0865F0, 04B870, 04F010, 074DA0, 086970, 10D930, 10CF80, 10D190, 10D260, 10DDC0`. |
| **새 IDA 디컴파일 · gameplay와 출력** | `BA520, BC2D0, BA850, 024A10, 0590C0, 04FAA0, 046E70, 024DA0, 05DB70, 041C40, 042B40, 025590, 02BFE0, FB350, F8D00, 1014B0, 1082E0, 107FE0, 1073B0, 119900, 060F80, 0583C0, 05A870, 124B80, 079A90, 07F2D0, 07F540, 11F200, 11FA90, 11FBC0, A3A80, AB9A0, B8370, B88B0, B9430, BD820, BD290, 09C160, 098480, 09A1C0, 09A3D0, 099860, 0986F0, 097F30, 09B810, 112BB0` 중 본문에 명시한 블록과 필드. |
| **ASM·xref·테이블로 검증** | `1F0324/1F0477` 진입, `1149F3/115377/113980` worker 슬롯, `3018E8→3018A0/3018C0` 모드표, `097CA4` 타이틀 분기, `085CC8–085CD7` 첫 LIN 인자, `002873–002894/10535C–105374` queue와 world 분리, `12265C–1226D0/12279B` root 순서, `BBE9D/BBF4B/BBF91–BBF9F` mode 수명, `A6F1B–A6F38` opcode 간접 호출, `10D14C/10D15A` priority byte, `024BEA/0596B9/0596C4` player, `086141/086152/086163` controller, `002DF8/002E7A→1084CA→118A8C` 모델 제출 연결, `119E10/E37/E44` pose, `07F516/07F520/078370/0784AD` UI 경로, `A3C37/A3C42` wait, `11FB6A/11FB74/124B42` 제출 레코드 소비, `09B9C4/09B9EA/112BF1/112C37` 파일 저장. |
| **DXGI 교차 확인** | `1148CE`에서 `110D40` 호출, `11155C/1115BC`에서 D3D11 장치 생성, `110F27/110F32`에서 swap chain 출력 인자·가상 호출, `122782–12279B`에서 같은 객체·인자·슬롯 확인. |
| **기존 증거 재사용** | `7021/7022` 명령 세부와 맵 호출 정리, EVENT64 ID↔실제 EV8/MSCRIPT 파일 매핑과 PC53, 두 CPK 모드 및 독립 GPU 결과, Vita 시간 계산과 별도 엔진 조사. Steam 신규 결론은 위 IDA 확인을 기준으로 했다. 이번에 Vita를 새로 디컴파일하지 않았다. |

남은 역공학에서 우선할 범위는 다음과 같다.

1. `002B70→1084C0→118970→119900`의 활성 model 분기와 첫 월드에서 쓰는 skeleton/material 입력, `121D70/124B00)의 해당 backend 타입과 동률 정렬 규칙을 더 좁힌다. 게임판정 pose와 실제 GPU 출력 검증의 직접 의존성이다.
2. `086100`에서 실제 새 게임이 보유한 controller 종류와 플래그, `BC380/1073B0`의 필수 본 질의, `086970` 복귀 뒤의 LIN·맵 재초기화를 원작의 runtime trace로 확인한다. 정적 first-frame 순서에서 어떤 분기를 실제로 타는지 판별하는 데 필요하다.
3. 로드·mode 실패에서 drain 순서, CPK 동일 우선순위 충돌, 여러 사건의 EV factory와 80·7030 실행 범위, 전체 적 전투·물리, 렌더 특수 패스, 오디오·movie, 저장 포장·오류 복구·재진입은 각 owner와 실제 도달 분기 중심으로 별도 조사한다.

정적 분석으로 확인한 결과의 범위는 검증된 호출 트리와 상태 계약까지다. 원작의 모든 놀이 분기나 opcode, 브라우저의 완성 프레임은 이번 산출물의 검증 범위에 포함되지 않는다.

