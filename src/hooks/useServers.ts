import{useEffect,useState}from'react';
import{collection,doc,onSnapshot,orderBy,query}from'firebase/firestore';
import{requireFirebase}from'../firebase';
import{subscribePresence}from'./usePresence';
import{subscribeServerLinks}from'../services/servers';
import type{Category,Channel,Presence,Server,ServerMember,UserProfile}from'../types/models';

export function useServers(userId:string|undefined){
  const[servers,setServers]=useState<Server[]>([]);const[loading,setLoading]=useState(Boolean(userId));const[error,setError]=useState('');
  useEffect(()=>{if(!userId){setServers([]);setLoading(false);return;}setLoading(true);setError('');return subscribeServerLinks(userId,next=>{setServers(next);setLoading(false);},message=>{setError(message);setLoading(false);});},[userId]);
  return{servers,loading,error,setServers};
}

export function useServerData(serverId:string|undefined){
  const[categories,setCategories]=useState<Category[]>([]);const[channels,setChannels]=useState<Channel[]>([]);const[members,setMembers]=useState<ServerMember[]>([]);const[loading,setLoading]=useState(Boolean(serverId));const[error,setError]=useState('');
  useEffect(()=>{
    if(!serverId){setCategories([]);setChannels([]);setMembers([]);setLoading(false);return;}
    const{db}=requireFirebase();setLoading(true);setError('');let firstCategories=false,firstChannels=false,firstMembers=false,active=true;const profileStops=new Map<string,()=>void>();const presenceStops=new Map<string,()=>void>();const presenceByUid=new Map<string,'online'|'offline'>();const profileByUid=new Map<string,UserProfile>();
    const updateMembers=(docs:ServerMember[])=>{if(active)setMembers(docs.map(member=>({...member,profile:profileByUid.get(member.uid),presence:presenceByUid.get(member.uid)??'offline'})));};
    const stopCategories=onSnapshot(query(collection(db,'servers',serverId,'categories'),orderBy('position','asc')),snapshot=>{if(!active)return;setCategories(snapshot.docs.map(item=>({id:item.id,...item.data()} as Category)));firstCategories=true;if(firstChannels&&firstMembers)setLoading(false);},issue=>{if(active){setError(issue.message);setLoading(false);}});
    const stopChannels=onSnapshot(query(collection(db,'servers',serverId,'channels'),orderBy('position','asc')),snapshot=>{if(!active)return;setChannels(snapshot.docs.map(item=>({id:item.id,...item.data()} as Channel)));firstChannels=true;if(firstCategories&&firstMembers)setLoading(false);},issue=>{if(active){setError(issue.message);setLoading(false);}});
    const stopMembers=onSnapshot(query(collection(db,'servers',serverId,'members'),orderBy('joinedAt','asc')),snapshot=>{
      if(!active)return;const docs=snapshot.docs.map(item=>item.data() as ServerMember);profileStops.forEach(stop=>stop());presenceStops.forEach(stop=>stop());profileStops.clear();presenceStops.clear();profileByUid.clear();presenceByUid.clear();
      for(const member of docs){
        const profileRef=doc(db,'users',member.uid);profileStops.set(member.uid,onSnapshot(profileRef,userDoc=>{if(!active)return;if(userDoc.exists()){const data=userDoc.data();profileByUid.set(member.uid,{uid:member.uid,displayName:String(data.displayName||'Pessoa'),avatarDataUrl:typeof data.avatarDataUrl==='string'?data.avatarDataUrl:null,status:(['online','idle','dnd','invisible'].includes(data.status)?data.status:'online') as Presence,customStatus:String(data.customStatus||'')});}updateMembers(docs);},()=>undefined));
        presenceStops.set(member.uid,subscribePresence(member.uid,state=>{presenceByUid.set(member.uid,state);updateMembers(docs);}));
      }
      updateMembers(docs);firstMembers=true;if(firstCategories&&firstChannels)setLoading(false);
    },issue=>{if(active){setError(issue.message);setLoading(false);}});
    return()=>{active=false;stopCategories();stopChannels();stopMembers();profileStops.forEach(stop=>stop());presenceStops.forEach(stop=>stop());};
  },[serverId]);
  return{categories,channels,members,loading,error};
}
