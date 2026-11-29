import{useEffect,useRef}from'react';
import{onDisconnect,onValue,ref,serverTimestamp,set}from'firebase/database';
import{realtimeDb,requireFirebase}from'../firebase';
import type{Presence}from'../types/models';

export function usePresence(uid:string|undefined,status:Presence|undefined){
  const currentStatus=useRef<Presence>(status??'online');const connected=useRef(false);const statusRef=useRef<ReturnType<typeof ref>|null>(null);
  currentStatus.current=status??'online';
  useEffect(()=>{
    if(!uid||!realtimeDb)return;
    const connectionRef=ref(realtimeDb,'.info/connected');const userStatusRef=ref(realtimeDb,`status/${uid}`);statusRef.current=userStatusRef;
    const unsubscribe=onValue(connectionRef,async snapshot=>{
      connected.current=snapshot.val()===true;if(!connected.current)return;
      try{await onDisconnect(userStatusRef).set({state:'offline',lastChanged:serverTimestamp()});await set(userStatusRef,{state:currentStatus.current==='invisible'?'offline':'online',lastChanged:serverTimestamp()});}
      catch{ /* RTDB presence is best-effort; onDisconnect repairs a dropped connection. */ }
    });
    return()=>{unsubscribe();connected.current=false;void set(userStatusRef,{state:'offline',lastChanged:serverTimestamp()}).catch(()=>undefined);};
  },[uid]);
  useEffect(()=>{const userStatusRef=statusRef.current;if(!connected.current||!userStatusRef||!realtimeDb)return;void set(userStatusRef,{state:status==='invisible'?'offline':'online',lastChanged:serverTimestamp()}).catch(()=>undefined);},[status]);
}

export function subscribePresence(uid:string,next:(state:'online'|'offline')=>void){const{realtimeDb}=requireFirebase();return onValue(ref(realtimeDb,`status/${uid}`),snapshot=>next(snapshot.val()?.state==='online'?'online':'offline'));}
