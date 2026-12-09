import{useCallback,useEffect,useRef,useState}from'react';
import{onAuthStateChanged,type User as FirebaseUser}from'firebase/auth';
import{auth,firebaseReady}from'../firebase';
import{ensureProfile}from'../services/auth';
import type{UserProfile}from'../types/models';
const WAIT_LIMIT_MS=15000;
function withTimeout<T>(promise:Promise<T>,milliseconds:number):Promise<T>{return new Promise((resolve,reject)=>{const timer=window.setTimeout(()=>reject(new Error('vorelio-timeout')),milliseconds);promise.then(value=>{window.clearTimeout(timer);resolve(value);},error=>{window.clearTimeout(timer);reject(error);});});}
function profileFailure(error:unknown){const code=(error as{code?:string})?.code;if((error as{message?:string})?.message==='vorelio-timeout')return'Seu perfil demorou para carregar. Tente novamente.';if(code==='permission-denied')return'Não foi possível carregar seu perfil. Tente novamente mais tarde.';return'Não foi possível carregar seu perfil. Verifique sua conexão e tente novamente.';}
export function useAuth(){
  const[user,setUser]=useState<FirebaseUser|null>(null);const[profile,setProfile]=useState<UserProfile|null>(null);const[loading,setLoading]=useState(true);const[profileError,setProfileError]=useState('');const mounted=useRef(false);
  const loadProfile=useCallback(async(current:FirebaseUser)=>{setLoading(true);setProfileError('');try{const next=await withTimeout(ensureProfile(current),WAIT_LIMIT_MS);if(mounted.current)setProfile(next);}catch(error){if(mounted.current){setProfile(null);setProfileError(profileFailure(error));}}finally{if(mounted.current)setLoading(false);}},[]);
  useEffect(()=>{if(!firebaseReady||!auth){setLoading(false);return;}mounted.current=true;let settled=false;const authTimer=window.setTimeout(()=>{if(mounted.current&&!settled){setLoading(false);setProfileError('Não foi possível conectar agora. Verifique sua conexão e tente novamente.');}},WAIT_LIMIT_MS);const unsubscribe=onAuthStateChanged(auth,current=>{settled=true;window.clearTimeout(authTimer);if(!mounted.current)return;setUser(current);if(!current){setProfile(null);setProfileError('');setLoading(false);return;}void loadProfile(current);},()=>{settled=true;window.clearTimeout(authTimer);if(mounted.current){setLoading(false);setProfileError('Não foi possível conectar agora. Tente novamente.');}});return()=>{mounted.current=false;window.clearTimeout(authTimer);unsubscribe();};},[loadProfile]);
  const retryProfile=useCallback(()=>{if(user){void loadProfile(user);return;}setLoading(true);window.location.reload();},[user,loadProfile]);
  return{user,profile,setProfile,loading,profileError,configured:firebaseReady,retryProfile};
}
