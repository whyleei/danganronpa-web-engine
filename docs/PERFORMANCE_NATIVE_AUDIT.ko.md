# 원작 모델 경로의 성능 점검

2026-11-15. 이 변경은 원작 pose/부착/준비 순서의 출력을 유지하면서 JS 재할당을 줄인다. 프레임 제한·해상도 축소·애니메이션 보간·clip loop 규칙·gameplay를 추가하거나 바꾸지 않았다.

## 확인한 비용과 수정

| 경로 | 이전 | 수정 |
| --- | --- | --- |
| BncAnimation.pose | 매 frame 배열·Set·재귀 closure·bone별 local/world Float32Array, 매 bone의64bit pointer 재해석 | immutable key pointer와 부모 평가 순서를 준비하고, `poseInto(frame, actorOwnedOutput)`에 같은 계산 결과를 쓴다. compatibility `pose(frame)`는 여전히 독립 배열을 반환한다. |
| CharacterObject | attached part는 부모 bone이 같아도 매 update(0)에서 palette를 다시 합성. frame마다 pose 결과 교체 | actor별 pose buffer, 부착 곱셈 scratch 재사용. 부모 bone16값이 변했거나 자신 pose가 바뀔 때만 palette 합성. 외부에서 parent.poseMatrices 값을 직접 바꿔도 감지한다. |
| ModelPipeline.prepare | 매 frame Map→array, Set, deferred/filter/map 결과를 새로 생성 | add/remove 때만 owner 목록/index 재구성. native 완료 bit를 재사용 Uint8Array로, deferred indices를 재사용 array로 유지한다. callback 안의 구조 변경은 기존 snapshot처럼 다음 pass에 반영한다. |
| World3D | 매 frame 새 ModelPass 결과 배열 | `prepareReusable(mainFlags)`가 result 배열을 재사용한다. 기존 `prepare()`는 보관 가능한 독립 snapshot 계약을 유지한다. |

Root가 함께 수정한 `model-transform.ts`의 multiplyAffine는 별도 out이 있으면 직접 작성한다. 부착과 pose evaluator는 alias가 없는 scratch/out을 넘겨 이 경로를 사용한다. scalar float32 연산 순서를 바꾸지 않는다.

`CharacterObject.poseMatrices`는 현재 상태의 live buffer다. 프레임 이력을 보관할 소비자는 값을 복사해야 한다. `play()`에서 새 animation/clip 준비가 실패해 기존 pose buffer를 부분 변경하지 않도록 시작 pose를 별도 준비한 뒤 commit한다. frame 갱신은 해당 actor의 output을 재사용한다.

## 원작 의미를 유지한 경계

- `evidence/native-camera/0x140002B70_0x140002B70.c`: native 목록 순서, owner flag2/4·pause, 부모 준비 bit, 최대10회 dependency sweep을 유지한다. 위반/cycle 보고도 유지한다.
- `evidence/engine-native/0x140106810_0x140106810.c`와 기존 BNC 복원: 저장 pose의 scale/rotation/translation과 부모 matrix 곱셈 경로다. 이번에는 새로운 모션/보간/종료 정책을 역으로 추정하지 않았다.
- 이번 최적화는 게임 actor·AI·충돌 구현 완료와 무관하다. GPU skin 결과와 draw 순서가 같은지 원본 자산으로 확인한다.

## 측정과 출력 비교

재현 도구는 로컬 `cache/verification/bench-native-models.mjs`, 결과는 `native-model-cpu.json`이다. 보존한 수정 전5개 소스와 현재5개 소스를 같은 Node v24.18.0 프로세스에서 번갈아 실행한다. 실제 Komaru body/hair/face와 대응 animation bank를 사용했다. 입력 자산 및 소스 SHA256을 보고서에 보존한다.

- body133/hair33/face6 bones, clip0에 등장한117개 저장 pose의 모든 matrix bytes가 이전과 같았다.
- body bone8에 face/hair를 붙인240 simulation frames의 모든 skin palette bytes가 이전과 같았다.
- 회당1200 update, 사전300회 warmup,6회/variant. workload는 `update(32)` + `update(0)` + World 준비이며 WebGL을 포함하지 않는다. JS fake renderer는 GPU 호출을 하지 않는다.
- 최종6회 측정의 표준 중앙값(짝수 표본의 중간 두 값 평균)은 수정 전0.224189ms/update, 수정 후0.124398ms/update였다. 해당 CPU workload에서 약1.80배다. 브라우저도 사용하는 일반 데스크톱에서 측정했으므로 실행별 CPU 빈도/시스템 부하 편차가 있으며, 수치는 JSON의 source hash와 함께 확인한다.

이 측정은 **브라우저 FPS·GPU 시간·해상도/드라이버 비용을 측정하지 않는다.** 원래 CPU model workload도0.3ms 미만이므로 심각한 화면 프레임 드롭 원인이 모두 해결됐다고 주장할 근거가 아니다. Root의 브라우저 pose/prepare/draw 분리 측정과 함께 해석해야 한다.

회귀 검사는 pose buffer 재사용과 actor 간 분리, 부모 bone 변경/불변 상태의 palette 쓰기, model pass 결과 보관/재사용 및 callback 안 add/remove의 snapshot 순서를 확인한다.

## 브라우저 회전 중 단계별 측정

별도로 Chrome157 headless, 1280×720, quality=native, Komaru body/hair/face의 같은 모션과 viewer 자동 회전을 각6초 실행했다. `cache/verification/native-model-browser.json`은 각 실행의 evidence ID와 요약을 보존한다. page error는 양쪽0개다. 이 viewer 회전은 원작 게임 카메라가 아니다.

| 항목(ms) | 수정 전 | 수정 후 |
| --- | ---: | ---: |
| CPU total p95 | 1.3 | 1.1 |
| CPU total p99 | 2.6 | 1.6 |
| CPU total 최대 | 12.0 | 5.1 |
| rAF 간격 p95 | 8.6 | 8.7 |
| rAF 간격 최대 | 49.9 | 50.0 |

첫 프레임/워밍업과 시스템 부하는 별도 분리하지 않았다. 단일 실행의 최댓값은 반복적으로 재현되는 개선을 증명하지 않으며 CPU 할당이 특정 pause를 유발했다는 증거도 아니다. rAF 최대 간격이 남았으므로 심한 프레임 드롭을 해결했다고 보고하지 않는다. GPU time·Firefox·iPhone Safari 실기기는 이 측정에 포함되지 않는다.
