# 캐릭터 자원 준비·효과 해독·플레이어 사전 실행
후속(2026-11-17): [정상 플레이어 생성·상태 진입 복원](PLAYER_CREATION_RECOVERY.ko.md)에서 정상7026@89의 공통actor 생성과060180 초기화까지 이어갔다. 최신 정지는D0BE0 HUD boot owner,366검사 통과다. 아래 「actor 미생성/337검사」는 이 문서를 작성한 당시의 범위다.
2026-11-17. 최신 후속 기록이다. 실제게임 전체/모든LIN/정상player 생성 완료를 주장하지 않는다.

## 이어 복원한 원작 실행 경로
이전 Native023500 preload owner 정지를 해소했다. 현재 첫e00→e40의7021 mode2 안에서 다음을 실행한다.

7027→06C5D0→06E350→06BCF0→0247F0/022920(world100000)→023500
→B5390/B6D00/B7800 모델·텍스처 준비
→B45C0/B6340 모션 bank
→B5790의추가의존성→B75F0 효과
→A7AF0의06C980/024A10/024340 player/chaser 사전 준비
→A5590 party 복원/pop·reload→mode2 child pop→world100000해제→A5A40 빈snapshot 분기→부모LIN 계속.

**이제 실제 중단 위치는e40의정상 실행7026@89**다. 자원을 준비한 다음 실제player를 만들고 배치하는A7AF0/024A10/022920/BA520의owner는 아직 미복원이다. 자원 준비만으로가짜 actor를생성하지 않았다. 기존game gate는 유지한다.

## 원본에서 확인한 사항
docs/evidence/character-preload-recovery/에MCP 원문을 저장했다.
-023500이요청하는 primary CHARACTER72 offset순서는0,6,12,18,20,4,10,16이다. 0580B0(character,0)는character1..3의hero 판정이다.
-일반캐릭터는CHARACTER +26의secondary24 row를사용하고,hero는work22 bit와variant에따라[1,6]/[5,7]/[8,6] bank를선택한다. 각bank의+2,+4,+6,+8,+10 양수모션을확인해등록한다. flag499/500의추가model/motion도처리한다.
-CHARACTER64 header56의목록은key 뒤에 **[resourceID,commandType]** 쌍이다.023500이순서를바꿔B5790에전달한다. 파일의첫word를commandType으로읽으면실제resourceID21을잘못된type21로해석하므로회귀검사로고정했다.
-B5790 type1은같은preloader로재귀(variant0),2는weapon022AE0,3model,4motion,5effect다. weapon은아직미복원으로명시중단한다. type1..5 외에는B57AB가B5815 ret로바로분기하며caller가반환값을쓰지않으므로확인된no-effect leaf로처리한다.
-B5390에서B6D00→B7800은model row를RCX로전달한다. decompiler가B7800 호출인자를누락했지만ASM에서RCX가보존되는것을확인했다.
-B7800은모델reference를증가시키며이미resident면0을반환한다. B6D00은새모델을준비한경우에만텍스처를요청한다. 반복model요청에텍스처reference까지반복증가시키지않았다.
-settingsByte1의model349→350/344→345/352→353,flag40000의_tex_pc 지역suffix(_en/_ch/_ha)와파일존재fallback을보존했다.
-effect row는PCHR의세번째table이아니다.077690→B55F0이**PTCL64.BND primary144 row**를별도로설치한다.실제로이파일을읽는다. B75F0은최대8개texture를준비한뒤data/_ptcl 파일을100C10으로해독한다.
-108910은wrapper FE1265AC가없어도raw PSCa를허용한다. 실제model256 pl00_ktdm_atari.bnc가이경로다. 기존BncAnimation을재사용해PSCa표현을준비하며GPU packet모델로잘못가정하지않는다.
-A7AF0 world100000은선택된POST_PLY record마다player준비를호출한후player를한번더준비하고chaser를준비한다. 이반복은model reference에영향을주므로중복요청전체를삭제하지않는다. flag500의player4/chaser[1,0] 변경도반영한다.

