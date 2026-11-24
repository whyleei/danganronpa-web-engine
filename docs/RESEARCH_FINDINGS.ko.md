# 사전 조사 기록

2026-11-13, 로컬 설치본과 이미 열려 있던 IDA GUI 인스턴스를 읽기 전용으로 조사했다. IDA database를 rename/patch/save하거나 원작 실행 파일을 실행하지 않았다.

## 식별

| 대상 | 경로/식별자 |
| --- | --- |
| 작업 폴더 | `C:\Users\chimin\Downloads\dangan_ser_web_porting` |
| Steam 설치 | `C:\Program Files (x86)\Steam\steamapps\common\Danganronpa Another Episode Ultra Despair Girls` |
| Vita 설치 | `C:\Users\chimin\AppData\Roaming\Vita3K\Vita3K\ux0\app\PCSH00204` |
| Steam IDA 대상 | `game.exe`, 당시 instance `3yss`, image base `0x140000000` |
| Steam SHA-256 | `e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009` |
| Steam buildver | `BUILD_170706_202742_0944` |
| Vita IDA 대상 | `0x81000000-0x8122102C_app0.elf`, 당시 instance `842t` |
| Vita SHA-256 | `cacabb7a5a8a83cc24d2425a73fc1536488ab7123fe28e1d7f9e4985a315a0cb` |
| Vita text 범위 | `0x81000000`–`0x811e4a30` |

Steam 작업본과 설치본 EXE의 SHA-256을 실제로 비교해 일치를 확인했다. Vita의 분석 대상은 작업 폴더 ELF다. 이를 설치된 eboot의 완전한 원본과 동등하다고 검증하지는 않았다. ELF dump에서 BSS/relocation/import가 얼마나 보존되었는지 후속 분석이 필요하다.

`analysis_wait`는 두 인스턴스 모두 finished=true, functions_added=0을 반환했다. 이는 당시 snapshot이다. 후속 세션에서 instance ID는 다시 조회하고 상태를 확인한다. 바이너리 조사 결과는 `evidence/ida-survey.json`에 저장했다. Steam import 응답은 표시·도구 제한 가능성이 있어 발견한 import의 존재 근거로만 사용하고 전체 import 목록이라고 단정하지 않는다.

## 관측·추론·미확인

| 상태 | 내용 | 근거/한계 |
| --- | --- | --- |
| 관측 | Steam은 D3D11CreateDevice와 DirectInput8Create를 import | 각각 `0x14020c598`, `0x14020c000`. 런타임 호출 여부를 관측한 것은 아님 |
| 관측 | Vita에는 sceTouchRead/SetSamplingState import 이름 | `0x81176928`, `0x81176938`. 실제 어떤 게임 기능에 쓰이는지는 미확인 |
| 관측 | Vita에는 sceCtrl, sceGxm, sceAvPlayer import 이름 | `evidence/ida-survey.json` |
| 관측 | Steam CPK path table | 문자열 `0x140234ab8`~`0x140234af8`, 포인터 table `0x140301488`~`0x1403014a8` |
| 조사 진입점 | Steam CPK table 참조 함수 | `sub_1400B6980`, `sub_1400B6B40`. 함수 의미는 아직 확정하지 않음 |
| 조사 진입점 | Steam criwarelogo.btx 참조 | `sub_1400972D0` |
| 조사 진입점 | Vita criwarelogo.btx 참조 | `sub_81063DE8`, `sub_8106403E` |
| 조사 진입점 | Vita movie_%03d.mp4 참조 | 문자열 `0x811b274c` → `sub_81074CB6` |
| 관측 | 6개 CPK의 plaintext @UTF table 읽기 성공 | `tools/research/probe_cpk.py`, `evidence/cpk-inventory.json` |
| 관측 | CRILAYLA 압축 표본 존재 | BNC, BTX, LIN, EV8 표본의 첫 바이트. 모든 크기 차이 항목이 이 형식이라는 검증은 아직 없음 |
| 추론 | LIN/EV8 일부에 플랫폼 공통 의미가 있을 가능성 | 아래 2개 표본의 저장 바이트 일치. opcode 의미·전 파일 동일성 미확인 |
| 미확인 | 원작 VM, 전투, collision, skeleton, animation, shader 의미 | 현재는 문자열/import/파일 목차 수준 조사. 동작 복원 미완료 |
| 미확인 | 한국어 패치 출처·수정 범위 | 사용자 설명과 ha 리소스 경로가 기준. 텍스트/폰트 실제 표시 미검증 |

