export const normalize=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}' -]/gu,'').trim();
const set=s=>new Set(s.split(' '));
const STOP_PT=set('o a os as um uma uns umas de do da dos das em no na nos nas para pra pro por pelo pela pelos pelas que se e mas ou com ao aos entre sobre como pois porque ser estar e sao foi era eram eram esta estou ta sou es seja sendo sido');
const STOP_EN=set("the a an is are was were to of in at on it's be been being am and or but for from with as that this these those so than then if its");
const STOP_ES=set('el la los las un una unos unas de del en al a para por que se es son fue era ser estar esta estoy eres y o pero con como lo le les su sus');
const TIME=set('hoje ontem amanha agora sempre dia noite tarde antes depois futuro passado cedo');
const NEG_PT=set('nao nunca jamais ninguem nada sem');
const NEG_EN=set("not never no can't cannot couldn't don't doesn't didn't won't wouldn't isn't aren't wasn't weren't without nobody nothing");
const NEG_ES=set('no nunca jamas nadie nada sin tampoco');
function dictionary(groups){const out={};for(const [concept,forms]of Object.entries(groups))for(const word of forms.split(' '))out[word]=concept;return out}
const EN=dictionary({
 eu:"i me i'm i've i'd",voce:"you you're you've u",nos:"we us we're",ele:'he him',ela:'she her',eles:'they them',meu:'my mine',seu:'your yours',nosso:'our ours',
 amor:'love loves loved loving',coracao:'heart hearts',vida:'life lives alive',morte:'death dead',morrer:'die dies dying died',viver:'live living lived',sentir:'feel feels feeling felt',querer:'want wants wanted wanna',precisar:'need needs needed',
 conseguir:"can could able can't cannot couldn't",parar:'stop stops stopped stopping',ir:"go goes going went gone gonna",vir:'come comes coming came',voltar:'return returns returning back',ficar:'stay stays stayed staying',deixar:'leave leaves leaving left',
 lembrar:'remember remembers remembered',esquecer:'forget forgets forgotten forgot',sonhar:'dream dreams dreaming dreamed',pensar:'think thinks thinking thought',saber:'know knows knew known',ver:'see sees seeing saw seen',olhar:'look looks looking looked',
 ouvir:'hear hears hearing heard listen listening',falar:'say says saying said speak speaks speaking spoke talk talking',chamar:'call calls calling called',contar:'tell tells telling told',gritar:'scream screaming shout shouting',
 chorar:'cry cries crying cried tears',sorrir:'smile smiles smiling smiled',rir:'laugh laughs laughing',dancar:'dance dances dancing danced',cantar:'sing sings singing sang sung',musica:'music song songs',
 correr:'run runs running ran',andar:'walk walks walking walked',cair:'fall falls falling fell fallen',voar:'fly flies flying flew',levantar:'rise rises rising rose',lutar:'fight fights fighting fought',ganhar:'win wins winning won',perder:'lose loses losing lost',
 esperar:'wait waits waiting waited hope hopes hoping',acreditar:'believe believes believing believed',confiar:'trust trusts trusting trusted',tentar:'try tries trying tried',encontrar:'find finds finding found',procurar:'search searching seek seeking',
 dar:'give gives giving gave given',pegar:'take takes taking took taken',segurar:'hold holds holding held',soltar:'release releasing',quebrar:'break breaks breaking broke broken',abrir:'open opens opening opened',fechar:'close closes closing closed',
 dormir:'sleep sleeps sleeping slept',acordar:'wake wakes waking woke',beijar:'kiss kisses kissing kissed',abracar:'hug hugs hugging',tocar:'touch touches touching touched',brilhar:'shine shines shining shone',queimar:'burn burns burning burned',
 medo:'fear fears afraid scared',dor:'pain hurt hurts hurting',triste:'sad sadness unhappy',feliz:'happy happiness glad',sozinho:'alone lonely',livre:'free freedom',forte:'strong strength',fraco:'weak weakness',bonito:'beautiful beauty pretty',
 hoje:'today',ontem:'yesterday',amanha:'tomorrow',agora:'now',sempre:'always forever',dia:'day days',noite:'night nights tonight',tarde:'afternoon',antes:'before',depois:'after',tempo:'time times',
 mundo:'world worlds',casa:'home house',caminho:'way path road',ceu:'sky heaven skies',estrela:'star stars',sol:'sun sunshine',lua:'moon',luz:'light lights',escuro:'dark darkness',fogo:'fire flames',agua:'water',chuva:'rain raining',vento:'wind',mar:'sea ocean',
 olho:'eye eyes',mao:'hand hands',rosto:'face faces',corpo:'body',alma:'soul souls',mente:'mind',sangue:'blood',nome:'name names',pessoa:'person people somebody someone',amigo:'friend friends',familia:'family',mae:'mother mom mama',pai:'father dad papa',
 deus:'god lord',anjos:'angels angel',crianca:'child children kid kids',mulher:'woman women girl girls',homem:'man men boy boys',juntos:'together',longe:'far away',perto:'near close',aqui:'here',ali:'there',tudo:'all everything',muito:'much many',mais:'more',outro:'other another',
 bom:'good best better',ruim:'bad worst worse',verdade:'truth true',mentira:'lie lies lying',real:'real',novo:'new',velho:'old',igual:'same',diferente:'different',fim:'end ending',inicio:'beginning start',nunca:'never',nao:'not',
 belo:'lovely',saudade:'missing',salvar:'save saves saving saved',mudar:'change changes changing changed',desistir:'quit quitting',comprar:'buy buys bought',pagar:'pay paid',trabalho:'work job',dinheiro:'money',paz:'peace',guerra:'war',promessa:'promise promises',segredo:'secret secrets',silencio:'silence silent',
});
const ES=dictionary({
 eu:'yo mi',voce:'tu usted ustedes vos',nos:'nosotros nosotras',ele:'el',ela:'ella',eles:'ellos ellas',meu:'mio mia mis',seu:'tuyo tuya tus',
 amor:'amor amar amo amas ama aman amaba amarte amame',coracao:'corazon corazones',vida:'vida vidas',morrer:'morir muero muere muriendo',viver:'vivir vivo vives vive viviendo',sentir:'sentir siento sientes siente sintiendo',querer:'querer quiero quieres quiere quieren quise',
 precisar:'necesitar necesito necesitas necesita',conseguir:'poder puedo puedes puede podemos podia',parar:'parar paro paras para detener',ir:'ir voy vas va vamos van iba',vir:'venir vengo vienes viene',voltar:'volver vuelvo vuelve regresar',
 lembrar:'recordar recuerdo recuerdas recuerda',esquecer:'olvidar olvido olvida olvidarte',sonhar:'sonar sueno suenas suena suenos',pensar:'pensar pienso piensas piensa',saber:'saber se sabes sabe',ver:'ver veo ves ve',olhar:'mirar miro miras mira',
 ouvir:'oir oigo escucha escuchar',falar:'hablar hablo habla decir digo dices dice',chorar:'llorar lloro lloras llora',sorrir:'sonreir sonrio',dancar:'bailar bailo bailas baila',cantar:'cantar canto cantas canta',musica:'musica cancion canciones',
 correr:'correr corro corres corre',andar:'caminar camino caminas camina',cair:'caer caigo cae',voar:'volar vuelo vuela',lutar:'luchar lucho lucha',ganhar:'ganar gano gana',perder:'perder pierdo pierde',
 esperar:'esperar espero espera',acreditar:'creer creo cree',tentar:'intentar intento intenta',encontrar:'encontrar encuentro encuentra',procurar:'buscar busco busca',dar:'dar doy das da',pegar:'tomar tomo toma',beijar:'besar beso besos besarte',abracar:'abrazar abrazo abrazos',
 medo:'miedo temor',dor:'dolor duele',feliz:'feliz felices felicidad',triste:'triste tristeza',sozinho:'solo sola solos soledad',livre:'libre libertad',forte:'fuerte fuerza',bonito:'bonito bonito hermosa hermoso bella bello',
 hoje:'hoy',ontem:'ayer',amanha:'manana',agora:'ahora',sempre:'siempre',dia:'dia dias',noite:'noche noches',tarde:'tarde',tempo:'tiempo',
 mundo:'mundo',casa:'casa hogar',ceu:'cielo',estrela:'estrella estrellas',sol:'sol',lua:'luna',luz:'luz luces',escuro:'oscuro oscuridad',fogo:'fuego',agua:'agua',chuva:'lluvia',vento:'viento',mar:'mar',
 olho:'ojo ojos',mao:'mano manos',rosto:'rostro cara',corpo:'cuerpo',alma:'alma',mente:'mente',nome:'nombre',pessoa:'persona personas alguien',amigo:'amigo amigos amiga',familia:'familia',mae:'madre mama',pai:'padre papa',deus:'dios',
 crianca:'nino nina ninos ninas',mulher:'mujer mujeres chica',homem:'hombre hombres chico',juntos:'juntos juntas',longe:'lejos',perto:'cerca',aqui:'aqui',ali:'alli',tudo:'todo todos toda todas',mais:'mas',bom:'bueno buena mejor',ruim:'malo mala peor',verdade:'verdad verdadero',mentira:'mentira mentiras',novo:'nuevo nueva',velho:'viejo vieja',fim:'fin final',inicio:'inicio comienzo',paz:'paz',
});
const PT=dictionary({
 lembrar:'lembra lembro lembram lembrava lembravas lembravam lembrei lembrou lembrando lembrado',gravar:'grava gravo gravam gravava gravavas gravavam gravei gravou gravando gravado',
 amar:'amo ama amas amamos amam amava amavam amei amou amando amada amado',conseguir:'consigo consegues consegue conseguem conseguimos conseguia conseguiu consegui conseguindo',
 parar:'para paro paras param parava parou parei parando parado',querer:'quero queres quer queremos querem queria queriam quis quiser',poder:'posso podes pode podemos podem podia puder',
 ir:'vou vais vai vamos vao ia iam foi fui foram indo',vir:'venho vem vens vimos vinham vinha veio vieram vindo',ser:'sou e somos sao era eram fui foi foram sendo',estar:'estou esta estas estamos estao estava estavam estive estando',
 sentir:'sinto sente sentes sentimos sentem sentia sentiu senti sentindo',saber:'sei sabe sabes sabemos sabem sabia soube sabendo',ver:'vejo ve ves vemos veem via viu vendo',
 fazer:'faco faz fazes fazemos fazem fazia fez fiz fazendo',dizer:'digo diz dizes dizemos dizem dizia disse dizendo',ter:'tenho tem tens temos tinham tinha teve tendo',
 perder:'perco perde perdes perdemos perdem perdia perdeu perdi perdendo',esquecer:'esqueco esquece esqueces esquecemos esquecem esquecia esqueceu esqueci esquecendo',
 chorar:'choro chora choras choram chorava chorou chorei chorando',sonhar:'sonho sonha sonhas sonham sonhava sonhou sonhei sonhando',pensar:'penso pensa pensas pensam pensava pensou pensei pensando',
 viver:'vivo vive vives vivem vivia viveu vivi vivendo',morrer:'morro morre morres morrem morria morreu morri morrendo',voltar:'volto volta voltas voltam voltava voltou voltei voltando',ficar:'fico fica ficas ficam ficava ficou fiquei ficando',
 sorrir:'sorrio sorri sorris sorriem sorria sorriu sorrindo',dar:'dou da das damos dao dava deu dei dando',deixar:'deixo deixa deixas deixam deixava deixou deixei deixando',
 voce:'voce voces ce ces',eu:'eu mim me',nos:'nos a_gente',pessoa:'gente alguem',poder:'poder',
});
const SYN={amar:['amor'],anjos:['anjo'],conseguir:['poder','capaz'],parar:['interromper'],lembrar:['lembranca','recordar'],gravar:['filmar'],saudade:['sentir','falta'],sozinho:['so','solidao'],livre:['liberdade'],feliz:['alegria'],triste:['tristeza'],escuro:['escuridao'],juntos:['junto','uniao'],noite:['anoitecer'],hoje:['dia'],nao:['nao1','negar'],nunca:['nao'],sempre:['eterno'],morrer:['morte'],bonito:['beleza'],poder:['conseguir'],rosto:['face'],fim:['acabar'],inicio:['comecar']};
const PHRASES={en:{'give up':['desistir'],'let go':['soltar'],'fall in love':['amar'],'i miss you':['eu','saudade','voce'],'no one':['pessoa','nao'],'at night':['noite'],'right now':['agora']},pt:{'a gente':['nos'],'sinto falta':['saudade'],'por favor':['pedir'],'de novo':['novamente']},es:{'te extrano':['voce','saudade'],'te echo de menos':['voce','saudade'],'otra vez':['novamente']}};
export function makeCatalog(entries,cached=new Set()){
  const map=new Map();
  for(const original of entries){
    if(!original.video)continue;
    const entry={...original,cached:cached.has(original.video)};
    const raw=entry.palavra.replace(/_/g,' '),basic=entry.palavra.replace(/^[123][SP]_/, '').replace(/_[123][SP]$/, '').split('&')[0].replace(/_/g,' ');
    entry.variantPriority=basic===raw?0:1;
    for(const key of new Set([raw,basic,...(entry.aliases||[])].map(w=>normalize(w).replace(/\d+$/,'')))){
      if(!key)continue;
      if(!map.has(key))map.set(key,{...entry,variants:[entry]});
      else map.get(key).variants.push(entry);
    }
  }
  for(const [key,entry]of map){const variants=entry.variants.sort(compareSources);map.set(key,{...variants[0],variants})}
  return map;
}
function compareSources(a,b){return Number(b.source==='vlibras')-Number(a.source==='vlibras')||Number(b.cached)-Number(a.cached)||(a.variantPriority||0)-(b.variantPriority||0)}
function resolve(concept,catalog){
  const entries=[concept,...(SYN[concept]||[])].map(key=>catalog.get(key)||catalog.get(key.replace(/\d+$/,''))).filter(Boolean);
  const candidates=[...new Map(entries.flatMap(e=>e.variants||[e]).map(e=>[e.video,e])).values()].sort(compareSources);
  const primary=candidates.filter(e=>e.source==='vlibras').slice(0,8),reserve=candidates.filter(e=>e.source!=='vlibras').slice(0,primary.length?4:12);
  const found=candidates[0];return found?{...found,concept,alternatives:[...primary,...reserve].map(({palavra,video,cached,source,taskId,keyMode})=>({palavra,video,cached,...(source?{source,taskId,keyMode}:{})}))}:null;
}
export function lemma(word,catalog){
  if(PT[word])return PT[word];if(catalog.has(word))return word;
  const forms=[];
  if(word.endsWith('oes'))forms.push(word.slice(0,-3)+'ao');
  if(word.endsWith('ais'))forms.push(word.slice(0,-3)+'al');
  if(word.endsWith('eis'))forms.push(word.slice(0,-3)+'el');
  if(word.endsWith('s'))forms.push(word.slice(0,-1));
  for(const [suffix,replacement]of [['ando','ar'],['endo','er'],['indo','ir'],['aram','ar'],['avam','ar'],['ava','ar'],['aram','ar'],['ou','ar'],['ei','ar'],['ia','er'],['eu','er'],['iu','ir'],['a','ar'],['o','ar'],['em','er'],['e','er']])if(word.length>suffix.length+2&&word.endsWith(suffix))forms.push(word.slice(0,-suffix.length)+replacement);
  return forms.find(x=>resolve(x,catalog))||word;
}
export function verseGloss(words,catalog,language='pt',durationMs=4000){
  const lang=language==='en'?'en':language==='es'?'es':'pt',stop=lang==='en'?STOP_EN:lang==='es'?STOP_ES:STOP_PT,neg=lang==='en'?NEG_EN:lang==='es'?NEG_ES:NEG_PT;
  let tokens=words.map(w=>normalize(typeof w==='string'?w:w.text)),concepts=[],negative=false,never=false,missing=[];
  for(let i=0;i<tokens.length;i++){
    let phrase=false;
    for(const [key,values]of Object.entries(PHRASES[lang]))if(tokens.slice(i,i+key.split(' ').length).join(' ')===key){concepts.push(...values);i+=key.split(' ').length-1;phrase=true;break}
    if(phrase)continue;
    const token=tokens[i];
    if(neg.has(token)){
      negative=true;
      never ||= ['nunca','jamais','never','jamas'].includes(token);
      if(["can't","cannot","couldn't"].includes(token))concepts.push('conseguir');
      if(['ninguem','nobody','nadie'].includes(token))concepts.push('pessoa');
      if(['nada','nothing'].includes(token))concepts.push('tudo');
      continue;
    }
    if(stop.has(token))continue;
    const translated=lang==='en'?EN[token]:lang==='es'?ES[token]:null;
    const c=translated||lemma(token,catalog);
    if(c==='ser'||c==='estar')continue;
    if(resolve(c,catalog))concepts.push(c);else if(token)missing.push(token);
  }
  const unique=[...new Set(concepts.filter(x=>x!=='nao'))],times=unique.filter(c=>TIME.has(c)),rest=unique.filter(c=>!TIME.has(c));
  negative ||= concepts.includes('nao');
  // Keep the temporal marker and negation even when compressing a fast verse.
  const capacity=Math.max(1,Math.min(4,Math.floor(durationMs/500))),tail=negative?[never&&resolve('nunca',catalog)?'nunca':'nao']:[];
  const head=times.slice(0,Math.max(0,capacity-tail.length)),slots=capacity-tail.length-head.length;
  const weak=new Set(['eu','nos','ele','ela','eles','meu','seu','nosso']);
  const preferred=[...rest].sort((a,b)=>Number(weak.has(a))-Number(weak.has(b))).slice(0,slots);
  const selected=[...head,...rest.filter(c=>preferred.includes(c)),...tail];
  const signs=selected.map(c=>resolve(c,catalog)).filter(Boolean);
  if(negative&&!signs.some(s=>s.concept==='nao'||s.concept==='nunca'))missing.push('não');
  return {signs,missing:[...new Set(missing)],omitted:unique.filter(c=>!selected.includes(c)),crowded:durationMs<500*signs.length};
}
export function groupVerses(rows){
  const verses=[];let current=[];
  for(const row of rows){const previous=current.at(-1);
    if(previous&&(row.line!==previous.line||row.start-previous.end>220||previous.sentenceEnd||/[.!?;:,]$/.test(previous.text))){verses.push(current);current=[]}
    current.push(row);
  }
  if(current.length)verses.push(current);
  return verses.map(words=>({words,start:words[0].start,end:words.at(-1).end,text:words.map(w=>w.text).join(' ')}));
}
export function buildPlan(rows,catalog,language){
  return groupVerses(rows).map(v=>{
    const gloss=verseGloss(v.words,catalog,language,v.end-v.start);
    return {...v,...gloss,signs:timeSigns(gloss.signs,v.start,v.end)};
  });
}
export function timeSigns(signs,start,end){
  const weights=signs.map(s=>Math.max(2,s.palavra.length)),sum=weights.reduce((a,b)=>a+b,0);let t=start,acc=0;
  return signs.map((s,i)=>{acc+=weights[i];const until=i===signs.length-1?end:Math.round(start+(end-start)*acc/sum),sign={...s,start:t,end:until};t=until;return sign});
}
