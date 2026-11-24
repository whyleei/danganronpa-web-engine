# 절대절망소녀 웹 포팅

객체·애니메이션·맵: `/scene.html?character=komaru`에서 코마루의 몸/얼굴/머리카락 본 부착과 모션을, `/map.html`에서 원작 식당 맵과 자유 카메라를 확인할 수 있다. [현재 구현과 제한](docs/WORLD_MOTION.ko.md). 전체109검사 통과.

원작 모노쿠마 표시: 서버 실행 후 `/scene.html`. 실제 GPU 패킷·58개 본 기본 자세·PCHR 텍스처 참조를 읽는다. [지원 범위와 분석 근거](docs/NATIVE_CHARACTER_3D.ko.md). 현재 정적 기본 자세이며 애니메이션/게임플레이 연결은 진행 중이다.

2026-11-14: [엔진 호출 지도와 공통3D 런타임](docs/ENGINE_RUNTIME.ko.md)을 추가했다. 원작 행렬 변환·모델 준비 순서와 WebGL2 삼각형 backend를 구현했다. 현재 재질은 단색이며 원작 스켈레톤/애니메이션과 전체 게임 실행은 복원 중이다.

현재는 **P1 데이터 접근·변환, P2 로컬 전달, P3 부분 명령 실행부와 작은 모델 형식**까지 구현했다. 한국어 Steam판을 기준으로 개발하며 게임 전체 플레이는 아직 미완료다. 사용자는 영상·PNG 동작을 확인했다. 브라우저별 전체 검증과 iPhone Safari 실기기 검증은 남아 있다.

## 실행 환경

- Node.js **24.12 이상**. TypeScript를 직접 실행한다.
- `npm ci`: 고정된 개발 도구(TypeScript, Node 타입) 설치. 현재 런타임 npm 의존성은 없다.
- 영상·음성 변환에는 PATH의 `ffmpeg`와 `ffprobe`가 필요하다. USM demuxer, HCA/ADX decoder, libx264/AAC encoder가 있는 빌드를 사용한다. 바이너리는 이 프로젝트에 포함하지 않는다.
- 사용자가 보유한 게임 설치본은 별도 경로에서 읽기 전용으로 연다. CPK 전체를 프로젝트에 복사하거나 미리 전부 추출할 필요는 없다.

현재 로컬 환경에는 `dataset.local.json`과 Steam/Vita 인덱스가 생성되어 있다. 아래 명령은 저장소 폴더에서 실행한다.

```powershell
npm ci
npm run typecheck
npm test
node src/cli.ts --help
```

## 로컬 화면 실행

현재 로컬 설정과 인덱스가 있으면 다음 명령으로 시작한다.

```powershell
npm start
```

