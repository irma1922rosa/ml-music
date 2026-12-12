import {decodeEnergy,fillMissingTimes} from './timing.mjs';
import {loadPlan,renderVideo} from './libras-video.mjs';
const limit=(v,a,b)=>Math.max(a,Math.min(b,v));
const strip=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]/g,'');
function seconds(s){return s.trim().replace(',','.').split(':').reduce((n,v)=>n*60+Number(v),0)}
function parseLyrics(text){
 text=text.normalize('NFC').replace(/\r|\uFEFF/g,'').trim();
 let lines=[],pauses=[],delay=Number(text.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1]||0)/1000;
 function add(body,time=null,end=null){
  let t=body.replace(/<[^>]*>|\{\\[^}]*\}|\[[^\]]*\]/g,' ').replace(/[’‘\x60´]/g,"'").trim();
  if(!t&&time!=null)pauses.push(time);
  if(!t||/^\(?\s*(refr[aã]o|ponte|estrofe|verso|pr[eé][- ]?refr[aã]o|solo|bridge|verse|pre[- ]?chorus|chorus|intro|outro|instrumental|interlude)(\s+\d+)?\s*[:)]\s*$/i.test(t))return;
  const words=t.match(/[\p{L}\p{M}0-9]+(?:['\-‐‑][\p{L}\p{M}0-9]+)*/gu)||[];
  const matches=[...t.matchAll(/[\p{L}\p{M}0-9]+(?:['\-‐‑][\p{L}\p{M}0-9]+)*/gu)];
  const sentenceEnds=matches.map((m,i)=>/[.!?;:,]/.test(t.slice(m.index+m[0].length,matches[i+1]?.index??t.length)));
  if(words.length)lines.push({words,time,end,sentenceEnds});else if(time!=null)pauses.push(time)
 }
 if(/^\s*(?:\d+:){1,2}\d+[.,]\d+\s*-->/m.test(text)){
  for(const block of text.split(/\n\s*\n/)){
   const m=block.match(/((?:\d+:){1,2}\d+[.,]\d+)\s*-->\s*((?:\d+:){1,2}\d+[.,]\d+)[^\n]*\n([\s\S]+)/);
   if(m)add(m[3],seconds(m[1]),seconds(m[2]))
  }
 }else{
  for(const row of text.split('\n')){
   const tags=[...row.matchAll(/\[((?:\d+:){1,2}\d+(?:[.,]\d+)?)\]/g)];
   if(tags.length)for(const t of tags)add(row,Math.max(0,seconds(t[1])+delay));else add(row)
  }
  if(lines.length&&lines.every(l=>l.time!==null))lines.sort((a,b)=>a.time-b.time)
 }
 let words=[];
 lines.forEach((l,i)=>{if(l.time!=null&&l.end==null)l.end=pauses.find(t=>t>l.time&&t<(lines[i+1]?.time??Infinity))??null;l.index=words.length;l.words.forEach((w,k)=>words.push({text:w,line:i,sentenceEnd:!!l.sentenceEnds?.[k],anchor:k===0?l.time:null,until:k===0?l.end:null}))});
 return {lines,words}
}
function guess(words){
 const pt=new Set('eu tu você pra meu minha amor seu sua que o da de se é te um uma em sem não vai foi com como e dos na me por tem sou mais no do as ao nos céu está quando já também aqui só coração noite luz vida você oi olá mundo sonho noite amor agora volta saudade gente tudo nunca sempre olhos dia'.split(' '));
 const en=new Set("you as the a an that this he she it it's but and now have your be was up down they we me for so all on i my been what hello world will dream goodbye like night down run heart want when get go baby let come back home rain boy girl someone again this gonna her his love is too can can't i'm to from will would could".split(' '));
 let s=0;for(let w of words){let x=w.text.toLowerCase();s+=(pt.has(x)?1:0)-(en.has(x)?1:0)+(/[ãõáéíóúêâç]/.test(x)?3:0)}
 const es=new Set('yo usted ustedes nosotros nosotras conmigo contigo quiero quieres puedo puedes corazon miedo hoy ayer manana ahora siempre noche nunca jamas llorar llorando suenos eres estoy estoy del los las el sin mi tu'.split(' '));
 let spanish=0;for(const w of words){const x=strip(w.text);if(es.has(x))spanish++}if(spanish>=2&&spanish>Math.abs(s)*.7)return 'es';
 return s<0?'en':'pt'
}
function matchGuide(song,ref){
 let a=song.words.map(w=>strip(w.text)),b=ref.words.map(w=>strip(w.text)),n=a.length,m=b.length;
 if(!n||!m||n*m>20000000)return {score:0,count:0,pairs:[]};
 let back=new Uint8Array(n*m),p=new Uint16Array(m+1),q=new Uint16Array(m+1);
 for(let i=1;i<=n;i++){
  for(let j=1;j<=m;j++){
   let z=(i-1)*m+j-1;
   if(a[i-1]===b[j-1]){q[j]=p[j-1]+1;back[z]=1}
   else if(p[j]>=q[j-1]){q[j]=p[j];back[z]=2}
   else q[j]=q[j-1]
  }[p,q]=[q,p]
 }
 let pairs=[],i=n,j=m;
 while(i&&j){let v=back[(i-1)*m+j-1];if(v===1){i--;j--;if(ref.words[j].anchor!==null)pairs.push([i,ref.words[j].anchor,ref.words[j].until])}else if(v===2)i--;else j--}
 return {score:2*p[m]/(n+m),count:pairs.length,pairs:pairs.reverse()}
}
function stamp(ms,short=false){
 let n=Math.max(0,Math.round(ms)),f=x=>String(x).padStart(2,'0');
 return (short&&n<3600000?'':f(Math.floor(n/3600000))+':')+f(Math.floor(n/60000)%60)+':'+f(Math.floor(n/1000)%60)+(short?'.':',')+String(n%1000).padStart(3,'0')
}
function makeSRT(rows,duration){
 let previous=0;
 return rows.map((r,i)=>{
  if(!Number.isInteger(r.start)||!Number.isInteger(r.end)||r.start<previous||r.end<=r.start||r.end>duration||!r.text||/\s|-->|[<>]/.test(r.text))throw Error('Confira o tempo e o texto da palavra '+(i+1)+'.');
  previous=r.end;return (i+1)+'\r\n'+stamp(r.start)+' --> '+stamp(r.end)+'\r\n'+r.text+'\r\n\r\n'
 }).join('')
}
'use strict';
const $=id=>document.getElementById(id),audio=$('player'),text=$('lyrics');
let source=null,trackUrl='',duration=0,busy=false,analysis=null,controller=null,peaks=null,playingUntil=0,chosenFile=0,active=-1,page=0,editIndex=null,runTimer,cache=null,timedIds=[],config={providers:{cvoice:{configured:false},}},keyVerified=false,alignmentVerified=false;
const icons={
 cloud:'M7 18H6a4 4 0 1 1 1-8 6 6 0 0 1 11-1 4.5 4.5 0 0 1 0 9h-1M12 13v8m-3-3 3 3 3-3',left:'m14 6-6 6 6 6',right:'m10 6 6 6-6 6',help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 0 1 6 0c0 2-3 2.5-3 4.5M12 17h.01',
 file:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h6',
 audio:'M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M12 16V3M6.5 8.5 12 3l5.5 5.5',
 music:'M9 18a3 3 0 1 1-3-3h3V6l12-3v12a3 3 0 1 1-3-3h3M9 10l12-3',swap:'M3 9h16l-4-4m6 10H5l4 4',
 guide:'M3 4h18v16H3zM6 10h4m3 0h5M6 14h7m3 0h2',down:'m6 9 6 6 6-6',layers:'m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 bolt:'m14 2-11 12h8l-1 8 11-12h-8z',spark:'M3 10v4M7.5 6v12M12 2v20M16.5 7v10M21 10v4',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 15v2',box:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',play:'M7 4v16l13-8z',pause:'M7 5h3v14H7zM14 5h3v14h-3z',search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6',
 copy:'M8 8h12v13H8zM4 16H3V3h12v1',share:'M12 16V2m-5 5 5-5 5 5M5 11H3v10h18V11h-2',focus:'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 back:'M3 11a9 9 0 1 1 1 6M3 5v6h6',ahead:'M21 11a9 9 0 1 0-1 6m1-12v6h-6',edit:'M4 16 17 3l4 4-13 13-5 1zM14 6l4 4'
};
function icon(name){return '<svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="'+(['play','pause'].includes(name)?'currentColor':'none')+'" aria-hidden="true"><path d="'+icons[name]+'"/></svg>'}
for(let el of document.querySelectorAll('[data-icon]'))el.innerHTML=icon(el.dataset.icon);
function art(){
 const c=$('record'),g=c.getContext('2d');g.scale(2,2);
 const line=(x,y,u,v,color,width=1)=>{g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()};
 const circle=(x,y,r,col)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=col;g.fill()};
 for(let i=0;i<450;i+=14)for(let j=6;j<180;j+=14)circle(i,j,.7,'#2b3134');
 let cx=306,cy=90;
 circle(cx,cy,113,'#191c21');
 for(let r=111;r>42;r-=1.9){
  let grad=g.createConicGradient(.28,cx,cy);
  for(let [v,c]of [[0,'#181d1d'],[.11,'#373e40'],[.125,'#5d6665'],[.17,'#272e31'],[.27,'#121619'],[.43,'#232829'],[.52,'#151b1e'],[.62,'#454d50'],[.66,'#626a6b'],[.71,'#303738'],[.88,'#13171a'],[1,'#181d1d']])grad.addColorStop(v,c);
  circle(cx,cy,r,grad);circle(cx,cy,r-.85,'#111418')
 }
 circle(cx,cy,42,'#95c751');circle(cx,cy,40,'#c2fa73');circle(cx,cy,29,'#addf66');circle(cx,cy,28,'#c2fa73');circle(cx,cy,7,'#0c100e');
 g.fillStyle='#1b2714';g.font='bold 7px monospace';g.textAlign='center';g.fillText('ML MUSIC',cx,cy-17);g.fillText('STEREO',cx,cy+21);
 let grad=g.createLinearGradient(0,0,430,0);
 grad.addColorStop(0,'#6b9b4d');grad.addColorStop(.38,'#cbff78');grad.addColorStop(.58,'#abeb61');grad.addColorStop(.68,'#a9f76b00');grad.addColorStop(.78,'#a9f76b00');grad.addColorStop(.88,'#caff79');grad.addColorStop(1,'#7cb455');
 g.lineCap='round';for(let i=0;i<111;i++){
  let x=i*4.2,env=6+36*Math.exp(-((x-109)**2)/1090)+26*Math.exp(-((x-184)**2)/430)+18*Math.exp(-((x-230)**2)/270)+15*Math.exp(-((x-392)**2)/500);
  let h=env*(.19+.81*Math.pow(Math.abs(Math.sin(i*9.4+i*i*2.76)),2));line(x,90-h,x,90+h,grad,2.5)
 }
 line(152,31,152,148,'#c2fa73',1.25);circle(152,148,3,'#c2fa73');g.fillStyle='#c2fa73';g.beginPath();g.roundRect(120,20,64,18,4);g.fill();g.fillStyle='#12170f';g.font='bold 10px monospace';g.fillText('00:12.480',152,32.5)
}
try{art()}catch{}
function note(id,msg){$(id).textContent=msg;$(id).hidden=!msg}
function report(s){note('error',s);if(s)$('error').scrollIntoView({block:'nearest'})}
function fmt(t){return stamp(t*1000,true).split('.')[0]}
function clearResult(){
 resetVideo();analysis=null;timedIds=[];active=-1;playingUntil=0;$('result').hidden=true;$('list').replaceChildren();$('karaoke').replaceChildren();$('copyText').hidden=true;note('saveMsg','')
}
function readSong(){return parseLyrics(text.value)}
function language(song){return $('lang').value==='auto'?guess(song.words):$('lang').value}

function showSizes(){
 $('sizes').textContent='Até 20 MB de áudio · Só a chave CVoice · Vídeo processado no aparelho';
 $('modeText').textContent='O CVoice reconhece a voz. As lacunas recebem tempos estimados pela energia do áudio, sem bloquear o SRT. Ajustes manuais são opcionais.';
}
function providerConfigured(){return !!config.providers?.[$('provider').value]?.configured}
function providerName(){return 'CVoice'}
function providerChanged(){
 $('apiKey').value='';keyVerified=false;alignmentVerified=false;$('keyLabel').hidden=false;
 $('credentialNote').hidden=false;$('clearKey').hidden=false;note('keyCheck','');
 $('apiKey').placeholder='Chave sk_ do seu perfil no CVoice';
 $('providerHelp').textContent=providerConfigured()?'Há uma chave CVoice configurada no servidor.':'Use a chave do menu da sua foto de perfil no CVoice. Os tempos ausentes são preenchidos automaticamente no aparelho.';
 updateConnection();
}
function updateConnection(){
 const ready=providerConfigured()||$('apiKey').value.trim().length>=15;
 $('connectionBadge').textContent=alignmentVerified?'Resultado recebido':keyVerified?'Acesso à conta confirmado':ready?'Pronto para testar':'Chave necessária';
 $('connectionBadge').style.color=keyVerified||alignmentVerified?'var(--green)':'var(--warn)';
 $('checkKey').disabled=busy||!ready;
}
$('provider').onchange=providerChanged;
$('apiKey').oninput=()=>{keyVerified=false;alignmentVerified=false;note('keyCheck','');updateConnection()};
$('clearKey').onclick=()=>{$('apiKey').value='';keyVerified=false;alignmentVerified=false;updateConnection();note('keyCheck','Chave apagada desta aba.')};
$('checkKey').onclick=async()=>{
 if(busy)return;const key=$('apiKey').value.trim(),provider=$('provider').value;
 busy=true;for(const id of ['checkKey','provider','apiKey','clearKey','generate'])$(id).disabled=true;
 note('keyCheck','Conferindo acesso ao '+providerName()+'… Nenhum áudio será enviado.');
 try{const result=await requestJSON('/api/check-key',{provider,apiKey:key});keyVerified=true;note('keyCheck',result.message)}
 catch(e){keyVerified=false;note('keyCheck',e.message)}
 finally{busy=false;for(const id of ['provider','apiKey','clearKey','generate'])$(id).disabled=false;updateConnection()}
};
fetch('/api/config').then(r=>{if(!r.ok)throw Error();return r.json()}).then(c=>{config=c;updateConnection()}).catch(()=>{note('keyCheck','Não foi possível conferir a configuração do servidor. Recarregue para tentar novamente.')});
function changed(){
 clearResult();report('');let n=readSong().words.length;
 $('count').textContent=n+(n===1?' palavra':' palavras');$('formats').hidden=!!text.value;$('clean').hidden=!text.value;showSizes();
}
text.oninput=changed;
$('clean').onclick=()=>{text.value='';changed();text.focus()};
$('lang').onchange=()=>{showSizes();clearResult()};
$('help').onclick=()=>$('info').showModal();
for(let el of document.querySelectorAll('[data-close]'))el.onclick=()=>el.closest('dialog').close();
function buttonFile(btn,input,fn){
 $(btn).onclick=()=>$(input).click();$(input).onchange=async()=>{
  let f=$(input).files[0];$(input).value='';if(!f||busy)return;
  try{await fn(f)}catch(e){report(e.message)}
 }
}
async function readText(f){
 if(f.size>4000000)throw Error('Texto muito grande. Escolha um arquivo de letra em TXT, LRC ou SRT.');
 const data=await f.arrayBuffer(),sig=new Uint8Array(data,0,Math.min(2,data.byteLength));
 try{return new TextDecoder(sig[0]===255&&sig[1]===254?'utf-16le':sig[0]===254&&sig[1]===255?'utf-16be':'utf-8',{fatal:true}).decode(data)}catch{return new TextDecoder('windows-1252').decode(data)}
}
buttonFile('import','textFile',async f=>{let t=await readText(f);if(busy)return;text.value=t;changed()});

function drawWave(){}
async function loadFile(f){
 if(!f||busy)return;
 if(f.size>20*1024*1024){report('Escolha um áudio de até 20 MB. Um MP3 ocupa menos espaço que um WAV.');return}
 if(!f.size){report('Este arquivo está vazio.');return}
 const ticket=++chosenFile;audio.pause();source=f;energyPromise=null;cache=null;duration=0;clearResult();report('');
 if(trackUrl)URL.revokeObjectURL(trackUrl);
 trackUrl=URL.createObjectURL(f);audio.src=trackUrl;audio.playbackRate=+$('speed').value;
 $('audioName').textContent=f.name;$('audioMeta').textContent=(f.size/1e6).toFixed(1).replace('.',',')+' MB · Lendo duração…';
 $('track').hidden=false;$('drop').hidden=true;$('swap').hidden=false;
 $('clock').textContent=$('total').textContent='00:00';
 audio.onloadedmetadata=()=>{
  if(ticket!==chosenFile)return;
  if(!Number.isFinite(audio.duration)||audio.duration<=0){report('O navegador não conseguiu ler a duração. Envie um MP3 ou WAV.');return}
  duration=Math.floor(audio.duration*1000);$('total').textContent=fmt(audio.duration);$('seek').max=$('pos').max=audio.duration;
  $('audioMeta').textContent=(f.size/1e6).toFixed(1).replace('.',',')+' MB · Pronto para enviar';tick();
 };
 audio.onerror=()=>{if(ticket===chosenFile)report('O navegador não conseguiu abrir a prévia. Tente um MP3 ou WAV.')};
 audio.load();
}
buttonFile('drop','audioFile',loadFile);$('swap').onclick=()=>$('audioFile').click();
for(let e of ['dragover','dragleave','drop'])$('drop').addEventListener(e,ev=>{ev.preventDefault();$('drop').classList.toggle('drag',e==='dragover');if(e==='drop')loadFile(ev.dataTransfer.files[0])});
async function toggle(){
 if(!source)return;
 if(!audio.paused){audio.pause();return}
 try{await audio.play()}catch{report('Este navegador não conseguiu reproduzir a prévia. Tente abrir no Chrome.')}
}
function seek(t){playingUntil=0;audio.currentTime=limit(t,0,duration/1000);tick()}
for(let k of ['seek','pos'])$(k).oninput=()=>seek(+$(k).value);
for(let k of ['play','play2'])$(k).onclick=()=>{playingUntil=0;toggle()};
$('speed').onchange=()=>audio.playbackRate=+$('speed').value;
$('back').onclick=()=>seek(audio.currentTime-3);$('ahead').onclick=()=>seek(audio.currentTime+3);
function iconPlay(){
 for(let k of ['play','play2']){
  $(k).innerHTML=icon(audio.paused?'play':'pause');$(k).setAttribute('aria-label',audio.paused?'Reproduzir':'Pausar')
 }
}
let raf,lastDraw=0;
function frame(t){if(t-lastDraw>25){tick();lastDraw=t}if(!audio.paused)raf=requestAnimationFrame(frame)}
audio.onplay=()=>{iconPlay();cancelAnimationFrame(raf);raf=requestAnimationFrame(frame)};
audio.onpause=()=>{cancelAnimationFrame(raf);iconPlay();tick()};audio.ontimeupdate=()=>{if(audio.paused)tick()};
function tick(){
 let t=audio.currentTime;if(!Number.isFinite(t))return;
 if(playingUntil&&t>=playingUntil){playingUntil=0;audio.pause()}
 $('clock').textContent=$('second').textContent=fmt(t);$('seek').value=$('pos').value=t;drawWave();
 if($('edit').open)$('editClock').textContent=t.toFixed(3)+' s';
 if(analysis)showActive(Math.round(t*1000))
}

;
let visibleLine='',groupStart=0;
function hasTime(w){return Number.isInteger(w.start)&&Number.isInteger(w.end)&&w.end>w.start&&!w.unresolved}
function updateResult(){
 const review=analysis.filter(w=>w.review).length,missing=analysis.filter(w=>!hasTime(w)).length;
 timedIds=analysis.map((w,i)=>i).filter(i=>hasTime(analysis[i])).sort((a,b)=>analysis[a].start-analysis[b].start);
 $('summary').textContent=analysis.length+' palavras · '+fmt(duration/1000)+' · '+({pt:'Português',en:'Inglês',es:'Espanhol'}[cache.lang]||'Automático')+' · '+cache.provider+'. Toque em uma palavra para ouvir ou editar os tempos.';
 $('videoCreate').hidden=!$('libras').checked;
 $('reviewLabel').textContent='Revisar '+review+' trecho'+(review===1?'':'s');
 $('review').disabled=!review;if(!review)$('review').checked=false;
 const estimated=analysis.filter(w=>w.estimated).length;
 note('resultNotice',(estimated?estimated+' palavra(s) com tempo estimado automaticamente. '+(cache.energyUsed?'A energia RMS orientou os limites. ':'A análise de energia não estava disponível; foi usada distribuição proporcional. '):'')+(cache.compressed?'Algumas lacunas não comportam 80 ms por palavra: foi necessário usar durações menores. ':'')+'SRT completo liberado. Toque em qualquer palavra para ajuste fino opcional.');
 for(const id of ['download','copy','share','shift'])$(id).disabled=false;
 $('share').hidden=!navigator.canShare||!navigator.share;
 $('copyText').hidden=true;note('saveMsg','');visibleLine='';active=-2;
}
function at(t){
 let a=0,b=timedIds.length;while(a<b){const k=(a+b)>>1;if(analysis[timedIds[k]].start<=t)a=k+1;else b=k}return a?timedIds[a-1]:-1;
}
function showActive(t){
 let i=at(t),idx=i>=0&&t<analysis[i].end?i:-1;
 if(active===idx&&visibleLine)return;
 active=idx;let j=idx>=0?idx:Math.min(i+1,analysis.length-1),line=analysis[j].line;
 let l=j,h=j+1;
 while(l>0&&analysis[l-1].line===line&&l>j-4)l--;
 while(h<analysis.length&&analysis[h].line===line&&h<l+9)h++;
 while(l>0&&analysis[l-1].line===line&&h-l<9)l--;
 let key=l+'-'+h;
 if(key!==visibleLine){
  visibleLine=key;groupStart=l;
  $('karaoke').replaceChildren();
  for(let k=l;k<h;k++){
   const btn=document.createElement('button');btn.textContent=analysis[k].text;btn.onclick=()=>edit(k);
   $('karaoke').append(btn)
  }
 }
 Array.from($('karaoke').children).forEach((b,k)=>b.classList.toggle('current',groupStart+k===idx));
 for(let el of $('list').children)el.classList.toggle('active',+el.dataset.index===idx)
}
function renderList(){
 const list=$('list');list.replaceChildren();const ids=analysis.map((w,i)=>i).filter(i=>!$('review').checked||analysis[i].review),pages=Math.max(1,Math.ceil(ids.length/12));
 page=limit(page,0,pages-1);
 $('pages').textContent=(page+1)+' / '+pages;$('prev').disabled=page===0;$('next').disabled=page>=pages-1;
 for(let i of ids.slice(page*12,page*12+12)){
  const w=analysis[i],btn=document.createElement('button');
  btn.className='cue'+(i===active?' active':'');btn.dataset.index=i;
  btn.innerHTML='<span class="mono"></span><span></span><span class="mono"></span><i>'+icon('edit')+'</i>';
  btn.children[0].textContent=i+1;btn.children[1].textContent=w.text;btn.children[2].textContent=hasTime(w)?stamp(w.start,true)+' – '+stamp(w.end,true):'Definir tempos';
  if(w.review){let dot=document.createElement('b');dot.className='dot';dot.title='Confira este trecho';btn.children[1].append(dot)}
  btn.onclick=()=>edit(i);list.append(btn)
 }
}
$('review').onchange=()=>{page=0;renderList()};
function turnPage(n){page+=n;renderList();document.querySelector('.filters').scrollIntoView({block:'start'})}
$('prev').onclick=()=>turnPage(-1);$('next').onclick=()=>turnPage(1);
$('follow').onclick=()=>{$('review').checked=false;page=Math.floor(Math.max(0,at(audio.currentTime*1000))/12);renderList()};
function edit(i){
 audio.pause();const w=analysis[i];editIndex=i;
 $('editTitle').textContent='Palavra '+(i+1)+' de '+analysis.length;$('spelling').value=w.text;
 $('begin').value=hasTime(w)?(w.start/1000).toFixed(3):'';$('end').value=hasTime(w)?(w.end/1000).toFixed(3):'';
 $('editClock').textContent=audio.currentTime.toFixed(3)+' s';
 $('editHint').textContent=hasTime(w)?'Ajuste os tempos em segundos, com até três casas decimais.':'Esta palavra não foi localizada na transcrição. Ouça o contexto e use os botões para marcar o início e o fim. Os campos estão vazios para não inventar tempos.';
 note('editError','');$('edit').showModal()
}
const millis=id=>{let raw=$(id).value.trim().replace(',','.');if(!/^\d+(?:\.\d{1,3})?$/.test(raw))throw Error('Digite os segundos com até três casas decimais.');return Math.round(Number(raw)*1000)};
function values(){
 const i=editIndex,w=analysis[i],before=analysis.slice(0,i).findLast(hasTime),after=analysis.slice(i+1).find(hasTime);let start=millis('begin'),end=millis('end');
 let value=$('spelling').value.trim();
 if(!value||/\s|[<>{}]|-->/.test(value))throw Error('Use apenas uma palavra.');
 if(start<0||start>=end||end>duration)throw Error('Confira os tempos de início e fim.');
 if(before&&start<=before.start)throw Error('O início precisa vir depois de '+(before.start/1000).toFixed(3)+' s.');
 if(after&&end>=after.end)throw Error('O fim precisa vir antes de '+(after.end/1000).toFixed(3)+' s.');
 return {start,end,text:value}
}
$('audition').onclick=()=>{
 try{
  note('editError','');audio.pause();let start,end;
  if(!hasTime(analysis[editIndex])&&(!$('begin').value||!$('end').value)){
   const before=analysis.slice(0,editIndex).findLast(hasTime),after=analysis.slice(editIndex+1).find(hasTime);
   start=Math.max(0,(before?.end??audio.currentTime*1000)-500);
   end=Math.min(duration,Math.max(start+1800,(after?.start??start+7000)+500));
  }else{const v=values();start=Math.max(0,v.start-120);end=Math.min(duration,v.end+100)}
  seek(start/1000);playingUntil=end/1000;toggle();
 }catch(e){note('editError',e.message)}
};
$('markBegin').onclick=()=>{$('begin').value=audio.currentTime.toFixed(3)};
$('markEnd').onclick=()=>{$('end').value=audio.currentTime.toFixed(3)};
$('edit').onclose=()=>{audio.pause();playingUntil=0};
$('editForm').onsubmit=e=>{
 e.preventDefault();
 try{
  const i=editIndex,w=analysis[i],before=analysis.slice(0,i).findLast(hasTime),after=analysis.slice(i+1).find(hasTime),v=values();
  if(before&&(before.end===w.start||before.end>v.start))before.end=v.start;
  if(after&&(after.start===w.end||after.start<v.end))after.start=v.end;
  resetVideo();Object.assign(w,v,{review:false,unresolved:false,estimated:false});$('edit').close();updateResult();renderList();seek(v.start/1000)
 }catch(err){note('editError',err.message)}
};
$('fineTune').onclick=()=>{if(analysis)edit(Math.max(0,at(audio.currentTime*1000)))};
$('shift').onclick=()=>{
 if(analysis.some(w=>!hasTime(w))){note('saveMsg','Defina todos os tempos antes de ajustar o atraso.');return}
 let raw=prompt('Deslocamento em milissegundos. Use 100 para atrasar ou -100 para adiantar.','0');if(!raw||raw==='0')return;
 const n=Number(raw);
 if(!Number.isInteger(n)||analysis[0].end+n<1||analysis.at(-1).start+n>=duration){note('saveMsg','Esse ajuste deixaria palavras fora do áudio. Escolha um valor menor.');return}
 let moved=analysis.map(w=>({...w,start:Math.max(0,w.start+n),end:Math.min(duration,w.end+n)}));
 try{makeSRT(moved,duration);resetVideo();analysis=moved;updateResult();renderList();tick();note('saveMsg','Deslocamento aplicado de '+n+' ms.')}catch(e){note('saveMsg',e.message)}
};

async function requestJSON(url,data){
 const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const body=await response.json();if(!response.ok)throw Error(body.error||'O servidor não concluiu a solicitação.');return body;
}
async function exportFile(){
 if(analysis.some(w=>!hasTime(w)))analysis=fillMissingTimes(analysis,duration).rows;
 const response=await fetch('/api/export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rows:analysis,duration})});
 if(!response.ok){const body=await response.json();throw Error(body.error||'Não foi possível exportar.')}
 const body=await response.blob();
 const name=source.name.replace(/\.[^.]+$/,'').normalize('NFC').replace(/[^\p{L}\p{N}_-]+/gu,'_').slice(0,80).replace(/_+$/,'')||'ML_Music';
 return new File([body],name+'_palavra_por_palavra.srt',{type:'application/x-subrip'});
}
$('saveProject').onclick=async()=>{
 $('saveProject').disabled=true;
 try{
  const response=await fetch('/api/export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rows:analysis,duration,format:'project',language:cache.lang})});
  if(!response.ok){const data=await response.json();throw Error(data.error||'Não foi possível salvar a revisão.')}
  const a=document.createElement('a');a.href=URL.createObjectURL(await response.blob());a.download='ML_Music_revisao.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  note('saveMsg','Revisão salva. Para continuar depois, escolha o mesmo áudio e use “Abrir sincronização” com este JSON.');
 }catch(e){note('saveMsg',e.message)}finally{$('saveProject').disabled=false}
};
$('download').onclick=async()=>{
 $('download').disabled=true;
 try{const f=await exportFile(),a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);note('saveMsg','SRT gerado. Se o download não abrir, use “Compartilhar” ou “Copiar SRT”.')}
 catch(e){note('saveMsg',e.message)}finally{$('download').disabled=false}
};
$('share').onclick=async()=>{
 try{const files=[await exportFile()];if(!navigator.canShare({files}))throw Error('Este navegador não compartilha SRT.');await navigator.share({files})}
 catch(e){if(e.name!=='AbortError')note('saveMsg',e.message||'Use “Baixar SRT”.')}
};
$('copy').onclick=async()=>{
 try{const body=await(await exportFile()).text();try{await navigator.clipboard.writeText(body);note('saveMsg','SRT copiado.')}catch{$('copyText').value=body;$('copyText').hidden=false;$('copyText').select();note('saveMsg','Selecione e copie o SRT abaixo.')}}catch(e){note('saveMsg',e.message)}
};
function lock(on){
 busy=on;
 for(const el of document.querySelectorAll('.inputs button,.inputs textarea,.inputs select:not(#speed),#connection input,#connection button,#connection select,#importResult,#generate,#libras'))el.disabled=on;
 $('play').disabled=false;$('run').hidden=!on;$('generate').hidden=on;if(!on)updateConnection();
}
async function showResult(result){
 let envelope=null;
 if(result.rows.some(w=>!hasTime(w))){
  $('step').textContent='Preenchendo lacunas pela energia do áudio…';
  try{energyPromise ||= decodeEnergy(source,controller?.signal);envelope=await energyPromise}catch(e){if(controller?.signal.aborted)throw e}
 }
 controller?.signal.throwIfAborted();
 const complete=fillMissingTimes(result.rows,result.duration,envelope);
 analysis=complete.rows;duration=result.duration;cache={lang:result.language,provider:result.provider,method:result.method,energyUsed:complete.energyUsed,compressed:complete.compressed};
 const lyricWords=readSong().words;
 if(lyricWords.length===analysis.length&&lyricWords.every((w,i)=>strip(w.text)===strip(analysis[i].text)))analysis.forEach((w,i)=>{w.line=lyricWords[i].line;w.sentenceEnd=lyricWords[i].sentenceEnd});
 active=-1;page=0;$('review').checked=false;$('result').hidden=false;$('seek').max=$('pos').max=duration/1000;
 updateResult();renderList();seek((analysis.find(hasTime)?.start||0)/1000);$('result').scrollIntoView({block:'start',behavior:'smooth'});
}
function alignRequest(form,signal){
 return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();let cursor=0,pending='',result=null,serverError=null;
  const abort=()=>xhr.abort();signal.addEventListener('abort',abort,{once:true});
  const finish=()=>signal.removeEventListener('abort',abort);
  xhr.open('POST','/api/align');xhr.timeout=9*60*1000;
  xhr.upload.onprogress=e=>{if(e.lengthComputable){$('meter').value=e.loaded/e.total;$('step').textContent='Enviando áudio…';$('pct').textContent=Math.round(e.loaded/e.total*100)+'%'}};
  xhr.upload.onload=()=>{$('meter').removeAttribute('value');$('pct').textContent='';$('step').textContent='Aguardando análise na nuvem…'};
  function consume(){
   pending+=xhr.responseText.slice(cursor);cursor=xhr.responseText.length;
   let i;while((i=pending.indexOf('\n'))>=0){const line=pending.slice(0,i);pending=pending.slice(i+1);if(!line.trim())continue;
    try{const data=JSON.parse(line);if(data.type==='stage')$('step').textContent=data.label;else if(data.type==='result')result=data;else if(data.type==='error')serverError=data.error}catch{}
   }
  }
  xhr.onprogress=consume;
  xhr.onload=()=>{finish();consume();if(xhr.status<200||xhr.status>=300){try{serverError=JSON.parse(xhr.responseText).error}catch{}reject(Error(serverError||'O servidor recusou a solicitação (HTTP '+xhr.status+').'));return}if(serverError)reject(Error(serverError));else if(result)resolve(result);else reject(Error('A conexão terminou antes de receber os tempos. Confira o uso no provedor antes de tentar novamente.'))};
  xhr.onerror=()=>{finish();reject(Error('A conexão foi interrompida. Confira sua internet e o uso na conta antes de tentar novamente.'))};
  xhr.ontimeout=()=>{finish();reject(Error('O servidor ultrapassou o tempo de espera. Confira o uso no provedor antes de tentar novamente.'))};
  xhr.onabort=()=>{finish();reject(new DOMException('Cancelado','AbortError'))};
  xhr.send(form);
 });
}
async function run(){
 if(busy)return;
 if(!source||!duration){report('Escolha o áudio e aguarde a leitura da duração.');return}
 if(!readSong().words.length){report('Cole a letra da música.');text.focus();return}
 if(!providerConfigured()&&$('apiKey').value.trim().length<15){report('Insira uma chave do '+providerName()+'.');$('connection').open=true;$('apiKey').focus();return}
 report('');audio.pause();clearResult();lock(true);controller=new AbortController();
 const started=Date.now();$('step').textContent='Preparando envio…';$('pct').textContent='';$('meter').removeAttribute('value');
 runTimer=setInterval(()=>{$('elapsed').textContent=fmt((Date.now()-started)/1000)+' · Mantenha esta aba aberta.'},1000);
 try{const form=new FormData();form.set('file',source,source.name);form.set('lyrics',text.value);form.set('provider',$('provider').value);form.set('language',$('lang').value);form.set('duration',duration);form.set('apiKey',$('apiKey').value.trim());const result=await alignRequest(form,controller.signal);await showResult(result);keyVerified=true;alignmentVerified=true;updateConnection()}
 catch(e){report(e.name==='AbortError'?'Espera cancelada. Uma análise já iniciada pode continuar e consumir a cota do provedor.':e.message)}
 finally{clearInterval(runTimer);lock(false);controller=null}
 if(analysis&&$('libras').checked)void startVideo();
}
$('generate').onclick=run;$('cancel').onclick=()=>controller?.abort();
buttonFile('importResult','resultFile',async f=>{
 if(!source||!duration){report('Escolha o áudio correspondente antes de abrir a sincronização.');return}
 lock(true);$('step').textContent='Conferindo sincronização no servidor…';$('meter').removeAttribute('value');$('pct').textContent='';
 try{const content=await readText(f);const result=await requestJSON('/api/import',{content,duration,language:$('lang').value});await showResult(result)}catch(e){report(e.message)}finally{lock(false)}
 if(analysis&&$('libras').checked)void startVideo();
});
let energyPromise=null,videoController=null,videoURL='',videoTicket=0;
function resetVideo(){
 videoTicket++;videoController?.abort();videoController=null;
 if(videoURL){URL.revokeObjectURL(videoURL);videoURL=''}
 if($('librasOutput')){$('librasOutput').hidden=true;$('videoDownload').hidden=true;$('videoPlayer').removeAttribute('src');$('videoPlayer').load()}
}
function videoReport(message){note('videoStatus',message)}
function showPlan(plan){
 const body=$('versePlan');body.replaceChildren();
 for(const verse of plan){
  const row=document.createElement('tr'),unavailable=verse.unavailable||[],replacements=verse.replacements||[];
  const notes=[verse.missing.join(', '),(verse.adaptations||[]).join('; '),verse.timingNote,(verse.unavailableDetails||[]).join('; '),unavailable.length?'Vídeos indisponíveis: '+unavailable.join(', '):'',replacements.length?'Alternativas: '+replacements.join('; '):''].filter(Boolean).join(' · ')||'—';
  const playable=verse.signs.filter(s=>!verse.playbackUnavailable?.includes(s.video));
  for(const value of [stamp(verse.start,true)+' – '+stamp(verse.end,true),verse.text,playable.map(s=>s.palavra+(s.source==='vlibras'?' (VLibras)':' (INES)')).join(' + ')||'Sem sinal disponível',notes]){const cell=document.createElement('td');cell.textContent=value;row.append(cell)}body.append(row)
 }
 const selected=plan.flatMap(v=>v.signs.filter(s=>!v.playbackUnavailable?.includes(s.video))),avatars=selected.filter(s=>s.source==='vlibras').length;
 const missing=plan.reduce((n,v)=>n+v.missing.length,0),omitted=plan.reduce((n,v)=>n+v.omitted.length,0),unavailable=plan.reduce((n,v)=>n+(v.unavailable?.length||0),0),alternatives=plan.reduce((n,v)=>n+(v.replacements?.length||0),0);
 if(plan[0]?.mode==='ines-only'){
  const approximate=plan.filter(v=>v.approximate).length,adapted=plan.reduce((n,v)=>n+(v.adaptations?.length||0),0);
  $('coverage').classList.toggle('notice',approximate>0||unavailable>0);
  note('coverage',plan.length+' versos · '+selected.length+' sinais INES · '+approximate+' versos com aproximação contextual.'+(adapted?' '+adapted+' adaptações identificadas no relatório.':'')+(missing?' '+missing+' termos sem equivalência direta.':'')+(omitted?' '+omitted+' conceitos resumidos para caber no tempo.':'')+(unavailable?' '+unavailable+' clipes indisponíveis; alternativas verificadas.':'')+' A cobertura visual não garante tradução integral do sentido. Consulte as aproximações nas observações.');return;
 }
 $('coverage').classList.toggle('notice',unavailable>0);
 note('coverage',plan.length+' versos · '+avatars+' sinais do avatar VLibras · '+(selected.length-avatars)+' sinais da reserva INES · '+missing+' conceitos sem correspondência.'+(alternatives?' '+alternatives+' sinais recuperados com alternativas do catálogo.':'')+(unavailable?' '+unavailable+' sinais com vídeo indisponível foram omitidos; veja o relatório. Versos sem nenhum sinal disponível ficam em preto.':'')+(omitted?' '+omitted+' conceitos adicionais resumidos para caber no tempo.':'')+' A seleção automática usa regras e vocabulário limitado; não garante tradução fluente nem preservação integral do sentido.');
}
async function startVideo(){
 if(!analysis||!source||videoController)return;
 resetVideo();const ticket=++videoTicket,aborter=new AbortController();videoController=aborter;
 $('librasOutput').hidden=false;$('videoRetry').hidden=true;$('videoCancel').hidden=false;$('videoMeter').value=0;$('videoCanvas').hidden=false;$('videoPlayer').hidden=true;
 const revision=analysis.map(w=>({...w})),audioFile=source,ms=duration,lang=cache.lang,mode=$('inesOnly').checked?'ines-only':'combined',rhythm=$('rhythmOriginal')?.checked?'original':'cbc';let unavailableVideos=0;
 videoReport(mode==='ines-only'?'Preparando versos com a busca ampliada do INES…':'Carregando VLibras e preparando os versos…');
 try{
  const {plan,catalogSummary}=await loadPlan(revision,lang,aborter.signal,mode);if(ticket!==videoTicket)return;note('catalogInfo',mode==='ines-only'?catalogSummary.totalRecords.toLocaleString('pt-BR')+' registros preservados do INES · '+catalogSummary.inesEntries.toLocaleString('pt-BR')+' entradas com nome de vídeo, incluindo espaços e acentos. Busca por lemas, equivalências, definições, glosas e exemplos.':catalogSummary.vlibrasEntries.toLocaleString('pt-BR')+' entradas publicadas no VLibras + '+catalogSummary.inesEntries.toLocaleString('pt-BR')+' entradas do INES como reserva. A existência de uma entrada não garante que o arquivo de vídeo esteja disponível.');showPlan(plan);
  const blob=await renderVideo({plan,file:audioFile,duration:ms,canvas:$('videoCanvas'),signal:aborter.signal,rhythm,onPlan:prepared=>{if(ticket===videoTicket){showPlan(prepared);unavailableVideos=prepared.reduce((n,v)=>n+(v.unavailable?.length||0),0)}},onProgress:(label,value)=>{if(ticket!==videoTicket)return;videoReport(label+' · '+Math.round(value*100)+'%');$('videoMeter').value=value}});
  if(ticket!==videoTicket)return;
  videoURL=URL.createObjectURL(blob);$('videoDownload').href=videoURL;$('videoDownload').download=(audioFile.name.replace(/\.[^.]+$/,'').replace(/[^\p{L}\p{N}_-]+/gu,'_').slice(0,80)||'ML_Music')+(mode==='ines-only'?'_libras_INES.mp4':'_libras.mp4');$('videoDownload').hidden=false;
  $('videoPlayer').src=videoURL;$('videoPlayer').hidden=false;$('videoCanvas').hidden=true;$('videoMeter').value=1;videoReport('MP4 pronto · 1920×1080 · 30 fps · H.264 + AAC'+(unavailableVideos?' · '+unavailableVideos+' sinais indisponíveis; veja o relatório.':''));
 }catch(e){if(ticket===videoTicket)videoReport(e.name==='AbortError'?'Vídeo cancelado. O SRT continua disponível.':e.message)}
 finally{if(ticket===videoTicket){videoController=null;$('videoCancel').hidden=true;$('videoRetry').hidden=false}}
}
$('videoCancel').onclick=()=>videoController?.abort();$('videoRetry').onclick=startVideo;
$('videoCreate').onclick=startVideo;
const combinedDescription=$('librasDescription').textContent,combinedMethod=$('librasMethod').textContent;
$('inesOnly').onchange=()=>{
 resetVideo();const only=$('inesOnly').checked;
 if(only)$('libras').checked=true;
 $('videoCreate').hidden=!$('libras').checked;
 $('librasModeNote').textContent=only?'Modo atual: Apenas INES. Somente a intérprete humana; nenhuma busca no VLibras.':'Modo atual: INES e VLibras. Marque Apenas INES para usar somente a intérprete humana.';
 $('librasDescription').textContent=only?'MP4 horizontal em 1080p com a intérprete do INES, fundo preto, transições suaves e áudio original. Sem chave adicional. O processamento local pode demorar, especialmente no celular.':combinedDescription;
 $('librasMethod').textContent=only?'Busca ampliada com flexões do português, vocabulário comum em inglês e espanhol, sinônimos e informações do próprio INES. A quantidade de sinais é ajustada à duração dos clipes para evitar movimentos acelerados. Versos sem equivalência recebem uma aproximação identificada no relatório; isso não garante tradução integral.':combinedMethod;
};
$('libras').onchange=()=>{$('videoCreate').hidden=!$('libras').checked;if($('libras').checked&&analysis&&!busy)void startVideo();else if(!$('libras').checked)resetVideo()};
for(const id of ['rhythmOriginal','rhythmCbc'])if($(id))$(id).onchange=()=>resetVideo();
providerChanged();changed();
