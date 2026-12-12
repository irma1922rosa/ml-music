import createFFmpegCore from './vendor/ffmpeg-core.js';
let corePromise,core,frameCount=0,segmentCount=0;
async function getCore(){
 if(!corePromise)corePromise=(async()=>{
  const parts=await Promise.all([0,1,2,3].map(async i=>{const r=await fetch('/vendor/ffmpeg-core-'+i+'.bin');if(!r.ok)throw Error('Não foi possível carregar o exportador local.');return new Uint8Array(await r.arrayBuffer())}));
  const bytes=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length}
  return createFFmpegCore({wasmBinary:bytes});
 })();
 return core=await corePromise;
}
function run(...args){core.reset();if(core.exec(...args)!==0)throw Error('O exportador local não conseguiu codificar o MP4.');}
function flushFrames(){
 if(!frameCount)return;
 run('-framerate','30','-i','frame%03d.jpg','-frames:v',String(frameCount),'-c:v','libx264','-preset','ultrafast','-crf','20','-pix_fmt','yuv420p','-an',`segment${segmentCount++}.mp4`);
 for(let i=0;i<frameCount;i++)core.FS.unlink(`frame${String(i).padStart(3,'0')}.jpg`);frameCount=0;
}
function done(){const out=core.FS.readFile('final.mp4');postMessage({type:'done',buffer:out.buffer},[out.buffer]);}
// Sequential frame batches bound image memory and preserve exactly 30 fps even
// without native codecs. This fallback never records wall-clock seek delays.
self.onmessage=async({data})=>{
 try{
  await getCore();
  if(data.type==='repair-clip'){
   core.FS.writeFile('repair.input',new Uint8Array(data.buffer));
   run('-err_detect','ignore_err','-i','repair.input','-an','-c:v','libx264','-preset','ultrafast','-crf','20','-bf','0','-g','1','-pix_fmt','yuv420p','-movflags','+faststart','repaired.mp4');
   const out=core.FS.readFile('repaired.mp4');core.FS.unlink('repair.input');core.FS.unlink('repaired.mp4');postMessage({type:'repaired',buffer:out.buffer},[out.buffer]);return;
  }
  if(data.type==='init-frames'){postMessage({type:'ready'});return;}
  if(data.type==='frame'){
   core.FS.writeFile(`frame${String(frameCount++).padStart(3,'0')}.jpg`,new Uint8Array(data.buffer));
   if(frameCount===60)flushFrames();postMessage({type:'frame-done'});return;
  }
  core.setProgress(({time})=>postMessage({type:'progress',value:Math.min(.99,time/(data.duration*1000))}));
  core.FS.writeFile('audio.input',new Uint8Array(data.audio));
  if(data.type==='finish-frames'){
   flushFrames();
   core.FS.writeFile('segments.txt',Array.from({length:segmentCount},(_,i)=>`file 'segment${i}.mp4'`).join('\n'));
   run('-f','concat','-safe','0','-i','segments.txt','-i','audio.input','-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-af','apad','-t',String(data.duration/1000),'-movflags','+faststart','final.mp4');
  }else{
   core.FS.writeFile('video.mp4',new Uint8Array(data.video));
   run('-i','video.mp4','-i','audio.input','-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-af','apad','-t',String(data.duration/1000),'-movflags','+faststart','final.mp4');
  }
  done();
 }catch(error){postMessage({type:'error',message:error.message||'Falha na exportação MP4 local.'});}
};
