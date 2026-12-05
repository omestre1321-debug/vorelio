import{useEffect,useState}from'react';
import{collection,doc,onSnapshot,orderBy,query}from'firebase/firestore';
import{requireFirebase}from'../firebase';
import{subscribePresence}from'./usePresence';
import{subscribeServerLinks}from'../services/servers';
import type{Category,Channel,Presence,Server,ServerMember,UserProfile}from'../types/models';

const INITIAL_LOAD_TIMEOUT=15000;

export function useServers(userId:string|undefined){
  const[servers,setServers]=useState<Server[]>([]);const[loading,setLoading]=useState(Boolean(userId));const[error,setError]=useState('');
  useEffect(()=>{
    if(!userId){setServers([]);setLoading(false);setError('');return;}
    let active=true;setLoading(true);setError('');
    const timer=window.setTimeout(()=>{if(active){setError('O Firestore demorou para carregar suas comunidades. Verifique a conexão e tente novamente.');setLoading(false);}},INITIAL_LOAD_TIMEOUT);
    const unsubscribe=subscribeServerLinks(userId,next=>{if(!active)return;window.clearTimeout(timer);setServers(next);setError('');setLoading(false);},message=>{if(!active)return;window.clearTimeout(timer);setError(message);setLoading(false);});
    return()=>{active=false;window.clearTimeout(timer);unsubscribe();};
  },[userId]);
  return{servers,loading,error,setServers};
}

export function useServerData(serverId:string|undefined){
  const[categories,setCategories]=useState<Category[]>([]);const[channels,setChannels]=useState<Channel[]>([]);const[members,setMembers]=useState<ServerMember[]>([]);const[loading,setLoading]=useState(Boolean(serverId));const[error,setError]=useState('');
  useEffect(()=>{
    if(!serverId){setCategories([]);setChannels([]);setMembers([]);setLoading(false);setError('');return;}
    const{db}=requireFirebase();setLoading(true);setError('');let firstCategories=false,firstChannels=false,firstMembers=false,active=true;const profileStops=new Map<string,()=>void>();const presenceStops=new Map<string,()=>void>();const presenceByUid=new Map<string,'online'|'offline'>();const profileByUid=new Map<string,UserProfile>();
    const finishIfReady=()=>{if(active&&firstCategories&&firstChannels&&firstMembers){window.clearTimeout(timer);setError('');setLoading(false);}};
    const timer=window.setTimeout(()=>{if(active){setError('Os dados desta comunidade demoraram para responder. Confira as regras e a conexão com o Firestore.');setLoading(false);}},INITIAL_LOAD_TIMEOUT);
    const updateMembers=(docs:ServerMember[])=>{if(active)setMembers(docs.map(member=>({...member,profile:profileByUid.get(member.uid),presence:presenceByUid.get(member.uid)??'offline'})));};
    const stopCategories=onSnapshot(query(collection(db,'servers',serverId,'categories'),orderBy('position','asc')),snapshot=>{if(!active)return;setCategories(snapshot.docs.map(item=>({id:item.id,...item.data()} as Category)));firstCategories=true;finishIfReady();},issue=>{if(active){window.clearTimeout(timer);setError(issue.message);setLoading(false);}});
    const stopChannels=onSnapshot(query(collection(db,'servers',serverId,'channels'),orderBy('position','asc')),snapshot=>{if(!active)return;setChannels(snapshot.docs.map(item=>({id:item.id,...item.data()} as Channel)));firstChannels=true;finishIfReady();},issue=>{if(active){window.clearTimeout(timer);setError(issue.message);setLoading(false);}});
    const stopMembers=onSnapshot(query(collection(db,'servers',serverId,'members'),orderBy('joinedAt','asc')),snapshot=>{
      if(!active)return;const docs=snapshot.docs.map(item=>item.data() as ServerMember);profileStops.forEach(stop=>stop());presenceStops.forEach(stop=>stop());profileStops.clear();presenceStops.clear();profileByUid.clear();presenceByUid.clear();
      for(const member of docs){
        const profileRef=doc(db,'users',member.uid);profileStops.set(member.uid,onSnapshot(profileRef,userDoc=>{if(!active)return;if(userDoc.exists()){const data=userDoc.data();profileByUid.set(member.uid,{uid:member.uid,displayName:String(data.displayName||'Pessoa'),avatarDataUrl:typeof data.avatarDataUrl==='string'?data.avatarDataUrl:null,status:(['online','idle','dnd','invisible'].includes(data.status)?data.status:'online') as Presence,customStatus:String(data.customStatus||'')});}updateMembers(docs);},()=>undefined));
        presenceStops.set(member.uid,subscribePresence(member.uid,state=>{presenceByUid.set(member.uid,state);updateMembers(docs);}));
      }
      updateMembers(docs);firstMembers=true;finishIfReady();
    },issue=>{if(active){window.clearTimeout(timer);setError(issue.message);setLoading(false);}});
    return()=>{active=false;window.clearTimeout(timer);stopCategories();stopChannels();stopMembers();profileStops.forEach(stop=>stop());presenceStops.forEach(stop=>stop());};
  },[serverId]);
  return{categories,channels,members,loading,error};
}
