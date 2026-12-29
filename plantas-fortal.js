/* Espelhos · mesma fonte e mesmas regras no envio, no PDF e na leitura da ficha. */
(() => {
  'use strict';
  const arr=v=>Array.isArray(v)?v:[];
  const texto=x=>String(x??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const num=x=>Number(String(x??'').replace(',','.'));
  const tipo=s=>{
    s=texto(s);
    if(/\b(lojas?|salas?|comercial|conjunto)\b/.test(s)||/^office\b/.test(s))return 'comercial';
    if(/\bstudios?\b|\bestudios?\b/.test(s))return 'studio';
    return s.match(/\b0?([1-9])\s*(?:dorm(?:s|itorios?)?|quartos?|d)\b/)?.[1]||'';
  };
  function url(s){
    if(typeof s!=='string')return '';
    if(/^nex\/[a-z0-9._\/-]+$/i.test(s)&&!s.includes('..'))s='/espelhos/'+s;
    if(!/^(?:https:\/\/|\/espelhos\/)/i.test(s))return '';
    try{
      const u=new URL(s,location.href);
      if(u.username||u.password||/\.(?:pdf|mp4|zip|docx?)$/i.test(u.pathname))return '';
      if(u.protocol==='https:'||(/^\/(?:espelhos)\//.test(s)&&u.origin===location.origin))return u.href;
    }catch{}
    return '';
  }
  function faixa(t,unidade){
    const tabela=[],frase=texto(t).replace(/\s+/g,' ');
    // A vírgula em “final 07, 2º ao 11º andar” separa dois critérios diferentes.
    const s=(unidade==='final'?frase.replace(/\d+\s*[º°ª]/g,'#'):frase.replace(/,\s*(?=\d+\s*[º°ª])/g,' · ')).replace(/[º°ª]/g,'');
    if(!s)return tabela;
    // A área depois de um final não faz parte da lista, mesmo sem separador.
    const semArea=s.replace(/\d+(?:[.,]\d+)?\s*m[²2]/g,'#');
    const m=unidade==='final'?semArea.match(/\bfina(?:l|is)\s*[:.\-]?\s*((?:\d{1,3}\b(?:\s*(?:e|a|ao|ate|,|\/|-)\s*(?=\d))?)+)/):
      s.match(/((?:\b\d{1,2}(?:\s*(?:e|a|ao|ate|,|\/|-)\s*(?=\d))?)+)\s*(?:andar(?:es)?|pav(?:imentos?)?\b)/);
    if(!m)return tabela;
    for(const r of m[1].matchAll(/(\d+)(?:\s*(?:ao?|ate|-)\s*(\d+))?/g)){
      const i=+r[1], f=+(r[2]||i);if(f<i||f-i>150)return [];
      for(let j=i;j<=f;j++)tabela.push(j);
    }
    return tabela;
  }
  // O identificador serve apenas para localizar o arquivo entre os que o link já pode mostrar.
  // Nenhuma URL vinda do campo de escolha é aberta.
  function chave(s){
    let a=2166136261,b=5381;
    for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c;}
    return [a,b].map(n=>(n>>>0).toString(16).padStart(8,'0')).join('');
  }
  function retirada(id,u){
    const ids=window.FortalAcervo?.retiradas?.[id];if(!ids||!u)return false;
    let hash=0; for(const c of String(u))hash=(Math.imul(hash,31)+c.charCodeAt(0))>>>0;
    return ids.includes(hash);
  }
  function fontes(id,P,i,material){
    const r=[];
    for(const p of arr(P?.plantas)){
      if(!p?.id||!P.pasta||!/^[\w.-]+$/.test(p.id))continue;
      const u='nex/'+P.pasta+p.id+'.jpg';
      r.push({...p,u,t:p.t||'Planta',fin:p.finais,central:true});
    }
    for(const f of arr(i?.fotos))if(f?.k==='planta'||/^\s*planta\b/i.test(f?.t))r.push(f);
    for(const f of arr(i?.plantas))if(f?.u)r.push(f);
    for(const f of arr(material||i?.material))if(f?.tipo==='planta'&&f.u)r.push(f);
    return r.filter(x=>!retirada(id,x.u)&&!(id==='nex-estacao-eucaliptos'&&(/(?:^|\/)t?p24\.jpg(?:\?|$)/i.test(x.u)||/studio\s*24\s*m/i.test(x.t))));
  }
  function comparar(id,P,i,material,u,interno){
    if(window.FortalAcervo?.separarFase?.includes(id))return [];
    const a=num(u.a), an=u.andar==='T'?0:/^\d+$/.test(String(u.andar))?+u.andar:null;
    const n=String(u.n), nu=n.toUpperCase().replace(/^[A-Z]{1,2}-/,'').replace(/[A-Z]$/,'').replace(/^0+(?=\d{3,}$)/,'');
    const fnum=an>0&&nu.startsWith(String(an))&&/^\d{1,2}$/.test(nu.slice(String(an).length))?+nu.slice(String(an).length):null;
    const rot=String(u.rot??'').trim(), fim=/^\d{1,3}$/.test(rot)?+rot:fnum;
    if(!(a>0)||P?.nota_planta_andar?.[String(an)]||(fnum!=null&&fim!==fnum))return [];
    const torreProjeto=({'cy-lis-moema-t3':'3','cy-casa-senses-apartments':'2','cy-aero-t1':'1','cy-aero-t2':'2'})[id]||id.match(/-t([0-9]+)$/)?.[1];
    const tr=texto(n).match(/^([a-z])-|^\d+([a-z])$/), bloco=torreProjeto||tr?.[1]||tr?.[2]||(/^(smart|infinity)$/.test(texto(u.cat))?texto(u.cat):'');
    const preferencia=tipo(u.tl), lista=new Map();
    const categoria=s=>texto(s).replace(/\bhis\s+([12])\b/g,'his$1').match(/\b(his1|his2|his|hmp|r2v|nr)\b/)?.[1];
    const cat=categoria(u.cat);
    const codRot=/^[0-9]{1,3}$/.test(rot);
    const casa=(a,b)=>a===b||a==='his'&&/^his[12]$/.test(b);
    for(const registro of fontes(id,P,i,material)){
      const regra=window.FortalAcervo?.ezRegras?.[id]?.[registro.u];
      const x=regra?{...registro,...regra}:registro;
      if(x.somenteProjeto||x.galeria)continue;
      if(regra){
        if(!codRot||an==null||an<1||!regra.fin?.includes(fim))continue;
        if(regra.porFinal&&!regra.porFinal[fim]?.some(([de,ate,m])=>an>=de&&an<=ate&&Math.abs(a-m)<1e-6))continue;
        if(regra.classeEZ==='residencial'&&!['his','his1','his2','hmp','r2v'].includes(cat))continue;
        if(regra.classeEZ&&regra.classeEZ!=='residencial'&&!casa(regra.classeEZ,cat))continue;
      }

      const src=url(x.u), t=String(x.t||'Planta').trim(), titulo=texto(t);
      if(!src||lista.has(src)||/\b(implantacao|pavimento tipo|planta do pavimento|andar tipo|planta do andar|lazer|estacionamento|garagem|terreo geral|fachada|decorado|implantacoes)\b/.test(titulo))continue;
      const fin=arr(x.fin).map(v=>/^\d{1,3}$/.test(String(v))?+v:NaN);
      const fins=faixa(t,'final'), andares=faixa(t,'andar'), plantaTipo=tipo(t);
      if(fin.some(v=>!Number.isFinite(v))||(/\bfina(?:l|is)\b/.test(titulo)&&!fins.length))continue;
      if((fin.length&&!fin.includes(fim))||(fins.length&&!fins.includes(fim)))continue;
      if(x.bl && texto(x.bl).replace(/-$/,'')!==bloco)continue;
      if(x.bl && !new RegExp('^[a-z0-9]+-?$').test(texto(x.bl)))continue;
      const classe=categoria(titulo);
      if(classe&&cat&&!casa(classe,cat))continue;
      if(/\b(?:duplex|triplex|cobertura)\b/.test(texto(u.tl))&&!['duplex','triplex','cobertura'].some(k=>texto(u.tl).includes(k)&&titulo.includes(k)))continue;
      const torres=titulo.match(/\b(?:torres?|blocos?)\s+((?:smart|infinity|[a-z]|\d+)\b(?:\s*(?:,|\/|\be\b)\s*(?:[a-z]|\d+)\b)*)/);
      if(/\b(?:torres?|blocos?)\b/.test(titulo)&&(!torres||!bloco||!torres[1].split(/\s*(?:,|\/|\be\b)\s*/).includes(bloco)))continue;
      const ad=texto(x.andares), fa=faixa(ad+' andares','andar');
      if((x.de!=null&&(an==null||an<+x.de))||(x.ate!=null&&(an==null||an>+x.ate))||
         (andares.length&&!andares.includes(an))||(fa.length&&!fa.includes(an)))continue;
      if(x.de==null&&ad&&/\d/.test(ad)&&!fa.length)continue;
      if(arr(x.tipos).length&&!x.tipos.some(v=>texto(v)===texto(u.tipo)))continue;
      if(preferencia&&plantaTipo&&preferencia!==plantaTipo)continue;
      if(/\b(?:loja|comercial|sala|office|conjunto|vaga)\b/.test(texto(u.tl))&&plantaTipo!=='comercial')continue;
      if(plantaTipo==='comercial'&&preferencia!=='comercial')continue;
      const uu=texto(u.tl), acess=/\b(pcd|pne|adaptad\w*|adaptavel|acessivel)\b/;
      if((u.pcd||acess.test(uu))&&!acess.test(titulo))continue;
      if(acess.test(titulo)&&!u.pcd&&!acess.test(uu))continue;
      if((u.gd||/garden/.test(uu))&&!/garden/.test(titulo))continue;
      if(['garden','duplex','triplex','cobertura'].some(k=>titulo.includes(k)&&!uu.includes(k)&&!(k==='garden'&&u.gd)))continue;
      if(titulo.includes('terreo')&&an!==0)continue;
      if(/\bpavimento\b/.test(titulo)&&!andares.length)continue;
      const suites=t=>t.match(/\b(\d)\s*suites?\b/)?.[1];
      if(suites(uu)&&suites(titulo)&&suites(uu)!==suites(titulo))continue;
      if(suites(uu)&&/^\d$/.test(plantaTipo)&&+plantaTipo<+suites(uu))continue;
      const das=arr(x.a).map(num).filter(v=>v>0), nominais=[...titulo.matchAll(/(\d+(?:[.,]\d+)?)\s*m[²2]/g)].map(v=>num(v[1]));
      const medidas=das.length?das:nominais;
      const semMedida=!medidas.length;
      if(interno){
        // Fotos do mesmo perfil, sem chave para seleção em proposta, link ou PDF.
        if(!codRot||an==null||an<=0||!preferencia||preferencia==='comercial'||(classe&&!cat)||
            /a partir|metragens diferentes|divergencia|pavimento do|preliminar|terreo|adaptad|duplex|triplex|cobertura|loft|kitnet|garden|acessivel|pcd|pne/.test(titulo)||
            /loft|kitnet|garden|duplex|triplex|cobertura|acessivel|pcd|pne/.test(uu)||u.gd||u.pcd)continue;
        if(x.areaEstrita||x.central||regra||id.startsWith('rev-'))continue;
        if(/\b(?:subsolo|\d+ss|finalxx|penthouse|uphouse)\b|\d\s+a\s+\d/.test(titulo)||
           (/\b(?:residencial|res)\b/.test(titulo)&&cat==='nr')||
           (suites(titulo)&&!suites(uu)&&!plantaTipo)||
           (/\b0?2\s+terracos/.test(titulo)&&!/\b0?2\s+terracos/.test(uu)))continue;
        if(semMedida){
          if(!plantaTipo||plantaTipo!==preferencia||an==null||fim!==fnum)continue;
        }else{
          if(!medidas.some(z=>Math.abs(z-a)<.005)||(nominais.length&&!nominais.some(z=>Math.abs(z-a)<.005)))continue;
          if(!plantaTipo&&nominais.length!==1)continue;
        }
        const motivo=semMedida?'Tipologia semelhante. A planta não informa a área.':'A metragem coincide. Falta confirmar o modelo da unidade.';
        lista.set(src,{src:origemCapa(src),t,motivo,interno:true,semMedida});
        continue;
      }
      if(semMedida&&!(torres && (fin.length||fins.length)&&plantaTipo&&preferencia===plantaTipo))continue;
      if(/a partir|metragens diferentes|pavimento do|divergencia/.test(titulo))continue;
      const faixaArea=titulo.match(/(\d+(?:[.,]\d+)?)\s*(?:m[²2]\s*)?(?:a|ate)\s*(\d+(?:[.,]\d+)?)\s*m[²2]/);
      if(faixaArea&&(!preferencia||preferencia!==plantaTipo||a<num(faixaArea[1])||a>num(faixaArea[2])))continue;
      const delta=Math.min(...medidas.map(b=>Math.abs(a-b)));
      const vinculo=!!(fin.length||fins.length||arr(x.tipos).length);
      if(x.areaEstrita&&(!preferencia||plantaTipo!==preferencia||semMedida||delta>1e-6||((fin.length||fins.length)&&!codRot)))continue;
      // Metragens decimais distintas não se tornam iguais por proximidade.
      if(!faixaArea&&!semMedida&&delta>=.005&&!medidas.some(v=>Number.isInteger(v)&&Math.abs(a-v)<1))continue;
      if(!vinculo&&(!preferencia||plantaTipo!==preferencia))continue;
      if(x.ilustrativa&&medidas.length&&medidas.every(m=>Math.abs(a-m)>.051)&&!vinculo)continue;
      if(/^rev-/.test(id)&&!rot&&fin.length)continue;
      
      if(!faixaArea&&nominais.length&&nominais.every(v=>Math.abs(v-a)>(Number.isInteger(v) ? .999 : .004999)))continue;
      const exata=!faixaArea&&!id.startsWith('rev-')&&vinculo&&(!bloco||!!torres||!!x.bl)&&(codRot||(!fin.length&&!fins.length&&arr(x.tipos).length>0))&&an!=null&&delta<.005&&(!classe||!!cat)&&!x.ilustrativa&&!/opcao|ampliad|referencia|ilustrativ/.test(titulo)&&medidas.length===1&&(!nominais.length||nominais.some(v=>Math.abs(a-v)<.005));
      const key='p1_'+chave(JSON.stringify([id,n,a,String(u.andar??''),fim,src,t,fin,x.bl,x.de,x.ate]));
      lista.set(src,{key,src:origemCapa(src),t,exata,origem:semMedida?'Metragem não informada na planta':faixaArea?'Faixa de áreas da tipologia. Confira o desenho individual.':x.fonte||'',central:x.central?x:null,vinculo});
    }
    let itens=[...lista.values()].sort((a,b)=>Number(b.exata)-Number(a.exata)||Number(b.vinculo)-Number(a.vinculo));
    if(itens.length>1)itens.forEach(o=>o.exata=false);
    return itens;
  }
  const opcoes=(id,P,i,material,u)=>comparar(id,P,i,material,u,false);
  function consulta(id,P,i,material,u){
    const imagens=fontes(id,P,i,material).filter(x=>url(x.u));
    const vazia=motivo=>({itens:[],motivo,acervo:!!imagens.length});
    if(!(num(u.a)>0))return vazia('Falta a área da unidade no espelho.');
    if(!imagens.length)return vazia('Sem desenho individual no acervo de imagens.');
    const itens=comparar(id,P,i,material,u,true).sort((a,b)=>+a.semMedida-+b.semMedida);
    if(itens.length)return {itens,motivo:itens[0].motivo,acervo:true};
    const medidas=imagens.map(x=>({x,ms:arr(x.a).map(num).concat([...texto(x.t).matchAll(/(\d+(?:[.,]\d+)?)\s*m[²2]/g)].map(v=>num(v[1]))).filter(m=>m>0)}));
    const iguais=medidas.filter(y=>y.ms.some(z=>Math.abs(z-num(u.a))<.005));
    const rot=String(u.rot??'');
    if(iguais.length){
      if(/^\d{1,3}$/.test(rot)&&iguais.every(({x})=>{
        const fs=arr(x.fin).map(Number),ft=faixa(x.t,'final');
        return (fs.length&&!fs.includes(+rot))||(ft.length&&!ft.includes(+rot));
      }))return vazia('O acervo tem a mesma área, mas os finais indicados são outros.');
      return vazia('A área consta no acervo. Confira torre, final, andar e tipologia no documento.');
    }
    return vazia(medidas.some(y=>y.ms.length)?'Nenhum modelo com a metragem exata foi identificado.':'O acervo não informa a metragem exata por unidade.');
  }
  const resolver=(lista,k)=>k?lista.find(x=>x.key===k)||null:lista.length===1&&lista[0].exata?lista[0]:null;
  // O serviço de redimensionamento às vezes recusa fotos válidas da Vitacon.
  function origemCapa(src){
    if(!/^https:\/\/(?:www\.)?vitacon\.com\.br\/_next\/image\/?\?/.test(src||''))return src;
    try{
      const raw=new URL(src).searchParams.get('url');
      if(/^https:\/\/(?:sitestorage2023\.blob\.core\.windows\.net\/site-wordpress|cdn-backend\.vitacon\.com\.br)\//i.test(raw||''))return url(raw)||src;
    }catch{}
    return src;
  }
  function reservas(p){
    if(!p)return [];
    const fotos=[...arr(p.fotos), ...arr(p.material).filter(f=>f?.tipo==='foto')];
    const boas=fotos.filter(f=>f&&f.k!=='planta'&&!/plant[ao]|mapa|logo|implant|localiza|croqui|tabela|folheto|assinatura|marca|quadro|diagrama|\.pdf/i.test([f.t,f.k,f.u].join(' '))&&
      /fachada|perspectiva|portaria|vista|entrada|piscina|rooftop|fitness|academia|sol[aá]rio|lazer|lounge|sal[aã]o|churras|jardim|terra[cç]o|hall|acesso|lobby|pra[cç]a|living|coworking/i.test(f.t||''));
    const ordem=f=>/fachada|vista externa|portaria/i.test(f.t)?0:1;
    return [...new Set(boas.sort((a,b)=>ordem(a)-ordem(b)).flatMap(f=>[f.th,f.u]).map(x=>origemCapa(url(x))).filter(Boolean))].slice(0,6);
  }
  // As páginas de cliente só usam imagens já liberadas no próprio projeto.
  function protegerCapa(im,p,extras=[]){
    const fontes=[...new Set([p?.capa,...extras,...reservas(p)].map(x=>origemCapa(url(x))).filter(Boolean))];
    const tentadas=new Set();
    im.referrerPolicy='no-referrer';
    im.addEventListener('error',ev=>{
      tentadas.add(im.src);
      const v=fontes.find(s=>!tentadas.has(s));if(!v)return;
      ev.stopImmediatePropagation();tentadas.add(v);im.removeAttribute('srcset');im.src=v;
    },true);
  }
  function complementar(id,i,interno=false){
    if(!i)return i;
    if(!interno&&['perdizes','rev-edge-itaim'].includes(id)){
      if(Array.isArray(i.material))i.material=i.material.filter(x=>x?.tipo!=='pdf'&&!/\.pdf(?:$|[?#])|book/i.test([x?.u,x?.t].join(' ')));
      delete i.book;delete i.material_oficial;
    }
    const m=window.FortalAcervo||{}, c=m.capas?.[id];
    for(const k of ['fotos','plantas','material'])if(Array.isArray(i[k])){
      if(m.retiradas?.[id])i[k]=i[k].filter(x=>!retirada(id,x?.u));
      if(m.separarFase?.includes(id))i[k]=i[k].filter(x=>k==='material'&&!['foto','planta'].includes(x?.tipo));
    }
    if(id==='cy-casa-senses-apartments'&&Array.isArray(i.fotos))i.fotos=i.fotos.filter(f=>f?.k==='planta'||/fl[oó]rida|torre 2/i.test(f?.t||''));
    if(c && (interno||!(c.interna||c.tipo==='portal'))){
      i.capa=c.u;i.capa_fonte=c.fonte;i.capa_titulo=c.t;
    }else if(m.corrigir?.includes(id))i.capa=null;
    i.capa=origemCapa(i.capa);
    const novas=arr(m.plantas?.[id]).filter(x=>interno||!x.galeria);
    if(novas.length){
      const atuais=arr(i.plantas), chaves=new Set(atuais.map(x=>x?.u+'|'+x?.t));
      i.plantas=atuais.concat(novas.filter(x=>!chaves.has(x.u+'|'+x.t)));
    }
    return i;
  }
  function capa(id,atual,interno=false){return complementar(id,{capa:atual},interno).capa;}
  window.FortalPlantas={retirada,origemCapa,reservas,protegerCapa,opcoes,consulta,resolver,url,tipo,complementar,capa};
})();
