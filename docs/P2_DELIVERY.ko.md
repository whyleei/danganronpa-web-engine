# P2 로컬 전달 계층

갱신: 2026-11-13. 최소 서버·자산 준비 작업·브라우저 기능 확인 화면을 구현했다. Firefox/iPhone Safari 재생 합격과 원작 게임 실행은 아직 미완료다.

후속 갱신: 사용자가 영상·PNG 동작을 확인했다(브라우저/기기 미지정). P3의 LIN/작은 모델 경로, mesh 옵션과 새 서버 converter는 [P3_FOUNDATION](P3_FOUNDATION.ko.md)에 기록한다. 아래 P2 결과는 해당 단계 당시의 검증 기록이다.

## 실행

```powershell
npm start
# Firefox에서 http://127.0.0.1:4173 열기
```

기본 source 설정은 `dataset.local.json`, dataset은 `udg-steam-ko`다. 다른 설정은 `npm start -- --config <파일> --dataset <ID> --port 4173`으로 지정한다. 인덱스는 P1 `node src/cli.ts index`로 먼저 만든다. 새로고침과 API 요청마다 전체 JSON/TOC를 읽지 않는다.

iPhone은 같은 LAN에서 `npm start -- --host 0.0.0.0`으로 실행한 PC의 LAN 주소와 4173 포트를 Safari로 연다. PC의 localhost 주소는 iPhone의 PC를 가리키지 않는다. 방화벽 설정은 이번 작업에서 변경하지 않았다. LAN HTTP의 secureContext 결과가 false일 수 있으므로 화면의 실제 기능 검사와 재생 결과를 기록한다.

서버 종료는 실행한 터미널의 Ctrl+C다. 원본 변경을 감지하면 해당 세션 전체가 409 오류를 유지한다. 파일을 다시 index하고 서버를 재시작한다. mtime/size를 보존한 변경의 암호학적 검출은 요청별 검사의 범위가 아니며 P1의 `verify --full-hash`를 사용한다.

## 구조

- `src/server.ts`: HTTP/정적 화면/API, 기본 loopback binding, same-origin 검사, 상대 URL. 코드/설정/원본 경로를 정적 파일로 노출하지 않는다.
- `src/server/repository.ts`: 시작 시 index와 실제 TOC를 대조하고 CPK handle/assetId Map을 재사용한다. 요청은 파일 경로·크기·mtime·파일 identity를 검사한다. 원본에는 쓰지 않는다.
- `src/server/jobs.ts`: 동일 입력·옵션 작업 공유, 제한된 대기열, 해시 검증한 파생 파일 게시. 원본 fingerprint/변환 버전/도구 버전/옵션으로 키를 구분한다.
- `src/server/convert-worker.ts`: 별도 worker에서 압축 해제·PNG/MP4/M4A/bin 준비. 미디어의 ffprobe·원본 읽기량·HCA loop 등의 결과를 로컬 metadata에 보존한다. loop 재생 엔진은 아직 없다.
- `src/server/http.ts`: 완성 파일의 Range/HEAD/ETag/Last-Modified/If-Range 전달. 파일은 64KiB 단위로 읽고 backpressure와 연결 취소를 따른다.
- `public/`: 빌드 없이 실행하는 한국어 반응형 확인 화면. 자산 검색/준비, native 미디어 controls, 기능 검사, 멀티터치 입력 관측, 전달 검사, JSON 기록 저장을 제공한다.

CPK 입력을 stream으로 읽어도 MP4는 변환·검증이 끝나야 URL이 준비된다. 변환 중인 임시 파일은 HTTP로 제공하지 않는다. 최초 대기는 queued/running으로 표시하고, 이미 준비된 영상은 Range로 재생·seek할 수 있게 전달한다. 브라우저가 이를 실제로 디코딩·seek하는지는 별도 검증이다.

## API

| 요청 | 결과 |
| --- | --- |
| `GET /api/status` | datasetId, fingerprint, assetCount, locale, 제한값. 원본 절대 경로 없음 |
| `GET /api/assets?filter=_font&offset=0&limit=30` | 경로·ID·크기·압축 분류 일부. 최대 100개 |
| `POST /api/assets/<assetId>/prepare` | JSON 옵션. queued/running/ready/failed 작업과 Location |
| `GET /api/jobs/<jobId>` | 작업 상태, 준비된 상대 URL 또는 오류 |
| `GET/HEAD /api/files/<key>` | 등록된 완성 파일만 전달 |

준비 옵션은 `{"format":"png"}`, `{"format":"mp4","audioTrack":0,"sampleSeconds":12}`, `{"format":"m4a","waveId":0,"sampleSeconds":2}`, `{"format":"bin"}`이다. MP4/M4A 선택 번호는 필수다. sampleSeconds를 생략하면 전체 변환을 시도하되 출력 상한을 적용한다. 표본과 전체는 다른 키다. bin은 상한 내의 decoded member이며 게임 명령 실행을 의미하지 않는다. 화면은 PNG/MP4/M4A 표본을 지원한다.

GET의 단일 `bytes=start-end`, open-ended, suffix Range를 지원한다. 범위 밖은 416, 올바른 부분은 206, ETag 일치는 304다. malformed/multipart/다른 unit Range는 무시하고 전체 200을 제공한다. HEAD는 전체 표현의 header만 반환한다. If-Range가 불일치하면 전체 200이다. HTTP 캐시는 private 재검증 정책을 사용한다.

## 예산과 정리

