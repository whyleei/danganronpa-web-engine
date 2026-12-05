# LIN dispatcher 전체 구현 범위

생성: 2026-11-17T13:50:29.033Z. 원본 실행 의미의 기준은 Steam. Vita handler 원문/leaf ASM도 연결하지만 실행 동등성은 검증 전이다.

분류: handler-local 13 / partial 27 / unimplemented 40. handler-local은 명령 자체가 marker/skip/yield인 경우에만 사용한다. 게임/하위 시스템 전체 호환을 뜻하지 않는다.

고정 구조/가변 구조의 해독과 실행 복원은 독립 축이다. 7034/7035는 Steam/Vita ASM 대조로 zero-payload·return0이 확인됐으며 설치된 corpus에 없다. 직계 호출 목록과 전역 참조는 탐색 색인이며 하위 호출·비동기·callback 의존성이 모두 복원되었다는 증거가 아니다.

|opcode|Steam handler|Vita handler|Steam 횟수|Vita 횟수|구조|실행|구현 및 남은 범위|직계 호출 수|
|---|---|---|---:|---:|---|---|---|---:|
|7000|0x1400a0730|0x81074c52|831|1666|native-fixed|handler-local|lin-machine.ts: Only payload/label-marker handler action is local; marker consumers are separate systems|0|
|7001|0x14009be30|0x81070a9e|9616|18956|native-fixed|partial|dialogue-host.ts, dialogue-window.ts: Normal text/window only; reveal controls, UI owner, alternate modes and complete presentation remain|9|
|7002|0x14009c140|0x81074c72|4858|7941|native-fixed|handler-local|lin-machine.ts: Only payload/label-marker handler action is local; marker consumers are separate systems|0|
|7003|0x14009c140|0x81074c92|0|0|native-fixed|handler-local|lin-machine.ts: Only payload/label-marker handler action is local; marker consumers are separate systems|0|
|7004|0x140041d00|0x81074cb2|0|0|native-fixed|unimplemented|: Steam41D00 returns0 without advancing payload; unused corpus; do not substitute a generic payload skip|0|
|7005|0x14009c160|0x81074cb6|103|206|native-fixed|partial|lin-machine.ts, media-control.js: Only movie mode0 completion; native option/skip/return states unresolved|14|
|7006|0x14009c410|0x81074f0e|1632|3264|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|15|
|7007|0x14009c780|0x810751fe|7261|14520|native-fixed|partial|gameplay-host.ts, game-sound.js: Voice resolve/start/wait subset; speaker/state options and native audio owner incomplete|3|
|7008|0x14009c890|0x81075288|2227|4454|native-fixed|partial|gameplay-host.ts, game-sound.js: BGM start/stop adapters; fade/rate/global/native lifecycle incomplete|5|
|7009|0x14009ca90|0x8107544a|528|1056|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|2|
|700a|0x14009cb10|0x8107548e|0|0|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|2|
|700b|0x14009cb90|0x810754e6|19|38|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|1|
|700c|0x14009cc00|0x81075530|8422|16850|native-fixed|partial|dialogue-host.ts: Normal advance wait; special timer/input branches incomplete|2|
|700d|0x140041d00|0x8107564c|0|0|native-fixed|unimplemented|: Steam41D00 returns0 without advancing payload; unused corpus; do not substitute a generic payload skip|0|
|700e|0x14009cd20|0x81075650|704|1408|native-fixed|partial|script-host.ts: Empty-resource replacement only; live contexts/owners and special flags stop|8|
|700f|0x14009cf50|0x810757d6|656|1312|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|2|
|7010|0x14009d050|0x81075854|0|0|native-fixed|partial|world-script-runner.ts: Owned calls present; global/shared context lifecycle and resource modes incomplete|1|
|7011|0x14009d0f0|0x810758b2|9631|19262|native-fixed|partial|lin-machine.ts, world-script-runner.ts: Borrow/owned return subset; native context destruction/lifecycle incomplete|2|
|7012|0x14009d150|0x81075910|11275|22550|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|9|
|7013|0x14009d640|0x81075d26|5|10|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|0|
|7014|0x14009d770|0x81075e26|0|0|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|0|
|7015|0x14009d810|0x81075e8e|6204|12408|native-fixed|partial|dialogue-host.ts: Normal speaker name only; full native UI owner/presentation incomplete|3|
|7016|0x14009d8b0|0x81075efe|1328|2656|native-fixed|partial|native-fade-host.ts, fade.ts: Modes0..3, native skip conditions, shared flags/pump and compositor adapter restored; actual native boot/renderer owner must be supplied|2|
|7017|0x14009d970|0x81075f9a|9400|18800|native-fixed|partial|lin-machine.ts, native-script-globals.ts: Bit writes and three global side effects restored; world/platform owners required; downstream consumers incomplete|0|
|7018|0x14009da60|0x81076054|10743|21048|native-fixed|handler-local|lin-machine.ts: Only payload/label-marker handler action is local; marker consumers are separate systems|0|
|7019|0x14009da90|0x81076088|7653|15310|native-fixed|partial|dialogue-host.ts: Normal window open/close only; alternate modes stop|7|
|701a|0x14009dca0|0x810740e0|11212|22426|native-fixed|partial|lin-machine.ts, native-script-globals.ts, world-script-runner.ts: Int32 arithmetic, work0 countdown/yield and work3 shared text speed restored; full A3DB0 input/UI/resource gates incomplete|1|
|701b|0x14009dde0|0x81069f50|10747|21056|native-fixed|partial|lin-machine.ts: Native label seek; complete scan flags and nested condition scanning incomplete|0|
|701c|0x14009df10|0x81076296|620|1240|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|3|
|701d|0x14009e120|0x81076438|770|1540|native-fixed|partial|lin-world-host.ts: POST_OBJ decoder and async adapter; actual game-object creation/lifetimes incomplete|1|
|701e|0x14009e1f0|0x810764ce|353|706|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|2|
|701f|0x14009e310|0x8107658a|0|0|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|0|
|7020|0x14009e330|0x810765aa|33|66|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|0|
|7021|0x14009e3d0|0x81076622|502|1004|native-fixed|partial|native-map-host.ts, native-map-cache.ts, native-map-transition.ts, native-map-resources.ts, native-map-activation.ts, native-map-publish.ts, native-scene-prepass.ts, native-script-context.ts: Mode0 preload; mode2 map publication/environment/navigation, context borrowing and ordered prepass connected with explicit resource owners; missing actor handlers, mode queue, live boot/UI, BNB/empty-map/complete renderer still stop|9|
|7022|0x14009e540|0x8107675c|582|1164|native-fixed|partial|lin-world-host.ts, native-script-context.ts, native-event-resource.ts, native-event-callbacks.ts: Four owned EV slots, matching ancestor resource sharing, four concrete EV task factories/init/disposal and condition-aware A8450 callback registry connected in prepass; remaining EV task kinds/update, temporary borrowed callback-context case and global mode1 cleanup remain|2|
|7023|0x1400a0730|0x8107687c|222|444|native-fixed|handler-local|lin-machine.ts: Only payload/label-marker handler action is local; marker consumers are separate systems|0|
|7024|null|null|1433|2866|native-fixed|handler-local|lin-machine.ts: Only payload/label-marker handler action is local; marker consumers are separate systems|0|
|7025|0x14009e6a0|0x8107689c|831|1666|native-fixed|partial|lin-machine.ts: Terminal holds PC and sets shared bit2000 when bound; downstream mode/context owner incomplete|0|
|7026|0x14009e6d0|0x8107401a|1182|2364|native-fixed|partial|native-player-prepass.ts, native-player-command.ts, native-player-creation.ts, native-actor-pool.ts, native-actor-placement.ts, native-player-state.ts, native-task-stack.ts, native-ui-boot.ts, native-player-aiming.ts, native-player-motion-request.ts, native-player-camera.ts, native-player-chasers.ts, native-model-motion.ts, native-player-state-exit.ts: Resource prepass plus normal09E6D0/A7AF0 routing, BA520/BA030/BA3E0/BAA50 shared pools,022920/024F60 attachments/shadows and BCB40 placement restored; 060180 initial work/channel/camera-body/task/UI/aiming setup and022C80 resident motion binding/bounds restored on actual first LIN;024BEA publishes canonical player state1;060F80 reset/free-camera collision and actual06C980 placement now return through7026, 7028 then queues mode1 at PC320; old-mode UI teardown still blocks. Common motion bank/channel update and fresh-state05DB70 exit connected; full0590C0/04FAA0,1073B0 pose consumption, live chaser/controller/event mode and full frame remain|1|
|7027|0x14009e790|0x810768ba|449|900|native-fixed|partial|native-context-commands.ts, native-event-tasks.ts, native-character-spawn.ts: Canonical EV task filters/06E350/06BCF0 spawn sequence restored; world100000 async native023500 resource preparation connected with model/motion/effect owner; common022920/BA520 allocation and lifecycle available, but normal0247F0 controller/state/0482D0 integration remains|1|
|7028|0x14009e860|0x8107694e|649|1298|native-fixed|partial|native-event-mode.ts, native-mode-queue.ts, native-task-stack.ts, event-script-session.ts: Mode1/11 fade-retry, A2F80 snapshot, BBBF0 shared mode flags and LIFO lifecycle restored; actual first LIN queues mode1 at PC320 and reaches old-mode phase6 normal player release/level UI reset;0783A0/07F540 remainder, A3130, event-mode owner/tasks and native return remain unavailable. Full queue traversal in callback fixtures is not actual EV execution|19|
|7029|0x14009edb0|0x81077138|6343|12686|native-fixed|partial|lin-world-host.ts, event-script-session.ts: Loaded/borrowed EV control subset; complete native event owner incomplete|0|
|702a|0x14009ef40|0x81077246|0|0|native-fixed|handler-local|lin-machine.ts: Native leaf consumes two operand bytes and returns1: one dispatch yield, no downstream calls|0|
|702b|0x14009ef60|0x81077266|33|66|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|2|
|702c|0x14009f040|0x81077314|80|160|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|2|
|702d|0x14009f1e0|0x8107742e|36|72|native-fixed|partial|world-interaction.ts, actor-use.ts: Registration/callback kernels; actual actor readiness/lookup and full gameplay integration incomplete|6|
|702e|0x14009f380|0x8107755c|4|8|native-fixed|partial|native-context-commands.ts, native-actor-placement.ts, native-map-publish.ts, native-bpe-runtime.ts: 09F380/0488F0 place and configure the switches; 0484A0 updates save flags, map lighting, indicator actors and BPE. All four Steam sites exercised in Node. Browser output remains unverified|4|
|702f|0x14009f4d0|0x81077654|3|6|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|1|
|7030|0x14009f570|0x81071180|4546|9090|native-fixed|lin-opcodes.ts, native-lin-flash.ts, native-context-commands.ts and shared runtime owners: see registry for selector-level scope. 3C controller choice and 43 finisher pass real CPK execution checks in Node. Browser output remains unverified|lin-machine.ts, dialogue-host.ts, gameplay-host.ts, lin-world-host.ts: Selectors0A/13/16/19/21/2E have limited paths;2F save-bit action restored with owner; other selectors/submodes stop|63|
|7031|0x1400a0250|0x810776da|172|344|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|4|
|7032|0x1400a0f70|0x810698d4|2500|4560|native-fixed|partial|lin-machine.ts, native-script-globals.ts: Flag comparisons and fixed4/6 skip restored;9990/9991/9993 require116F90 provider,9994 constant0; complete platform owner incomplete|3|
|7033|0x1400a0f70|0x810698d4|3624|7248|native-variable|partial|lin-machine.ts, native-random.ts: Work comparisons, fixed4/6 skip and eager work1 RNG draws restored; shared RNG and full context lifecycle must be bound|3|
|7034|0x1400a0f70|0x810698d4|0|0|native-fixed|handler-local|lin-machine.ts: Steam A0F70 and Vita698D4 reject both conditional cases and return0 without consuming payload or changing state; zero operands; unused corpus|3|
|7035|0x1400a0f70|0x810698d4|0|0|native-fixed|handler-local|lin-machine.ts: Steam A0F70 and Vita698D4 reject both conditional cases and return0 without consuming payload or changing state; zero operands; unused corpus|3|
|7036|0x1400a03a0|0x810741d4|848|1700|native-fixed|partial|lin-machine.ts: Switch/borrowed context subset; native shared context/resource lifecycle incomplete|4|
|7037|0x1400a0730|0x810777b2|7386|14776|native-fixed|handler-local|lin-machine.ts: Only payload/label-marker handler action is local; marker consumers are separate systems|0|
|7038|null|null|10|20|native-fixed|handler-local|lin-machine.ts: Only payload/label-marker handler action is local; marker consumers are separate systems|0|
|7039|null|null|1530|3060|native-fixed|handler-local|lin-machine.ts: Only payload/label-marker handler action is local; marker consumers are separate systems|0|
|703a|0x1400a04d0|0x810777d2|260|520|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|3|
|703b|0x1400a0610|0x810778a8|47|94|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|1|
|703c|0x1400a0750|0x8107795e|19|38|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|2|
|703d|0x1400a0850|0x81077a14|22|44|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|5|
|703e|0x1400a0a30|0x81077b60|11|22|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|4|
|703f|0x1400a0b80|0x81077c56|31|62|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|1|
|7040|0x1400a0c10|0x81077cd2|39|78|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|2|
|7041|0x1400a0d30|0x81077d9a|6|12|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|2|
|7042|0x1400a0e80|0x81077e7a|12|24|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|2|
|7043|0x1400a12e0|0x81077f1e|5|10|native-fixed|partial|native-skill-reward.ts, native-game-state.ts, native-ui-resource.ts: A12E0 updates the acquired and new skill bitmaps and uses the shared LIN task schedule, SKILL64 and localized LLFS atlas bindings. All five Steam command sites have focused Node coverage. Browser presentation remains unverified|5|
|7044|0x1400a13d0|0x81077fce|5|10|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|0|
|7045|0x1400a1530|0x810780b8|95|190|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|6|
|7046|0x1400a1760|0x8107824c|70|140|native-fixed|partial|native-context-commands.ts, native-game-state.ts, native-actor-placement.ts, native-archive-reader.ts: A1760/043BA0 gate POST_OBJ placement and the HUD pickup, then A66F0 opens the real memo paper, image and text, with paging, close and save flags. Archive menu, browser pixels and audio output remain unverified|4|
|7047|0x1400a18f0|0x81078360|15|30|native-fixed|partial|native-context-commands.ts, native-game-state.ts, native-actor-placement.ts, native-archive-reader.ts: A6460 writes acquisition and unread flags, C82D0 displays the actual illustration and navigation, CB6D0/AC950 fade and release. Archive browsing mode and browser output remain unverified|4|
|7048|0x1400a1a70|0x8107847c|24|48|native-fixed|partial|native-context-commands.ts, native-game-state.ts, native-actor-placement.ts, native-archive-reader.ts: A1A70/043BA0 gate POST_OBJ placement and the HUD pickup, then A6310 opens the real book image and text, with paging, close and save flags. Archive menu, browser pixels and audio output remain unverified|4|
|7049|0x1400a1c00|0x81078590|14|28|native-fixed|partial|native-context-commands.ts, native-game-state.ts, native-actor-placement.ts, native-archive-reader.ts: A65A0 writes acquisition, unread and LIN flags, C8990 displays the actual illustration and navigation, CB6D0/ACA50 fade and release. Archive browsing mode and browser output remain unverified|4|
|704a|0x1400a1d90|0x810786a4|24|48|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|2|
|704b|0x1400a1ee0|0x8107879a|27|54|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|2|
|704c|0x1400a2050|0x8107889e|0|0|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|0|
|704d|0x1400a2080|0x810788d0|29|58|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|4|
|704e|0x1400a2350|0x81078b3a|0|0|native-fixed|unimplemented|: No implemented runtime handler; decoder recognition is not execution support|2|
|704f|null|null|2500|4560|native-fixed|handler-local|lin-machine.ts: Only payload/label-marker handler action is local; marker consumers are separate systems|0|

