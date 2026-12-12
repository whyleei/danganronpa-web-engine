/** Port input bindings. Simulation consumes one semantic edge at a time;
 * revealing text never also advances dialogue on the same press. */
export function createGameInput(canvas){
 const keys=new Set(),taps=new Set(),pointers=new Map(),stick=document.querySelector('#stick'),knob=stick?.querySelector('span'),actionButton=document.querySelector('#action');
 const weaponKeys=[['Digit1','Numpad8'],['Digit2','Numpad9'],['Digit3','Numpad6'],['Digit4','Numpad3'],['Digit5','Numpad2'],['Digit6','Numpad1'],['Digit7','Numpad4'],['Digit8','Numpad7']];
 const weaponCodes=new Set(weaponKeys.flat()),listeners=[];
 const actionCodes=['KeyE','Space','Enter','NumpadEnter'];
 let axis=[0,0],action=false,padDown=false,lastDevice='keyboard',weaponWheel=0,menuUpHeld=false,menuDownHeld=false,menuLeftHeld=false,menuRightHeld=false;
 let aimHeld=false,aimEdge=false,fireHeld=false,fireEdge=false,lookX=0,lookY=0,previousMouse=null,worldCameraFallback=false;
 let dpadHeld=0,keyboardRunHeld=false,aimSprintHeld=false,weaponMenuHeld=false,menuCancelHeld=false,padFireHeld=false,padFormHeld=false,padAimHeld=false,padAutoHeld=false,padStartHeld=false;
 let passwordCapture=false,passwordKeys=[],logMouse=false;
 let tentacleCapture=false,tentacleSample;
 const tentaclePointers=[null,null];
 let finisherKeyboardEdges=0;
 function listen(target,event,handler,options){if(!target)return;target.addEventListener(event,handler,options);listeners.push(()=>target.removeEventListener(event,handler,options));}
 const editable=target=>target instanceof HTMLElement&&!!target.closest('input,textarea,select,[contenteditable]');
 const down=e=>{if(editable(e.target)||e.target instanceof HTMLButtonElement&&['Space','Enter','NumpadEnter'].includes(e.code))return;
  if(passwordCapture&&(/^[0-9]$/.test(e.key)||['Backspace','Enter','Escape'].includes(e.key))){
   e.preventDefault();lastDevice='keyboard';if(!e.repeat)passwordKeys.push(e.key);return;
  }
  if(weaponCodes.has(e.code)||actionCodes.includes(e.code)||['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyR','KeyV','KeyZ','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','ShiftLeft','ShiftRight','ControlLeft','ControlRight','End','Escape','KeyX','F1'].includes(e.code)){e.preventDefault();lastDevice='keyboard';if(actionCodes.includes(e.code)&&!e.repeat)action=true;keys.add(e.code);if(!e.repeat)taps.add(e.code);}};
 const up=e=>keys.delete(e.code);listen(document,'keydown',down);listen(document,'keyup',up);
 listen(canvas,'wheel',e=>{if(e.deltaY){e.preventDefault();weaponWheel=Math.sign(-e.deltaY);lastDevice='keyboard';}},{passive:false});
 function clearStick(){axis=[0,0];if(knob)knob.style.transform='translate(0,0)';}
 function reset(){keys.clear();taps.clear();passwordKeys=[];pointers.clear();tentaclePointers.fill(null);tentacleSample=undefined;clearStick();action=logMouse=false;padDown=keyboardRunHeld=aimSprintHeld=weaponMenuHeld=menuCancelHeld=padFireHeld=padFormHeld=padAimHeld=padAutoHeld=padStartHeld=false;menuUpHeld=menuDownHeld=menuLeftHeld=menuRightHeld=false;weaponWheel=dpadHeld=finisherKeyboardEdges=0;aimHeld=aimEdge=fireHeld=fireEdge=worldCameraFallback=false;lookX=lookY=0;previousMouse=null;}
 function move(e){const r=stick.getBoundingClientRect(),radius=r.width*.35,x=(e.clientX-r.left-r.width/2)/radius,y=(r.top+r.height/2-e.clientY)/radius,length=Math.max(1,Math.hypot(x,y));axis=[x/length,y/length];if(knob)knob.style.transform=`translate(${axis[0]*radius}px,${-axis[1]*radius}px)`;}
 listen(stick,'pointerdown',e=>{if(pointers.has('stick'))return;pointers.set('stick',e.pointerId);lastDevice='touch';stick.setPointerCapture(e.pointerId);move(e);});listen(stick,'pointermove',e=>{if(pointers.get('stick')===e.pointerId)move(e);});
 for(const name of['pointerup','pointercancel','lostpointercapture'])listen(stick,name,e=>{if(pointers.get('stick')===e.pointerId){pointers.delete('stick');clearStick();}});
 listen(actionButton,'pointerdown',e=>{e.preventDefault();lastDevice=e.pointerType==='touch'?'touch':'keyboard';action=true;});
 listen(canvas,'contextmenu',e=>e.preventDefault());
 function updateTentaclePoint(pointer,e){
  const bounds=canvas.getBoundingClientRect();
  if(!bounds.width||!bounds.height)return;
  pointer.x=Math.round((e.clientX-bounds.left)*960/bounds.width);
  pointer.y=Math.round((e.clientY-bounds.top)*544/bounds.height);
 }
 listen(canvas,'pointerdown',e=>{
  if(!tentacleCapture||e.button!==0)return;
  const index=tentaclePointers.indexOf(null);if(index<0)return;
  const pointer={id:e.pointerId,pressed:true,held:true,x:0,y:0};
  updateTentaclePoint(pointer,e);tentaclePointers[index]=pointer;
  lastDevice=e.pointerType==='touch'?'touch':'keyboard';
  canvas.setPointerCapture?.(e.pointerId);
 });
 listen(canvas,'pointermove',e=>{
  const pointer=tentaclePointers.find(pointer=>pointer?.id===e.pointerId);
  if(pointer?.held)updateTentaclePoint(pointer,e);
 });
 for(const name of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,name,e=>{
  const pointer=tentaclePointers.find(pointer=>pointer?.id===e.pointerId);
  if(pointer?.held){pointer.held=false;pointer.cancelled=name!=='pointerup';}
 });
 listen(canvas,'mousedown',e=>{
  if(e.sourceCapabilities?.firesTouchEvents)return;
  if(e.button===1){e.preventDefault();logMouse=true;lastDevice='keyboard';}
  if(e.button===2){if(!aimHeld)aimEdge=true;aimHeld=true;}
  if(e.button===0){if(!fireHeld)fireEdge=true;fireHeld=true;}
 });
 listen(window,'mouseup',e=>{
  if(e.button===2)aimHeld=false;
  if(e.button===0)fireHeld=false;
 });
 // Browsers cannot warp an unlocked cursor to the center. Accumulate motion
 // within the canvas, without counting the jump from outside on re-entry.
 listen(canvas,'pointerenter',e=>{if(e.pointerType==='mouse')previousMouse=[e.clientX,e.clientY];});
 listen(canvas,'pointerleave',e=>{if(e.pointerType==='mouse')previousMouse=null;});
 listen(canvas,'pointermove',e=>{
  if(e.pointerType!=='mouse')return;
  if(previousMouse){
   lookX+=e.clientX-previousMouse[0];
   lookY+=e.clientY-previousMouse[1];
   lastDevice='keyboard';
  }
  previousMouse=[e.clientX,e.clientY];
 });
 listen(window,'pointercancel',()=>{aimHeld=aimEdge=fireHeld=fireEdge=false;lookX=lookY=0;previousMouse=null;});
 listen(window,'blur',reset);listen(document,'visibilitychange',()=>{if(document.hidden)reset();});
 return {get device(){return lastDevice;},get actionPending(){return action;},get worldCameraFallback(){return worldCameraFallback;},get aimSprintHeld(){return aimSprintHeld;},requestAction(){action=true;},takeAction(){const value=action;action=false;return value;},reset,
  get finisherKeyboardEdges(){return lastDevice==='keyboard'?finisherKeyboardEdges:0;},
  capturePassword(active){passwordCapture=active;passwordKeys=[];},
  captureTentacle(active){tentacleCapture=active;tentaclePointers.fill(null);tentacleSample=undefined;},
  get tentacleDevice(){return lastDevice==='gamepad'?1:2;},
  takeTentacleInput(){
   const sample=tentacleSample;tentacleSample=undefined;
   return sample??{device:lastDevice==='gamepad'?1:2,held:0,effective:0,keyboard:0,pointers:[]};
  },
  takePasswordKeys(){const sample=passwordKeys;passwordKeys=[];return sample;},
  readWeaponSelection(){let shortcut=0;for(const [i,codes] of weaponKeys.entries())if(codes.some(code=>keys.has(code)))shortcut=i+1;return {shortcut,takeWheel(){const value=weaponWheel;weaponWheel=0;return value;}};},
  sample(yaw,enabled,weaponMenu=false){const held=key=>keys.has(key)||taps.has(key);let x=(held('KeyD')||held('ArrowRight')?1:0)-(held('KeyA')||held('ArrowLeft')?1:0)+axis[0],y=(held('KeyW')||held('ArrowUp')?1:0)-(held('KeyS')||held('ArrowDown')?1:0)+axis[1];
   const choiceDirection=Number(taps.has('ArrowRight'))-Number(taps.has('ArrowLeft')),movieSkip=taps.has('Escape'),worldCameraShortcut=taps.has('KeyX');
   const upTap=taps.has('ArrowUp')||taps.has('KeyW'),downTap=taps.has('ArrowDown')||taps.has('KeyS');
   const leftTap=taps.has('ArrowLeft')||taps.has('KeyA'),rightTap=taps.has('ArrowRight')||taps.has('KeyD');
   const weaponMenuKey=taps.has('KeyQ'),formKey=taps.has('KeyR'),profileKey=taps.has('KeyA'),dodgeKey=taps.has('ShiftLeft')||taps.has('ShiftRight');
   const startKey=taps.has('KeyV'),logKey=taps.has('KeyS')||logMouse;
   logMouse=false;
   const menuArrows=weaponMenu?Number(held('ArrowUp'))*0x1000|Number(held('ArrowRight'))*0x2000|
    Number(held('ArrowDown'))*0x4000|Number(held('ArrowLeft'))*0x8000:0;
   worldCameraFallback=taps.has('F1');
   const keyboardShift=held('ShiftLeft')||held('ShiftRight');
   const keyboardRun=keyboardShift||held('KeyZ');
   const dpadDown=held('End')||held('Numpad2');
   // 116460 GetKeyboardState + VK_SPACE/VK_CONTROL -> 8342B4.
   finisherKeyboardEdges=(taps.has('Space')?0x20:0)|(taps.has('ControlLeft')||taps.has('ControlRight')?0x40:0);
   const pad=Array.from(navigator.getGamepads?.()??[]).find(p=>p?.connected);let running=keyboardRun;taps.clear();
   const padAction=!!pad?.buttons[0]?.pressed,padActionEdge=padAction&&!padDown,weaponMenuCancel=movieSkip||padActionEdge;
   // 116460 maps XInput START to 0x200. 116360 installs VK_V for that slot.
   const padStart=!!pad?.buttons[9]?.pressed,startPressed=startKey||padStart&&!padStartHeld;
   padStartHeld=padStart;
   const padAuto=!!pad?.buttons[5]?.pressed,toggleDialogueAuto=worldCameraShortcut||padAuto&&!padAutoHeld;
   const dialogueAdvanceHeld=padAction||actionCodes.some(code=>keys.has(code));
   padAutoHeld=padAuto;
   const padCancel=!!pad?.buttons[1]?.pressed,padCancelEdge=padCancel&&!menuCancelHeld,dodgePressed=dodgeKey||padCancelEdge;
   const menuCancel=movieSkip||padCancelEdge;
   menuCancelHeld=padCancel;
   const menuPad=!!pad?.buttons[2]?.pressed,menuPadEdge=menuPad&&!weaponMenuHeld;
   const weaponMenuPressed=weaponMenuKey||menuPadEdge,profilePressed=profileKey||menuPadEdge;
   weaponMenuHeld=menuPad;
   const padForm=!!pad?.buttons[3]?.pressed,padFormEdge=padForm&&!padFormHeld,formPressed=formKey||padFormEdge;
   const dialogueLog=logKey||padFormEdge;
   if(padFormEdge&&!logKey)lastDevice='gamepad';
   padFormHeld=padForm;
   if(pad){const px=pad.axes[0]??0,py=-(pad.axes[1]??0);if(Math.hypot(px,py)>.15){x=px;y=py;lastDevice='gamepad';}if((padAction&&!padDown)||menuPad)lastDevice='gamepad';if(padAction&&!padDown&&!weaponMenu)action=true;running||=!!pad.buttons[1]?.pressed;}
   padDown=padAction;
   const padFire=!!pad?.buttons[7]?.pressed;
   const padAim=!!pad?.buttons[6]?.pressed,aimPressed=aimEdge||(padAim&&!padAimHeld);
   const stickLook=pad?[pad.axes[2]??0,-(pad.axes[3]??0)]:null;
   const firePressed=fireEdge||padFire&&!padFireHeld,worldCameraCancel=aimEdge,look=[lookX,lookY];
   const nativeDown=dpadDown||!!pad?.buttons[13]?.pressed;
   // 116460 publishes Z/Shift or XInput A with End/Numpad2 or D-pad down.
   const scriptAccelerate=nativeDown&&(keyboardRun||padAction);
   const sampledRun=nativeDown?scriptAccelerate:running;
   const runPressed=keyboardRun&&!keyboardRunHeld||(nativeDown?padActionEdge:padCancelEdge);
   keyboardRunHeld=keyboardRun;
   if(padFire&&!padFireHeld||padAim&&!padAimHeld||stickLook&&Math.hypot(...stickLook)*128>=60)lastDevice='gamepad';
   // 05E3D0 queries the raw Shift bit on keyboard and the mapped run bit on a pad.
   aimSprintHeld=enabled&&(lastDevice==='keyboard'?keyboardShift:sampledRun);
   padFireHeld=padFire;
   padAimHeld=padAim;
   const dpad=(pad?.buttons[12]?.pressed?0x1000:0)|(pad?.buttons[15]?.pressed?0x2000:0)|
    (nativeDown?0x4000:0)|(pad?.buttons[14]?.pressed?0x8000:0)|menuArrows;
   const dpadPressed=dpad&~dpadHeld;dpadHeld=dpad;
   if(tentacleCapture){
    if([12,13,14,15].some(index=>pad?.buttons[index]?.pressed))lastDevice='gamepad';
    const padOrigin=lastDevice==='gamepad';
    const aim=dpad|(y>.6?0x1000:y<-.6?0x4000:0)|(x<-.6?0x8000:x>.6?0x2000:0);
    const pan=stickLook?.[1]>.6?0x40000:stickLook?.[1]<-.6?0x80000:0;
    const arrows=(held('ArrowUp')||held('KeyW')?0x1000:0)|(held('ArrowDown')||held('KeyS')?0x4000:0);
    const heldBits=(padOrigin?aim|pan:arrows<<16)|(action||firePressed||padActionEdge?0x200000:0);
    const samples=tentaclePointers.map((pointer,index)=>{
     if(!pointer)return undefined;
     if(pointer.cancelled){tentaclePointers[index]=null;return {...pointer,held:false,pressed:false};}
     const sample={held:pointer.held||pointer.pressed,pressed:pointer.pressed,x:pointer.x,y:pointer.y};
     if(pointer.pressed)pointer.pressed=false;
     else if(!pointer.held)tentaclePointers[index]=null;
     return sample;
    });
    tentacleSample={device:padOrigin?1:2,held:heldBits,effective:0,keyboard:arrows,pointers:samples};
   }
   const menuUp=held('ArrowUp')||held('KeyW')||!!pad?.buttons[12]?.pressed||y>.6;
   const menuDown=held('ArrowDown')||held('KeyS')||!!pad?.buttons[13]?.pressed||y<-.6;
   const menuLeft=held('ArrowLeft')||held('KeyA')||!!pad?.buttons[14]?.pressed||x<-.6;
   const menuRight=held('ArrowRight')||held('KeyD')||!!pad?.buttons[15]?.pressed||x>.6;
   const menu={up:upTap||menuUp&&!menuUpHeld,down:downTap||menuDown&&!menuDownHeld,
    left:leftTap||menuLeft&&!menuLeftHeld,right:rightTap||menuRight&&!menuRightHeld,upHeld:menuUp,downHeld:menuDown};
   menuUpHeld=menuUp;menuDownHeld=menuDown;menuLeftHeld=menuLeft;menuRightHeld=menuRight;
   aimEdge=fireEdge=false;lookX=lookY=0;
   return {x,y,cameraYaw:yaw,running,sampledRun,runPressed,scriptAccelerate,enabled,choiceDirection,movieSkip,startPressed,dialogueAdvanceHeld,toggleDialogueAuto,dialogueLog,aimHeld:aimHeld||padAim,aimPressed,fireHeld:fireHeld||padFire,firePressed,look,stickLook,dpad,dpadPressed,weaponMenuPressed,weaponMenuCancel,profilePressed,formPressed,dodgePressed,worldCameraShortcut,worldCameraCancel,menu,menuCancel};
  },dispose(){reset();for(const remove of listeners.splice(0))remove();}
 };
}
