const canvas=document.querySelector('canvas');
const initialize=document.querySelector('#initialize');
const loadSave=document.querySelector('#load-save');
const status=document.querySelector('#status');
const trace=document.querySelector('#trace');
const progress=document.querySelector('#progress');
let controller,game;

function setLaunchEnabled(enabled){initialize.disabled=loadSave.disabled=!enabled;}
async function startGame(load){
 setLaunchEnabled(false);
 const launch=new AbortController();
 controller=launch;
 canvas.dataset.engineState='preparing';
 delete canvas.dataset.cleanup;
 status.textContent='게임 모듈을 불러오는 중입니다.';
 progress.textContent='';
 trace.textContent='';
 try{
  let prepareSteamGame;
  try{({prepareSteamGame}=await import('./steam-game.js'));}
  catch(error){throw new Error('게임 모듈 로드 실패 · '+error.message,{cause:error});}
  if(launch.signal.aborted)return;
  status.textContent='Steam 데이터에 연결하는 중입니다.';
  await game?.dispose();
  const prepared=await prepareSteamGame(canvas,launch,report=>{
   if(controller!==launch||launch.signal.aborted)return;
   if(report.message){status.textContent=report.message;return;}
   trace.textContent=JSON.stringify(report,null,2);
   progress.textContent=`${report.linFile??'LIN 대기'} · PC ${report.pc??'–'} · 맵 ${report.activeMap??'–'} · 완료 ${report.rootFrames}프레임 (초기화 ${report.initializationFrames}, 플레이 ${report.gameplayFrames})`;
   canvas.dataset.engineState=report.blocker?'blocked':'running';
   if(report.blocker){
    status.textContent='게임 실행 중단 · '+report.blocker;
    const stopped=game;
    void stopped.dispose().then(teardown=>{
     if(controller!==launch)return;
     trace.textContent=JSON.stringify({...report,teardown},null,2);
     canvas.dataset.cleanup='complete';
    },error=>{
     if(controller!==launch)return;
     status.textContent+=' · 자원 정리 실패 · '+error.message;
     trace.textContent=JSON.stringify({...report,cleanupError:error.message},null,2);
     canvas.dataset.cleanup='failed';
    }).finally(()=>{if(controller===launch)setLaunchEnabled(true);});
   }else{
    const message=report.saveSlots?.phase==='selecting'?`슬롯 · ↑ ↓ 이동 · Enter ${report.saveSlots.loading?'불러오기':'저장'} · Esc 취소`:report.saveSlots?'슬롯 처리 중':report.movie?.state==='gesture'?'영상 재생 버튼을 눌러 주세요.':report.movie?'영상 '+(report.movie.state==='playing'?'재생 중':'준비 중'):report.choice?.phase==='waiting'?'선택지 · ← → 이동 · Enter 확인':report.dialogue?.waiting?'대화 입력 대기 · Enter 또는 E':'Steam 게임 초기화 중';
    if(status.textContent!==message)status.textContent=message;
   }
  },load?{loadCancelled:()=>queueMicrotask(async()=>{
   if(controller!==launch)return;
   controller=undefined;
   const stopped=game;game=undefined;
   try{await stopped?.dispose();status.textContent='저장 데이터 선택을 취소했습니다.';}
   catch(error){status.textContent='자원 정리 실패 · '+error.message;}
   finally{
    if(!controller){canvas.dataset.engineState='idle';progress.textContent='';trace.textContent='';setLaunchEnabled(true);}
   }
  })}:undefined);
  if(controller!==launch||launch.signal.aborted){await prepared.dispose();return;}
  game=prepared;
  canvas.focus({preventScroll:true});
  game.start();
 }catch(error){
  if(controller!==launch)return;
  canvas.dataset.engineState='failed';
  status.textContent='게임 초기화 실패 · '+error.message;
  setLaunchEnabled(true);
 }
}
initialize.addEventListener('click',()=>startGame(false));
loadSave.addEventListener('click',()=>startGame(true));
status.textContent='Steam CPK 게임 세션을 준비할 수 있습니다.';
setLaunchEnabled(true);

addEventListener('pagehide',()=>{
 controller?.abort();
 controller=undefined;
 void game?.dispose().catch(error=>console.error(error));
});
addEventListener('pageshow',({persisted})=>{
 if(!persisted)return;
 setLaunchEnabled(true);
 canvas.dataset.engineState='idle';
 status.textContent='게임을 다시 초기화할 수 있습니다.';
 progress.textContent='';
 trace.textContent='';
});