- 변환 1개, 대기열 8개, 작업 상태 최대 64개, 활성 HTTP 요청 32개.
- decoded member 64MiB, 게시 파일 128MiB, 완성 파생 캐시 512MiB/최대 256개. 임시 파일은 500ms 검사로 중단하므로 순간 디스크 사용량의 엄격한 상한은 아니다.
- worker old-generation은 256MiB로 제한하지만 Buffer·FFmpeg native 메모리를 포함한 전체 RSS 상한은 아니다. 최대 크기 실제 자산의 메모리/프레임 측정은 후속 과제다.
- 서버 변환 제한시간 10분, FFmpeg 도구 조회 30초, 영상 decode/encode 2 threads와 오디오 1 thread. 취소·초과 시 프로세스/파이프를 닫고 임시 파일을 정리한다. PNG/bin worker는 종료 요청 시 terminate한다.
- `cache/served-v1/`은 P1 CLI 캐시와 분리한다. 같은 폴더에 두 서버가 쓰는 것을 lock으로 막고, 종료된 PID의 stale lock은 다음 실행에서 회수한다.
- 전송 중인 파일과 최근 30초 내 접근 파일은 eviction에서 보호한다. 예산을 확보하지 못하면 새 변환이 실패한다. 보호 기간 이후 오래된 파일은 지워질 수 있으므로 다음 재생 전에 다시 prepare한다. 일시정지한 장면의 장기 pin은 P3 자산 수명 관리에서 연결해야 한다.
- 화면의 중지/백그라운드 전환은 브라우저 fetch와 미디어 src를 정리한다. 공유 변환 작업은 다른 요청과 캐시 재사용을 위해 계속될 수 있고, 제한시간/서버 종료가 이를 중단한다.
- 256KiB 선행 범위 읽기는 bounded read 검증이다. native video가 그 HTTP 캐시를 재사용한다는 보장은 없다. 장면별 의존성 manifest, 분기 prefetch, 준비 장벽과 게임 시간 정지는 게임 런타임에 아직 연결되지 않았다.

## 검증 결과

타입 검사와 synthetic 테스트 55개가 통과했다. 실제 HTTP 연결로 Range/조건부/HEAD/취소/병렬 전달, worker PNG/bin, 중복 작업, 옵션 타입, 경로 이탈, TOC 조작, 변경 원본의 세션 무효화, 캐시 소유권/손상 복구를 검사한다. 도구 취소 테스트는 자식 프로세스를 실제 종료하고 닫힘을 기다린다.

실제 Steam 표본은 `node tools/verify-server-local.ts`로 확인했다. 별도 터미널에 서버가 실행 중이어야 하며 보고서는 `cache/verification/p2-http.json`에 기록한다. PNG FontDeco, 12초 movie_000 MP4, 2초 CueSheet_0 wave0 M4A를 변환하고, 각 파일에서 206/416/304/If-Range 불일치 200과 본문 해시를 확인했다. 새 영상은 1,818,297bytes, 음성은 48,352bytes, PNG는 619,870bytes였다. 영상 표본은 ffprobe에서 H.264 High/level31/1280×720/yuv420p 및 AAC-LC였다. 이 수치는 해당 표본·도구의 결과이며 전체 영상 성능 보장은 아니다.

**브라우저 검증 제한:** Computer Use가 Firefox의 URL 정책 enforcement 미지원으로 UI 조작을 중단했다. 화면을 실제 Firefox에서 열거나 재생한 결과를 확보하지 못했고, 다른 브라우저로 이를 우회하지 않았다. iPhone Safari도 실기기 미검증이다. `node --check public/app.js`는 통과했다.

수동 확인은 다음 순서로 한다.

1. `_font`에서 FontDeco를 선택해 준비하고 한글 atlas 이미지가 표시되는지 확인한다.
2. `movie_000.usm`을 검색해 track0/12초를 준비한다. 직접 재생, 중간 seek, 일시정지, 재개, 끝 도달을 확인한다. track0의 언어 대응은 아직 미확인이다.
3. `CueSheet_0.awb`에서 wave0/2초를 준비해 재생한다. 오디오 시작 확인도 누른다.
4. HTTP 전달 확인 버튼으로 HEAD/Range/ETag 결과를 확인한다. 준비/재생 중 중지와 선택 변경 후 다른 자산이 섞이지 않는지 확인한다.
5. iPhone에서 멀티터치, 가로·세로 화면, 홈/잠금/복귀 후 명시적 재개와 음향을 확인한다. 검증 기록 저장으로 JSON을 보관한다. 내보내기는 서버로 전송하지 않는다.

## 서버 이관과 다음 단계

같은 Node/FFmpeg 기능이 있는 Linux에서도 경로만 설정하면 같은 API를 쓴다. 클라우드의 CPK·cacheRoot는 로컬 설정 파일에서 바꾸고, 원본 fingerprint와 파생 도구 버전은 다시 검증한다. 아직 Oracle 배포나 성능 검증을 수행하지 않았다.

HTTPS reverse proxy가 Host를 보존할 경우 `--public-origin https://선택한호스트`로 허용 origin을 지정할 수 있다. 전달된 임의 X-Forwarded-* header는 신뢰하지 않는다. origin 루트 경로를 기준으로 하며 하위 경로 mount는 아직 지원하지 않는다. 현재 서버는 개인 로컬/LAN 검증용이고 인터넷 공개 인증 계층은 별도 배치 과제다.

다음 구현은 큰 뷰어 확장보다 P3의 짧은 실제 구간이다. LIN/EV8 dispatcher와 원작 관측 근거를 확보하고, 필요한 모델/애니메이션과 대사·카메라·전환을 연결한다. 장면 manifest는 그 구간의 실제 의존성에서 생성한다.
