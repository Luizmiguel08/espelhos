/* Vínculo com o Gênio · nenhum código é salvo no armazenamento do navegador. */
'use strict';
(function(root){
  const data=s=>typeof s==='string'?Date.parse(s):NaN;
  const hora=t=>new Date(t).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'});
  const momento=t=>new Date(t).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const normalizar=v=>{
    const n=String(v||'').replace(/[ ()+-]/g,'');
    return /^55[1-9]\d9\d{8}$/.test(n)?n:'';
  };
  function instalar(ctx){
    const {S,dono,rpc,esc,acoes,copiar}=ctx;
    let sessao=null, timer;
    const ultimaTela=new WeakMap();
    const tela=()=>!!S.cod && location.hash==='#/enviadas' && document.visibilityState!=='hidden';
    const atual=s=>!!s && sessao===s && !!S.cod && S.geracao===s.g && s.cod===S.cod && s.d===dono();
    const numero=()=>atual(sessao)?sessao.wa:'';
    function limpar(){
      clearTimeout(timer);
      if(sessao)sessao.codigo='';
      sessao=null;
      const box=document.getElementById('en-genio');if(box)box.innerHTML='';
    }
    function pintar(){
      const box=document.getElementById('en-genio');
      if(!box||!tela())return;
      const h=html();
      if(ultimaTela.get(box)===h&&box.innerHTML)return;
      const aberto=box.querySelector('details')?.open;
      box.innerHTML=h;ultimaTela.set(box,h);
      if(aberto){const ajuda=box.querySelector('details');if(ajuda)ajuda.open=true;}
    }
    const btn=(id,texto,pri=false)=>'<button type="button" class="btn btn-peq'+(pri?' btn-pri':'')+'" data-acao="'+id+'">'+texto+'</button>';
    const zap=(wa,txt,rot,pri)=>'<a class="btn btn-peq'+(pri?' btn-pri':'')+'" href="https://wa.me/'+wa+'?text='+encodeURIComponent(txt)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'+ctx.icone+rot+'</a>';
    function html(){
      const s=atual(sessao)?sessao:null;
      const pendente=!!s?.ate, codigo=s?.codigo, wa=s?.wa;
      const pergunta='Meu app está ligado?';
      const acao=(txt,id,rot,pri)=>wa?zap(wa,txt,rot,pri):btn('en-g'+id,'Copiar “'+txt+'”',pri);
      let etapa='',corpo='',barra='',aviso=s?.aviso||'';
      if(!s||(!s.lido&&!aviso)){
        etapa='Conferindo';corpo='Consultando o vínculo deste aparelho…';
      }else if(!s.lido){
        etapa='Sem confirmação';barra=btn('en-gverificar','Tentar novamente',true);
      }else if(s.gerando){
        etapa='Preparando';corpo='Gerando a mensagem de vínculo…';
      }else if(pendente){
        const aberta=s.limite>Date.now();
        etapa=aberta?'Aguardando confirmação':'Verificando validade';
        if(codigo&&aberta){
          const texto='ligar app '+codigo;
          corpo=(wa?'Abra o WhatsApp e toque em <b>Enviar</b> na conversa do Gênio.':'Copie a mensagem e envie somente na conversa privada do Gênio Copiloto.')+
            ' Aguarde a resposta e volte aqui. Envie até <b>'+hora(s.ate)+'</b> (Brasília).'+
            '<span class="en-cod" dir="ltr">'+esc(texto)+'</span>';
          barra=(wa?zap(wa,texto,'Abrir WhatsApp',true):'')+btn('en-gcopiar','Copiar mensagem',!wa);
        }else if(aberta){
          corpo='Há um pedido em aberto até '+hora(s.ate)+' (Brasília). Se já mandou a mensagem, verifique a resposta. Se perdeu o código, gere outro.';
          barra=btn('en-gnovo','Gerar outro código');
        }else corpo='O prazo terminou. Confira se o Gênio recebeu sua mensagem a tempo.';
        barra+=btn('en-gverificar','Já enviei · verificar',!codigo||!aberta);
      }else if(s.confirmado){
        etapa=s.recente?'Confirmado':'Última confirmação';
        corpo='Vínculo confirmado em '+momento(s.confirmado)+' (Brasília). '+
          (s.movidos>0?(s.movidos===1?'Um link anterior foi trazido para cá. ':s.movidos+' links anteriores vieram para cá. '):'')+
          'Para conferir a conexão atual, pergunte ao Gênio pelo WhatsApp.';
        barra=acao('Retomar hoje','retomar','Retomar hoje',true)+acao(pergunta,'status','Verificar no WhatsApp')+btn('en-genio','Ligar de novo');
      }else{
        etapa='Sem confirmação recente';
        corpo='Receba aqui os links que o Gênio envia e veja quando o cliente abrir. Para começar, use o WhatsApp cadastrado no modo corretor.';
        barra=btn('en-genio','Ligar ao Gênio',true)+acao(pergunta,'status','Verificar no WhatsApp');
      }
      const contato=wa?' · final '+wa.slice(-4):'';
      return '<section class="e35-bloco genio35'+(s?.confirmado&&!pendente&&!s.gerando?' g35-ok':'')+'" aria-labelledby="en-g-t"><div class="e35-cab"><h2 class="t-2" id="en-g-t">Gênio no WhatsApp</h2>'+
        '<span class="g35-estado" role="status">'+etapa+'</span></div>'+
        (corpo?'<p class="nota">'+corpo+'</p>':'')+
        (aviso?'<p class="g35-aviso" role="status">'+esc(aviso)+'</p>':'')+
        (barra?'<div class="e35-barra">'+barra+'</div>':'')+
        (s?.lido&&!s.gerando?'<details><summary>Como conectar'+contato+'</summary><p class="nota">Converse diretamente com o Gênio Copiloto. No primeiro acesso, leia o pedido de consentimento e siga as orientações para entrar no modo corretor. Depois, envie a mensagem de vínculo sozinha, sem encaminhar. Ela vale 15 minutos. Não compartilhe o código em grupos.</p><p class="nota">Aguarde a resposta a cada comando. Pergunte “Meu app está ligado?” e depois envie “Retomar hoje”. Se mudou de navegador ou de aparelho, faça um novo vínculo.</p></details>':'')+
        '</section>';
    }
    function agendar(s){
      clearTimeout(timer);
      if(!atual(s)||!s.ate||!tela()||s.gerando)return;
      const restante=s.limite-Date.now();
      if(restante<=0 && s.aviso)return;
      const ms=Math.min(Math.max(400,restante+100),s.aviso?10000:s.n++<12?3500:8000);
      timer=setTimeout(()=>{if(atual(s)&&tela())conferir();},ms);
    }
    function aplicar(s,r,porCodigo){
      const agora=data(r?.agora),conf=data(r?.confirmado_em),exp=data(r?.expira_em);
      const esperando=!!s.ate;
      if(r?.ok!==true||!Number.isFinite(agora))throw Error('resposta');
      if(porCodigo){
        if(typeof r.usado!=='boolean'||typeof r.expirado!=='boolean'||(r.usado&&r.expirado))throw Error('resposta');
        if((!r.usado&&r.confirmado_em!=null)||(r.usado&&!(conf>0&&conf<=agora)))throw Error('confirmacao');
        if(!r.usado&&!r.expirado&&!(exp>agora))throw Error('validade');
      }else{
        if((r.confirmado_em!=null&&!(conf>0&&conf<=agora))||(r.expira_em!=null&&!Number.isFinite(exp)))throw Error('resumo');
        s.wa=normalizar(r.whats);
      }
      const pendente=porCodigo?!r.usado&&!r.expirado:exp>agora;
      const acabou=porCodigo?r.expirado:esperando&&!pendente&&!(conf>0&&conf!==s.confirmado);
      s.lido=true;s.aviso='';
      if(pendente){
        s.ate=exp;s.limite=Date.now()+Math.max(0,exp-agora);
        if(!porCodigo)s.confirmado=conf||0;
        return;
      }
      const novo=conf>0&&conf!==s.confirmado;
      s.ate=0;s.codigo='';s.limite=0;
      if(!porCodigo||r.usado)s.confirmado=conf||0;
      if(acabou)s.aviso='O código venceu. Gere outro para tentar de novo.';
      if(esperando && !acabou && (novo||r.usado===true)){
        s.recente=true;
        s.movidos=Number.isSafeInteger(r.movidos)?r.movidos:0;
        ctx.atualizar();
      }
    }
    function conferir(manual=false){
      const s=sessao;
      if(!atual(s)||s.gerando||!tela())return;
      if(s.req)return s.req;
      clearTimeout(timer);
      const codigo=s.codigo;
      const consulta=async()=>{
        try{
          const r=await rpc('vinculo_status',{p_codigo:s.cod,p_dono:s.d,p_vinculo:codigo||'-app-353'},10000);
          if(!atual(s))return;
          if(codigo&&r?.ok===false){
            s.codigo='';s.ate=0;s.aviso='Código indisponível. Gere um novo para continuar.';
          }else{
            aplicar(s,r,!!codigo);
            if(manual&&s.ate)s.aviso='Ainda não chegou a confirmação. Aguarde a resposta do Gênio no WhatsApp.';
          }
        }catch(e){
          if(!atual(s)||ctx.invalido(e))return;
          s.aviso='Não foi possível confirmar agora. Confira a conexão e tente novamente.';
        }finally{
          if(atual(s)){s.req=null;pintar();agendar(s);}
        }
      };
      return s.req=consulta();
    }
    function abrir(){
      if(!tela())return;
      if(!atual(sessao)){
        limpar();
        sessao={d:dono(),cod:S.cod,g:S.geracao,wa:'',codigo:'',ate:0,confirmado:0,n:0};
        if(!atual(sessao)){
          sessao=null;
          const box=document.getElementById('en-genio');
          if(box)box.innerHTML='<p class="nota">Permita salvar dados neste navegador para ligar o aparelho ao Gênio.</p>';
          return;
        }
      }
      pintar();
      return conferir();
    }
    async function gerar(novo=false){
      const s=sessao;
      if(!atual(s)||!tela()||!s.lido||s.gerando||s.req||s.codigo||(s.ate&&!novo))return;
      clearTimeout(timer);
      s.gerando=true;s.aviso='';pintar();
      try{
        const ep=await ctx.endpoint();
        if(!atual(s)||!tela())return;
        const r=await rpc('vinculo_criar',{p_codigo:s.cod,p_dono:s.d,p_endpoint:ep||null});
        if(!atual(s))return;
        const ate=data(r?.expira_em),origem=data(r?.agora);
        if(r?.ok!==true||typeof r.codigo!=='string'||!/^[a-zA-Z0-9]{6}$/.test(r.codigo)||!Number.isFinite(ate))throw Error('codigo');
        const prazo=Number.isFinite(origem)?Math.min(900000,ate-origem):900000;
        if(!(prazo>0))throw Error('validade');
        s.codigo=r.codigo;s.ate=ate;s.limite=Date.now()+prazo;s.n=0;s.recente=false;
        s.wa=s.wa||normalizar(r.whats);
      }catch(e){
        if(!atual(s)||ctx.invalido(e))return;
        s.aviso=/limite_vinculos/.test(e?.body||'')?'Limite de códigos atingido. Tente mais tarde.':'Não consegui gerar a mensagem. Confira a conexão e tente novamente.';
      }finally{
        if(atual(s)){s.gerando=false;pintar();agendar(s);}
      }
    }
    acoes['en-genio']=()=>gerar();
    acoes['en-gnovo']=()=>gerar(true);
    acoes['en-gverificar']=()=>conferir(true);
    acoes['en-gcopiar']=()=>{
      const s=sessao;
      if(atual(s)&&s.codigo && Date.now()<s.limite)return copiar('ligar app '+s.codigo,'Cole na conversa privada do Gênio.');
      return conferir(true);
    };
    acoes['en-gretomar']=()=>copiar('Retomar hoje');
    acoes['en-gstatus']=()=>copiar('Meu app está ligado?');
    function voltar(){if(tela())abrir();}
    document.addEventListener('visibilitychange',voltar);
    root.addEventListener('pageshow',voltar);
    root.addEventListener('online',voltar);
    return {abrir,limpar,html,numero,conferir};
  }
  root.EspelhosGenio={instalar};
})(window);
