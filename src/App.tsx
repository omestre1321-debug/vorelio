import{useState}from'react';
import{BRAND_SYMBOL}from'./utils/assets';
import{CircleHelp}from'lucide-react';
import{AuthPage}from'./pages/AuthPage';
import{Workspace}from'./components/Workspace';
import{useAuth}from'./hooks/useAuth';
import{usePresence}from'./hooks/usePresence';
import{logout,saveProfile}from'./services/auth';
import type{Presence}from'./types/models';

export default function App(){
  const{user,profile,setProfile,loading,profileError,configured,retryProfile}=useAuth();const[globalError,setGlobalError]=useState('');
  usePresence(user?.uid,profile?.status);
  async function updateProfile(changes:{displayName?:string;avatarDataUrl?:string|null;status?:Presence;customStatus?:string}){if(!user||!profile)return;try{await saveProfile(user.uid,changes);setProfile({...profile,...changes});}catch(error){setGlobalError(error instanceof Error?error.message:'Não foi possível salvar o perfil.');}}
  async function signOut(){try{await logout();setGlobalError('');}catch{setGlobalError('Não foi possível encerrar a sessão.');}}
  if(loading)return <main className="loading-screen"><img src={BRAND_SYMBOL} alt=""/><div className="loading-spinner"/><p>Preparando seu espaço…</p></main>;
  if(!user||!profile)return <AuthPage configured={configured} profileError={profileError} onRetry={retryProfile}/>;
  return <><Workspace userId={user.uid} profile={profile} onUpdateProfile={updateProfile} onLogout={()=>void signOut()} profileError={profileError}/>{globalError&&<div className="global-alert" role="alert"><CircleHelp size={16}/>{globalError}<button onClick={()=>setGlobalError('')} aria-label="Fechar aviso">×</button></div>}</>;
}
