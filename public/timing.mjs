// All times in milliseconds. RMS is an energy cue, not voice separation.
export function energyEnvelope(buffer, stepMs=20) {
  const step=Math.max(1,Math.round(buffer.sampleRate*stepMs/1000));
  const channels=Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c));
  const values=new Float32Array(Math.ceil(buffer.length/step));
  for(let j=0;j<values.length;j++){
    const a=j*step,b=Math.min(buffer.length,a+step);let sum=0;
    for(const channel of channels)for(let i=a;i<b;i++)sum+=channel[i]*channel[i];
    values[j]=Math.sqrt(sum/Math.max(1,(b-a)*channels.length));
  }
  return {values,stepMs};
}
export async function decodeEnergy(file,signal) {
  signal?.throwIfAborted();
  const AudioCtx=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!AudioCtx)throw Error('Análise de energia indisponível neste navegador.');
  const ctx=new AudioCtx({sampleRate:16000});
  try{const pcm=await ctx.decodeAudioData(await file.arrayBuffer());signal?.throwIfAborted();return energyEnvelope(pcm)}
  finally{await ctx.close()}
}
export function activeRange(envelope,start,end,minDuration=0) {
  if(!envelope||end<=start)return [start,end];
  const {values,stepMs}=envelope,a=Math.max(0,Math.floor(start/stepMs)),b=Math.min(values.length,Math.ceil(end/stepMs));
  if(b<=a)return [start,end];
  const sorted=Array.from(values.subarray(a,b)).sort((x,y)=>x-y);
  const peak=sorted.at(-1),floor=sorted[Math.floor(sorted.length*.15)];
  if(peak<.0001)return [start,end];
  const threshold=Math.min(peak*.55,Math.max(.001,peak*.12,floor*1.8));
  let first=a,last=b-1;
  while(first<b&&values[first]<threshold)first++;
  while(last>=first&&values[last]<threshold)last--;
  if(first>last)return [start,end];
  let left=first*stepMs-start>250?Math.max(start,(first-1)*stepMs):start;
  let right=end-(last+1)*stepMs>250?Math.min(end,(last+2)*stepMs):end;
  if(right-left<minDuration){const extra=minDuration-(right-left);left=Math.max(start,left-extra/2);right=Math.min(end,Math.max(right+extra/2,left+minDuration));left=Math.max(start,Math.min(left,right-minDuration))}
  return [Math.round(left),Math.round(right)];
}
const valid=w=>!w.unresolved&&Number.isInteger(w.start)&&Number.isInteger(w.end)&&w.end>w.start;
export function wordWeight(text) {
  const s=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}]/gu,'');
  return Math.max(1,(s.match(/[aeiouy]+/g)||[]).length*1.6+s.length*.3);
}
export function fillMissingTimes(input,duration,envelope=null) {
  if(!Number.isInteger(duration)||duration<input.length)throw Error('O áudio é curto demais para a quantidade de palavras.');
  const rows=input.map(w=>({...w}));let filled=0,adjusted=0,compressed=false;
  for(const w of rows)if(!valid(w)||w.start<0||w.end>duration){w.unresolved=true;w.start=w.end=null}
  // Reserve at least one millisecond for every intervening word. This only
  // moves anchors when the original boundaries leave mathematically no room.
  let end=0,index=-1;
  for(let i=0;i<rows.length;i++)if(valid(rows[i])){
    const w=rows[i],s=Math.max(w.start,end+i-index-1),e=Math.max(s+1,w.end);
    if(w.start!==s||w.end!==e){w.start=s;w.end=e;w.review=true;w.adjusted=true;adjusted++}
    end=e;index=i;
  }
  let next=duration,indexNext=rows.length;
  for(let i=rows.length-1;i>=0;i--)if(valid(rows[i])){
    const w=rows[i],e=Math.min(w.end,next-(indexNext-i-1)),s=Math.min(w.start,e-1);
    if(w.start!==s||w.end!==e){w.start=s;w.end=e;w.review=true;w.adjusted=true;adjusted++}
    next=s;indexNext=i;
  }
  for(let i=0;i<rows.length;){
    if(valid(rows[i])){i++;continue}
    const first=i;while(i<rows.length&&!valid(rows[i]))i++;
    const k=i-first,prev=rows[first-1],after=rows[i];
    let a=prev?.end??0,b=after?.start??duration,need=Math.max(0,k*80-(b-a));
    for(const [word,side] of [[prev,'left'],[after,'right']]){
      if(!word||!need||word.end-word.start<=350)continue;
      const borrow=Math.min(need,120,word.end-word.start-350);
      if(side==='left'){word.end-=borrow;a-=borrow}else{word.start+=borrow;b+=borrow}
      need-=borrow;word.review=true;word.adjusted=true;adjusted++;
    }
    const min=Math.min(80,Math.floor((b-a)/k));compressed ||= min<80;
    let [left,right]=activeRange(envelope,a,b,k*min);
    const weights=rows.slice(first,i).map(w=>wordWeight(w.text)),total=weights.reduce((x,y)=>x+y,0);
    const extra=right-left-min*k;let at=left,acc=0;
    for(let j=first;j<i;j++){
      acc+=weights[j-first];const until=j===i-1?right:left+min*(j-first+1)+Math.round(extra*acc/total);
      Object.assign(rows[j],{start:at,end:until,unresolved:false,review:true,estimated:true,timingSource:envelope?'rms-estimate':'proportional-estimate'});at=until;filled++;
    }
  }
  let last=0;for(const w of rows){if(w.start<last||w.end<=w.start||w.end>duration)throw Error('Não foi possível acomodar a letra dentro da duração do áudio.');last=w.end}
  return {rows,filled,adjusted,compressed,energyUsed:!!envelope};
}