Steam `sub_1400B6B40` decompile 및 Vita touch xref의 추가 호출을 시작했으나 응답 수집 전 대화가 중단되었다. 해당 결과는 이 문서의 근거에 포함하지 않는다. 재개 시 IDA가 유휴 상태인지 먼저 확인하고 같은 장시간 요청을 연속 제출하지 않는다.

## 파일 조사

`evidence/asset-probes.json`에는 설치 파일 목록·크기, 영상 ffprobe 결과, 4개 파일의 저장 바이트 SHA-256 비교를 보존했다.

- Steam `a1`: 1,709 / `a2`: 3,929 / `a3`: 2,072 / `a4`: 30 / `a5`: 101개. 총 7,841개 목차 항목.
- Vita CPK: 9,571개 목차 항목.
- 목차의 파일 수와 CPK 헤더 Files가 모두 일치했고 member offset+size 범위를 전수 검사했다.
- 압축 해제나 내부 파서 검증은 하지 않았다. 연구 프로브는 plaintext UTF/TOC만 처리하고 ITOC-only 또는 다른 저장 모드를 지원하지 않는다.
- `.lin` 표본 `data/_scr/ha/e00_000_000.lin`: 두 플랫폼의 저장 바이트 SHA-256 일치.
- `.ev8` 표본 `data/_evt/e00_000_200.ev8`: 두 플랫폼의 저장 바이트 SHA-256 일치.
- `.btx` 표본 `data/_cg/aim_fktb.btx`, `.bnc` 표본 `data/_chr/ariwall00.bnc`: 저장 바이트 SHA-256 불일치. 저장 바이트 차이가 해제 후 내용의 차이인지 아직 미확인.
- Steam 음성 표본 경로에 `data/_snd_pc/en`이 있으므로 textLocale과 voiceLocale은 분리할 설계 근거가 있다. 전체 음성 언어 구성을 확정한 것은 아니다.
- Steam `.usm` 표본은 `CRID` magic, `.awb`는 `AFS2`, `.acb`는 `@UTF`를 확인했다. 내부 codec을 확정할 근거는 아직 없다.
- Vita MP4 101개 중 `movie_000.mp4` 한 개를 ffprobe로 확인했다. duration 331.455479초, H.264 Constrained Baseline 960×544 yuv420p, AAC-LC 48kHz 2ch. 나머지 100개도 같다고 단정하지 않는다.

## 재실행

```powershell
python tools/research/probe_cpk.py `
  'C:\Program Files (x86)\Steam\steamapps\common\Danganronpa Another Episode Ultra Despair Girls' `
  'C:\Users\chimin\AppData\Roaming\Vita3K\Vita3K\ux0\app\PCSH00204' `
  --out docs/evidence/cpk-inventory.json
```

이 명령은 원본을 읽고 로컬 JSON만 쓴다. 프로브 출력은 전체 파일 목록이 아니라 확장자 집계와 확장자당 최대 3개 표본이다. P1의 정식 인덱스는 별도로 구현해야 한다.

확인된 로컬 도구: Python, Node.js, Git, FFmpeg, ffprobe. 제품 의존성 설치나 버전 고정은 아직 수행하지 않았다. 작업 폴더에는 원래 분석용 바이너리와 IDA 임시 파일만 있었고 기존 앱 코드는 없었다.

## 외부 참고자료의 취급

- [CPK parser 구현](https://github.com/the4chancup/pes-file-tools/blob/master/lib/pes_file_tools/cpk.py): UTF/TOC 필드와 offset 계산 대조용. 로컬 프로브는 전체 추출기나 라이브러리 채택 결과가 아니다.
- [Danganronpa Another Tool](https://github.com/Liquid-S/Danganronpa-Another-Tool): LIN/PAK/BTX 분석 재사용 후보. 실제 설치본 적합성 미검증.
- [Ultra Despair Extractor](https://github.com/ContinualDissapointment/Ultra-Despair-Extractor): PC BNC/BTX 도구 후보. README는 WIP, 일부 복잡한 모델과 Vita layout의 제한을 명시한다. 완성된 게임 엔진 또는 animation importer로 간주하지 않는다.

외부 README의 주장을 로컬 바이너리에서 확인한 사실과 혼합하지 않는다. 제품 채택 시 라이선스와 사용 commit을 따로 기록한다.
