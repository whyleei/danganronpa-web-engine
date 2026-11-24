# P1 형식·변환 기록

작성 2026-11-13. 원본 설치본은 읽기 전용으로 열었고, 로컬 표본·JSON·PNG는 Git에서 제외된 `docs/evidence/`에만 생성했다. 아래 항목은 실제 표본 관측과 독립 구현의 범위를 구분한다.

## 구현 API

- `src/formats/inspect.ts`: `inspectAsset(data, assetPath)`, `inspectLin`, `inspectAcb`, `inspectUsm`, `readAwb`, `readPak`, `readPakPath`.
- `src/formats/btx.ts`: `unwrapTexture`, `decodeBtx`, `decodeDds`, `encodePng`, `decodeBtxToPng`.
- 이 API는 CPK의 외부 CRILAYLA를 해제한 **member 바이트**를 입력으로 받는다.
- 포맷이 다르거나 범위를 벗어나면 명시적 오류를 낸다. EV8 opcode, BNC 골격/정점, 오디오 cue 스케줄링은 추측으로 실행하지 않는다.

## BTX·글꼴

실제 Steam 표본:

| member | 관측 | 검증 |
| --- | --- | --- |
| `a2:data/_cg/aim_fktb.btx` | SHTXFs, 16×32, 8-bit indexed | PNG 변환 성공 |
| `a3:data/_font/ha/FontDeco.btx` | SHTX, 3072×1536, 4-bit indexed, RGBA palette 16개 | PNG 변환, ffprobe 3072×1536 RGBA, 직접 이미지 확인 |
| `a2:data/_cg/title_bg.btx` | SHTXFf, width=2048/height field=2048, member=16,777,216bytes | payload offset12 기준 완전한 이미지보다 12bytes 부족. 현재 PNG 변환 명시적 거부 |

FontDeco PNG에 한글 글리프가 실제로 보인다. 이것은 글꼴 atlas 검증이며 코드포인트→글리프 매핑, advance/kerning, 줄바꿈, UI 배치까지 복원한 것은 아니다.

지원 범위:

- SHTX 4-bit: width/height u16LE@4/@6, palette@16(16×RGBA), indices@80. 한 byte의 하위 nibble부터 읽는다. 현재 표본의 u16LE@8=4인 layout만 받는다.
- SHTXFs 8-bit: width/height u16LE@6/@8, palette@12(256×RGBA), indices@1036. blank palette 특수 형식은 미지원이다.
- SHTXFf: width/height u16LE@6/@8, RGBA@12. payload가 정확히 width×height×4일 때만 지원한다. 높이를 payload에서 임의로 재계산하지 않는다. 이 선형 계약 외의 variant는 미확인이다. `title_bg.btx`의 누락처럼 보이는 tail은 원작 처리 근거를 얻기 전 패딩/절단으로 보정하지 않는다.
- DR compression: magic `fc aa 55 a7`, expected output u32LE@4, packed end u32LE@8, command stream@12. literal, run-length, back-reference, previous-offset copy를 처리한다. GX3 wrapper와 중첩 compression은 4단계까지 제한한다.
- DDS/DDS1 payload: 2D BC1(DXT1), BC3(DXT5)의 첫 mip만 PNG로 디코딩한다. DX10, cube, volume, 다른 BC 형식은 명시적 거부. DDS 경로는 synthetic fixture 검증이며 실제 설치본 DDS 표본 검증과 재질/색공간 검증은 후속 작업이다.
- PNG 출력은 외부 npm 모듈 없이 zlib, PNG chunk/CRC를 사용한다. 색공간이나 감마 변환을 추가하지 않는다. GPU 직접 업로드용 mip/원본 포맷은 별도 보존해야 한다.

## LIN

- 파트 수, bytecode offset, text offset은 u32LE@0/4/8. P3 공용 파서는 2파트의 declared file size@12도 검사하며 null/alias text pointer를 보존한다.
- 관측 표본 `data/_scr/ha/e00_000_000.lin`: 1파트, bytecode@12, 끝=5260. 텍스트 없음.
- 관측 표본 `data/_scr/ha/e00_000_100.lin`: 2파트, bytecode@16, text@4152, text count=116. UTF-16LE 한국어 문장 해독 성공.
- 텍스트 section은 count 및 section 기준 offset 배열로 읽고 UTF-16 code unit을 보존한다. 종료 null만 제거한다. 제어 코드·발화자·타이밍 의미는 아직 해석하지 않는다.
- P3에서 [native 명령 실행기](LIN_NATIVE_P3.ko.md)를 조사했고 공용 구조 파서·부분 실행부를 추가했다. 대사 표시와 미지원 게임 효과는 여전히 멈춘다. 현재 [지원 범위](../P3_FOUNDATION.ko.md)를 본다.

