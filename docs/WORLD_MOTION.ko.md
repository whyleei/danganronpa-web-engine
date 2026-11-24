# 캐릭터 객체·애니메이션·PSM9 맵

2026-11-14. 기존 ENGINE_RECOVERY_DIRECTION을 유지한다. 이 변경은 공통 모델 객체 계층에 애니메이션과 부품 관계를 연결하고, 실제 맵 데이터를 동일한 World3D/Renderer3D backend로 그리는 단계다. 원작 boot/LIN에서 자동으로 actor와 map을 생성하는 경로 전체는 아직 연결하지 않았다.

실행 주소: `/scene.html`(모노쿠마), `/scene.html?character=komaru`(코마루), `/map.html`(mp00_fr00_00).

## 캐릭터 객체와 실제로 발견한 차이

`CharacterObject`는 model instances, transform, motion state, 본 palette, GPU geometry 수명을 소유한다. update에서 motion을 진행시키고 필요한 본 행렬을 갱신한다. draw는 World3D가 제출한다. 정점/UV/color/indices/가중치는 GPU에 한 번 올리고, 이후 draw별 최대16개 본 행렬과 기준점만 uniform으로 갱신한다.

코마루는 몸133node/42draw, 머리카락33node/4draw, 얼굴6node/4draw가 별도 모델이다. 모델을 각각 원점에 표시하는 구현으로는 머리가 발밑에 놓이는 결함이 있었다. 원작 `024F60`은 CHARACTER64의 72-byte record에서 face/hair model과 parent bone을 읽고 `BCAC0`으로 parent model+232와 attachment index+224를 설치한다. `107140`은 해당 parent bone 행렬과 자식 변환을 곱한다.

실제 CHARACTER64 record1은 body PCHR1, face PCHR2/bone8, hair PCHR3/bone8이다. 이를 읽는 `characterAttachments`와 `CharacterObject.attachTo`를 구현해 부모의 움직이는 본에 부품을 부착했다. attach cycle을 거부하며, 부모 파괴 시 자식 모델과 GPU 자원을 함께 해제한다. 몸·얼굴·머리카락이 함께 표시되는 것을 브라우저에서 확인했다. 모든 캐릭터의 부품 관계가 동일하다는 의미는 아니다.

## 애니메이션

- `108800`은 wrapper 없는 PSCa motion을 로드한다. `107730`은 header+32의 clip directory(16-byte entries), clip의 24-byte key records에서 frame/지속시간을 읽고 node+40의 key table을 참조한다.
- `106C80`은 frame의 position/scale와 Euler 참조를 읽는다. `120700`/`120580`의 quaternion/matrix 계산과 부모 합성을 구현했다. static decoder도 nonzero Euler를 처리하도록 이 경로를 공유한다.
- 이번 `BncAnimation`/`MotionPlayer`는 저장된 키를 duration×32 native units로 진행시킨다. terminal bit가 있는 key까지 읽고 확인 화면에서는 반복한다. 원작 재생 상태의 loop/이벤트/레이어·crossfade 전체 복원은 아니다. 원작 `120830`의 slerp 근거도 보존했지만 아직 transition 상태와 연결하지 않았다. 키 사이 보간은 미완료이므로 매 rAF가 새로운 원작 pose를 의미하지 않는다.
- `RenderIndependentClock`으로 simulation과 render를 분리했다. 기존16667us 누적은 웹 이식 정책이고 원작 fixed60Hz의 증명이 아니다. 렌더 FPS gate는 없다. hidden 동안 elapsed를 누적하지 않고, 전부 정지한 캐릭터는 연속 렌더를 멈춘다.
- native shader35의 `cofs[first]-cofs[influence]` 보정을 GPU vertex shader에 이식했다. 모델은 per-palette 원본 local position·bone index·weight·cofs를 보존한다. 사용하지 않는 palette 영역의 bytes를 유효한 float로 오인해 코마루 모델을 거부하던 문제도 수정했다.

모노쿠마와 코마루 body/hair/face의 실제 motion 파일에서 본 수 일치 및 서로 다른 키의 pose 변화 검사를 수행한다. 첫 유효 clip을 확인 화면에서 선택하며, 원작 게임 상태가 선택할 정확한 동작 이름/clip ID를 복원한 것으로 보고하지 않는다.

## 맵

`109F70`의 PSM9 파싱·`109E50` UV/material 조회·`11C160` GPU 변환을 대조했다. `bnm-map.ts`는 section pointer로 16-byte vertex,44-byte face,40-byte UV,RGB table과 texture-name 목록을 읽는다. 원본 XYZ와 UV를 유지하고 triangle/quad를 삼각형으로 만든다. `B7010`에서 확인한 texture prefix/확장자 처리를 통해 22개 실제 BTX를 준비한다.

`11D4E0`은 hidden face와 absent/constant-only texture layer를 texture draw에서 제외한다. 이를 누락해 바닥·탁자를 흰 면이 가리던 문제를 수정했다. 첫 맵은 원본17,668vertices/18,496faces이며 현재 primary texture 경로에서22개 draw group/29,248triangles를 제출한다. fully transparent texture fragment는 버린다. 원작의 모든 alpha/blend/shadow/반사 pass 복원은 남았다.

`map.html`은 원작 좌표의 맵 내부를 자유 카메라로 확인한다. WASD/앞뒤 버튼, 드래그 시선, 전체 보기 전환을 지원한다. 초기 카메라 위치는 표시 정책이며 원작 플레이어 spawn 근거가 아니다. 충돌/내비게이션/구역 visibility·streaming·동적 문/오브젝트는 미연결이다. 모든 texture를 한 번 준비하는 현재 확인 경로를 최종 챕터 streaming으로 사용하면 안 된다.

## 검증과 다음 연결

타입 검사·웹 빌드·109검사 통과. 새 검사는 motion key/부모 pose/지속시간·pause/loop, quaternion 회전, PSM9 topology·범위 오류, 본 부착과 자원 파괴를 검증한다. `node tools/verify-world-local.ts`는 실제 CPK에서 네 모델·네 motion·CHARACTER64·맵을 읽고 `cache/verification/world-local.json`을 기록한다.

IAB Chromium에서 모노쿠마·코마루 재생 및 정지, 머리/머리카락 부착, 맵 내부 표시와 앞으로 버튼에 따른 자유 카메라 이동, 오류 로그 없음을 확인했다. `cache/verification/komaru-animated.png`와 `map-interior.png`에 결과를 저장했다. Firefox/iPhone Safari 실기기는 미검증이다.

다음은 native actor 생성/animation-controller 상태와 LIN/world loader를 이 객체 계층으로 연결하고, 현재 motion의 이벤트·전환 보간을 복원하는 것이다. 이어 PSM의 collision·region visibility·배치 객체를 연결해야 한다. 캐릭터와 맵을 임의 좌표에 합쳐 원작 spawn으로 보고하지 않는다.