## 7030 selector 전체 사용 목록

아래 실행 범위는 보수적 분류다. 일부 분기라도 있는 경우 partial, 다른 모드/하위 시스템까지 성공을 뜻하지 않는다. 원작 handler09F570에 있는 미관측 selector도 별도 복원 대상이다.

|selector(hex)|Steam 횟수|Vita 횟수|현재 실행 범위|원본 위치 예시|
|---|---:|---:|---|---|
|0|256|512|unimplemented; 실행 정지|data/_scr/ha/e43_000_000.lin@746|
|1|26|52|unimplemented; 실행 정지|data/_scr/ha/e52_004_001.lin@4477|
|2|24|48|unimplemented; 실행 정지|data/_scr/ha/e52_004_001.lin@4535|
|3|24|48|unimplemented; 실행 정지|data/_scr/ha/e51_000_001.lin@1598|
|6|147|294|unimplemented; 실행 정지|data/_scr/ha/e43_001_000.lin@1713|
|8|5|10|unimplemented; 실행 정지|data/_scr/ha/e50_009_001.lin@1364|
|9|10|20|unimplemented; 실행 정지|data/_scr/ha/e02_087_001.lin@253|
|a|931|1862|partial; 필수 상태/owner와 지원 submode 필요|data/_scr/ha/e40_000_000.lin@427|
|b|20|40|unimplemented; 실행 정지|data/_scr/ha/e43_001_000.lin@1586|
|c|2|4|unimplemented; 실행 정지|data/_scr/ha/e51_000_001.lin@1218|
|d|7|14|unimplemented; 실행 정지|data/_scr/ha/e54_000_001.lin@1971|
|e|1|2|unimplemented; 실행 정지|data/_scr/ha/e84_203_005.lin@1191|
|f|132|264|unimplemented; 실행 정지|data/_scr/ha/e50_004_001.lin@697|
|10|41|82|unimplemented; 실행 정지|data/_scr/ha/e50_004_001.lin@322|
|11|98|196|unimplemented; 실행 정지|data/_scr/ha/e43_001_000.lin@534|
|12|44|88|unimplemented; 실행 정지|data/_scr/ha/e00_014_000.lin@1291|
|13|371|742|partial; 필수 상태/owner와 지원 submode 필요|data/_scr/ha/e41_000_000.lin@214|
|14|133|266|unimplemented; 실행 정지|data/_scr/ha/e52_000_001.lin@2267|
|15|15|30|unimplemented; 실행 정지|data/_scr/ha/e53_001_001.lin@309|
|16|374|748|partial; 필수 상태/owner와 지원 submode 필요|data/_scr/ha/e40_000_000.lin@151|
|18|49|98|unimplemented; 실행 정지|data/_scr/ha/e52_101_001.lin@77|
|19|132|264|partial; 필수 상태/owner와 지원 submode 필요|data/_scr/ha/e00_000_000.lin@16|
|1a|25|50|unimplemented; 실행 정지|data/_scr/ha/e42_000_000.lin@257|
|1b|5|10|unimplemented; 실행 정지|data/_scr/ha/e57_004_002.lin@1103|
|1c|10|20|unimplemented; 실행 정지|data/_scr/ha/e57_000_002.lin@2262|
|1d|55|110|unimplemented; 실행 정지|data/_scr/ha/e50_009_001.lin@1734|
|1e|11|22|unimplemented; 실행 정지|data/_scr/ha/e53_001_001.lin@184|
|1f|105|210|unimplemented; 실행 정지|data/_scr/ha/e50_010_001.lin@320|
|20|96|192|unimplemented; 실행 정지|data/_scr/ha/e50_010_001.lin@1343|
|21|77|154|partial; 필수 상태/owner와 지원 submode 필요|data/_scr/ha/e40_001_000.lin@253|
|22|2|4|unimplemented; 실행 정지|data/_scr/ha/e42_000_000.lin@991|
|23|8|16|unimplemented; 실행 정지|data/_scr/ha/e03_000_003.lin@340|
|24|26|52|unimplemented; 실행 정지|data/_scr/ha/e02_058_004.lin@41|
|25|152|304|unimplemented; 실행 정지|data/_scr/ha/e50_001_001.lin@876|
|26|20|40|unimplemented; 실행 정지|data/_scr/ha/e59_000_002.lin@2144|
|27|5|10|unimplemented; 실행 정지|data/_scr/ha/e52_004_001.lin@1110|
|28|3|6|unimplemented; 실행 정지|data/_scr/ha/e40_001_000.lin@99|
|29|6|12|unimplemented; 실행 정지|data/_scr/ha/e03_003_000.lin@64|
|2a|4|8|unimplemented; 실행 정지|data/_scr/ha/e65_001_003.lin@348|
|2b|26|52|unimplemented; 실행 정지|data/_scr/ha/e52_000_001.lin@1648|
|2c|6|12|unimplemented; 실행 정지|data/_scr/ha/e40_001_000.lin@624|
|2d|8|16|unimplemented; 실행 정지|data/_scr/ha/e00_000_200.lin@261|
|2e|9|18|partial; 필수 상태/owner와 지원 submode 필요|data/_scr/ha/e00_000_000.lin@5223|
|2f|262|524|partial; 필수 상태/owner와 지원 submode 필요|data/_scr/ha/e00_000_104.lin@43|
|30|10|20|unimplemented; 실행 정지|data/_scr/ha/e00_020_000.lin@223|
|31|1|2|unimplemented; 실행 정지|data/_scr/ha/e69_007_003.lin@341|
|33|33|66|unimplemented; 실행 정지|data/_scr/ha/e00_000_102.lin@546|
|34|9|18|unimplemented; 실행 정지|data/_scr/ha/e01_077_000.lin@48|
|35|25|50|unimplemented; 실행 정지|data/_scr/ha/e00_000_102.lin@578|
|36|20|40|unimplemented; 실행 정지|data/_scr/ha/e00_000_102.lin@631|
|37|17|34|unimplemented; 실행 정지|data/_scr/ha/e00_020_001.lin@529|
|38|2|4|unimplemented; 실행 정지|data/_scr/ha/e52_000_001.lin@1085|
|39|31|62|unimplemented; 실행 정지|data/_scr/ha/e65_005_003.lin@944|
|3a|29|58|unimplemented; 실행 정지|data/_scr/ha/e50_011_001.lin@30|
|3b|4|8|unimplemented; 실행 정지|data/_scr/ha/e59_001_002.lin@164|
|3c|14|28|unimplemented; 실행 정지|data/_scr/ha/e05_095_000.lin@55|
|3d|17|34|partial; Steam 17건의 지속 감전·입자·해제 Node 검증|data/_scr/ha/e65_005_003.lin@2961|
|3e|2|4|unimplemented; 실행 정지|data/_scr/ha/e52_000_001.lin@3897|
|3f|2|4|unimplemented; 실행 정지|data/_scr/ha/e50_010_001.lin@261|
|40|65|130|unimplemented; 실행 정지|data/_scr/ha/e50_011_001.lin@812|
|41|9|18|unimplemented; 실행 정지|data/_scr/ha/e50_011_001.lin@850|
|42|16|32|unimplemented; 실행 정지|data/_scr/ha/e40_000_000.lin@585|
|43|3|6|unimplemented; 실행 정지|data/_scr/ha/e84_103_005.lin@26|
|44|2|4|unimplemented; 실행 정지|data/_scr/ha/e02_087_002.lin@1546|
|45|2|4|unimplemented; 실행 정지|data/_scr/ha/e60_004_002.lin@636|
|46|2|4|unimplemented; 실행 정지|data/_scr/ha/e00_000_200.lin@327|
|47|460|920|unimplemented; 실행 정지|data/_scr/ha/e00_000_102.lin@146|
|48|1|2|unimplemented; 실행 정지|data/_scr/ha/e52_004_001.lin@4658|
|49|6|12|unimplemented; 실행 정지|data/_scr/ha/e00_000_200.lin@25|
|51|1|0|unimplemented; 실행 정지|data/_scr/ha/e82_009_005.lin@3275|
