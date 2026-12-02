import{useEffect,useState}from'react';
import{onAuthStateChanged,type User as FirebaseUser}from'firebase/auth';
import{auth,firebaseReady}from'../firebase';
import{ensureProfile}from'../services/auth';
import type{UserProfile}from'../types/models';

export function useAuth(){
  const[user,setUser]=useState<FirebaseUser|null>(null);const[profile,setProfile]=useState<UserProfile|null>(null);const[loading,setLoading]=useState(true);const[profileError,setProfileError]=useState('');
  useEffect(()=>{
    if(!firebaseReady||!auth){setLoading(false);return;}
    let active=true;
    const unsubscribe=onAuthStateChanged(auth,async current=>{
      if(!active)return;setUser(current);setProfileError('');
      if(!current){setProfile(null);setLoading(false);return;}
      setLoading(true);
      try{const next=await ensureProfile(current);if(active)setProfile(next);}
      catch{if(active){setProfile(null);setProfileError('A autenticação foi aceita, mas o Firestore não liberou o perfil. Publique firestore.rules e entre novamente.');}}
      finally{if(active)setLoading(false);}
    });
    return()=>{active=false;unsubscribe();};
  },[]);
  return{user,profile,setProfile,loading,profileError,configured:firebaseReady};
}
