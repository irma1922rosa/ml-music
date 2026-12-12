import {timeSigns} from './libras-plan.mjs';
import {isInesClip} from './ines-file.mjs';
import {timeInesSigns} from './ines-only-plan.mjs';
import {retimeInesPlan,INES_RHYTHM,activeClipMs} from './libras-rhythm.mjs';
const MAX_BYTES=12*1024*1024;
const validFile=isInesClip;
function abort(signal){signal?.throwIfAborted()}
async function readClip(response){
  if(Number(response.headers.get('content-length'))>MAX_BYTES)throw Error('clip-too-large');
  const reader=response.body?.getReader();if(!reader)throw Error('empty-clip');
  const parts=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_BYTES)throw Error('clip-too-large');parts.push(value)}}finally{await reader.cancel().catch(()=>{})}
  const blob=new Blob(parts,{type:'video/mp4'}),header=new Uint8Array(await blob.slice(0,32).arrayBuffer());
  if(size<16||!new TextDecoder().decode(header).includes('ftyp'))throw Error('invalid-mp4');
  return blob;
}
// A bounded cache for one render. Missing files and in-flight requests are
// memoized so a repeated chorus does not retry the same broken catalog URL.
export function createClipLoader({signal,fetcher=fetch,validate=async()=>{},repair,repairInes=false,store,createURL=blob=>URL.createObjectURL(blob),revokeURL=url=>URL.revokeObjectURL(url),limit=8}={}){
  const memory=new Map(),failed=new Set(),pending=new Map(),resolved=new Map(),validated=new Set(),repaired=new Set(),durations=new Map();let closed=false;
  const metadata=file=>durations.has(file)?{durationMs:durations.get(file)}:{};
  async function inspect(url,file){const result=await validate(url,signal);if(Number.isFinite(result?.durationMs)&&result.durationMs>0)durations.set(file,result.durationMs)}
  function forget(file){const clip=memory.get(file);if(clip){revokeURL(clip.url);memory.delete(file)}}
  async function load(candidate){
    abort(signal);if(closed)throw new DOMException('Cancelado','AbortError');
    const file=candidate.video;if(!validFile(file)||failed.has(file))return null;
    if(memory.has(file)){const hit=memory.get(file);memory.delete(file);memory.set(file,hit);return hit}
    if(pending.has(file))return pending.get(file);
    const request=(async()=>{
      const primary=candidate.source==='vlibras';
      if(primary&&(!Number.isInteger(candidate.taskId)||candidate.taskId<1||file!=='vlibras_'+candidate.taskId+'.mp4')){failed.add(file);return null}
      const cachedBlob=await store?.get(file);
      if(cachedBlob){
        const url=createURL(cachedBlob);
        try{if(!validated.has(file))await inspect(url,file);abort(signal);if(closed)throw new DOMException('Cancelado','AbortError');validated.add(file);const clip={...candidate,...metadata(file),url};memory.set(file,clip);while(memory.size>limit)forget(memory.keys().next().value);return clip}
        catch(error){revokeURL(url);abort(signal);if(closed)throw error}
      }
      const paths=[...(candidate.cached?[(primary?'/vlibras-clips/':'/ines-clips/')+encodeURIComponent(file)]:[]),primary?'/api/libras?task='+candidate.taskId:'/api/ines?file='+encodeURIComponent(file)];
      for(const path of paths){
        let url;
        try{
          const requestSignal=AbortSignal.any([...(signal?[signal]:[]),AbortSignal.timeout(40000)]);
          const response=await fetcher(path,{signal:requestSignal});if(!response.ok){await response.body?.cancel().catch(()=>{});continue}
          let blob=await readClip(response);abort(signal);url=createURL(blob);
          try{if(!validated.has(file)||repaired.has(file))await inspect(url,file)}
          catch(error){
            abort(signal);if(!repair||!primary&&!repairInes)throw error;
            revokeURL(url);url=null;blob=await repair(blob,candidate);abort(signal);url=createURL(blob);await inspect(url,file);repaired.add(file);await store?.put(file,blob);
          }
          abort(signal);if(closed)throw new DOMException('Cancelado','AbortError');
          validated.add(file);const clip={...candidate,...metadata(file),url};memory.set(file,clip);
          while(memory.size>limit)forget(memory.keys().next().value);
          return clip;
        }catch(error){if(url)revokeURL(url);abort(signal);if(closed||error.name==='AbortError')throw error}
      }
      failed.add(file);return null;
    })();
    pending.set(file,request);try{return await request}finally{pending.delete(file)}
  }
  async function resolve(sign){
    const candidates=[...new Map([sign,...(sign.alternatives||[])].filter(c=>validFile(c.video)).map(c=>[c.video,c])).values()];
    const key=candidates.map(c=>c.video).join('|');if(resolved.has(key))return resolved.get(key);
    const request=(async()=>{for(const candidate of candidates){const clip=await load(candidate);if(clip)return {palavra:clip.palavra,video:clip.video,cached:!!clip.cached,...metadata(clip.video),...(clip.source?{source:clip.source,taskId:clip.taskId,keyMode:clip.keyMode}:{})}}return null})();
    resolved.set(key,request);try{return await request}catch(error){resolved.delete(key);throw error}
  }
  return {load,resolve,close(){closed=true;for(const file of [...memory.keys()])forget(file);failed.clear();validated.clear();repaired.clear();resolved.clear();durations.clear()}};
}
export async function prepareClips(plan,loader,{signal,onProgress=()=>{},rhythm='cbc'}={}){
  const jobs=[];
  for(const verse of plan)for(const sign of verse.signs)jobs.push({sign});
  let index=0,done=0;
  async function work(){while(index<jobs.length){abort(signal);const job=jobs[index++];job.clip=await loader.resolve(job.sign);onProgress(++done/Math.max(1,jobs.length))}}
  await Promise.all(Array.from({length:Math.min(3,jobs.length)},work));abort(signal);
  let at=0;
  const prepared=plan.map(verse=>{
    const signs=[],unavailable=[],replacements=[];
    for(const original of verse.signs){
      const clip=jobs[at++].clip;
      if(!clip){unavailable.push(original.palavra);continue}
      const label=s=>s.palavra+(s.source?(s.source==='vlibras'?' (VLibras)':' (INES)'):'');
      if(clip.video!==original.video)replacements.push(label(original)+' → '+label(clip));
      signs.push({...original,...clip});
    }
    return {...verse,missing:[...verse.missing],unavailable,replacements,signs:(verse.mode==='ines-only'?timeInesSigns:timeSigns)(signs,verse.start,verse.end)};
  });
  for(const verse of prepared){
    if(verse.mode!=='ines-only'||verse.signs.length)continue;
    for(const candidate of verse.recoverySigns||[]){
      abort(signal);if(candidate.source==='vlibras')continue;
      const clip=await loader.resolve(candidate);if(!clip)continue;
      verse.signs=timeInesSigns([{...candidate,...clip,method:'aproximação contextual'}],verse.start,verse.end);
      verse.approximate=true;
      verse.adaptations=[...(verse.adaptations||[]),'Clipes originais indisponíveis: aproximação de recuperação → '+clip.palavra];
      verse.replacements.push('Recuperação do verso → '+clip.palavra+' (INES)');break;
    }
    if(!verse.signs.length)throw Error('Não foi possível recuperar nenhum clipe INES para o verso “'+verse.text.slice(0,90)+'”. Tente gerar novamente; o SRT continua disponível.');
  }
  if(rhythm==='original'){
    return prepared.map(verse=>verse.mode==='ines-only'?{...verse,rhythmOmitted:[],timingNote:'Ritmo Original: todos os sinais do verso distribuídos no tempo da música.'}:verse);
  }
  for(const verse of prepared){
    if(verse.mode!=='ines-only')continue;
    const budget=verse.end-verse.start;
    for(let i=0;i<verse.signs.length;i++){
      const original=verse.signs[i];
      if(activeClipMs(original)/INES_RHYTHM.maxRate<=budget)continue;
      let best=original;
      // A shorter variant of the same concept can save a short isolated verse.
      // Bound extra downloads; never substitute an unrelated neighbouring word.
      for(const candidate of (original.alternatives||[]).filter(c=>c.video!==original.video&&c.source!=='vlibras').slice(0,4)){
        abort(signal);const clip=await loader.resolve({...candidate,alternatives:[]});
        if(!clip||!Number.isFinite(clip.durationMs)||clip.durationMs>=best.durationMs)continue;
        best={...original,...clip};if(activeClipMs(best)/INES_RHYTHM.maxRate<=budget)break;
      }
      if(best!==original){verse.signs[i]=best;verse.replacements.push('Ritmo: '+original.palavra+' → '+best.palavra+' (variante mais curta do INES)')}
    }
  }
  return retimeInesPlan(prepared);
}
