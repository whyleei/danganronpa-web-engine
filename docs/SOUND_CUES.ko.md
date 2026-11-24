# SOUND64 → ACB → AWB wave 선택

2026-11-15. 서버용 `sound-cues.ts`는 원본의 논리 음성 ID를 실제 AWB wave ID로 해결한다. 브라우저에 ACB 전체를 전달하지 않는다. `AcbWaveResolver`는 ACB의 UTF subtable을 서버에서 한 번씩 읽어 재사용한다.

## 원작 근거와 범위

- Steam `BDCC0`: SOUND64 actor row112, actorId+0,8개의bank pointer+8,8개의count+72, bank entry16의sheetId short0/cueId short2. cueId0은 음성 없음이다.
- SOUND64 header40의 sheet row24에서 ACB/AWB 파일명 포인터0/8을 읽는다. JP/EN 폴더는 명시 locale로 선택한다.
- `BCFD0`: SOUND64 header56의 row16에서 BGM ID별 cue short0을 읽는다. 현재 BGM resolver는 **prologue/static sheet0 projection**이다. 이후 stage의 loaded sheet 전환을 해결했다고 주장하지 않는다.
- ACB는 CueTable의 CueId를 찾고 reference type1(direct),2(single synth),3(single sequence→track→event)를 지원한다. TrackEvent Command의 BE16 code2000/byte length4/BE16 type+index를 따라간다.
- random/switch, multitrack/layered synth, timed/multiple note, AISAC/action/external track와 순환은 실패한다. gain/pan/CRI DSP parameter command는 원본 bytes를 metadata로 보존하며 아직 적용하지 않는다.

ACB 테이블 연결과 LoopFlag1=no loop/2=loop의 교차 근거는 [vgmstream의 ACB 원문](https://github.com/vgmstream/vgmstream/blob/master/src/meta/acb.c)이다. wave의 sampleRate/numSamples/channel/loop sample 구간을 결과에 보존한다. wave streaming0은 memory AWB이며 현재 외부 AWB route와 구분해야 한다.

## 실제 설치본 결과

`sound64.bnd`와 JP `SEPK_STATIC.acb`에서 다음을 확인했다.

- voice speaker0/bank0/line35 → sheet0 cue1535 → waveform1346 → AWB wave4136. 130425samples/48000Hz, mono,2.7171875초, LoopFlag1.
- prologue BGM11 → sheet0 cue11 → waveform11/AWB wave11. 5664294samples/48000Hz, stereo,118.006125초, LoopFlag2, loop samples1568294–5664294.

실제 media ended는 브라우저의 오디오 이벤트로 받아야 한다. cue Length와 duration metadata로 음성 완료를 추정해서는 안 된다. 서버 변환은 기존 wave 단위 bounded AWB read와 full M4A 전달을 재사용한다.
