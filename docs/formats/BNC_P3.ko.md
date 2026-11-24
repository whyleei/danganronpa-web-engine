# P3 BNC의 작은 형식 부분집합

작성: 2026-11-13. Steam 설치본의 단일 모델에서 geometry를 읽는 첫 부분집합이다. 원작 렌더·스켈레톤·애니메이션·텍스처 대응을 복원한 것으로 취급하지 않는다.

## 구현 범위

`src/formats/bnc.ts`의 `decodeBncSimpleMesh`는 최대 32MiB의 **CPK 압축을 해제한 member**를 받는다. Steam 외부 wrapper, PSCa `03 01 01 00`, node count 2, 정점 tag `0x100`, 연속 48-byte 삼각형 records만 받는다. 다른 경우는 명시적으로 실패한다. descriptor나 vertex/UV 위치를 파일 전체에서 추측해 검색하지 않는다.

반환값은 file-local XYZ positions, triangle indices, 후보 corner UV와 읽은 section 위치다. 좌표 축이나 크기를 바꾸지 않는다. 정점의 raw tag를 노출하며 bone index/weight 전체 의미를 확정하지 않는다. `uvStatus: record-candidate-unverified`는 아래 검증 제한을 API에 남긴다.

## 실제 관측한 레이아웃

위치는 wrapper를 제외한 PSCa 시작 기준이다. wrapper의 두 section 길이 합 +16이 전체 길이와 일치해야 하며, 구조체 포인터는 첫 PSCa section 내부여야 한다. 두 번째 section은 이번에 해석하지 않는다.

| PSCa 위치 | 지원 부분집합에서 읽은 내용 |
| --- | --- |
| +0x10 u32 | node count, 현재 2만 지원 |
| +0x70 u64 | geometry section base |
| +0x78 u64 | model name |
| +0x80 u64 | descriptor |
| descriptor+0/+2 u16 | vertex count / face record count |
| descriptor+0x20 u64 | geometry 기준 vertex start, 현재 16 |
| descriptor+0x30/+0x38 u64 | geometry 기준 face start/end |
| descriptor+0x40/+0x48 u64 | geometry 기준 후보 UV record start/end |

정점은 16-byte stride다. tag u32 뒤 float32 XYZ를 읽는다. face start는 vertex start + count×16과 정확히 같아야 한다. face end도 start + count×48과 같아야 한다. face 첫 세 u32가 삼각형 indices이며 네 번째는 세 번째와 같고 +16 field가 9인 경우만 받는다. 모든 참조 범위와 유한 좌표를 검사한다.

UV 후보는 40-byte record 안의 첫 float32 6개다. 각 face의 +22 u16을 record index로 사용한다. 이는 참고 구현과 실제 포인터 경계를 대조한 경로이며 원작 shader의 최종 UV 사용이나 완전한 mapping을 입증하지 않는다. UV를 반전하거나 빈 record를 휴리스틱으로 건너뛰지 않는다.

## 실제 설치본 검증

`node tools/research/probe-bnc.ts`는 기본 4개 표본만 읽고 `cache/verification/p3-bnc.json`에 기록한다. `--asset <경로>`를 반복 지정할 수 있다. 공개 fixture에는 게임 데이터를 넣지 않는다.

- `data/_chr/en00_helmet.bnc`: decoded member 57,728bytes, SHA-256 `ae9d4695fda0e210c0199322dbc9e559c55204d346698cb9fb14c24a4c1f900d`.
- PSCa 첫 section 15,480bytes, auxiliary section 42,232bytes. descriptor 0x190, geometry 0x290.
- 실제 명시적 section 경계로 68개 정점, 132개 삼각형과 126개 후보 UV records를 읽었다. 396개 corner UV 후보는 모두 유한하고 0.0360959~0.980435 범위에 있다.
- file-local bounds: X -0.1027517~0.1027517, Y -0.1131561~0.1134509, Z -0.0153226~0.0942343. 외부 reference rip이나 원작 화면과 대조한 값은 아니다.
- 추가 cross-check에서 strip[5..7]을 공유 UV index라고 가정하면 중복 참조의 값이 1e-5보다 다른 경우 10개가 있었다. UV submesh 경계/인덱스의 실제 의미가 남았으므로 텍스처 좌표는 후보 상태다.
- `ariwall00.bnc`, `obj99_item_cell.bnc`는 PSCa version 부분집합 밖이라 거부한다. `en00_helmet_anm.bnc`는 지원 wrapper가 없어 거부한다. animation 파일을 static mesh로 추정하지 않는다.

synthetic 테스트 3개는 원점 정점/UV 경계값의 보존, 직접 포인터·section 크기, 범위 밖 index, NaN, 미지원 node/tag/quad/version의 거부를 확인한다. 전체 타입 검사도 통과했다. 원작 geometry loader 분석이나 모델을 브라우저에 렌더한 결과는 아니다.

## 참고 자료와 미확인

1차 구현 자료인 [Ultra Despair Extractor bnc_to_obj.py](https://github.com/ContinualDissapointment/Ultra-Despair-Extractor/blob/b929b31d39f75cfc49b655da4f71838398e1bc17/bnc_to_obj.py), [FORMAT.md](https://github.com/ContinualDissapointment/Ultra-Despair-Extractor/blob/b929b31d39f75cfc49b655da4f71838398e1bc17/docs/FORMAT.md)를 고정 commit에서 읽었다. 도구의 heuristic descriptor/vertex/bone/UV 검색과 누락 데이터를 보정하는 경로는 채택하지 않았다. 구조 정보와 실제 설치본의 직접 포인터를 대조해 좁은 parser를 작성했다. MIT attribution은 Copyright (c) 2026 Ultra-Despair-Extractor contributors이며, [P1 형식 문서](P1_FORMATS.ko.md)의 MIT 전문을 함께 보존한다.

미확인은 node hierarchy, bind/local/world transform 구성, tag의 모든 bone/weight bit, normal/material/shader/texture binding, 여러 node/submesh, quad/variable face 형식, BNM map, animation 채널과 timing이다. 다음 모델 확대는 원작 loader 또는 각 section의 독립 근거를 확보한 뒤 진행해야 한다. 이 parser를 전체 게임 geometry 변환기로 사용하지 않는다.
