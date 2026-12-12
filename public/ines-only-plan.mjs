import {makeCatalog,groupVerses,verseGloss,normalize} from './libras-plan.mjs';
import {isInesClip} from './ines-file.mjs';

const words=s=>normalize(String(s)).replace(/[_-]/g,' ').split(/\s+/).filter(Boolean);
const STOP=new Set(words('o a os as um uma uns umas de do da dos das em no na nos nas para pra pro por pelo pela pelos pelas que se e mas ou com ao aos entre sobre como pois porque muito seu sua seus suas meu minha meus minhas ele ela eles elas the a an is are was were to of in at on be been being am and or but for from with as that this these those so than then if its el la los las un una unos unas del al y pero con lo le les su sus'));
const TIMES=new Set(words('hoje ontem amanha agora sempre dia noite tarde antes depois futuro passado cedo'));
const NEG=new Set(words("nao nunca jamais ninguem nada sem not never no can't cannot couldn't don't doesn't didn't won't wouldn't isn't aren't wasn't weren't without nobody nothing jamas nadie sin tampoco"));
const WEAK=new Set(words('eu voce nos ele ela eles meu seu nosso estar ficar ter ir'));
const IRREGULAR={};
function irregular(lemma,forms){for(const form of words(forms))IRREGULAR[form]=[...new Set([...(IRREGULAR[form]||[]),lemma])]}
for(const [lemma,forms] of Object.entries({
 poder:'posso podes pode podemos podeis podem podia podias podiamos podieis podiam pude pudeste pode pudemos pudestes puderam pudera puderas puderamos pudesse pudesses pudessemos pudessem puder puderes pudermos puderem poderei podera poderao poderia poderiam podendo podido',
 lembrar:'lembro lembras lembra lembramos lembram lembrava lembravas lembravamos lembraveis lembravam lembrei lembrou lembraram lembrasse lembrassem lembrarei lembraremos lembrando lembrado',
 ter:'tenho tens tem temos tendes teem tinha tinhas tinhamos tinheis tinham tive tiveste teve tivemos tiveram tivera tivesse tivessemos tivessem tiver tiverem terei tera terao teria teriam tenha tenhas tenhamos tenham tendo tido',
 querer:'quero queres quer queremos quereis querem queria querias queriamos queriam quis quiseste quisemos quiseram quisera quisesse quisessemos quisessem quiser quiserem quererei querera quererao quereria querendo querido',
 ir:'vou vais vai vamos ides vao ia ias iamos ieis iam fui foste foi fomos fostes foram fora fosse fossemos fossem for fores formos forem irei ira iremos irao iria iriam va vas vamos vao indo ido',
 estar:'estou estas esta estamos estais estao estava estavas estavamos estaveis estavam tava tavas tavamos tavam estive estiveste esteve estivemos estiveram estivesse estivessemos estivessem estiver estiverem estarei estara estarao estaria estariam esteja estejas estejamos estejam estando estado',
 ficar:'sou es somos sois sao era eras eramos ereis eram sendo sido',
 saber:'sei sabes sabe sabemos sabeis sabem sabia sabias sabiamos sabiam soube soubeste soubemos souberam soubera soubesse soubessemos soubessem souber souberem saberei sabera saberao saberia saberiam saiba saibas saibamos saibam sabendo sabido',
 dizer:'digo dizes diz dizemos dizeis dizem dizia dizias diziamos diziam disse disseste dissemos disseram dissera dissesse dissessemos dissessem disser disserem direi dira dirao diria diriam diga digas digamos digam dizendo dito',
 ver:'vejo ves ve vemos vedes veem via vias viamos viam vi viste viu vimos vistes viram vira visse vissemos vissem vir virem verei vera verao veria veriam veja vejas vejamos vejam vendo visto',
 fazer:'faco fazes faz fazemos fazeis fazem fazia fazias faziamos faziam fiz fizeste fez fizemos fizeram fizera fizesse fizessemos fizessem fizer fizerem farei fara farao faria fariam faca facas facamos facam fazendo feito',
 vir:'venho vens vem vimos vindes veem vinha vinhas vinhamos vinham vim vieste veio viemos vieram viera viesse viessemos viessem vier vierem virei vira virao viria viriam venha venhas venhamos venham vindo',
 dar:'dou das da damos dais dao dava davas davamos davam dei deste deu demos deram dera desse dessemos dessem der derem darei dara darao daria dariam de deem dando dado',
 trazer:'trago trazes traz trazemos trazeis trazem trazia traziamos traziam trouxe trouxeste trouxemos trouxeram trouxesse trouxessemos trouxessem trouxer trouxerem trarei trara trarao traria trariam traga tragas tragam trazendo trazido',
 sentir:'sinto sentes sente sentimos sentis sentem sentia sentiamos sentiam senti sentiste sentiu sentiram sinta sintas sintamos sintam sentindo sentido',
 ouvir:'ouco ouves ouve ouvimos ouvis ouvem ouvia ouviamos ouviam ouvi ouviste ouviu ouviram ouca oucas oucamos oucam ouvindo ouvido',
 pedir:'peco pedes pede pedimos pedis pedem pedia pediamos pediam pedi pediste pediu pediram peca pecas pecamos pecam pedindo pedido',
 conseguir:'consigo consegues consegue conseguimos conseguis conseguem conseguia conseguiamos conseguiam consegui conseguiste conseguiu conseguiram consiga consigas consigamos consigam conseguindo conseguido',
 dormir:'durmo dormes dorme dormimos dormis dormem dormia dormiamos dormiam dormi dormiu dormiram durma durmas durmamos durmam dormindo dormido',
 sorrir:'sorrio sorris sorri sorrimos sorrides sorriem sorria sorriamos sorriam sorriu sorriram sorrindo sorrido',
 por:'ponho poes poe pomos pondes poem punha punhamos punham pus puseste pos pusemos puseram pusera pusesse pusessem puser puserem porei pora porao poria poriam ponha ponhas ponhamos ponham pondo posto',
 perder:'perco perdes perde perdemos perdem perdia perdemos perderam perdi perdeu perca percas percamos percam perdido perdendo',
 caber:'caibo cabe coube couberam coubesse caiba cabia cabendo cabido',
 valer:'valho vales vale valemos valem valia vali valeu valham valha valendo valido',
 ler:'leio les le lemos leem lia liamos liam li leu leram leia leiam lendo lido',
 crer:'creio cres cre cremos creem cria criam criamos cri creu creram creia creiam crendo crido',
 rir:'rio ris ri rimos rides riem ria riam riu riram rindo rido',
 fugir:'fujo foges foge fugimos fogem fugia fugiam fugi fugiu fugiram fuja fujam fugindo fugido',
 mentir:'minto mentes mente mentimos mentem mentia menti mentiu mintam minta mentindo mentido',
 morrer:'morro morres morre morremos morrem morria morri morreu morreram morra morram morrendo morto',
 sair:'saio sais sai saimos saem saia saiamos saiam saiu sairam saindo saido',
 cair:'caio cais cai caimos caem caia caiamos caiam caiu cairam caindo caido',
 ganhar:'ganho ganhas ganha ganhamos ganham ganhei ganhou ganharam ganhando ganho ganhado',
 pagar:'pago pagas paga pagamos pagam paguei pagou pagaram pague paguem pagando pago pagado',
 abrir:'aberto aberta abertos abertas', escrever:'escrito escrita escritos escritas', quebrar:'quebrado quebrada',
 cobrir:'cubro cobre cobrem coberto coberta cobrindo', descobrir:'descubro descobre descobrem descoberto descoberta',
 voltar:'voltei voltou voltamos voltaram voltando', amar:'amei amou amava amavamos amamos amando amado amada',
})){irregular(lemma,forms)}
const ENDINGS={
 ar:'o as a amos ais am ava avas avamos aveis avam ei aste ou astes aram ara aras aramos arei aras aremos areis arao aria arias ariamos arieis ariam e es emos eis em asse asses assemos asseis assem ando ado ada ados adas',
 er:'o es e emos eis em ia ias iamos ieis iam i este eu estes eram era eras eramos erei eras eremos ereis erao eria erias eriamos erieis eriam a as amos ais am esse esses essemos esseis essem endo ido ida idos idas',
 ir:'o es e imos is em ia ias iamos ieis iam i iste iu istes iram ira iras iramos irei iras iremos ireis irao iria irias iriamos irieis iriam a as amos ais am isse isses issemos isseis issem indo ido ida idos idas',
};
const SYN={
 amar:'amor',lembranca:'lembrar memoria recordar',memoria:'lembrar lembranca',recordar:'lembrar',gratidao:'agradecer grato',agradecido:'grato agradecer',
 saudade:'sentir falta',sozinho:'so solidao',solidao:'sozinho so',felicidade:'feliz alegria',feliz:'alegria',tristeza:'triste',triste:'tristeza',livre:'liberdade',liberdade:'livre',
 juntos:'junto uniao',unido:'junto unir',escuro:'escuridao',luz:'iluminar',bonito:'beleza belo',belo:'bonito beleza',beleza:'bonito',conseguir:'poder capaz',capaz:'poder conseguir',parar:'interromper',
 nunca:'nao',jamais:'nunca nao',sempre:'eterno',nao:'nao negar',morrer:'morte',rosto:'face',fim:'acabar terminar',inicio:'comecar',gravar:'filmar',voz:'falar',cancao:'musica cantar',melodia:'musica',
 mina:'mulher',burgues:'rico',burguesia:'rico',ladainha:'reclamar',panfleto:'papel',frustrar:'desistir decepcao',frustrado:'decepcao desistir',suave:'calmo tranquilo',teto:'casa',corre:'lutar trabalhar',correria:'trabalhar lutar',
 orgulho:'orgulhoso vaidade',orgulhoso:'orgulho',dinheiro:'rico dinheiro',grana:'dinheiro',bufunfa:'dinheiro',trampo:'trabalho trabalhar',trabalhar:'trabalho',batalhar:'lutar',vencer:'ganhar',derrotar:'vencer ganhar',
 quebrada:'bairro comunidade',role:'passear',parceiro:'amigo',parca:'amigo',mano:'amigo irmao',irmao:'irmao amigo',garota:'mulher menina',menina:'crianca mulher',garoto:'homem menino',menino:'crianca homem',
 sofrer:'dor sofrimento',sofrimento:'sofrer dor',carinho:'amor abracar',paixao:'amor amar',apaixonado:'amar amor',apaixonar:'amar',amoroso:'amor',amorosa:'amor',recordacao:'lembrar',lembrancas:'lembrar',sorriso:'sorrir',lagrima:'chorar',
 lagrimas:'chorar',choro:'chorar',despedida:'despedir',despedir:'adeus',adeus:'despedir',esperanca:'esperar',sonho:'sonhar',desejo:'querer',desejar:'querer',necessitar:'precisar',escutar:'ouvir',promessa:'prometer',
 mentira:'mentir',verdadeiro:'verdade',inocente:'inocencia',inocencia:'inocente',descuidado:'neglicenciar negligenciar descuidar',descuido:'neglicenciar negligenciar',negligenciar:'neglicenciar',cuidar:'cuidado',destino:'futuro caminho',jornada:'caminho viajar',
 infinito:'eterno sempre',eternidade:'eterno sempre',eterno:'sempre',tempestade:'chuva',brisa:'vento',oceano:'mar',trevas:'escuro',escuridao:'escuro',brilhar:'brilho luz',brilho:'luz',
 ferir:'machucar dor',ferida:'machucar dor',machucar:'dor ferir',quebrado:'quebrar',partido:'quebrar',abandonar:'deixar',partir:'ir sair',retornar:'voltar',continuar:'seguir',sossego:'calmo paz',
 silencio:'silencioso calado',calado:'calar',inseguro:'medo',coragem:'corajoso',corajoso:'coragem',enlouquecer:'louco',loucura:'louco',louco:'loucura',estrada:'caminho',barreira:'obstaculo',obstaculo:'dificil',cocar:'coceira arranhar',
 entender:'compreender',compreender:'entender',bancar:'pagar',segurar:'pegar',soltar:'deixar',buscar:'procurar',encontrar:'achar',achar:'encontrar',valer:'valor',importar:'importante',
};
const EXTRA_EN={};
const EXTRA_ES={};
function translations(target,groups){for(const [concept,forms]of Object.entries(groups))for(const form of words(forms))target[form]=concept}
translations(EXTRA_EN,{
 lembrar:'memory memories recall recollect remembrance',prometer:'promise promises promised promising vow vows vowed',mentir:'lie lies lied lying liar liars',
 durar:'last lasts lasted lasting',poder:'can could able may might',futuro:'will shall future',grato:'grateful thankful gratitude thanks thank',inocente:'innocent innocence',
 descuidado:'careless carelessly recklessly reckless',cuidar:'care cares cared caring',desistir:'giveup surrender surrendered surrendering',rico:'rich wealthy wealth',pobre:'poor poverty',
 lutar:'struggle struggles struggled struggling battle battles hustle hustling',trabalho:'working works worked jobs labor labour grind grinding',calmo:'calm calmly smooth gentle gently easy',
 orgulho:'proud pride proudly',papel:'paper papers',reclamar:'complain complains complained complaining',decepcao:'frustrated frustration frustrate disappointed disappointment',
 casa:'roof roofs shelter hometown',perdoar:'forgive forgives forgave forgiven forgiveness',desculpar:'sorry apologize apology apologies',confiar:'faith faithful trusted trusting',
 esperar:'hoping hoped hopeful hope',esperanca:'hopes',sofrer:'suffer suffers suffered suffering',machucar:'wound wounds wounded',quebrar:'shatter shattered shattered breaking',
 abracar:'embrace embraced embracing hugged',beijar:'kissed kissing kisses',respirar:'breathe breath breathing breathed',morrer:'dies dying died',
 continuar:'keep keeps kept keeping carry carries carried carrying continue continues continued continuing',liberdade:'freedom liberty',verdade:'honest honesty truly',
 mentira:'fake false pretend pretended pretending',louco:'crazy crazier madness insane insanity',coragem:'courage brave bravery fearless',medo:'feared fearing frightened scary fear',
 sentir:'feelings emotion emotions emotional',ferida:'scar scars',beleza:'gorgeous lovely loveliness',gritar:'shouts shouted yell yelled yelling screams screamed',
 sorrir:'grin grinning laughter laughing laughed',chorar:'weeping weep wept tear teardrops',sangue:'bleed bleeding bled',deixar:'let lets letting',
 anjo:'angel angels',diabo:'devil demon demons',inferno:'hell',ceu:'heavens heavenly paradise',alma:'spirit spirits',mente:'thought thoughts',
 solidao:'loneliness',desejar:'wish wishes wished wishing desire desires desired',pesadelo:'nightmare nightmares',segredo:'secrets',silencio:'quiet quietly silent silence',
 amanha:'tomorrows',ontem:'yesterdays',sempre:'forevermore endless eternity eternal endlessly',fim:'over finish finished final',comecar:'begin begins began begun starts started starting',
 perder:'losing lost loss losses',encontrar:'found finding',esconder:'hide hides hid hidden hiding',salvar:'saved saving rescue rescued',mudar:'changed changes changing',
 crescer:'grow grows grew grown growing',tornar:'become becomes became becoming',pertencer:'belong belongs belonged belonging',merecer:'deserve deserves deserved',
 alto:'high higher highest',baixo:'low lower lowest',profundo:'deep deeper deepest',vazio:'empty emptiness',inteiro:'whole complete',verdadeiro:'real reality',
 chover:'rains rained raining',tempestade:'storm storms thunder lightning',neve:'snow snowy',oceano:'ocean oceans',onda:'wave waves',cinza:'ashes ash',
 distante:'distant distance',longe:'away apart',perto:'closer closest nearby',sozinho:'lonely alone lone',junto:'together',pequeno:'little small tiny',grande:'big great bigger',
 tocar:'touches touched touching',brilhar:'glow glowing shining shined',escuro:'darkest darker darkness',acender:'lit illuminate',pegar:'caught catch catches catching',
 soltar:'release releases released releasing',quebrado:'broken',correr:'running ran',voar:'flying flew flown',deitar:'lay lays laid laying',pensar:'thinking thought thoughts',
});
translations(EXTRA_ES,{
 lembrar:'recuerdo recuerdos recordar recordaba recordando memoria memorias',prometer:'promesa promesas prometo prometes promete prometi prometido prometer',mentir:'mentira mentiras mentir menti miento miente',
 poder:'puedo puedes puede podemos pueden pude podia pudimos pudiera',durar:'durar dura duran durara durando',agradecer:'gracias agradezco agradecido gratitud',inocente:'inocente inocencia',
 descuidado:'descuidado descuidada descuidados',cuidar:'cuidar cuido cuidas cuida cuidado',desistir:'rendir rendirse renunciar renuncio',rico:'rico rica ricos riqueza burgues',
 lutar:'lucha luchas luchando luchaba batalla',trabalho:'trabajo trabajos trabajar trabajando',calmo:'calma tranquilo tranquila suave',orgulho:'orgullo orgulloso orgullosa',papel:'papel papeles',
 reclamar:'quejar quejarse queja quejas',decepcao:'frustracion frustrado frustrada decepcion',perdoar:'perdon perdonar perdono perdona',desculpar:'perdon disculpa disculpar',
 confiar:'confianza confiar confio fe fiel',sofrer:'sufrir sufro sufres sufre sufriendo sufrimiento',machucar:'herir lastimar herida heridas',abracar:'abrazarte abrazame abrazado',
 beijar:'besame besarte besando',respirar:'respirar respiro respiras respira respirando aliento',continuar:'seguir sigo sigues sigue seguimos continuar',liberdade:'libertad',
 verdade:'sinceridad verdad verdadero verdadera',louco:'loco loca locura',coragem:'valor valiente valentia',medo:'miedos temer temo temes',sentir:'sentimiento sentimientos emocion emociones',
 sorrir:'sonrisa sonrisas sonreir sonriendo',chorar:'lagrima lagrimas llanto llorando',sangue:'sangre sangrar sangrando',deixar:'dejar dejo dejas deja dejaste',
 anjo:'angel angeles',diabo:'diablo demonio',inferno:'infierno',ceu:'paraiso cielo cielos',alma:'espiritu espiritus',mente:'pensamiento pensamientos',
 solidao:'soledad',desejar:'deseo deseos desear deseo deseas desea',pesadelo:'pesadilla pesadillas',segredo:'secreto secretos',silencio:'silencio silencioso callado',
 sempre:'eterno eterna eternidad',comecar:'empezar empiezo empiezas empieza comenzar comienzo',esconder:'esconder esconderse ocultar oculto',salvar:'salvar salvo salvas salva rescatar',
 mudar:'cambiar cambio cambias cambia',crescer:'crecer crezco crece creciendo',pertencer:'pertenecer pertenezco pertenece',merecer:'merecer merezco mereces merece',
 vazio:'vacio vacia',inteiro:'entero entera completo',tempestade:'tormenta tormentas trueno',neve:'nieve',oceano:'oceano',onda:'ola olas',cinza:'ceniza cenizas',
 distante:'distante distancia lejano lejana',pequeno:'pequeno pequena',grande:'grande grandes',brilhar:'brillar brillo brilla brillando',luz:'luces',escuro:'oscuridad',
});
const PHRASES={
 pt:{'nariz em pe':['orgulho'],'meu corre':['lutar'],'a gente':['nos'],'sinto falta':['saudade'],'de novo':['novamente'],'por favor':['pedir'],'sem medo':['medo','nao'],'nao me importo':['importar','nao']},
 en:{'give up':['desistir'],'gave up':['desistir'],'giving up':['desistir'],'let go':['soltar'],'fall in love':['amar'],'fell in love':['amar'],'i miss you':['eu','saudade','voce'],'no one':['pessoa','nao'],'right now':['agora'],'dont care':['importar','nao'],"don't care":['importar','nao'],'broken heart':['coracao','quebrar'],'take care':['cuidar']},
 es:{'te echo de menos':['voce','saudade'],'te extrano':['voce','saudade'],'otra vez':['novamente'],'de nuevo':['novamente'],'sin miedo':['medo','nao'],'me enamore':['amar'],'por favor':['pedir']},
};

