// These bounds apply only to Apenas INES. The combined mode keeps its timing.
export const INES_RHYTHM={startFraction:.10,endFraction:.88,maxRate:1.25,fallbackMaxRate:1.65,minRate:.85,minSlotMs:500,maxGroupMs:8000,maxGapMs:220};
const key=s=>String(s.concept||s.palavra||'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/\d+$/,'').trim();
const NEG=new Set(['nao','nunca','jamais','negar']);
const TIME=new Set(['hoje','ontem','amanha','agora','sempre','dia','noite','tarde','antes','depois','futuro','passado','cedo']);
const WEAK=new Set(['eu','voce','nos','ele','ela','eles','meu','seu','nosso','estar','ficar','ter','ir']);
const unique=values=>[...new Set(values.filter(Boolean))];
export function activeClipMs(sign){
  if(!Number.isFinite(sign.durationMs)||sign.durationMs<=0)throw Error('Não foi possível ler a duração do clipe '+sign.palavra+'. Tente gerar o vídeo novamente.');
  return sign.durationMs*(INES_RHYTHM.endFraction-INES_RHYTHM.startFraction);
}
const cost=sign=>Math.max(INES_RHYTHM.minSlotMs,Math.ceil(activeClipMs(sign)/INES_RHYTHM.maxRate));
function essentials(signs){
  const mandatory=new Set(),principal=list=>list.find(i=>!NEG.has(key(signs[i]))&&!TIME.has(key(signs[i]))&&!WEAK.has(key(signs[i])))??list.find(i=>!NEG.has(key(signs[i])))??list[0];
  const all=signs.map((_,i)=>i);if(!all.length)return mandatory;
  mandatory.add(principal(all));
  // Keep each negation together with the principal concept of its own clause.
  for(const i of all)if(NEG.has(key(signs[i]))){
    mandatory.add(i);
    const clause=all.filter(j=>signs[j].rhythmClause===signs[i].rhythmClause);
    mandatory.add(principal(clause));
  }
  return mandatory;
}
function minimum(verse){return [...essentials(verse.signs)].reduce((sum,i)=>sum+cost(verse.signs[i]),0)}
function join(a,b){
  return {...a,end:b.end,text:a.text+' '+b.text,words:[...(a.words||[]),...(b.words||[])],
    signs:[...a.signs,...b.signs],sourceVerses:[...a.sourceVerses,...b.sourceVerses],
    missing:unique([...(a.missing||[]),...(b.missing||[])]),omitted:unique([...(a.omitted||[]),...(b.omitted||[])]),
    adaptations:unique([...(a.adaptations||[]),...(b.adaptations||[])]),unavailable:unique([...(a.unavailable||[]),...(b.unavailable||[])]),
    replacements:unique([...(a.replacements||[]),...(b.replacements||[])]),approximate:!!(a.approximate||b.approximate),
    recoverySigns:[...new Map([...(a.recoverySigns||[]),...(b.recoverySigns||[])].map(s=>[s.video,s])).values()]};
}
function canJoin(a,b){return a?.mode==='ines-only'&&b?.mode==='ines-only'&&b.start>=a.end&&b.start-a.end<=INES_RHYTHM.maxGapMs&&b.end-a.start<=INES_RHYTHM.maxGroupMs}
function choose(verse){
  const budget=verse.end-verse.start,required=essentials(verse.signs),selected=new Set(required);
  let used=[...required].reduce((sum,i)=>sum+cost(verse.signs[i]),0);
  if(used>budget||required.size>5){
    // Isolated short verse fallback: keep only the single best-fitting essential sign
    // so the MP4 export never aborts.
    const ranked=[...required].sort((a,b)=>(NEG.has(key(verse.signs[a]))?1:0)-(NEG.has(key(verse.signs[b]))?1:0)||cost(verse.signs[a])-cost(verse.signs[b]));
    const keepOne=ranked[0];
    return {kept:keepOne!=null?[verse.signs[keepOne]]:[],omitted:verse.signs.filter((_,i)=>i!==keepOne),tightFallback:true};
  }
  const priority=s=>TIME.has(key(s))?2:WEAK.has(key(s))?0:1;
  const candidates=verse.signs.map((sign,i)=>({sign,i})).filter(({i})=>!required.has(i)).sort((a,b)=>priority(b.sign)-priority(a.sign)||a.i-b.i);
  for(const {sign,i}of candidates){const ms=cost(sign);if(selected.size<5&&used+ms<=budget){selected.add(i);used+=ms}}
  return {kept:verse.signs.filter((_,i)=>selected.has(i)),omitted:verse.signs.filter((_,i)=>!selected.has(i)),tightFallback:false};
}
export function scheduleInesSigns(signs,start,end){
  if(!signs.length)return [];
  const base=signs.map(cost),extra=end-start-base.reduce((sum,ms)=>sum+ms,0);
  if(extra<0){
    // Tight isolated verse: never throw; cap speed at fallbackMaxRate (1.65x)
    // and symmetrically center the active window if the slot is even shorter.
    const slot=Math.max(1,end-start);
    const step=slot/signs.length;
    return signs.map((sign,i)=>{
      const s=Math.round(start+i*step),e=i===signs.length-1?end:Math.round(start+(i+1)*step),dur=Math.max(1,e-s);
      const active=activeClipMs(sign),maxWindow=dur*INES_RHYTHM.fallbackMaxRate;
      const ratio=Math.min(1,maxWindow/active);
      const mid=(INES_RHYTHM.startFraction+INES_RHYTHM.endFraction)/2;
      const halfSpan=(INES_RHYTHM.endFraction-INES_RHYTHM.startFraction)*ratio/2;
      const clipStartFraction=mid-halfSpan,clipEndFraction=mid+halfSpan;
      const playbackRate=Math.min(INES_RHYTHM.fallbackMaxRate,active/dur);
      return {...sign,start:s,end:e,motionStart:s,motionEnd:e,playbackRate,clipStartFraction,clipEndFraction,maxAllowedRate:INES_RHYTHM.fallbackMaxRate};
    });
  }
  const active=signs.map(activeClipMs),total=active.reduce((sum,ms)=>sum+ms,0);
  let at=start,elapsed=0;
  return signs.map((sign,i)=>{
    elapsed+=base[i]+extra*active[i]/total;
    const until=i===signs.length-1?end:Math.round(start+elapsed),slot=until-at;
    // Extra lyric time becomes a short preparation/hold, not slow motion.
    const motionMs=Math.min(slot,active[i]/INES_RHYTHM.minRate);
    const motionStart=at+Math.min(150,Math.max(0,(slot-motionMs)/2));
    const result={...sign,start:at,end:until,motionStart,motionEnd:motionStart+motionMs,playbackRate:active[i]/motionMs};
    at=until;return result;
  });
}
export function retimeInesPlan(plan){
  const groups=[];
  for(const [clause,original]of plan.entries()){
    if(original.mode!=='ines-only'){groups.push(original);continue}
    let current={...original,signs:original.signs.map(s=>({...s,rhythmClause:clause})),sourceVerses:[{text:original.text,start:original.start,end:original.end}]};
    const previous=groups.at(-1);
    // Borrow time only from adjacent sung phrases; never cross an instrumental.
    if(canJoin(previous,current)&&(minimum(previous)>previous.end-previous.start||minimum(current)>current.end-current.start))current=join(groups.pop(),current);
    groups.push(current);
  }
  return groups.map(verse=>{
    if(verse.mode!=='ines-only')return verse;
    const {kept,omitted,tightFallback}=choose(verse),rhythmOmitted=omitted.map(s=>s.original||s.palavra);
    const notes=[tightFallback?'Trecho curto isolado adaptado (até 1,65× com recorte suave) para não interromper o MP4.':'Ritmo ajustado à duração real dos clipes, com aceleração máxima de 1,25×.'];
    if(verse.sourceVerses.length>1)notes.push(verse.sourceVerses.length+' versos curtos foram agrupados para concluir os movimentos; os tempos do SRT não foram alterados.');
    if(rhythmOmitted.length)notes.push('Conceitos resumidos para manter o ritmo: '+rhythmOmitted.join(', ')+'.');
    return {...verse,signs:scheduleInesSigns(kept,verse.start,verse.end),omitted:unique([...(verse.omitted||[]),...rhythmOmitted]),rhythmOmitted,timingNote:notes.join(' ')};
  });
}
export function sourceTimeSeconds(sign,t,durationMs){
  const {startFraction,endFraction,maxRate}=INES_RHYTHM;
  if(Number.isFinite(sign.motionStart)&&Number.isFinite(sign.motionEnd)){
    const motionMs=sign.motionEnd-sign.motionStart;
    const sFrac=Number.isFinite(sign.clipStartFraction)?sign.clipStartFraction:startFraction;
    const eFrac=Number.isFinite(sign.clipEndFraction)?sign.clipEndFraction:endFraction;
    const allowedMax=Number.isFinite(sign.maxAllowedRate)?sign.maxAllowedRate:maxRate;
    if(motionMs<=0||durationMs*(eFrac-sFrac)/motionMs>allowedMax+.002)throw Error('A duração de um clipe mudou durante a montagem. Gere o vídeo novamente para reajustar o ritmo.');
    const progress=Math.max(0,Math.min(1,(t-sign.motionStart)/motionMs));
    return durationMs*(sFrac+(eFrac-sFrac)*progress)/1000;
  }
  const progress=Math.max(0,Math.min(1,(t-sign.start)/(sign.end-sign.start)));
  return durationMs*(startFraction+(endFraction-startFraction)*progress)/1000;
}
