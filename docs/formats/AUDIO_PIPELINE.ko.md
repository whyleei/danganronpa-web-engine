# AWB 오디오 변환과 ACB cue 참조 조사

상태: P1. 로컬 원본을 읽기 전용으로 열어 **Steam HCA wave 1개의 AAC 변환**을 검증했다. 브라우저 재생, 전체 cue scheduler와 원작 루프 재현은 아직 검증하지 않았다.

## 구현 계약

`src/audio.ts`의 공개 함수:

```typescript
transcodeAwbWave(
  sourcePath: string,
  entry: { offset: number; storedSize: number },
  outputPath: string,
  options: { waveId: number; sampleSeconds?: number },
): Promise<any>
```

`entry`는 압축되지 않은 AWB member의 CPK 내 범위다. `waveId`는 명시적으로 지정하며 다른 wave로 대체하지 않는다. `.m4a`는 AAC 192k + faststart, `.wav`는 PCM signed 16-bit little endian이다. sampleSeconds는 `(0, 3600]`이고 생략하면 선택 wave 전체를 변환한다. 실제 검증에서는 2초만 처리했다.

처리 순서:

1. member 범위를 검사하고 AFS2 헤더 16바이트를 읽는다.
2. ID/offset 표만 추가로 읽는다. 표 크기는 최대 16MiB이며 AWB 전체를 메모리에 읽지 않는다.
3. 선택한 wave ID가 정확히 한 항목인지 확인한다. 정렬된 wave 범위가 AWB와 CPK member 안에 있는지 검사한다.
4. wave의 HCA/ADX 헤더만 읽어 형식·암호화 상태를 검사한다.
5. 선택 wave의 파일 범위만 read stream으로 FFmpeg stdin에 연결한다. backpressure를 적용하고 `shell:false`로 고정 argument 배열을 전달한다.
6. 임시 파일로 변환하고 ffprobe로 audio stream 수, codec, channels, sample rate를 확인한다. 같은 파일시스템의 hard link로 최종 결과를 게시하며 기존 파일은 덮어쓰지 않는다.
7. 원본 파일의 크기·mtime·파일 identity 변화를 확인한다. 오류가 발생하면 부분 임시 결과를 정리한다.

반환값에는 `profile`, `waveId`, `awb`, `wave`, `codecHeader`, `ffmpegVersion`, `ffprobe`, `metadataBytesRead`, `sourceBytesRead`, `outputBytes`, 선택적 `sampleSeconds`가 포함된다. `sourceBytesRead`는 선택 wave 스트림의 실제 읽기량이고 metadata 읽기는 별도로 집계한다.

## 실제 cue 참조: 직접 관측한 한 경로

자료: Steam `ha/a4.cpk`의 `data/_snd_pc/en/CueSheet_0.acb`와 동명 `.awb`. ACB는 CPK에서 offset 4,096, size 44,576이며 UTF v1이다. AWB는 offset 49,152, size 7,259,790이다.

CueTable 0번은 Synth를 직접 가리키지 않는다. Sequence/Track/Event를 거치는 다음 참조를 실제 테이블에서 확인했다.

| 순서 | 테이블과 관측 값 | 다음 참조 |
| --- | --- | --- |
| 1 | CueNameTable의 `test_M02_Stage02`, CueIndex=0 | CueTable[0] |
| 2 | CueTable[0]: CueId=0, ReferenceType=3, ReferenceIndex=0 | SequenceTable[0] |
| 3 | SequenceTable[0]: NumTracks=1, TrackIndex=`00 00` | TrackTable[0] |
| 4 | TrackTable[0]: EventIndex=0 | TrackEventTable[0] |
| 5 | TrackEventTable[0].Command=`07 d0 04 00 02 00 00 00 00 00` | TLV code=2000, payload size=4, reference type=2, index=0 → SynthTable[0] |
| 6 | SynthTable[0].ReferenceItems=`00 01 00 00` | big-endian type=1, index=0 → WaveformTable[0] |
| 7 | WaveformTable[0]: Streaming=1, StreamAwbPortNo=0, StreamAwbId=0, MemoryAwbId=65535 | 외부 CueSheet_0.awb의 wave ID 0 |
| 8 | AWB: count=1, ID=0, raw offset=26, alignment=32 | AWB-relative offset 32, length 7,259,758의 HCA |