## EV8·BNC

- EV8 표본 `data/_evt/e00_000_200.ev8`: 10,740bytes, ASCII `EvtMake ver 0.1` 헤더. body 구조와 명령 의미는 미확인.
- BNC 표본 `data/_chr/ariwall00.bnc`: 7,616bytes, 헤더 `ac6512fe...`, offset16에 `PSCa`. geometry/skeleton/animation 변환은 미구현.
- inspector의 BNC 결과는 확장자와 header 바이트를 보고할 뿐, 유효한 모델 전체를 검증했다고 주장하지 않는다.

## PAK과 중첩 컨테이너

- u32LE count + count개의 절대 offset. 마지막 entry의 끝은 입력 길이. offset table overlap, 내림차순, 범위 초과는 거부한다.
- DR compression으로 감싼 PAK도 먼저 압축을 해제한다.
- `a2:data/_cg/file_img_ehon.pak`: DR output 5,253,324bytes. 10개 SHTXFs 자식 범위 확인.
- `a3:data/_scr/ha/file_book.pak`: 23개 자식. 첫 자식@96, 448bytes. 그 자식은 2파트 LIN이며 bytecode@16, text@140. 명시적 경로 `[0,0]`은 bytecode 범위 124bytes를 반환한다.
- `readPakPath(data, indices)`는 호출자가 지정한 경로만 따라간다. depth≤8, 각 count≤65536. 임의 자식을 재귀적으로 PAK이라고 추정하지 않는다.
- LIN은 마지막 실제 크기 field와 padding을 가질 수 있으므로, 의미가 LIN인 자식은 `inspectLin` 경계 규칙을 사용한다. 일반 offset 컨테이너의 자식 범위만으로 bytecode/text 의미를 확정하지 않는다.

## ACB·AWB·HCA

- ACB는 `@UTF` Header와 nested UTF binary table로 읽힌다. UTF v1의 version(u16BE@8)과 row offset(u16BE@10)을 분리해야 한다. CPK에서 보던 UTF v0의 첫 u32를 그대로 row offset으로 읽으면 실제 ACB에서 실패한다.
- `a4:data/_snd_pc/en/CueSheet_0.acb`: 44,576bytes, CueTable 3행, WaveformTable 4행. CueNameTable의 `test_M02_Stage02`→CueIndex0→CueId0/ReferenceType3/ReferenceIndex0을 확인했다.
- 이 cue의 synth row0 ReferenceItems는 `00010000`; waveform row0은 Streaming1, StreamAwbId0, EncodeType2, 48kHz/2ch다. 참조 필드의 원본 값을 노출하지만 모든 cue type과 sequence/track/loop를 아직 해석하지 않는다.
- 외부 `CueSheet_0.awb`: AFS2 v1, offset width4, ID width2, alignment32, wave1개, id0/start32. 첫 wave의 HCA header 확인.
- AWB header와 offset table을 prefix에서 읽을 수 있다. `prefixOnly=true`인 결과는 payload 전체 범위 검증을 의미하지 않는다. `declaredBytes`를 실제 member 길이와 비교하는 것은 호출자의 역할이다.
- wave 시작과 다음 경계를 alignment로 올리는 처리는 vgmstream/PyCriCodecs 구현과 대조했다. `rawOffset`/`rawNextOffset`도 보존하며 `size`는 padding을 포함할 수 있는 bank span이다. codec frame의 정확한 끝은 codec parser가 별도로 결정해야 한다.
- HCA 단일 wave를 원본 범위에서 추출해 ffprobe로 codec=hca, 48kHz/2ch, 227.072초를 확인했고 FFmpeg로 첫 1초 decode→null이 오류 없이 완료됐다. 전체 파일 decode, loop 일치, 재생 음질 검증은 아직 없다.
- ACB 내부 `AwbFile` bank도 존재할 수 있으므로 외부 AWB만 검색해서 cue를 모두 찾았다고 간주하지 않는다.

## USM

