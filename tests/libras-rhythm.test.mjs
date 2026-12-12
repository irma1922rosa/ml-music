import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {INES_RHYTHM,activeClipMs,retimeInesPlan,scheduleInesSigns,sourceTimeSeconds} from '../public/libras-rhythm.mjs';
import {createClipLoader,prepareClips} from '../public/ines-clips.mjs';
import {onRequestPost} from '../functions/api/ines-plan.js';

const sign=(concept,durationMs=2666.667)=>({concept,palavra:concept.toUpperCase(),video:concept+'.mp4',durationMs,source:'ines'});
const verse=(signs,start=0,end=3000)=>({mode:'ines-only',text:signs.map(s=>s.concept).join(' '),start,end,signs,missing:[],omitted:[],adaptations:[],recoverySigns:[]});
const mp4=()=>new Response(new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109,0,0,0,0,105,115,111,109]));

test('regressão: cinco clipes de 2,67 s em um verso de 3 s não viram movimentos de 3,47×',()=>{
  const original=verse(['querer','viver','amar','sonhar','cantar'].map(c=>sign(c)));
  const [ready]=retimeInesPlan([original]);
  assert.equal(original.signs.length,5);assert.equal(ready.signs.length,2);assert.equal(ready.rhythmOmitted.length,3);
  assert.ok(ready.signs.every(s=>s.playbackRate<=INES_RHYTHM.maxRate));assert.equal(ready.start,0);assert.equal(ready.end,3000);
  assert.match(ready.timingNote,/duração real/);
});
test('o limite é calculado pela duração dos clipes, não pelo tamanho dos nomes',()=>{
  const [ready]=retimeInesPlan([verse([sign('a',3000),sign('palavra_muito_comprida',700)],0,4000)]);
  assert.equal(ready.signs.length,2);
  assert.ok(ready.signs[0].end-ready.signs[0].start>ready.signs[1].end-ready.signs[1].start);
  assert.equal(ready.signs[0].start,0);assert.equal(ready.signs.at(-1).end,4000);
});
test('negação permanece junto do conceito principal quando o verso precisa ser resumido',()=>{
  const [ready]=retimeInesPlan([verse([sign('hoje',1000),sign('eu',1000),sign('parar',1000),sign('nao',1000)],0,1400)]);
  assert.deepEqual(ready.signs.map(s=>s.concept),['hoje','parar','nao']);
  assert.ok(ready.signs.every(s=>s.playbackRate<=INES_RHYTHM.maxRate));
});
test('versos curtos vizinhos emprestam tempo sem alterar suas palavras ou o SRT',()=>{
  const a=verse([sign('amar',1800)],100,500),b=verse([sign('viver',1200)],600,2300);
  const before=structuredClone([a,b]),ready=retimeInesPlan([a,b]);
  assert.deepEqual([a,b],before);assert.equal(ready.length,1);assert.equal(ready[0].start,100);assert.equal(ready[0].end,2300);
  assert.equal(ready[0].sourceVerses.length,2);assert.ok(ready[0].signs.every(s=>s.playbackRate<=INES_RHYTHM.maxRate));
});
test('o agrupamento não invade pausas instrumentais acima de 220 ms',()=>{
  const a=verse([sign('amar',1800)],100,500),b=verse([sign('viver',1200)],1000,2800);
  const ready=retimeInesPlan([a,b]);
  assert.equal(ready.length,2);
  assert.equal(ready[0].end,500);
  assert.equal(ready[1].start,1000);
});
test('um verso isolado muito curto é adaptado sem interromper o MP4 e sem acelerar além de fallbackMaxRate',()=>{
  const [ready]=retimeInesPlan([verse([sign('amar',3000)],0,300)]);
  assert.equal(ready.signs.length,1);
  assert.ok(ready.signs[0].playbackRate<=INES_RHYTHM.fallbackMaxRate+1e-8);
  assert.match(ready.timingNote,/não interromper o MP4/);
  const s=ready.signs[0];
  const speed=(sourceTimeSeconds(s,200,3000)-sourceTimeSeconds(s,100,3000))/.1;
  assert.ok(speed<=INES_RHYTHM.fallbackMaxRate+1e-6);
});
test('fonte e janela ativa são percorridas integralmente, com velocidade limitada',()=>{
  const [ready]=retimeInesPlan([verse([sign('amar',2000)],300,1800)]);
  const s=ready.signs[0];
  assert.equal(sourceTimeSeconds(s,s.motionStart,2000),.2);
  assert.ok(Math.abs(sourceTimeSeconds(s,s.motionEnd,2000)-1.76)<1e-8);
  for(let t=s.motionStart;t+25<s.motionEnd;t+=25){
    const speed=(sourceTimeSeconds(s,t+25,2000)-sourceTimeSeconds(s,t,2000))/.025;
    assert.ok(speed<=INES_RHYTHM.maxRate+1e-8);
  }
});
test('um verso longo mantém movimentos naturais, sem câmera lenta extrema',()=>{
  const [s]=scheduleInesSigns([sign('amar',2000)],0,8000);
  assert.ok(s.playbackRate>=1.0-1e-8);assert.equal(s.end,8000);
  assert.equal(sourceTimeSeconds(s,7900,2000),1.76);
});
test('o modo combinado conserva o mesmo plano e a mesma interpolação',()=>{
  const original={...verse([sign('amar')]),mode:'combined'};
  const [ready]=retimeInesPlan([original]);assert.strictEqual(ready,original);
  assert.equal(sourceTimeSeconds({start:100,end:1100},600,2000),.98);
});
test('a duração medida continua disponível após descarte do blob e ao recuperar uma variante',async()=>{
  let inspections=0;
  const loader=createClipLoader({limit:1,fetcher:async url=>url.includes('ausente')?new Response('',{status:404}):mp4(),validate:async()=>{inspections++;return {durationMs:2400}},createURL:()=> 'blob:test',revokeURL:()=>{}});
  try{
    const chosen=await loader.resolve({...sign('ausente'),alternatives:[sign('amor')]});assert.equal(chosen.durationMs,2400);assert.equal(chosen.video,'amor.mp4');
    await loader.load(sign('viver'));const reload=await loader.load(chosen);assert.equal(reload.durationMs,2400);assert.equal(inspections,2);
  }finally{loader.close()}
});
test('a duração do clipe normalizado substitui a do arquivo que falhou',async()=>{
  let urls=0;
  const loader=createClipLoader({fetcher:async()=>mp4(),repairInes:true,validate:async url=>{if(url==='blob:1')throw Error('decode');return {durationMs:1800}},repair:async blob=>blob,createURL:()=> 'blob:'+ ++urls,revokeURL:()=>{}});
  try{assert.equal((await loader.resolve(sign('amar'))).durationMs,1800)}finally{loader.close()}
});
test('a preparação decide o ritmo só depois de medir os clipes reais',async()=>{
  const loader=createClipLoader({fetcher:async()=>mp4(),validate:async()=>({durationMs:2000}),createURL:()=> 'blob:test',revokeURL:()=>{}});
  try{
    const ready=await prepareClips([verse(['querer','viver','amar','sonhar','cantar'].map(c=>sign(c,undefined)))] ,loader);
    assert.ok(ready[0].signs.length<5);assert.ok(ready[0].signs.every(s=>s.durationMs===2000&&s.playbackRate<=INES_RHYTHM.maxRate));
  }finally{loader.close()}
});
test('uma variante curta do mesmo conceito evita acelerar um verso isolado',async()=>{
  let urls=0;
  const loader=createClipLoader({fetcher:async()=>mp4(),validate:async url=>({durationMs:url==='blob:1'?2600:900}),createURL:()=> 'blob:'+ ++urls,revokeURL:()=>{}});
  const original={...sign('amar'),alternatives:[{...sign('amor'),durationMs:undefined}]};
  try{const [ready]=await prepareClips([verse([original],0,800)],loader);assert.equal(ready.signs[0].palavra,'AMOR');assert.equal(ready.signs[0].concept,'amar');assert.ok(ready.signs[0].playbackRate<=INES_RHYTHM.maxRate);assert.match(ready.replacements[0],/variante mais curta/)}finally{loader.close()}
});
test('o backend Pages com Workers AI continua retornando sugestões compatíveis com o ajuste local',async()=>{
  let aiCalls=0;
  const catalog=JSON.parse(fs.readFileSync(new URL('../public/ines-catalog.json',import.meta.url)));
  const env={ASSETS:{fetch:async url=>Response.json(new URL(url).pathname.includes('pack')?{files:[]}:catalog)},AI:{run:async()=>{aiCalls++;return {response:'{"0":["amor","querer","lutar","sonhar"]}'}}}};
  const request=new Request('https://ml-music.pages.dev/api/ines-plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({language:'pt',rows:[{text:'flibbertigibbet',start:0,end:3000,line:0}]})});
  const response=await onRequestPost({request,env}),body=await response.json();
  assert.equal(response.status,200);assert.equal(aiCalls,1);assert.ok(body.aiEnhanced);
  const loader=createClipLoader({fetcher:async()=>mp4(),validate:async()=>({durationMs:2500}),createURL:()=> 'blob:test',revokeURL:()=>{}});
  try{const ready=await prepareClips(body.plan,loader);assert.ok(ready[0].signs.every(s=>s.playbackRate<=INES_RHYTHM.maxRate))}finally{loader.close()}
});
test('cancelar o carregamento continua interrompendo a exportação',async()=>{
  const controller=new AbortController(),loader=createClipLoader({signal:controller.signal,fetcher:async()=>{controller.abort();return mp4()}});
  try{await assert.rejects(()=>prepareClips([verse([sign('amar')])],loader),error=>error.name==='AbortError')}finally{loader.close()}
});
test('alteração tardia na duração não pode contornar o limite de aceleração',()=>{
  const [s]=scheduleInesSigns([sign('amar',1000)],0,800);
  assert.throws(()=>sourceTimeSeconds(s,300,4000),/duração de um clipe mudou/);
});
test('durações e pesos variados mantêm intervalos crescentes dentro do áudio',()=>{
  for(let count=1;count<=5;count++)for(const duration of [1800,3000,5000,8000]){
    const input=verse(Array.from({length:count},(_,i)=>sign('conceito'+i,800+i*400)),100,100+duration);
    const [ready]=retimeInesPlan([input]);
    assert.equal(ready.signs[0].start,100);assert.equal(ready.signs.at(-1).end,100+duration);
    assert.ok(ready.signs.every((s,i)=>s.end>s.start&&s.playbackRate<=INES_RHYTHM.maxRate+.002&&(!i||s.start===ready.signs[i-1].end)));
  }
});

test('modo Original preserva todos os sinais do verso sem cortes de ritmo e CbC& aplica limite 2,0x',async()=>{
  const loader=createClipLoader({fetcher:async()=>mp4(),validate:async()=>({durationMs:2666.667}),createURL:()=>'blob:test',revokeURL:()=>{}});
  try{
    const orig=await prepareClips([verse(['querer','viver','amar','sonhar','cantar'].map(c=>sign(c,undefined)))],loader,{rhythm:'original'});
    assert.equal(orig[0].signs.length,5);assert.equal(orig[0].rhythmOmitted.length,0);
    assert.match(orig[0].timingNote,/Ritmo Original/);
    const cbc=await prepareClips([verse(['querer','viver','amar','sonhar','cantar'].map(c=>sign(c,undefined)))],loader,{rhythm:'cbc'});
    assert.equal(cbc[0].signs.length,2);assert.ok(cbc[0].signs.every(s=>s.playbackRate<=INES_RHYTHM.maxRate));
  }finally{loader.close()}
});
