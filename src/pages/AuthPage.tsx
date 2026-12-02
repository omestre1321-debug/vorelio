import{useEffect,useState,type FormEvent}from'react';
import{ArrowRight,Check,Chrome,LockKeyhole,MessageCircle,MonitorUp,Radio,Users}from'lucide-react';
import{login,loginWithGoogle,register}from'../services/auth';
import{BRAND_LOCKUP,BRAND_SYMBOL,SITE_BASE}from'../utils/assets';

function friendlyAuthError(error:unknown){const code=(error as{code?:string})?.code;const messages:Record<string,string>={'auth/email-already-in-use':'Já existe uma conta com esse e-mail.','auth/invalid-email':'Confira o formato do e-mail.','auth/weak-password':'Use uma senha com pelo menos 6 caracteres.','auth/invalid-credential':'E-mail ou senha não conferem.','auth/user-disabled':'Esta conta está desativada.','auth/popup-closed-by-user':'A janela do Google foi fechada antes de terminar.','auth/popup-blocked':'Permita a janela de login do Google e tente novamente.','auth/network-request-failed':'Sem conexão com o Firebase. Confira sua internet.','auth/operation-not-allowed':'Habilite este método de login em Firebase Console → Authentication → Sign-in method.','auth/unauthorized-domain':'Adicione o domínio do site em Firebase Authentication → Settings → Authorized domains.','permission-denied':'O Firestore recusou o perfil. Publique firestore.rules no Firebase Console e tente novamente.','firestore/permission-denied':'O Firestore recusou o perfil. Publique firestore.rules no Firebase Console e tente novamente.'};return code&&messages[code]?messages[code]:error instanceof Error?error.message:'Não foi possível continuar. Tente novamente.';}

export function AuthPage({configured,profileError}:{configured:boolean;profileError?:string}){
  const[mode,setMode]=useState<'login'|'register'>('login');const[name,setName]=useState('');const[email,setEmail]=useState('');const[password,setPassword]=useState('');const[busy,setBusy]=useState(false);const[error,setError]=useState('');
  useEffect(()=>{if(profileError)setError(profileError);},[profileError]);
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!configured){setError('Configure o Firebase no arquivo .env antes de criar a conta.');return;}setBusy(true);setError('');try{if(mode==='register')await register(email,password,name);else await login(email,password);}catch(issue){setError(friendlyAuthError(issue));}finally{setBusy(false);}}
  async function google(){if(!configured){setError('Configure o Firebase no arquivo .env antes de continuar.');return;}setBusy(true);setError('');try{await loginWithGoogle();}catch(issue){setError(friendlyAuthError(issue));}finally{setBusy(false);}}
  return <main className="auth-page">
    <section className="auth-story">
      <a className="brand-lockup" href={SITE_BASE} aria-label="Vorelio, início"><img src={BRAND_LOCKUP} alt="Vorelio"/></a>
      <div className="story-copy"><span className="eyebrow"><i/> ESPAÇOS PARA CONVERSAR E CRIAR</span><h1>O seu grupo,<br/><em>em sintonia.</em></h1><p>Um lugar próprio para comunidades que trocam ideias, compartilham o caminho e constroem coisas juntas.</p><div className="story-points"><span><MessageCircle/> Conversas com contexto</span><span><Users/> Sua comunidade, do seu jeito</span><span><MonitorUp/> Sua tela, na hora certa</span></div></div>
      <div className="story-scene" aria-hidden="true"><div className="scene-orbit scene-orbit-one"/><div className="scene-orbit scene-orbit-two"/><div className="scene-core"><img src={BRAND_SYMBOL} alt=""/></div><div className="scene-chip scene-chip-one"><span/> ao vivo agora</div><div className="scene-chip scene-chip-two"><Radio/> uma ideia compartilhada</div><div className="scene-dot scene-dot-one"/><div className="scene-dot scene-dot-two"/></div>
      <footer className="auth-footer"><span>Vorelio · converse sem perder o fio</span><span><LockKeyhole/> Privacidade por padrão</span></footer>
    </section>
    <section className="auth-panel-wrap"><div className="auth-panel">
      <div className="mobile-auth-brand"><img src={BRAND_LOCKUP} alt="Vorelio"/></div>
      <div className="auth-step-label">{mode==='login'?'BEM-VINDA DE VOLTA':'SEU ESPAÇO COMEÇA AQUI'}</div>
      <h2>{mode==='login'?'Entre no seu espaço.':'Crie sua conta.'}</h2>
      <p className="auth-subtitle">{mode==='login'?'Suas comunidades estão a um passo.':'Reúna as pessoas e dê início à conversa.'}</p>
      {!configured&&<div className="firebase-setup-note" role="status"><span>1</span><div><b>Conecte seu projeto Firebase</b><small>Copie <code>.env.example</code> para <code>.env</code> e preencha os dados do app Web.</small></div></div>}
      <button className="google-auth-button" type="button" onClick={()=>void google()} disabled={busy||!configured}><Chrome size={17}/><span>Continuar com Google</span><ArrowRight size={15}/></button>
      <div className="auth-divider"><span/> ou use seu e-mail <span/></div>
      <form className="auth-form" onSubmit={event=>void submit(event)}>
        {mode==='register'&&<label>Nome de exibição<input value={name} onChange={event=>setName(event.target.value)} autoComplete="name" minLength={2} maxLength={32} placeholder="Como as pessoas vão te chamar?" required/></label>}
        <label>E-mail<input type="email" value={email} onChange={event=>setEmail(event.target.value)} autoComplete="email" placeholder="voce@exemplo.com" required/></label>
        <label>Senha<input type="password" value={password} onChange={event=>setPassword(event.target.value)} autoComplete={mode==='login'?'current-password':'new-password'} minLength={6} maxLength={128} placeholder="Pelo menos 6 caracteres" required/></label>
        {error&&<p className="auth-error" role="alert">{error}</p>}
        <button className="auth-submit-button" type="submit" disabled={busy||!configured}>{busy?<span className="spinner"/>:mode==='register'?<Check size={16}/>:<LockKeyhole size={16}/>}<span>{busy?'Só um instante…':mode==='register'?'Criar minha conta':'Entrar com e-mail'}</span><ArrowRight size={16}/></button>
      </form>
      <p className="auth-switch">{mode==='login'?'Ainda não tem uma conta?':'Já faz parte da Vorelio?'} <button type="button" onClick={()=>{setMode(value=>value==='login'?'register':'login');setError('');}}>{mode==='login'?'Criar conta':'Entrar'}</button></p>
      <div className="auth-assurance"><Check size={14}/> Sua senha é gerenciada com segurança pelo Firebase Authentication.</div>
    </div><div className="auth-panel-corner">FEITO PARA ESTAR JUNTO <i/></div></section>
  </main>;
}