- `a5:data/ha/000/movie_000.usm`(393,133,344bytes)의 **앞 2MiB만** 읽었다. 원본 CPK 전체나 영상 전체를 추출하지 않았다.
- CRID 및 @SFV/@SFA packet의 big-endian 크기, payload offset, UTF metadata를 inspector로 읽는다. prefix가 마지막 packet 중간에서 끝나면 complete=false로 표시한다.
- CRIUSF_DIR_STREAM에는 video1개, audio2개의 원본 파일명/채널 메타데이터가 있다. VIDEO_HDRINFO는 1280×720을 보고한다.
- 동일 prefix에 대한 ffprobe: **mpeg1video 1280×720**, **adpcm_adx 48kHz/2ch 두 트랙**. 컨테이너 이름이나 입력 파일명만으로 코덱을 추정하지 않았다.
- prefix의 video0/audio0을 FFmpeg로 첫 1초 decode→null 검증했다. full duration/seek/두 트랙 언어 대응/자막 동기는 미확인이다.
- 이 표본은 브라우저 native 지원을 기대할 경로가 아니므로 P2에서는 H.264/AAC MP4 등으로 사전 변환하는 후보가 필요하다. 어떤 audio index가 선택한 voiceLocale인지 실제 대응 검증 후 고정한다. USM 101개가 모두 같은 codec이라는 보장은 아직 없다.

## 검증과 제한

`node --test tests/formats/formats.test.ts`에서 synthetic 12개 테스트가 통과한다. 팔레트 alpha/nibble 순서, BC1 투명도, BC3 alpha, PNG scanline, DR overlapping copy·4/5단계 경계, SHTXFf 헤더와 행 수 불일치, PAK nested path와 depth, LIN 한국어·잘못된 offset, AWB prefix, USM partial packet을 검사한다.

실제 표본 inspector 결과는 `docs/evidence/format-inspection.json`, 이미지와 bounded 원본 표본은 `docs/evidence/format-samples/`에 있다. 이 자료는 로컬 전용이며 공개 fixture에 게임 데이터를 포함하지 않는다.

변환기 버전은 현재 프로젝트 P1 코드로 고정한다. API를 바꾸거나 variant 해석을 바꾸면 root의 cache converterVersion도 올려야 한다. Firefox/iPhone Safari의 실제 미디어 재생 검증은 P2다.

## 참고 구현·라이선스

이 모듈은 독립 구현이며 runtime에 아래 프로젝트를 설치하거나 실행하지 않는다. 레이아웃 대조에 사용한 1차 자료:

- [BlackDragonHunt SHTX converter 원본 gist](https://gist.github.com/UnderMybrella/ae3c0b906978aa067fd1baa003a72463): Fs/Ff/4bit 레이아웃 대조. gist 자체 라이선스를 임의로 단정하지 않으며 코드를 복사해 배포하지 않았다.
- [Ultra Despair Extractor](https://github.com/ContinualDissapointment/Ultra-Despair-Extractor/tree/b929b31d39f75cfc49b655da4f71838398e1bc17): DR/GX3 compression과 DDS/GXT 경로 대조. MIT, compression 원형은 BlackDragonHunt/FireyFly의 WTFPL이라고 명시한다.
- [DRAT LIN.cs](https://github.com/Liquid-S/Danganronpa-Another-Tool/blob/158578a7569921323b72882a0146b2d25fec7004/TEXT%20-%20IMAGES/LIN.cs): LIN part boundaries 대조. MIT.
- [vgmstream AWB](https://github.com/vgmstream/vgmstream/blob/24ffd6ce3e1f34fdebf9f5316d18ad2e162838ce/src/meta/awb.c): AFS2 field/alignment 대조. vgmstream ISC 기반 복수 license, 채택할 경우 원본 notice 확인 필요.
- [PyCriCodecs AWB](https://github.com/Youjose/PyCriCodecs/blob/main/PyCriCodecs/awb.py): offset alignment의 독립 대조 자료. 코드 미채택.
- [Microsoft DDS header](https://learn.microsoft.com/en-us/windows/win32/direct3ddds/dds-header), [BC1/BC3 설명](https://learn.microsoft.com/en-us/windows/win32/direct3d10/d3d10-graphics-programming-guide-resources-block-compression): DDS/BC 표준 레이아웃 대조.
- 로컬 FFmpeg/ffprobe: `2026-07-02-git-95a888b9ca-full_build-www.gyan.dev`. 실제 라이선스/build config는 실행 파일의 `-version`/`-L`로 기록해야 하며, 도구 바이너리를 프로젝트에 포함하지 않는다.

MIT 참고 구현의 attribution을 보존한다:

```text
MIT License
Copyright (c) 2026 Ultra-Despair-Extractor contributors
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
