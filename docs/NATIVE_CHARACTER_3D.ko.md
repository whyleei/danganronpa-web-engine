# 원작 모노쿠마 3D 연결

2026-11-14. 실행: 서버 시작 후 `/scene.html`. 기존 자산 목록을 거치지 않고 설치본에서 필요한 모델·PCHR 등록표·텍스처를 준비한다. 브라우저 공통 World3D/Renderer3D를 사용한다. 이동/전투를 실행하는 장면은 아직 아니다.

## 원작 근거와 수정

앞선 단색 결과는 형상 일부와 플랫폼 backend만 구현한 것이었다. 원작 그리기를 복원한 것으로 계산하면 안 된다. 이번에는 다음 실제 경로를 연결했다.

- `108910`은 wrapper `FE1265AC`의 첫 길이+16에서 부가 GPU 패킷을 얻는다. `119540`은 `F7A2C5E7` 검증 뒤 +0x798의 데이터 블록을 복사하고 상대 포인터를 고친다. 첫 mip의 그리기 table과 두 개의 버퍼 묶음, 각각 72/44-byte 정점 stride가 있다.
- `119900`은 command type3 모델 packet을 만든다. table `funcs_140122382`의 type3 대상 `117A40`은 1672-byte draw record에서 palette(+10/+11), buffer(+28), start index(+32), base vertex(+36), index count(+40), flags(+44), texture slots(+46)를 읽는다. 마지막 `129AC0`이 16-bit index로 DrawIndexed를 제출한다.
- `126CA0`의 input layout과 내장 DXBC shader27/35를 Microsoft `D3DDisassemble`로 읽었다. 72-byte 정점은 position(+0), packed normal 등(+12), UV(+24), color(+32), float bone indices(+36), weights(+52), UV animation selector(+68)를 포함한다.
- shader35는 가중치 합만 계산하지 않는다. 두 번째 이후 influence는 `position + cofs[firstBone] - cofs[bone]`를 해당 본으로 변환한다. `117A40`은 draw record 첫 pointer의 12-byte 기준점을 상수 cofs에 설치한다. 이 보정을 빠뜨렸을 때 발생한 실제 팔다리 변형을 수정했다. synthetic 회귀 검사에 고정했다.
- `106C80`/`106810`은 node의 frame0 key를 읽어 position/scale 및 rotation을 만들고 부모 행렬과 합성한다. 현재 en00 기본 key의 translation/scale와 hierarchy를 사용한다. nonzero Euler key는 아직 거부한다. 애니메이션 평가기로 확대 해석하지 않는다.
- `B55B0`/`B4A40`의 PCHR primary table은 224-byte record이며, model name 뒤 +8부터 최대10개 texture 이름을 가진다(`B6D00`). `pchr64.bnd` record29가 `en00.bnc`, slot0 `en00_body.btx`임을 읽었다. 파일명 비슷한 텍스처를 추측해 붙이지 않았다.

원시 디컴파일·shader disassembly는 `docs/evidence/engine-native/`에 보존한다. EXE hash는 ENGINE_RUNTIME과 같다. 새 기본 decoder는 `src/runtime/bnc-model.ts`이며 기존 작은 BNC parser와 별개다. 실제 native GPU packet이 없는 파일을 이 방식으로 처리하지 않는다.

## 구현과 검증

`scene.js`는 모델 1개, PCHR table, 참조된 PNG만 요청한다. 원본은 CPK에서 읽기 전용으로 공급하고 PNG는 기존 서버 변환 캐시를 이용한다. 이번 GPU packet 해석·기본 자세 계산은 브라우저에서 한 번 수행하고 GPU 버퍼를 재사용한다. 파일 자체가 GPU용 패킷을 제공하므로 재삼각화나 후보 UV 검색이 필요 없다.

en00 본체 58개 node,7개 draw record,2,976삼각형을 해석했다. 실제 설치본 검증은 `node tools/verify-model-local.ts`, 결과는 `cache/verification/native-model-local.json`. 타입 검사·웹 빌드·전체104검사 통과. 브라우저에서 얼굴·몸통·팔다리의 실제 텍스처 표시와 회전을 확인했다. 프레임 gate 없이 rAF와 적응 해상도를 사용한다. 모바일의 좁은 화면에 맞춰 표시용 카메라 거리를 조정했다.

현재 화면은 모델의 기본 자세다. native shader27의 texture×vertex color를 사용하되 scene 조명·fog·환경 반사·mask shader는 아직 연결하지 않았다. native material의 모든 pass, outline, shadow, alpha/cull 상태와 애니메이션을 재현한 결과는 아니다. 해당 상태가 필요한 실제 게임 장면에서는 이 지원 범위를 넘는 재질을 조용히 대체하면 안 된다. viewport 정규화·카메라 framing은 확인 화면의 표시 정책이다.

다음은 이 decoder가 얻은 palette/기준점을 보존한 채 animation frame 평가와 GPU skinning을 연결하고, LIN/게임 객체에서 동일한 World3D instance를 생성·갱신하도록 연결하는 것이다. 정적 캐릭터 화면이 전체 게임 시작 경로를 대신하지 않는다.