function add(map,key,value){if(!map.has(key))map.set(key,new Set());map.get(key).add(value)}
function inflections(base,map){
  const ending=base.slice(-2),stem=base.slice(0,-2);if(!ENDINGS[ending])return;
  for(const suffix of ENDINGS[ending].split(' ')){
    add(map,stem+suffix,base);
    if(ending==='ar'&&suffix.startsWith('e')){
      if(stem.endsWith('c'))add(map,stem.slice(0,-1)+'qu'+suffix,base);
      if(stem.endsWith('g'))add(map,stem+'u'+suffix,base);
      if(stem.endsWith('c'))add(map,stem.slice(0,-1)+'c'+suffix,base);
    }
    if((ending==='er'||ending==='ir')&&/^[oa]/.test(suffix)&&stem.endsWith('g'))add(map,stem.slice(0,-1)+'j'+suffix,base);
  }
}
export function lemmaCandidates(value,index){
  const token=normalize(value),out=[token,...(IRREGULAR[token]||[]),...(index.forms.get(token)||[])];
  if(token.endsWith('oes')||token.endsWith('aes'))out.push(token.slice(0,-3)+'ao');
  if(token.endsWith('ais'))out.push(token.slice(0,-3)+'al');
  if(token.endsWith('eis'))out.push(token.slice(0,-3)+'el');
  if(token.endsWith('is'))out.push(token.slice(0,-2)+'il');
  if(token.endsWith('es'))out.push(token.slice(0,-2));
  if(token.endsWith('s'))out.push(token.slice(0,-1));
  for(const candidate of [...out]){
    if(candidate.endsWith('a'))out.push(candidate.slice(0,-1)+'o');
    if(candidate.endsWith('ora'))out.push(candidate.slice(0,-1));
  }
  // Infinitives not in the catalogue can still reach a synonymous catalogue word.
  for(const [suffix,endings]of [['avamos',['ar']],['iamos',['er','ir']],['aremos',['ar']],['eremos',['er']],['iremos',['ir']],['ava',['ar']],['avam',['ar']],['iam',['er','ir']],['ia',['er','ir']],['ando',['ar']],['endo',['er']],['indo',['ir']],['ado',['ar']],['ido',['er','ir']],['ei',['ar']],['ou',['ar']],['amos',['ar']],['emos',['er']],['imos',['ir']]]){
    if(token.length>suffix.length+2&&token.endsWith(suffix))for(const ending of endings)out.push(token.slice(0,-suffix.length)+ending);
  }
  return [...new Set(out)];
}

