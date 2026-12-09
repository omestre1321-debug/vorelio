import{
  collection,deleteDoc,doc,documentId,getDoc,getDocs,increment,limit,onSnapshot,orderBy,query,runTransaction,
  serverTimestamp,setDoc,startAfter,updateDoc,where,writeBatch,type DocumentData,
  type Query,type QueryDocumentSnapshot
}from'firebase/firestore';
import{requireFirebase}from'../firebase';
import type{Channel,ChannelType,Category,Invite,Server}from'../types/models';

export async function createServer(ownerId:string,name:string,description='',iconDataUrl:string|null=null){
  const{db}=requireFirebase();const serverRef=doc(collection(db,'servers'));const memberRef=doc(db,'servers',serverRef.id,'members',ownerId);const linkRef=doc(db,'users',ownerId,'serverLinks',serverRef.id);const categoryRef=doc(collection(db,'servers',serverRef.id,'categories'));const textRef=doc(collection(db,'servers',serverRef.id,'channels'));const voiceRef=doc(collection(db,'servers',serverRef.id,'channels'));
  const batch=writeBatch(db);batch.set(serverRef,{name:name.trim(),description:description.trim(),iconDataUrl,ownerId,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});batch.set(memberRef,{uid:ownerId,role:'owner',joinedAt:serverTimestamp()});batch.set(linkRef,{serverId:serverRef.id,role:'owner',joinedAt:serverTimestamp()});batch.set(categoryRef,{name:'COMECE AQUI',position:0,createdAt:serverTimestamp()});batch.set(textRef,{name:'geral',type:'text',categoryId:categoryRef.id,position:0,permissions:{},createdAt:serverTimestamp()});batch.set(voiceRef,{name:'sala-de-voz',type:'voice',categoryId:categoryRef.id,position:1,permissions:{},createdAt:serverTimestamp()});await batch.commit();return serverRef.id;
}

export function subscribeServerLinks(userId:string,onChange:(servers:Server[])=>void,onError:(message:string)=>void){
  const{db}=requireFirebase();const links=query(collection(db,'users',userId,'serverLinks'),orderBy('joinedAt','asc'));let childUnsubscribes:(()=>void)[]=[];const known=new Map<string,Server>();
  const stop=onSnapshot(links,snapshot=>{
    childUnsubscribes.forEach(unsubscribe=>unsubscribe());childUnsubscribes=[];const ids=snapshot.docs.map(item=>item.id);for(const id of known.keys())if(!ids.includes(id))known.delete(id);
    if(!ids.length){onChange([]);return;}
    childUnsubscribes=snapshot.docs.map(link=>onSnapshot(doc(db,'servers',link.id),serverDoc=>{if(serverDoc.exists())known.set(link.id,{id:serverDoc.id,...serverDoc.data(),role:link.data().role} as Server);else known.delete(link.id);onChange(ids.flatMap(id=>known.has(id)?[known.get(id)!]:[]));},issue=>onError(issue.message||'Não foi possível carregar o servidor.')));
  },issue=>onError(issue.message||'Não foi possível carregar seus servidores.'));
  return()=>{stop();childUnsubscribes.forEach(unsubscribe=>unsubscribe());};
}

