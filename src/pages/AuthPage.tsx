import{useEffect,useState}from'react';
import{ArrowRight,Check,LockKeyhole,MessageCircle,MonitorUp,Radio,RefreshCw,Users}from'lucide-react';
import{loginWithGoogle}from'../services/auth';
import{BRAND_LOCKUP,BRAND_SYMBOL,SITE_BASE}from'../utils/assets';

function friendlyAuthError(error:unknown){const code=(error as{code?:string})?.code;const messages:Record<string,string>={'auth/popup-closed-by-user':'A janela do Google foi fechada antes de terminar.','auth/popup-blocked':'Permita a janela do Google e tente novamente.','auth/operation-not-allowed':'Habilite o provedor Google em Firebase Authentication → Sign-in method.','auth/unauthorized-domain':'Adicione omestre1321.github.io aos domínios autorizados do Firebase.','auth/network-request-failed':'Sem conexão com o Firebase. Confira sua internet.'};return code&&messages[code]?messages[code]:error instanceof Error?error.message:'Não foi possível entrar com Google. Tente novamente.';}

export function AuthPage({configured,profileError,onRetry}:{configured:boolean;profileError?:string;onRetry?:()=>void}){
  const[busy,setBusy]=useState(false);const[error,setError]=useState('');
  useEffect(()=>{setError(profileError||'');},[profileError]);
  async function google(){if(!configured){setError('O Firebase ainda não está configurado. Confira as variáveis VITE_FIREBASE_* do site.');return;}setBusy(true);setError('');try{await loginWithGoogle();}catch(issue){setError(friendlyAuthError(issue));}finally{setBusy(false);}}
  return <main className="auth-page">
    <section className="auth-story">
      <a className="brand-lockup" href={SITE_BASE} aria-label="Vorelio, início"><img src={BRAND_LOCKUP} alt="Vorelio"/></a>
      <div className="story-copy"><span className="eyebrow"><i/> ESPAÇOS PARA CONVERSAR E CRIAR</span><h1>O seu grupo,<br/><em>em sintonia.</em></h1><p>Um lugar próprio para comunidades que trocam ideias, compartilham o caminho e constroem coisas juntas.</p><div className="story-points"><span><MessageCircle/> Conversas com contexto</span><span><Users/> Sua comunidade, do seu jeito</span><span><MonitorUp/> Sua tela, na hora certa</span></div></div>
      <div className="story-scene" aria-hidden="true"><div className="scene-orbit scene-orbit-one"/><div className="scene-orbit scene-orbit-two"/><div className="scene-core"><img src={BRAND_SYMBOL} alt=""/></div><div className="scene-chip scene-chip-one"><span/> ao vivo agora</div><div className="scene-chip scene-chip-two"><Radio/> uma ideia compartilhada</div><div className="scene-dot scene-dot-one"/><div className="scene-dot scene-dot-two"/></div>
      <footer className="auth-footer"><span>Vorelio · converse sem perder o fio</span><span><LockKeyhole/> Privacidade por padrão</span></footer>
    </section>
    <section className="auth-panel-wrap"><div className="auth-panel">
      <div className="mobile-auth-brand"><img src={BRAND_LOCKUP} alt="Vorelio"/></div>
      <div className="auth-step-label">SUA COMUNIDADE, MAIS PERTO</div>
      <h2>Entre no seu espaço.</h2>
      <p className="auth-subtitle">Use sua conta Google para acessar suas comunidades Vorelio.</p>
      {!configured&&<div className="firebase-setup-note" role="status"><span>1</span><div><b>Conecte o projeto Firebase</b><small>As variáveis do app Web ainda não estão disponíveis no build desta página.</small></div></div>}
      {error&&<div className="auth-error" role="alert">{error}</div>}
      <button className="google-auth-button" type="button" onClick={()=>void google()} disabled={busy||!configured}>{busy?<span className="auth-spinner"/>:<span className="google-g" aria-hidden="true">G</span>}<span>{busy?'Conectando ao Google…':'Continuar com Google'}</span><ArrowRight size={15}/></button>
      {profileError&&onRetry&&<button className="profile-retry" type="button" onClick={onRetry}><RefreshCw size={13}/> Tentar carregar o perfil novamente</button>}
      <div className="google-only-note"><Check size={14}/> Login exclusivamente com Google; sem senha Vorelio.</div>
      <div className="auth-assurance"><LockKeyhole size={14}/> Sua identidade é protegida pelo Firebase Authentication.</div>
    </div><div className="auth-panel-corner">FEITO PARA ESTAR JUNTO <i/></div></section>
  </main>;
}