Firefox에서 [로컬 검증 화면](http://127.0.0.1:4173)을 연다. `_font`의 FontDeco를 선택해 PNG를 준비하거나 `movie_000.usm`의 12초 영상, `CueSheet_0.awb` wave0의 2초 음성 표본을 준비할 수 있다. 변환 완료 후 native controls로 직접 재생한다. HTTP 전달 확인과 검증 기록 저장 버튼도 제공한다.

P3 추가 화면은 `en00_helmet.bnc`의 작은 삼각형 모델과 `e00_000_000.lin`의 명령 구조·부분 실행 진단이다. 모델은 드래그·자동 회전, 자동 화질·원본 배율·고화질을 제공하며 별도 FPS 제한 없이 활성 rAF마다 그린다. 원작 재질·애니메이션은 아직 없다. LIN 진단은 테스트 상태에서 reset yield와 다음700E의 미지원 경계를 표시한다. 업데이트 후 서버를 재시작하면 `prestart`가 공용 TypeScript 실행부를 브라우저용으로 빌드한다. [P3 지원 범위](docs/P3_FOUNDATION.ko.md), [실제 브라우저 확인 기록](docs/P3_BROWSER_QA.ko.md).

iPhone Safari의 같은 LAN 접속은 `npm start -- --host 0.0.0.0`으로 실행한 PC의 LAN 주소를 사용한다. 기본 실행은 PC 내부에서만 접속된다. 종료는 Ctrl+C다. [P2 API·제한·수동 검증 절차](docs/P2_DELIVERY.ko.md)를 참고한다.

서버 실행 중 별도 터미널에서 `node tools/verify-server-local.ts`로 실제 표본의 변환·부분 전송을 검사할 수 있다. 전체 CPK를 브라우저에 전달하지 않는다. 새로운 변환은 queued/running, 완성 파일은 ready URL로 분리하며 Range/HEAD/ETag를 지원한다.

## 다른 환경의 설치본 등록

`config/datasets.example.json`은 공개 가능한 예시다. 자신의 경로는 Git 제외 대상인 `dataset.local.json`에 둔다. 새 설정 파일 생성 예시:

```powershell
node src/cli.ts init --steam-root 'D:\Games\Danganronpa Another Episode Ultra Despair Girls'
node src/cli.ts index --dataset udg-steam-ko
```

Vita 비교 데이터는 `init`에 `--vita-root <설치 경로>`도 지정한다. 기존 설정 파일은 `init`으로 덮어쓰지 않는다. 이후 경로·언어·archive 목록은 로컬 JSON에서 수정한다.

- `sourceRoot`: 원본 설치 폴더.
- `archives`: sourceRoot 기준 상대 CPK 경로. 다른 언어판은 해당 설치본의 경로를 명시한다.
- `textLocale`, `voiceLocale`: 서로 독립적이다. 음성 대응이 아직 확인되지 않았으면 `und`로 둔다.
- `archiveEncoding`: 현재 설치본의 일부 파일명이 Shift-JIS여서 `shift_jis`를 지정했다. 기본 parser는 잘못된 UTF-8을 대체 문자로 숨기지 않는다.
- `duplicatePolicy`: 현재 Steam 설치본은 중복 경로가 없어 `error`를 사용한다. 원작의 first/last-wins 규칙은 아직 미확인이다.
- `cacheRoot`: 설정 파일 기준 생성물 저장 폴더. 서버 이관 시 이 경로와 sourceRoot를 바꾼다.

`index`는 CPK를 순차적으로 해시하고 목차를 읽어 SHA-256·파일 범위·압축 방식·안정적인 assetId를 기록한다. 최초에는 원본 전체를 읽지만 저장 공간에 복제하지 않는다. 이후 조회는 저장된 인덱스와 파일 stamp를 사용한다. mtime/size를 보존한 원본 수정까지 검사하려면 `verify --full-hash`를 실행한다.

## 자산 조회·추출

```powershell
node src/cli.ts list --filter _font --limit 20
node src/cli.ts inspect --asset data/_font/ha/FontDeco.btx
node src/cli.ts inspect --asset data/_scr/ha/e00_000_100.lin
node src/cli.ts extract --asset data/_scr/ha/e00_000_000.lin
```

asset에는 원본 member 경로나 `list`에서 얻은 assetId를 준다. 기본 inspect 출력은 긴 배열을 요약한다. `--details`는 전체 검사 결과를 출력한다. 큰 USM/AWB는 제한된 prefix만 검사하며 결과의 `partial`을 확인해야 한다.

`extract`는 CRILAYLA를 해제하고 `cache/extracted`에 기록한다. `--raw`는 저장 바이트를 그대로 추출한다. 비압축 영상과 raw 추출은 stream을 사용하고, 압축 해제의 기본 상한은 64MiB다. 명시적 `--max-bytes`로 조절할 수 있다. 미지원 압축 방식은 오류로 반환한다.

중첩 PAK은 `src/formats/inspect.ts`의 `readPakPath(buffer, [0, 0])`처럼 **지정한 자식 경로만** 따라간다. 최대 깊이는 8이다. 자식의 실행 의미는 별도 분석 대상이다.

## PNG·영상·음성 변환

```powershell
node src/cli.ts convert --asset data/_font/ha/FontDeco.btx
node src/cli.ts convert --asset data/_cg/aim_fktb.btx
node src/cli.ts convert --asset data/ha/000/movie_000.usm --audio-track 0 --sample-seconds 12
node src/cli.ts convert --asset data/_snd_pc/en/CueSheet_0.awb --wave-id 0 --sample-seconds 2
```

- BTX는 지원하는 SHTX/DDS variant만 PNG로 변환한다. 한글 폰트 atlas는 3072×1536 PNG를 실제 확인했다.
- USM은 선택한 영상과 명시한 audio track을 H.264 yuv420p/AAC MP4로 변환한다. `--audio-track`을 생략하면 오류다. track 번호와 음성 언어의 대응은 아직 확정하지 않았다.
- AWB는 명시한 wave ID의 HCA/ADX를 AAC M4A로 변환한다. cue ID와 wave ID는 다르다. 현재는 확인된 표본의 참조 사슬만 조사했으며 모든 cue를 자동 재생하는 엔진은 없다.
- `--sample-seconds`를 생략하면 해당 자산 전체를 변환한다. 이 옵션을 지정한 짧은 표본은 별도 캐시 키를 사용하므로 전체 자산을 대체하지 않는다.
- 영상·음성 변환은 원본 CPK의 해당 범위를 FFmpeg에 직접 stream으로 전달한다. 중간 USM/AWB 전체 추출물이 필요하지 않다.
- 결과는 `cache/derived/<hash>.<png|mp4|m4a>`와 `.json` 메타데이터다. 원본 fingerprint, 자산, 변환기 버전, 옵션 및 미디어 도구 버전으로 키를 분리한다. 재요청은 파일 해시를 확인하고 `cacheHit: true`로 재사용한다.
- 원본 음향 loop/frame 정보는 메타데이터에 남긴다. AAC 출력의 무봉제 반복·샘플 정밀도는 아직 검증하지 않았다.

## 확인한 결과

- Steam CPK 5개 **7,841개**, Vita CPK 1개 **9,571개** 인덱싱. 둘 다 unknown 압축/중복 경로 0개.
- 실제 compressed/비압축·최소/최대 표본 읽기, CRILAYLA 해제, 4GiB 초과 offset 읽기.
- 한국어 LIN의 텍스트 section 116개 문자열 해독. opcode 실행과 UI 배치는 후속 단계다.
- 한국어 폰트/UI PNG 변환과 폰트 atlas 시각 확인.
- MPEG-1/ADX USM 표본 → H.264/AAC MP4 12초 변환. HCA wave → AAC 2초 변환.
- 손상된 인덱스·출력 캐시·범위·압축 참조·실패한 FFmpeg 결과의 검사/정리 테스트.

설치본 기반 검증은 다음과 같다. 게임 데이터가 없는 환경의 `npm test`는 synthetic fixture만 사용한다.

```powershell
npm run verify:local
npm run verify:local -- --dataset udg-vita-ko
node src/cli.ts verify --full-hash
```

`cache/verification/`의 보고서는 **압축 해제 성공과 내부 형식 미지원**을 구분한다. 현재 Steam `title_bg.btx`는 SHTXFf payload 길이가 완전한 행과 맞지 않아 거부한다. Vita `aim_fktb.btx`의 untagged SHTX variant도 미지원이다. 누락 데이터를 임의로 채우거나 행을 버리는 처리는 넣지 않았다.

## 문서와 다음 단계

- [진행 상태](docs/PROGRESS.ko.md)
- [P2 서버·브라우저 검증](docs/P2_DELIVERY.ko.md)
- [P3 실행 기반·실제 제한](docs/P3_FOUNDATION.ko.md)
- [전체 설계](docs/PORTING_PLAN.ko.md)
- [인수인계](docs/SOL_HANDOFF.ko.md)
- [형식 검사·PNG](docs/formats/P1_FORMATS.ko.md)
- [영상](docs/formats/MEDIA_PIPELINE.ko.md), [음성](docs/formats/AUDIO_PIPELINE.ko.md)
- [원작 CPK mount 조사](docs/formats/CPK_MOUNT_EVIDENCE.ko.md)

`schemas/`는 로컬 dataset config, 서버측 full index, 향후 scene manifest의 계약이다. full index는 브라우저에 통째로 전달하지 않는다. P2 최소 HTTP Range 서버는 구현했고 Firefox/iPhone Safari 실재생은 검증 전이다. 장면별 manifest와 분기 prefetch는 P3 실제 구간의 의존성을 복원하면서 연결한다. LIN/EV8 VM과 원작 전투·충돌·모델 애니메이션 복원도 후속 작업이다.

CPK·실행 파일·IDA 파일·로컬 설정·변환 결과·원시 조사 기록·게임 유래 fixture는 `.gitignore` 대상이다. 공개 코드에 게임 데이터를 포함하지 않는다.