## 추가·변경한 코드와 소유권
- native-character-preload.ts: NativeCharacterResources가PCHR/PTCL,model/motion/effect·texture residency와참조수를한곳에보유한다. source table은수정하지않고runtime flags/refcounts를sidecar로보존한다. canonicalcontext와actor를별도로소유하지않는다.
- 기존decodeNativeBnc/BncAnimation을재사용한다. 신규actor나GPUinstance/animation channel을이캐시에만들지않는다.
-동일model/motion/effect 요청의진행중Promise를공유한다. model/effect 준비는같은texture cache를쓰므로한queue에서처리해다른model의동시요청도texture slot을중복배정하지않는다. 완료/실패시pending을정리하고실패를ready로바꾸지않는다.
- dispose때실제texture backend의release를호출하고,dispose뒤늦게도착한texture도release한다. Node검증의RGBA는JS메모리이므로release는명시적fixture이며브라우저는ImageBitmap.close다.
- native-effect-resource.ts:100C10의version1/492byte emitter 변환(각도·percent·float32 연산순서),1011E0의SPA timing/key array를구현했다. source가NodeBuffer여도복사본을변환하므로원본은변하지않는다.
- native-player-prepass.ts:공통NativeScriptContexts의동일EV task를조회해사전player/chaser 준비만수행한다. 일반생성모드에서는사전준비로대체하지않고중단한다.
- NativeContextCommands.characters와spawn이비동기자원준비를끝까지기다리도록연결했다. 기존동기커널은유지하고비동기호출경로를추가했다. dispatcher7027도동일명령에서대기하며완료뒤원래return0에맞춰후속명령을이어간다.
- 같은NativeScriptContexts/EV/task/model/body identity계약과Astra수정회귀를유지했다. 레거시독립runner를다시canonicalowner와혼합하지않았다.

## 검증 결과
기존325개를유지하고12개검사를추가해**전체337개통과(skip0)**. 타입검사·웹빌드통과.
검사대상은023500요청순서/hero은행/flag499·500/ID-type쌍/실패·no-effect구분/동시texture공유/늦게도착한자원해제/지역화/효과해독원본보존/비동기null반환대기/player중복준비순서등이다.

실제CPK 통합: cache/verification/scene-activation-runtime.json.
- CHARACTER23→적자원 준비와CHARACTER1의player/chaser 준비를원본호출대로수행.
- model19개,motion7개,effect7개,texture40개를준비. 원본path와SHA256,resourceflags/참조수,EV task8개/callback3개/사전실행trace를기록했다.
- A5590 reload 이후depth7,borrowed=false,world100000=0을확인.
-부모VM이PC25를벗어나**PC89 opcode7026에서구체적인미복원player owner 오류**로멈춘다. 빈actor성공/가짜배치로후속명령을실행하지않는다.

Chrome157 controlled scenario: pass=true,console/page 오류0,HTTP실패0. cache/verification/character-preload-browser.json에provider한계와결과를저장했다.
-첫fade31회와자원준비/문맥복귀/동일정지점을확인했다.
-예전전체compositor호출31회고정검사는첫fade31회와이후고정color유지로분리했다. 자원barrier와그후명령을더실행하므로fixturecompositor는총37회호출된다. 이숫자를원작의동일frame수나FPS로해석하지않는다.
-초기UI/actor/particle/audio와eventManager null은여전히명시적인fixture. 초기mode/700E orchestration도검사harness다. Firefox/iPhone Safari와실제플레이·시각적동등성은이번검증에포함하지않는다.

## 한계와 다음 의존성
현재resource변환은이미지원하는GPUpacket·PSCa skeleton/motion과effect자료의준비다. 전체108910의부가collision/material representation,모든texture unload 정책·기존맵texture owner와전역슬롯공유,particle emitter실행·렌더전체를복원했다고볼수없다. 향후consumer는원본source를보유하므로부가자료를복원할수있으며unknown자료를빈데이터로대신하면안된다.
- 정상7026@89→A7AF0→024A10→022920→**BA520** actor pool/list,BA030 model,BA3E0 body,BAA50 초기화. 024F60 부착shadow/body와022C80 bank 선택,player state entry/카메라배치도필요하다.
- BA520은PCHR resident bit를검사한뒤actor1416byte와work512byte를연결하고실제model/body를할당한다. 이미준비한cache를재사용해야하며두번째actor/model/body를별개로만들면안된다. 해당원문도같은evidence폴더에확보했다.
- weapon022AE0 의존성은다른캐릭터에서요청되면계속명시중단한다.
- 공통700E/7010/7011 scheduler,일반EV task update,086180/105280 정상game pump는여전히후속작업이다.

소유4174 서버는새allowlist로재시작했으며session98659다. 사용자4173은변경하지않았다.


