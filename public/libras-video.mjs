import {Muxer,ArrayBufferTarget} from './vendor/mp4-muxer.mjs';
import {makeCatalog,buildPlan} from './libras-plan.mjs';
import {createClipLoader,prepareClips} from './ines-clips.mjs';
import {createCutout} from './libras-cutout.mjs';
import {createClipRepair,normalizedStore} from './libras-repair.mjs';
import {scheduleInesSigns,sourceTimeSeconds} from './libras-rhythm.mjs';
const WIDTH=1920,HEIGHT=1080,FPS=30;
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function loadPlan(rows,language,signal,mode='combined'){
  if(mode==='ines-only'){
    const response=await fetch('/api/ines-plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rows,language}),signal});
    const data=await response.json();if(!response.ok)throw Error(data.error||'Não foi possível preparar os sinais do INES.');
    return data;
  }
  const get=async path=>{const response=await fetch(path,{signal});if(!response.ok)throw Error('catalog-unavailable');return response.json()};
  const results=await Promise.allSettled(['/vlibras-catalog.json','/ines-catalog.json','/vlibras-pack.json','/ines-pack.json'].map(get));
  signal?.throwIfAborted();
  const vlibras=results[0].status==='fulfilled'?results[0].value.entries:[],ines=results[1].status==='fulfilled'?results[1].value.entries:[];
  if(!vlibras.length&&!ines.length)throw Error('Não foi possível carregar os catálogos de sinais.');
  const cached=new Set(results.slice(2).flatMap(r=>r.status==='fulfilled'?r.value.files||[]:[]));
  const catalog=makeCatalog([...vlibras,...ines.map(e=>({...e,source:'ines',keyMode:'blue'}))],cached),plan=buildPlan(rows,catalog,language);
  return {plan,catalogSummary:{vlibrasEntries:vlibras.length,inesEntries:ines.length,concepts:catalog.size}};
}
async function eventAt(video,event,action,signal){
  signal?.throwIfAborted();
  return new Promise((resolve,reject)=>{
    let timer;
    const cleanup=()=>{clearTimeout(timer);video.removeEventListener(event,ok);video.removeEventListener('error',bad);signal?.removeEventListener('abort',abort)};
    const ok=()=>{cleanup();resolve()},bad=()=>{cleanup();reject(Error('Não foi possível decodificar um clipe de Libras.'))},abort=()=>{cleanup();reject(new DOMException('Cancelado','AbortError'))};
    video.addEventListener(event,ok,{once:true});video.addEventListener('error',bad,{once:true});signal?.addEventListener('abort',abort,{once:true});
    timer=setTimeout(()=>{cleanup();reject(Error('O clipe de Libras demorou demais para abrir. Tente gerar o vídeo novamente.'))},30000);
    try{action()}catch(error){cleanup();reject(error)}
  });
}
async function validateVideoClip(url,signal){
  const video=document.createElement('video');video.muted=true;video.playsInline=true;video.preload='auto';
  try{
    await eventAt(video,'loadeddata',()=>{video.src=url;video.load()},signal);
    if(!Number.isFinite(video.duration)||video.duration<=0||!video.videoWidth)throw Error('invalid-video');
    // Some published MP4s decode their first frame but break when seeking.
    // Validate seekability before they can interrupt a partially encoded song.
    for(const fraction of [.1,.55,.88])await eventAt(video,'seeked',()=>{video.currentTime=video.duration*fraction},signal);
    return {durationMs:video.duration*1000};
  }finally{video.removeAttribute('src');video.load()}
}
export function createCompositor(canvas,signal,loader,onUnavailable=()=>{},onRecovered=()=>{}){
  canvas.width=WIDTH;canvas.height=HEIGHT;
  const output=canvas.getContext('2d',{alpha:false}),cutout=createCutout();
  const players=[],unusable=new Set();
  const markUnavailable=(sign,reason='Arquivo não recuperado')=>{if(!unusable.has(sign.video)){unusable.add(sign.video);onUnavailable(sign,reason)}};
  async function clip(sign){
    if(unusable.has(sign.video))return null;
    let player=players.find(p=>p.sign===sign);if(player)return player.video;
    const source=await loader.load(sign);if(!source){markUnavailable(sign);return null}
    // At most three live decoders; the loader bounds cached blobs separately.
    if(players.length>=3){const old=players.shift();old.video.removeAttribute('src');old.video.load()}
    const video=document.createElement('video');video.muted=true;video.playsInline=true;video.preload='auto';
    try{
      await eventAt(video,'loadeddata',()=>{video.src=source.url;video.load()},signal);
      if(!Number.isFinite(video.duration)||video.duration<=0)throw Error('invalid-video');
    }catch(error){const code=video.error?.code;video.removeAttribute('src');video.load();signal?.throwIfAborted();markUnavailable(sign,'Falha ao abrir o clipe'+(code?' · mídia '+code:'')+' · '+error.name);return null}
    players.push({sign,video});
    return video;
  }
  async function drawSign(sign,t,alpha){
    const video=await clip(sign);
    if(!video)return false;
    const target=sourceTimeSeconds(sign,t,video.duration*1000);
    try{if(Math.abs(video.currentTime-target)>.008)await eventAt(video,'seeked',()=>{video.currentTime=target},signal)}
    catch(error){signal?.throwIfAborted();markUnavailable(sign,'Falha ao localizar quadros · '+error.name+(video.error?.code?' · mídia '+video.error.code:''));return false}
    const image=cutout.draw(video,sign),width=1080*image.width/image.height;
    output.globalAlpha=alpha;output.globalCompositeOperation='lighter';output.imageSmoothingEnabled=true;output.imageSmoothingQuality='high';output.drawImage(image,(1920-width)/2,0,width,1080);
    return alpha>0;
  }
  return {
    async draw(plan,t){
      signal?.throwIfAborted();output.globalAlpha=1;output.globalCompositeOperation='source-over';output.fillStyle='#000000';output.fillRect(0,0,WIDTH,HEIGHT);
      const vi=plan.findIndex(v=>t>=v.start&&t<v.end),verse=plan[vi];if(!verse?.signs.length)return false;
      let opacity=1;
      if(!plan[vi-1]||verse.start-plan[vi-1].end>220)opacity*=smooth(0,Math.min(120,(verse.end-verse.start)/2),t-verse.start);
      if(!plan[vi+1]||plan[vi+1].start-verse.end>220)opacity*=smooth(0,Math.min(120,(verse.end-verse.start)/2),verse.end-t);
      const signs=verse.signs,index=signs.findIndex(s=>t>=s.start&&t<s.end);if(index<0)return;
      let current=signs[index],next=signs[index+1],prev=signs[index-1],mix=0,drawn=false;
      const radius=(a,b)=>Math.min(45,(a.end-a.start)/4,(b.end-b.start)/4);
      if(next&&t>current.end-radius(current,next)){const r=radius(current,next);mix=smooth(current.end-r,current.end+r,t);drawn=await drawSign(current,t,opacity*(1-mix));drawn=await drawSign(next,t,opacity*mix)||drawn}
      else if(prev&&t<current.start+radius(prev,current)){const r=radius(prev,current);mix=smooth(current.start-r,current.start+r,t);drawn=await drawSign(prev,t,opacity*(1-mix));drawn=await drawSign(current,t,opacity*mix)||drawn}
      else drawn=await drawSign(current,t,opacity);
      if(!drawn&&verse.mode==='ines-only'&&opacity>.001){
        for(const candidate of verse.recoverySigns||[]){
          if(candidate.source==='vlibras'||unusable.has(candidate.video))continue;
          const source=await loader.resolve(candidate);if(!source||unusable.has(source.video))continue;
          let recovered;
          try{[recovered]=scheduleInesSigns([{...candidate,...source,method:'aproximação contextual'}],verse.start,verse.end)}catch{continue}
          if(!await drawSign(recovered,t,opacity))continue;
          verse.signs=[recovered];verse.approximate=true;verse.adaptations=[...(verse.adaptations||[]),'Recuperação durante a renderização → '+source.palavra];
          onRecovered();drawn=true;break;
        }
        if(!drawn)throw Error('Não foi possível reproduzir um verso no modo Apenas INES. Tente gerar novamente; o SRT continua disponível.');
      }
      output.globalAlpha=1;output.globalCompositeOperation='source-over';
      return drawn;
    },
    close(){for(const {video}of players){video.removeAttribute('src');video.load()}cutout.close()}
  };
}
async function encodeNative(canvas,draw,duration,signal,progress){
  if(!globalThis.VideoEncoder)throw Error('native-unavailable');
  let config;
  for(const codec of ['avc1.640028','avc1.4d0028','avc1.420028']){
    const candidate={codec,width:WIDTH,height:HEIGHT,bitrate:5000000,framerate:FPS,avc:{format:'avc'},hardwareAcceleration:'no-preference'};
    try{if((await VideoEncoder.isConfigSupported(candidate)).supported){config=candidate;break}}catch{}
  }
  if(!config)throw Error('native-unavailable');
  const target=new ArrayBufferTarget(),muxer=new Muxer({target,video:{codec:'avc',width:WIDTH,height:HEIGHT},fastStart:'in-memory',firstTimestampBehavior:'offset'});
  let failure;
  const encoder=new VideoEncoder({output:(chunk,meta)=>muxer.addVideoChunk(chunk,meta),error:error=>{failure=error}});encoder.configure(config);
  try{
    const frames=Math.ceil(duration*FPS/1000);let previousActive=false;
    for(let i=0;i<frames;i++){
      signal?.throwIfAborted();if(failure)throw failure;
      const active=await draw(i*1000/FPS);
      while(encoder.encodeQueueSize>4){await delay(5);signal?.throwIfAborted();if(failure)throw failure}
      const frame=new VideoFrame(canvas,{timestamp:Math.round(i*1000000/FPS),duration:Math.round((i+1)*1000000/FPS)-Math.round(i*1000000/FPS)});
      try{encoder.encode(frame,{keyFrame:i%(FPS*2)===0||active!==previousActive})}finally{frame.close()}previousActive=active;
      if(i%10===0){progress(i/frames);await delay(0)}
    }
    await encoder.flush();if(failure)throw failure;muxer.finalize();return {buffer:target.buffer,extension:'mp4'};
  }finally{if(encoder.state!=='closed')encoder.close()}
}
async function encodeWasmFrames(canvas,draw,file,duration,signal,progress){
 const worker=new Worker('/ffmpeg-worker.mjs',{type:'module'});let pending;
 const request=(data,transfer=[])=>new Promise((resolve,reject)=>{pending={resolve,reject};worker.postMessage(data,transfer)});
 const abort=()=>{worker.terminate();pending?.reject(new DOMException('Cancelado','AbortError'))};
 signal?.addEventListener('abort',abort,{once:true});
 worker.onerror=()=>pending?.reject(Error('O exportador MP4 parou. Tente um trecho menor ou um computador. O SRT continua disponível.'));
 worker.onmessage=({data})=>{if(data.type==='error')pending?.reject(Error(data.message));else if(data.type==='progress')progress('Finalizando MP4 · H.264 + AAC',.85+data.value*.15);else pending?.resolve(data)};
 try{
  signal?.throwIfAborted();progress('Carregando exportador local por compatibilidade',0);await request({type:'init-frames'});
  const frames=Math.ceil(duration*FPS/1000);
  for(let i=0;i<frames;i++){
   signal?.throwIfAborted();await draw(i*1000/FPS);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));if(!blob)throw Error('Não foi possível capturar um quadro do vídeo.');
   const buffer=await blob.arrayBuffer();await request({type:'frame',buffer},[buffer]);
   if(i%10===0)progress('Renderizando intérprete em 1080p por compatibilidade',i/frames*.85);
  }
  signal?.throwIfAborted();progress('Unindo o áudio original e codificando AAC',.85);
  const audio=await file.arrayBuffer(),result=await request({type:'finish-frames',audio,duration},[audio]);
  return new Blob([result.buffer],{type:'video/mp4'});
 }finally{worker.terminate();signal?.removeEventListener('abort',abort)}
}
function finishMP4(encoded,audio,duration,signal,progress){
  return new Promise((resolve,reject)=>{
    const worker=new Worker('/ffmpeg-worker.mjs',{type:'module'});
    const close=()=>{worker.terminate();signal?.removeEventListener('abort',abort)},abort=()=>{close();reject(new DOMException('Cancelado','AbortError'))};
    signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return}
    worker.onerror=()=>{close();reject(Error('O exportador MP4 parou. O aparelho pode estar sem memória. Tente um trecho menor ou um computador. O SRT continua disponível.'))};
    worker.onmessage=({data})=>{if(data.type==='progress')progress(data.value);else if(data.type==='done'){close();resolve(new Blob([data.buffer],{type:'video/mp4'}))}else if(data.type==='error'){close();reject(Error(data.message))}};
    worker.postMessage({video:encoded.buffer,audio,duration,extension:encoded.extension},[encoded.buffer,audio]);
  });
}
export async function renderVideo({plan,file,duration,canvas,signal,rhythm='cbc',onProgress=()=>{},onPlan=()=>{}}){
  if(!plan.some(v=>v.signs.length))throw Error('Nenhum conceito desta letra foi encontrado no catálogo. O SRT está disponível; não foi criado um vídeo vazio.');
  const repairs=createClipRepair(signal),loader=createClipLoader({signal,validate:validateVideoClip,repair:blob=>repairs.repair(blob),repairInes:plan.some(v=>v.mode==='ines-only'),store:normalizedStore()});let wake,compositor;
  try{
    try{wake=await navigator.wakeLock?.request('screen')}catch{}
    onProgress('Verificando os clipes e ajustando o ritmo dos sinais',0);
    const readyPlan=await prepareClips(plan,loader,{signal,rhythm,onProgress:value=>onProgress(rhythm==='original'?'Verificando os clipes de Libras':'Verificando os clipes e ajustando o ritmo dos sinais',value*.12)});
    onPlan(readyPlan);
    if(!readyPlan.some(v=>v.signs.length))throw Error('Nenhum clipe desta seleção está disponível nos catálogos. Consulte os sinais indisponíveis no relatório. O SRT continua disponível.');
    const unavailable=new Set();
    compositor=createCompositor(canvas,signal,loader,(sign,reason)=>{
      if(unavailable.has(sign.video))return;unavailable.add(sign.video);
      for(const verse of readyPlan)if(verse.signs.some(s=>s.video===sign.video)){verse.unavailable=[...new Set([...verse.unavailable,sign.palavra])];verse.unavailableDetails=[...(verse.unavailableDetails||[]),sign.palavra+': '+reason];verse.playbackUnavailable=[...new Set([...(verse.playbackUnavailable||[]),sign.video])]}
      onPlan(readyPlan);
    },()=>onPlan(readyPlan));
    let visibleFrames=0;const draw=async t=>{const active=await compositor.draw(readyPlan,t);if(active)visibleFrames++;return active};
    const progress=value=>onProgress('Renderizando intérprete em 1080p',.12+value*.73);
    let encoded;
    try{encoded=await encodeNative(canvas,draw,duration,signal,progress)}
    catch(error){if(error.message!=='native-unavailable')throw error;return await encodeWasmFrames(canvas,draw,file,duration,signal,(label,value)=>onProgress(label,.12+value*.88))}
    if(!visibleFrames)throw Error('Nenhum clipe pôde ser reproduzido. Consulte os detalhes do relatório; o SRT continua disponível.');
    repairs.close();
    signal?.throwIfAborted();onProgress('Unindo o áudio original e codificando AAC',.85);
    return await finishMP4(encoded,await file.arrayBuffer(),duration,signal,value=>onProgress('Finalizando MP4 · H.264 + AAC',.85+value*.15));
  }finally{compositor?.close();loader.close();repairs.close();await wake?.release().catch(()=>{})}
}
