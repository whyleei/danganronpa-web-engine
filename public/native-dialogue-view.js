import {NativeDialogueMovie,NativeUiPlayer,nativeUiPak,decodeNativeUiTexture,NativeBitmapFont,NativeFontRules,layoutNativeDialogue,nativeScriptDialogueOrigin,nativeSpeakerRect,nativeUiTextureRegion,NATIVE_DIALOGUE_FILES} from '/runtime/dialogue-window.js';
const dialogueFontIds=rules=>new Set([1,2,5,6,9,10].map(id=>rules.rule(id).font));

/** Drawing backend only. Native owners supply exact packet labels/frames and
 * dialogue state; this component does not invent panel geometry, UI timing,
 * speaker strings, Flash actions or an independent game loop. */
export class NativeDialogueView {
 constructor(context,resources){this.context=context;this.resources=resources;this.tintCache=new Map();}
 static async load(context,client){
  const resources={movies:new Map(),fonts:new Map(),fontImages:new Map()};
  const image=({width,height,rgba})=>{const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;canvas.getContext('2d').putImageData(new ImageData(rgba,width,height),0,0);return canvas;};
  for(const key of ['window','name','indicator']){const parts=nativeUiPak(await client.bytes(NATIVE_DIALOGUE_FILES[key]));resources.movies.set(key,{movie:new NativeDialogueMovie(parts[0]),doubleUv:key==='name',images:parts.slice(1).map(p=>image(decodeNativeUiTexture(p)))});}
  resources.names=await client.bytes(NATIVE_DIALOGUE_FILES.names);
  resources.rules=new NativeFontRules(await client.bytes(NATIVE_DIALOGUE_FILES.fontRules));
  // These are the rule IDs selected by layoutNativeDialogue. Load their
  // actual font IDs, rather than decoding every installed font atlas.
  for(const id of dialogueFontIds(resources.rules)){const name=NATIVE_DIALOGUE_FILES.fontNames[id];if(!name)throw new Error('Native dialogue font ID not recovered: '+id);
   const response=await fetch(await client.assetUrl('data/_font/ha/'+name+'.btx','png'));if(!response.ok)throw new Error('Native font atlas unavailable');
   const atlas=await createImageBitmap(await response.blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none'});
   resources.fontImages.set(id,atlas);resources.fonts.set(id,new NativeBitmapFont(await client.bytes('data/_font/ha/'+name+'.table'),atlas.width,atlas.height));
  }
  return new NativeDialogueView(context,resources);
 }
 tinted(image,color){
  if(color[0]===255&&color[1]===255&&color[2]===255)return image;
  let entries=this.tintCache.get(image);if(!entries){entries=new Map();this.tintCache.set(image,entries);}const key=color.slice(0,3).join(',');if(entries.has(key))return entries.get(key);
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const c=canvas.getContext('2d');c.drawImage(image,0,0);c.globalCompositeOperation='multiply';c.fillStyle=`rgb(${color[0]},${color[1]},${color[2]})`;c.fillRect(0,0,canvas.width,canvas.height);c.globalCompositeOperation='destination-in';c.drawImage(image,0,0);entries.set(key,canvas);return canvas;
 }
 drawPacket(key,packet,speakerId){
  const bundle=this.resources.movies.get(key);if(!bundle)throw new Error('Native dialogue packet not loaded');
  const options={childFrame:packet.childFrame};if(key==='name')options.nameSource=name=>name.startsWith('p_msg_name_')?nativeSpeakerRect(this.resources.names,packet.speakerIds?.[name]??speakerId):undefined;
  for(const q of bundle.movie.sample(packet.label,packet.offset,options)){
   const texture=bundle.images[q.texture];if(!texture)throw new Error('Native dialogue texture slot unavailable');const source=nativeUiTextureRegion(q.source,texture.width,texture.height,bundle.doubleUv),c=this.context;c.save();c.transform(...q.matrix);c.globalAlpha=q.rgba[3]/255;
   c.drawImage(this.tinted(texture,q.rgba),source.x,source.y,source.width,source.height,q.rect.x,q.rect.y,q.rect.width,q.rect.height);c.restore();
  }
 }
 /** Coordinates are native960×544. The owner sets viewport scaling once. */
 draw(state){
  if(!state.visible)return;this.drawPacket('window',state.window,state.speakerId);
  if(state.name)this.drawPacket('name',state.name,state.speakerId);
  const layout=layoutNativeDialogue(state.sourceText,this.resources.rules,this.resources.fonts,{visibleGlyphs:state.visibleGlyphs,speakerAlternate:state.speakerAlternate});
  for(const p of layout.glyphs){if(p.rule.outline)throw new Error('Native dialogue outline pass not recovered');const color=p.rule.color,c=this.context,g=p.glyph;c.drawImage(this.tinted(this.resources.fontImages.get(p.font),[(color>>>16)&255,(color>>>8)&255,color&255,255]),g.x,g.y,g.width,g.height,p.x,p.y,p.width,p.height);}
  if(state.indicator)this.drawPacket('indicator',state.indicator,state.speakerId);
 }
 dispose(){for(const image of this.resources.fontImages.values())image.close();this.tintCache.clear();}
}

/** Shared LIN→native packet bridge. Call updateUiFrame from the recovered UI
 * pump, separately from rendering. Missing alternate/auto UI owners stay stops. */
export class NativeDialoguePresentation {
 /** The browser provides atlas delivery and upload; the UI bank owns the
  * resulting leases. Font metrics borrow those exact dimensions. */
 static async loadResourceFonts(ui,{read,prepareAtlas,folder='ha',extraRules=[],extraFonts=[]}){
  const fontRules=new NativeFontRules(await read(NATIVE_DIALOGUE_FILES.fontRules));
  const fonts=new Map(),atlases=new Map();
  const dispose=()=>{
   for(const atlas of [...atlases.values()].reverse())
    if(ui.textures.get(atlas.slot)===atlas)ui.releaseTexture(atlas.slot);
   atlases.clear();fonts.clear();
  };
  try{
   const ids=dialogueFontIds(fontRules);
   for(const font of extraFonts)ids.add(font);
   for(const rule of extraRules)ids.add(fontRules.rule(rule).font);
   for(const id of ids){
    const name=NATIVE_DIALOGUE_FILES.fontNames[id];
    if(!name)throw Error('Native dialogue font ID not recovered: '+id);
    const prefix='data/_font/'+folder+'/'+name;
    const slot=await ui.loadResolvedTexture(prefix+'.btx',()=>prepareAtlas(prefix+'.btx'),true);
    const atlas=ui.textures.get(slot);
    if(!atlas)throw Error('Native dialogue font atlas lease unavailable');
    atlases.set(id,atlas);
    fonts.set(id,new NativeBitmapFont(await read(prefix+'.table'),atlas.width,atlas.height));
   }
   return {fontRules,fonts,fontTexture:id=>atlases.get(id),dispose};
  }catch(error){dispose();throw error;}
 }
 /** Resource-backed phase 5 binding. Capture glyphs before LLFS playback,
  * then collect the live geometry and submit both to the same renderer. */
 static bindResourceSubmission(renderer,{width,height,collectGeometry,resolveTexture,fontRules,fonts,fontTexture,origin,inspectPreparedWork,stageDraw,additionalText}){
  return (sample,host)=>{
   const batches=[];
   let glyphCursor;
   const stageText=(sourceText,options,bucket)=>{
    if(!fontRules||!fonts||!fontTexture)throw Error('Native B8370 font resources unavailable');
    const layout=layoutNativeDialogue(sourceText,fontRules,fonts,options);
    const shift=options.width?(options.width-(layout.endX-options.x))*(options.alignment===0?0:options.alignment===1?1:.5):0;
    const bottom=options.height?Math.max(options.y,...layout.glyphs.map(g=>g.y+g.height)):options.y;
    const rise=options.height?Math.trunc((options.height-(bottom-options.y))/2):0;
    for(const item of layout.glyphs){
     if(item.rule.outline)throw Error('Native B9430 glyph outline submission unavailable');
     const texture=fontTexture(item.font);
     if(!texture||texture.width!==fonts.get(item.font)?.atlasWidth||texture.height!==fonts.get(item.font)?.atlasHeight)
      throw Error('Native glyph atlas owner mismatch');
     const [scaleX,scaleY]=options.scale??[1,1],{glyph}=item;
     const left=options.x??51,top=options.y??455;
     const w=item.width*scaleX,h=item.height*scaleY,x=left+(item.x+shift-left)*scaleX,y=top+(item.y+rise-top)*scaleY;
     const u=glyph.x/texture.width,v=glyph.y/texture.height,u1=(glyph.x+glyph.width)/texture.width,v1=(glyph.y+glyph.height)/texture.height;
     const color=item.rule.color;
     const nativeShadow=options.nativeShadow;
     const packet={texture,bucket,order:0,positions:[x,y,x+w,y,x,y+h,x+w,y+h],
      uvs:[u,v,u1,v,u,v1,u1,v1],color:nativeShadow?[1,1,1,options.opacity??1]:[(color>>16&255)/255,(color>>8&255)/255,(color&255)/255,options.opacity??1]};
     let batch=batches.at(-1);
     if(batch?.[0].texture!==texture||batch[0].bucket!==bucket||batch.length+(nativeShadow?2:1)>1024){batch=[];batches.push(batch);}
     if(nativeShadow)batch.push({...packet,positions:packet.positions.map(n=>n-1),color:[16/255,16/255,16/255,options.opacity??1]});
     batch.push(packet);
    }
    return layout;
   };
   if(host){
    const page=host.scriptPresentation;
    const options=page?nativeScriptDialogueOrigin(page,fontRules,fonts,width):{
     visibleGlyphs:Array.from(host.text).filter(c=>c!=='\r'&&c!=='\n').length,
     ...(typeof origin==='function'?origin(host):origin)
    };
    const layout=stageText(page?.sourceText??host.sourceText,options,4105);
    glyphCursor=[layout.endX*16,layout.endY*16];
   }
   for(const {sourceText,x,y,width,height,alignment,bucket,baseRule,opacity,lineSpacing,lineGap,leadingLines,centerLines,nativeShadow,scale} of additionalText?.(sample)??[]){
    if(lineSpacing!==undefined||lineGap!==undefined){
     stageText('\n'.repeat(leadingLines??0)+sourceText,{x,y,baseRule,opacity,lineSpacing,lineGap,centerLines},bucket);
     continue;
    }
    let lineY=y;
    for(const line of sourceText.split('\n')){
     const layout=stageText(line,{x,y:lineY,width,height,alignment,baseRule,opacity,nativeShadow,scale},bucket);
     lineY+=scale?30:Math.max(0,...layout.glyphs.map(g=>g.height))+2;
    }
   }
   const submit=()=>{
    let receipt;
    collectGeometry(work=>{
     if(inspectPreparedWork){
      const prepared=renderer.prepareUiWork(batches,work,resolveTexture);
      inspectPreparedWork(sample,{geometry:work,glyphBatches:batches,prepared:prepared.length});
      throw Error('Native UI work prepared without an output surface');
     }
     if(stageDraw){
      const prepared=renderer.prepareUiWork(batches,work,resolveTexture);
      stageDraw(prepared);
      receipt={prepared:prepared.length,gpuDraws:0};
     }else receipt=renderer.submitUiWork(batches,work,resolveTexture,width,height);
    },sample);
    if(!receipt)throw Error('Native UI geometry owner did not acknowledge submission');
    return receipt;
   };
   return {submit,glyphCursor,deferred:!!stageDraw};
  };
 }
 constructor(view){this.view=view;this.window=new NativeUiPlayer(view.resources.movies.get('window').movie);this.name=new NativeUiPlayer(view.resources.movies.get('name').movie);this.indicator=new NativeUiPlayer(view.resources.movies.get('indicator').movie);this.speaker=-1;this.oldSpeaker=-1;}
 hostOptions(){return {windowReady:()=>this.window.ready(),onWindow:visible=>{if(visible)this.window.visible=true;this.window.seekLabel(visible?'fl_in':'fl_out');},onSpeaker:(next,previous)=>{if(next<0){if(this.speaker>=0)this.name.seekLabel('fl_out');return;}this.oldSpeaker=previous;this.speaker=next;this.name.visible=true;this.name.seekLabel(previous<0?'fl_in':'fl_change');}};}
 setIndicator(visible){if(visible)this.indicator.visible=true;this.indicator.seekLabel(visible?'fl_in':'fl_out');}
 updateUiFrame(){for(const player of [this.window,this.name,this.indicator])player.step();}
 draw(host,frames){
  if(!this.window.visible)return;const name=this.name.visible?this.name.packet(frames.name):undefined;if(name)name.speakerIds={'p_msg_name_000':this.speaker,'p_msg_name_001':this.oldSpeaker>=0?this.oldSpeaker:this.speaker};
  this.view.draw({visible:true,window:this.window.packet(frames.window),name,speakerId:this.speaker,sourceText:host.visible?host.sourceText:'',visibleGlyphs:Array.from(host.text).length,speakerAlternate:frames.speakerAlternate,indicator:this.indicator.visible?this.indicator.packet(frames.indicator):undefined});
 }
}
