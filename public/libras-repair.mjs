export function createClipRepair(signal){
  let worker,pending,queue=Promise.resolve(),closed=false;
  const abort=()=>{closed=true;worker?.terminate();pending?.reject(new DOMException('Cancelado','AbortError'))};
  signal?.addEventListener('abort',abort,{once:true});
  function ensureWorker(){
    if(worker)return;
    worker=new Worker('/ffmpeg-worker.mjs',{type:'module'});
    worker.onmessage=({data})=>{if(data.type==='repaired')pending?.resolve(new Blob([data.buffer],{type:'video/mp4'}));else if(data.type==='error')pending?.reject(Error(data.message))};
    worker.onerror=()=>{pending?.reject(Error('Não foi possível corrigir o clipe neste aparelho.'));worker?.terminate();worker=null};
  }
  return {
    repair(blob){
      const task=queue.then(async()=>{
        signal?.throwIfAborted();if(closed)throw new DOMException('Cancelado','AbortError');ensureWorker();
        const buffer=await blob.arrayBuffer();signal?.throwIfAborted();
        return new Promise((resolve,reject)=>{pending={resolve,reject};worker.postMessage({type:'repair-clip',buffer},[buffer])});
      });
      queue=task.catch(()=>{});return task;
    },
    close(){abort();signal?.removeEventListener('abort',abort)}
  };
}
export function normalizedStore(){
  const key=file=>new Request(location.origin+'/_ml_libras_normalized/'+encodeURIComponent(file));
  return {
    async get(file){try{const cache=await caches.open('ml-music-libras-normalized-v1'),response=await cache.match(key(file));return response?await response.blob():null}catch{return null}},
    async put(file,blob){try{const cache=await caches.open('ml-music-libras-normalized-v1');await cache.put(key(file),new Response(blob,{headers:{'Content-Type':'video/mp4'}}));const keys=await cache.keys();for(const old of keys.slice(0,Math.max(0,keys.length-128)))await cache.delete(old)}catch{}}
  };
}