export async function createInvite(serverId:string,creatorId:string,maxUses=100,expiresInHours=168){
  if(!Number.isInteger(maxUses)||maxUses<1||maxUses>100)throw new Error('Escolha entre 1 e 100 usos.');
  if(!Number.isFinite(expiresInHours)||expiresInHours<1||expiresInHours>720)throw new Error('Escolha uma validade entre 1 hora e 30 dias.');
  const{db}=requireFirebase();const server=await getDoc(doc(db,'servers',serverId));if(!server.exists())throw new Error('Esta comunidade não está disponível.');const serverData=server.data();const bytes=crypto.getRandomValues(new Uint8Array(24));const code=[...bytes].map(value=>value.toString(16).padStart(2,'0')).join('');const inviteRef=doc(db,'invites',code);const expiresAt=new Date(Date.now()+expiresInHours*3600000);await setDoc(inviteRef,{serverId,serverName:String(serverData.name),serverDescription:String(serverData.description||''),serverIconDataUrl:typeof serverData.iconDataUrl==='string'?serverData.iconDataUrl:null,createdBy:creatorId,createdAt:serverTimestamp(),expiresAt,useCount:0,maxUses});return{code,url:`${location.origin}${import.meta.env.BASE_URL}convite/${code}`,expiresAt};
}
export async function getInviteByCode(code:string){const{db}=requireFirebase();const snapshot=await getDoc(doc(db,'invites',code));if(!snapshot.exists())return null;const data=snapshot.data();if(typeof data.serverId!=='string'||!data.expiresAt||data.expiresAt.toMillis()<=Date.now()||Number(data.useCount)>=Number(data.maxUses))return null;return{code,serverId:data.serverId,serverName:String(data.serverName||'Comunidade'),description:String(data.serverDescription||''),serverIconDataUrl:typeof data.serverIconDataUrl==='string'?data.serverIconDataUrl:null,useCount:Number(data.useCount),maxUses:Number(data.maxUses),expiresAt:data.expiresAt.toDate()};}
export async function getInvite(serverId:string,code:string){const{db}=requireFirebase();const snapshot=await getDoc(doc(db,'servers',serverId,'invites',code));if(!snapshot.exists())return getInviteByCode(code);const data=snapshot.data();if(data.serverId!==serverId||data.expiresAt.toMillis()<=Date.now()||data.useCount>=data.maxUses)return null;return{code,serverId,serverName:String(data.serverName||'Comunidade'),description:String(data.serverDescription||''),serverIconDataUrl:typeof data.serverIconDataUrl==='string'?data.serverIconDataUrl:null,useCount:Number(data.useCount),maxUses:Number(data.maxUses),expiresAt:data.expiresAt.toDate()};}
export function subscribeServerInvites(serverId:string,onChange:(invites:Invite[])=>void,onError:(issue:Error)=>void){const{db}=requireFirebase();let globalInvites:Invite[]=[];let legacyInvites:Invite[]=[];const publish=()=>onChange([...globalInvites,...legacyInvites].sort((a,b)=>(b.createdAt?.toMillis?.()??0)-(a.createdAt?.toMillis?.()??0)));const stopGlobal=onSnapshot(query(collection(db,'invites'),where('serverId','==',serverId),orderBy('createdAt','desc')),snapshot=>{globalInvites=snapshot.docs.map(item=>({code:item.id,...item.data(),legacy:false} as Invite));publish();},onError);const stopLegacy=onSnapshot(query(collection(db,'servers',serverId,'invites'),orderBy('createdAt','desc')),snapshot=>{legacyInvites=snapshot.docs.map(item=>({code:item.id,...item.data(),legacy:true} as Invite));publish();},onError);return()=>{stopGlobal();stopLegacy();};}
export async function revokeInvite(code:string,serverId?:string,legacy=false){const{db}=requireFirebase();await deleteDoc(legacy&&serverId?doc(db,'servers',serverId,'invites',code):doc(db,'invites',code));}
export async function acceptInvite(userId:string,serverId:string,code:string){
  const{db}=requireFirebase();const globalInviteRef=doc(db,'invites',code);const legacyInviteRef=doc(db,'servers',serverId,'invites',code);const memberRef=doc(db,'servers',serverId,'members',userId);const linkRef=doc(db,'users',userId,'serverLinks',serverId);
  const banRef=doc(db,'servers',serverId,'bans',userId);
  return runTransaction(db,async transaction=>{const[globalInvite,legacyInvite,member,ban]=await Promise.all([transaction.get(globalInviteRef),transaction.get(legacyInviteRef),transaction.get(memberRef),transaction.get(banRef)]);const invite=globalInvite.exists()?globalInvite:legacyInvite;const inviteRef=globalInvite.exists()?globalInviteRef:legacyInviteRef;if(!invite.exists()||invite.data().serverId!==serverId)throw new Error('Este convite não está disponível.');if(ban.exists())throw new Error('Você não pode entrar nesta comunidade.');if(member.exists())return false;const data=invite.data();if(data.expiresAt.toMillis()<=Date.now()||data.useCount>=data.maxUses)throw new Error('Este convite expirou ou atingiu o limite de pessoas.');transaction.update(inviteRef,{useCount:increment(1)});transaction.set(memberRef,{uid:userId,role:'member',joinedAt:serverTimestamp(),inviteCode:code});transaction.set(linkRef,{serverId,role:'member',joinedAt:serverTimestamp()});return true;});
}
export async function renameServer(serverId:string,changes:{name?:string;description?:string;iconDataUrl?:string|null}){const{db}=requireFirebase();await updateDoc(doc(db,'servers',serverId),{...changes,updatedAt:serverTimestamp()});}
export async function createCategory(serverId:string,name:string,position:number){const{db}=requireFirebase();const reference=doc(collection(db,'servers',serverId,'categories'));await setDoc(reference,{name:name.trim(),position,createdAt:serverTimestamp()});return reference.id;}
export async function updateCategory(serverId:string,categoryId:string,changes:Partial<Pick<Category,'name'|'position'>>){const{db}=requireFirebase();await updateDoc(doc(db,'servers',serverId,'categories',categoryId),changes);}
export async function deleteCategory(serverId:string,categoryId:string){const{db}=requireFirebase();const channels=await getDocs(query(collection(db,'servers',serverId,'channels'),where('categoryId','==',categoryId)));for(const group of chunk(channels.docs,400)){const batch=writeBatch(db);group.forEach(channel=>batch.update(channel.ref,{categoryId:null}));await batch.commit();}await deleteDoc(doc(db,'servers',serverId,'categories',categoryId));}
export async function createChannel(serverId:string,input:{name:string;type:ChannelType;categoryId:string|null;position:number}){const{db}=requireFirebase();const reference=doc(collection(db,'servers',serverId,'channels'));await setDoc(reference,{name:slugify(input.name),type:input.type,categoryId:input.categoryId,position:input.position,permissions:{},createdAt:serverTimestamp()});return reference.id;}
export async function updateChannel(serverId:string,channelId:string,changes:Partial<Pick<Channel,'name'|'categoryId'|'position'|'permissions'>>){const{db}=requireFirebase();const normalized={...changes,...(changes.name?{name:slugify(changes.name)}:{})};await updateDoc(doc(db,'servers',serverId,'channels',channelId),normalized);}
export async function reorderChannels(serverId:string,ordered:Channel[]){const{db}=requireFirebase();for(const group of chunk(ordered,400)){const batch=writeBatch(db);group.forEach(channel=>batch.update(doc(db,'servers',serverId,'channels',channel.id),{position:ordered.indexOf(channel)}));await batch.commit();}}
export function slugify(value:string){return value.trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'novo-canal';}