참조 type와 TLV 해석은 [vgmstream의 ACB reader](https://github.com/vgmstream/vgmstream/blob/master/src/meta/acb.c)의 Cue→Sequence→Track→Command→Synth→Waveform 경로와 대조했다. 원본 table의 numeric fields와 binary payload를 `parseUtf`로 읽은 관측이며, 실제 원작이 이 cue를 언제 재생하는지는 관측하지 않았다.

같은 Waveform row에서 NumChannels=2, SamplingRate=48000, NumSamples=10896933, EncodeType=2, LoopFlag=2, ExtensionData=0도 확인했다. WaveformExtensionDataTable[0]은 LoopStart=843114, LoopEnd=10896933이다. 이 필드를 보존했지만 CRI의 실제 시작·끝 sample 처리, cue parameter 적용, fade, loop scheduling은 아직 구현하지 않았다. 변환 명령은 wave의 선형 오디오만 출력하며 이 참조를 게임의 재생 로직으로 대체하지 않는다.

## 실제 HCA와 변환 검증

| 항목 | 관측 결과 |
| --- | --- |
| 원본 형식 | HCA version 0x0200, header 550 bytes, ciph=0 |
| 오디오 | 48,000Hz, 2 channels |
| 압축 frame | 10,644 frames × 682 bytes |
| HCA 부가 필드 | encoderDelay=1814, encoderPadding=362 |
| HCA loop header | startFrame=825, endFrame=10643, startDelay=128, endPadding=709 |
| 출력 | `cache/verification/audio-clip.m4a` |
| ffprobe 출력 | AAC, 48,000Hz, 2 channels, 2.000000초, 48,352 bytes |
| 실제 읽기 | metadata 616 bytes + 선택 wave stream 327,680 bytes |
| 증거 | `docs/evidence/audio-verification.json` |

증거 JSON의 `wave.codec: unresolved`는 payload가 없는 AWB 목차 prefix만 검사했던 값이다. 같은 기록의 `codecHeader.codec: hca`와 ciph=0, ffprobe AAC 출력이 실제 HCA 확인과 변환 결과다. 현재 함수의 반환값은 헤더 검사 후 `wave.codec`도 HCA/ADX로 갱신한다. 기존 결과 파일을 이 표기 수정만을 위해 다시 인코딩하지 않았다.

변환 성공은 FFmpeg의 종료 코드와 ffprobe로 확인했다. 원작 오디오와의 청취 비교, 브라우저 decode 성공, loop의 sample 단위 일치는 아직 판정하지 않았다.

## 지원 범위와 실패 조건

- HCA의 알려진 header version 0x0101/0x0102/0x0103/0x0200, 필수 fmt와 comp/dec chunk를 검사한다. 실제 변환으로 확인한 것은 이번 0x0200 표본이다.
- **HCA cipher type 0만 허용**한다. nonzero cipher, masked signature, 비지원 chunk/version은 명시적 오류다. key 검색·추측·복호화는 구현하지 않았다.
- AWB의 nonzero encryption subkey는 비지원 오류다.
- ADX는 명확한 0x8000 signature, `(c)CRI` header marker와 비암호화 flag를 검사한 뒤 FFmpeg에 전달하는 경로가 있다. 이번 실제 게임 표본으로는 ADX 변환을 검증하지 않았다.
- wave ID 없음/중복, 잘린 index/header/frame 범위, 미지원 codec, decoder 오류, 출력 profile 불일치는 실패로 처리한다. 잘못된 음성을 무음으로 바꾸어 성공 처리하지 않는다.
- 기존 출력과 원본은 덮어쓰지 않는다. FFmpeg `-xerror`와 `-err_detect explode`를 사용해 decoding 오류를 확인한다.
- streaming cue와 memory cue를 일반적으로 해결하는 runtime resolver는 아직 없다. ACB에 내장된 memory AWB를 공급하는 API도 후속 작업이다.

## 도구와 출처

- 실제 로컬 FFmpeg: `2026-07-02-git-95a888b9ca-full_build-www.gyan.dev`, GCC 16.1.0 빌드. 버전 문자열은 변환 증거 JSON에 보존했다.
- 로컬 `ffmpeg -L`은 `--enable-gpl --enable-version3`로 만든 GPL 적용 빌드라고 보고한다. 이 프로젝트는 시스템 FFmpeg/ffprobe CLI를 호출하며 해당 실행 파일이나 decoder 소스를 저장소에 포함하지 않았다.
- HCA header/frame 검사는 [FFmpeg HCA demuxer](https://github.com/FFmpeg/FFmpeg/blob/master/libavformat/hca.c)와 [HCA decoder](https://github.com/FFmpeg/FFmpeg/blob/master/libavcodec/hcadec.c)를 대조했다. 해당 파일은 LGPL-2.1-or-later 표기를 갖지만 설치된 전체 FFmpeg binary의 적용 라이선스는 빌드 옵션에 따라 달라진다.
- AWB ID/offset/alignment 해석은 [vgmstream AWB reader](https://github.com/vgmstream/vgmstream/blob/master/src/meta/awb.c)와 대조했다. 외부 코드를 이 파일의 구현으로 복사하거나 vendoring하지 않았다.

## 검증 명령

```powershell
node --test tests/audio.test.ts
```

실행 결과: 5개 통과, skip 없음. 출력 옵션/잘못된 sample 값, HCA header와 cipher 차단, AWB 범위·wave ID·subkey 오류, 기존 파일·원본 보호, 손상된 HCA의 FFmpeg 실패와 임시 결과 정리를 검사했다. 공개 테스트 자료는 synthetic header와 손상 frame이며 게임 바이트를 포함하지 않는다.