export function createInesIndex(entries,cached=new Set()){
  const playable=entries.filter(e=>e.palavra&&isInesClip(e.video)).map(e=>({...e,source:'ines',keyMode:'blue'}));
  const catalog=makeCatalog(playable,cached),forms=new Map(),postings=new Map();
  for(const [key,entry]of catalog)if(!key.includes(' ')&&key.length>3&&Number(entry.classe)===3)inflections(key,forms);
  const index={catalog,forms,postings,totalRecords:entries.length,playableEntries:playable.length};
  let docId=0;
  for(const entry of playable){
    const concept=normalize(entry.palavra).replace(/\d+$/,'').trim();
    for(const [field,weight]of [['descricao',4],['libras',1.5],['exemplo',.6]]){
      const tokens=words(entry[field]||'');
      for(const [position,token]of tokens.entries()){
        if(token.length<3||STOP.has(token)||NEG.has(token))continue;
        const lemma=lemmaCandidates(token,index).find(k=>catalog.has(k))||token;
        const score=weight*(field==='descricao'?(position<5?2:position<12?1.3:.5):1);
        for(const term of new Set([token,lemma])){
          if(!postings.has(term))postings.set(term,new Map());
          const docs=postings.get(term),previous=docs.get(concept);
          if(!previous||previous.weight<score)docs.set(concept,{concept,weight:score,field,docId});
        }
      }
    }
    docId++;
  }
  return index;
}
function matchDirect(concept,index,method='exato',rawHint=''){
  const entry=index.catalog.get(concept);if(!entry)return null;
  const all=entry.variants||[entry];
  const hint=String(rawHint||'').toLowerCase().normalize('NFC').replace(/\d+$/,'').trim();
  const exact=hint?all.find(e=>String(e.palavra||'').toLowerCase().normalize('NFC').replace(/\d+$/,'').trim()===hint):null;
  const target=exact||entry;
  // Removing accents can merge unrelated entries (COÇAR, a verb, and COCAR,
  // a headdress). Never use a different grammatical class as a video variant.
  const variants=all.filter(e=>!target.classe||!e.classe||Number(e.classe)===Number(target.classe));
  return {...variants[0],concept,method,alternatives:variants.slice(0,16).map(({palavra,video,cached,source,keyMode})=>({palavra,video,cached,source,keyMode}))};
}
function withEquivalents(sign,terms,index){
  const related=terms.flatMap(term=>(SYN[term]||'').split(' ')).filter(Boolean);
  const alternatives=[...(sign.alternatives||[]),...terms.filter(term=>term!==sign.concept).flatMap(term=>matchDirect(term,index)?.alternatives||[]),...related.flatMap(term=>matchDirect(term,index)?.alternatives||[])];
  return {...sign,alternatives:[...new Map(alternatives.map(s=>[s.video,s])).values()].slice(0,20)};
}
export function searchInes(value,index,context=[],rawHint=''){
  const candidates=lemmaCandidates(value,index);
  for(const [i,term]of candidates.entries()){const sign=matchDirect(term,index,i===0?'exato':'lema',i===0?rawHint:'');if(sign)return withEquivalents(sign,[term],index)}
  for(const term of candidates)for(const synonym of (SYN[term]||'').split(' ')){
    if(!synonym)continue;const sign=matchDirect(synonym,index,'equivalência');if(sign)return withEquivalents(sign,candidates,index);
  }
  const ranked=new Map();
  for(const term of candidates){
    const matches=index.postings.get(term);if(!matches)continue;
    const idf=Math.log(1+index.playableEntries/(matches.size+1));
    for(const hit of matches.values()){
      const base=hit.weight*idf;
      // A term that only occurs in an unrelated example must not outrank a
      // definition whose principal concept explains that term.
      if(base<5||hit.field==='exemplo'&&matches.size>8)continue;
      let score=base;
      for(const c of context)if(c!==term&&index.postings.get(c)?.has(hit.concept))score+=Math.min(2,index.postings.get(c).get(hit.concept).weight*.25);
      if(score>(ranked.get(hit.concept)?.score||0))ranked.set(hit.concept,{...hit,score});
    }
  }
  const best=[...ranked.values()].sort((a,b)=>b.score-a.score||a.concept.localeCompare(b.concept))[0];
  return best?{...matchDirect(best.concept,index,'contexto do catálogo'),matched:value,score:Math.round(best.score*100)/100}:null;
}
function translate(token,lang,index){
  if(lang==='pt')return token;
  const dictionary=lang==='es'?EXTRA_ES:EXTRA_EN;
  if(dictionary[token])return dictionary[token];
  const legacy=verseGloss([token],index.catalog,lang,4000);
  if(legacy.signs.length)return legacy.signs[0].concept;
  const forms=[token];
  if(lang==='en'){
    if(token.endsWith("n't"))forms.push(token.slice(0,-3));
    if(token.endsWith("'s"))forms.push(token.slice(0,-2));
    if(token.endsWith('ies'))forms.push(token.slice(0,-3)+'y');
    if(token.endsWith('ied'))forms.push(token.slice(0,-3)+'y');
    for(const suffix of ['ing','ed','es','s'])if(token.length>suffix.length+2&&token.endsWith(suffix)){
      const stem=token.slice(0,-suffix.length);forms.push(stem,stem+'e');if(/(.)\1$/.test(stem))forms.push(stem.slice(0,-1));
    }
  }else{
    for(const suffix of ['ando','iendo','ados','idas','idos','ada','ido','adas','aran','eran','iran','aron','ieron','aba','aban','ia','ian','amos','emos','imos','es','s'])if(token.length>suffix.length+2&&token.endsWith(suffix)){
      const stem=token.slice(0,-suffix.length);forms.push(stem,stem+'ar',stem+'er',stem+'ir');
    }
  }
  for(const form of new Set(forms.slice(1))){
    if(dictionary[form])return dictionary[form];
    const result=verseGloss([form],index.catalog,lang,4000);if(result.signs.length)return result.signs[0].concept;
  }
  return token;
}
function basicSign(sign){const {palavra,video,source,cached,keyMode,concept,method,alternatives}=sign;return {palavra,video,source,cached,keyMode,concept,method,alternatives}}
export function timeInesSigns(signs,start,end){
  if(!signs.length)return [];
  const duration=end-start,min=Math.min(500,duration/signs.length),max=Math.max(1800,duration/signs.length);
  const weights=signs.map(s=>Math.sqrt(Math.max(2,s.palavra.length)));
  let low=0,high=duration/Math.min(...weights);
  for(let pass=0;pass<45;pass++){
    const scale=(low+high)/2,sum=weights.reduce((total,w)=>total+Math.max(min,Math.min(max,w*scale)),0);
    if(sum<duration)low=scale;else high=scale;
  }
  const times=weights.map(w=>Math.max(min,Math.min(max,w*(low+high)/2)));
  let at=start,elapsed=0;
  return signs.map((sign,i)=>{elapsed+=times[i];const until=i===signs.length-1?end:Math.round(start+elapsed),result={...sign,start:at,end:until};at=until;return result});
}
function glossVerse(verse,index,language){
  const lang=['en','es'].includes(language)?language:'pt',tokens=verse.words.flatMap(w=>words(w.text)),concepts=[],missing=[],adaptations=[];
  let negative=false,never=false;
  for(let i=0;i<tokens.length;i++){
    const token=tokens[i];let phrase=false;
    for(const [text,values]of Object.entries(PHRASES[lang])){
      const parts=text.split(' ');if(tokens.slice(i,i+parts.length).join(' ')!==text)continue;
      concepts.push(...values.map(concept=>({concept,original:text,adapted:true})));i+=parts.length-1;phrase=true;break;
    }
    if(phrase)continue;
    if(NEG.has(token)||lang==='en'&&token.endsWith("n't")){
      negative=true;never ||= ['nunca','jamais','never','jamas'].includes(token);
      if(["can't","cannot","couldn't"].includes(token))concepts.push({concept:'poder',original:token});
      if(['ninguem','nobody','nadie'].includes(token))concepts.push({concept:'pessoa',original:token});
      continue;
    }
    if(STOP.has(token))continue;
    const concept=translate(token,lang,index);
    const slang=lang==='pt'&&['mina','burgues','ladainha','panfleto','frustrar','suave','teto','corre','grana','trampo','parca'].includes(concept)?SYN[concept]?.split(' ')[0]:null;
    concepts.push({concept:slang||concept,original:token,raw:verse.words.map(w=>w.text.toLowerCase().normalize('NFC')).find(r=>normalize(r)===token)||token,adapted:!!slang});
  }
  const context=concepts.flatMap(c=>lemmaCandidates(c.concept,index)),found=[];
  for(const item of concepts){
    if(item.concept==='nao'){negative=true;continue}
    const sign=searchInes(item.concept,index,context,item.raw);
    if(!sign){missing.push(item.original);continue}
    if(item.adapted||!['exato','lema'].includes(sign.method))adaptations.push(item.original+' → '+sign.palavra+' ('+(item.adapted?'equivalência':sign.method)+')');
    if(!found.some(s=>s.concept===sign.concept))found.push({...basicSign(sign),original:item.original});
  }
  const duration=verse.end-verse.start,capacity=Math.max(1,Math.min(5,Math.floor(duration/550)));
  const neg=negative?searchInes(never?'nunca':'nao',index):null;
  const head=found.filter(s=>TIMES.has(s.concept)),rest=found.filter(s=>!TIMES.has(s.concept));
  const slots=Math.max(0,capacity-(neg?1:0)),preferred=[...head,...rest.filter(s=>!WEAK.has(s.concept)),...rest.filter(s=>WEAK.has(s.concept))].slice(0,slots);
  const selected=[...preferred.filter(s=>TIMES.has(s.concept)),...rest.filter(s=>preferred.includes(s)),...(neg?[basicSign(neg)]:[])];
  return {...verse,mode:'ines-only',signs:timeInesSigns(selected,verse.start,verse.end),missing:[...new Set(missing)],omitted:found.filter(s=>!selected.some(c=>c.concept===s.concept)).map(s=>s.original),adaptations:[...new Set(adaptations)],approximate:false,recoverySigns:found.map(basicSign)};
}
export function detectInesLanguage(rows){
  const tokens=rows.flatMap(r=>words(r.text)),markers={pt:new Set(words('eu voce voces nao saudade meu minha tenho quero sou estou que tambem')),en:new Set(words('i you my your the with and love heart never memories will can we')),es:new Set(words('yo tu usted mi mis corazon quiero eres estoy recuerdos siempre conmigo pero'))};
  const scores=Object.entries(markers).map(([lang,terms])=>[lang,tokens.reduce((sum,w)=>sum+Number(terms.has(w)),0)]).sort((a,b)=>b[1]-a[1]);
  return scores[0][1]?scores[0][0]:'pt';
}
export function buildInesPlan(rows,index,language='pt'){
  if(!['pt','en','es'].includes(language))language=detectInesLanguage(rows);
  const plan=groupVerses(rows).map(verse=>glossVerse(verse,index,language));
  const musical=searchInes('musica',index),fallback=musical||[...index.catalog.values()].find(e=>e.cached);
  for(let i=0;i<plan.length;i++){
    const verse=plan[i];
    // Only existing INES concepts are candidates. Prefer the principal concept
    // of this verse, then the nearest neighbouring verse. A wholly unknown
    // verse gets an explicitly reported musical reference, never a claim that
    // an arbitrary sign translates an unknown language.
    let closest=[];
    for(let distance=1;distance<plan.length&&closest.length===0;distance++){
      closest=[...(plan[i-distance]?.recoverySigns||[]),...(plan[i+distance]?.recoverySigns||[])].filter(s=>!WEAK.has(s.concept)).slice(0,3);
    }
    const pool=[...verse.recoverySigns,...closest,...(fallback?[basicSign(fallback)]:[])];
    verse.recoverySigns=[...new Map(pool.map(s=>[s.video,s])).values()].slice(0,8);
    if(!verse.signs.length&&verse.recoverySigns.length){
      const sign=verse.recoverySigns[0];verse.signs=timeInesSigns([{...sign,method:'aproximação contextual'}],verse.start,verse.end);verse.approximate=true;
      verse.adaptations.push(closest.length?'Verso sem equivalência direta: aproximação pelo contexto próximo → '+sign.palavra:'Verso sem equivalência identificável: referência MÚSICA; não representa uma tradução do verso.');
    }
    verse.timingNote=verse.signs.some(s=>s.end-s.start<500||s.end-s.start>1800)?'A duração do verso ou o número de conceitos não permite manter todos os sinais entre 0,5 s e 1,8 s. Os tempos do SRT foram preservados.':'';
  }
  return plan;
}