export async function deleteChannel(serverId:string,channelId:string){
  const{db}=requireFirebase();const messageCollection=collection(db,'servers',serverId,'channels',channelId,'messages');
  await forEachPage(query(messageCollection,orderBy(documentId()),limit(350)),async page=>{
    for(const message of page)await clearCollection(collection(message.ref,'reactions'));
    const batch=writeBatch(db);page.forEach(message=>batch.delete(message.ref));await batch.commit();
  });
  await clearCollection(collection(db,'servers',serverId,'channels',channelId,'typing'));
  await deleteDoc(doc(db,'servers',serverId,'channels',channelId));
}
export async function deleteServer(serverId:string){
  const{db}=requireFirebase();const channels=await getDocs(collection(db,'servers',serverId,'channels'));for(const channel of channels.docs)await deleteChannel(serverId,channel.id);
  const invites=await getDocs(query(collection(db,'invites'),where('serverId','==',serverId)));for(const group of chunk(invites.docs,400)){const batch=writeBatch(db);group.forEach(invite=>batch.delete(invite.ref));await batch.commit();}
  await clearCollection(collection(db,'servers',serverId,'categories'));await clearCollection(collection(db,'servers',serverId,'invites'));await clearCollection(collection(db,'servers',serverId,'bans'));
  const members=await getDocs(collection(db,'servers',serverId,'members'));for(const member of members.docs)await deleteDoc(doc(db,'users',member.id,'serverLinks',serverId));
  const ownerId=members.docs.find(member=>member.data().role==='owner')?.id;for(const group of chunk(members.docs.filter(member=>member.id!==ownerId),400)){const batch=writeBatch(db);group.forEach(member=>batch.delete(member.ref));await batch.commit();}
  const finalBatch=writeBatch(db);if(ownerId)finalBatch.delete(doc(db,'servers',serverId,'members',ownerId));finalBatch.delete(doc(db,'servers',serverId));await finalBatch.commit();
}
async function clearCollection(collectionRef:Query<DocumentData>){await forEachPage(query(collectionRef,orderBy(documentId()),limit(350)),async page=>{for(const item of page)if(item.ref.parent.id==='messages')await clearCollection(collection(item.ref,'reactions'));const batch=writeBatch(requireFirebase().db);page.forEach(item=>batch.delete(item.ref));await batch.commit();});}
async function forEachPage(base:Query<DocumentData>,visit:(items:QueryDocumentSnapshot<DocumentData>[])=>Promise<void>){let cursor:QueryDocumentSnapshot<DocumentData>|undefined;while(true){const pageQuery=cursor?query(base,startAfter(cursor)):base;const snapshot=await getDocs(pageQuery);if(snapshot.empty)break;const items=[...snapshot.docs];await visit(items);if(items.length<350)break;cursor=items[items.length-1];}}
function chunk<T>(items:T[],size:number){const groups:T[][]=[];for(let index=0;index<items.length;index+=size)groups.push(items.slice(index,index+size));return groups;}
