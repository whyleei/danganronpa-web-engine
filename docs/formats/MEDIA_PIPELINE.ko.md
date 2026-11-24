# P1 USM → 브라우저 미디어 변환

2026-11-13. 구현: `src/media.ts`, 합성 검증: `tests/media.test.ts`.

## API와 계약

```typescript
transcodeUsm(sourcePath, { offset, storedSize }, outputPath, {
  audioTrack: 0,       // USM audio stream 중 0-based 순번, 필수
  sampleSeconds: 2,    // 선택. 생략하면 전체 member 변환
})
```

- 원본을 읽기 전용으로 열고, 지정한 CPK member 범위만 backpressure가 적용된 stream으로 FFmpeg stdin에 전달한다. USM 전체의 임시 추출이나 전체 메모리 적재는 하지 않는다.
- 입력 범위는 안전 정수·양수 크기·원본 파일 범위와 `CRID` signature를 검사한다. 압축된 CPK member는 이 API의 입력이 아니다.
- video `0:v:0`, audio `0:a:<audioTrack>`를 명시한다. 없는 audio track을 무시하거나 다른 track으로 대체하지 않는다.
- 출력 프로파일은 `libx264`, CRF 18, preset fast, `yuv420p`, AAC 192k, MP4 `+faststart`다. 선택 track의 원래 언어는 이 함수가 추측하지 않는다.
- shell을 사용하지 않고 고정된 argv로 도구를 실행한다. tool stdout은 1MiB, stderr는 마지막 64KiB로 제한한다.
- 같은 디렉터리의 고유 임시 MP4를 만들고 ffprobe로 codec/profile을 검사한 뒤 publish한다. 기존 출력은 덮어쓰지 않는다. 실패하면 임시 파일을 정리한다.
- duration 제한으로 FFmpeg가 입력을 일찍 닫아 발생하는 EPIPE/premature-close는 **FFmpeg가 성공했고 sampleSeconds가 지정된 경우에만** 허용한다.
- 변환 전후 원본 size/mtime를 검사한다. root dataset fingerprint와 cache invalidation은 상위 계층의 책임이다.
- return에는 FFmpeg 버전, ffprobe 결과, 출력 프로파일·track·sampleSeconds, 실제 읽은 sourceBytesRead와 outputBytes가 포함된다.

MP4 faststart는 메타데이터 atom을 앞쪽에 배치한다. 이후 HTTP 서버는 MP4를 Range 응답으로 제공하면 된다. 이 단계는 네트워크 재생 또는 Safari/Firefox 재생 합격을 의미하지 않는다. [FFmpeg MP4 문서](https://ffmpeg.org/ffmpeg-formats.html#mov_002c-mp4_002c-ismv)

## 실제 설치본 검증

입력: Steam `a5.cpk`의 `data/ha/000/movie_000.usm`, offset 5,449,728, stored size 393,133,344 bytes.

8MiB prefix의 ffprobe 결과:

| stream | 확인된 내용 |
| --- | --- |
| video 0 | MPEG-1 video, 1280×720 |
| audio 0 | ADPCM ADX, 48kHz, stereo |
| audio 1 | ADPCM ADX, 48kHz, stereo |

표본 범위에서 확인한 결과다. 두 audio track의 언어, 전체 영상의 오류 없음, 다른 100개 USM의 동일 형식 여부는 아직 검증하지 않았다. 실제 stream 선택은 [FFmpeg map 문서](https://ffmpeg.org/ffmpeg.html#Stream-selection)의 명시적 매핑을 따른다.

audioTrack 0, 2초 표본 변환 결과:

- `cache/verification/usm-clip.mp4`: H.264 yuv420p 1280×720 + AAC 48kHz stereo.
- duration 2.002002초, 출력 7,354 bytes. 시작 부분의 짧은 표본이므로 전체 영상 압축률 예측값으로 쓰지 않는다.
- sourceBytesRead 4,128,768 bytes. 393MB member 전체를 읽지 않았다.
- MP4 atom 순서: `ftyp`, `moov`, `free`, `mdat`. `moov`가 `mdat`보다 앞인 것을 확인했다.
- audioTrack 7을 지정한 실제 변환은 명시적으로 실패했고 출력/임시 결과를 남기지 않았다.

로컬 증거는 `docs/evidence/usm-{input-probe,transcode,faststart,missing-track}.json`에 있다. 게임 유래 미디어와 증거는 `.gitignore` 대상이다.

## 도구와 재현성

검증한 FFmpeg/ffprobe 첫 버전 문자열: `2026-07-02-git-95a888b9ca-full_build-www.gyan.dev`.

도구는 설치된 executable을 PATH에서 찾는다. FFmpeg의 사용 가능한 demuxer·decoder·encoder는 빌드마다 다를 수 있다. 현재 빌드는 `usm` demuxer와 `libx264` encoder를 지원한다. 실패한 도구 호출과 profile 불일치는 오류로 반환한다.

이 구현은 FFmpeg 소스를 포함하지 않는다. FFmpeg 자체는 빌드 옵션에 따라 LGPL/GPL 조건이 달라지며, 사용한 libx264 포함 빌드는 재배포 조건을 별도로 확인해야 한다. 서버에 설치된 CLI 호출과 그 바이너리를 프로젝트에 재배포하는 행위는 구분한다. [FFmpeg 라이선스 안내](https://ffmpeg.org/legal.html)

## 남은 단계

- 다른 USM 및 선택 언어 track의 ID 매핑과 영상 종료·스킵 동작 검증.
- 원본 비트레이트·색상·해상도 유지와 모바일 품질 프로파일 비교.
- 전체 영상 변환, 프레임·음향 동기, 실패 재시도, 캐시 키/manifest 생성.
- Firefox와 실제 iPhone Safari에서 파일 재생·Range seek·복귀 검증.
- HCA/AWB cue 변환은 이 API 범위에 포함하지 않는다.
