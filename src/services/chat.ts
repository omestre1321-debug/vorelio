import{addDoc,collection,deleteDoc,doc,getDoc,getDocs,limit,onSnapshot,orderBy,query,runTransaction,serverTimestamp,setDoc,startAfter,Timestamp,updateDoc,writeBatch,type DocumentSnapshot}from'firebase/firestore';
import{deleteObject,getBlob,ref,uploadBytesResumable,type UploadTask}from'firebase/storage';
import{requireFirebase}from'../firebase';
import type{Attachment,ChatMessage}from'../types/models';

export const PAGE_SIZE=50;
const messagesRef=(serverId:string,channelId:string)=>collection(requireFirebase().db,'servers',serverId,'channels',channelId,'messages');
function messageFromSnapshot(snapshot:DocumentSnapshot){return{id:snapshot.id,...snapshot.data()} as ChatMessage;}
export function subscribeLatestMessages(serverId:string,channelId:string,next:(messages:ChatMessage[],cursor:DocumentSnapshot|null,hasMore:boolean)=>void,onError:(message:string)=>void){
  const newest=query(messagesRef(serverId,channelId),orderBy('createdAt','desc'),limit(PAGE_SIZE));
  return onSnapshot(newest,snapshot=>{const docs=snapshot.docs;next(docs.map(messageFromSnapshot).reverse(),docs.at(-1)??null,docs.length===PAGE_SIZE);},error=>onError(error.message||'Não foi possível carregar mensagens.'));
}
export async function loadOlderMessages(serverId:string,channelId:string,cursor:DocumentSnapshot|null){
  if(!cursor)return{messages:[],cursor:null,hasMore:false};const older=query(messagesRef(serverId,channelId),orderBy('createdAt','desc'),startAfter(cursor),limit(PAGE_SIZE));const snapshot=await getDocs(older);const docs=snapshot.docs;return{messages:docs.map(messageFromSnapshot).reverse(),cursor:docs.at(-1)??cursor,hasMore:docs.length===PAGE_SIZE};
}
export async function sendMessage(serverId:string,channelId:string,authorId:string,content:string,options:{replyToId?:string|null;mentionIds?:string[];attachments?:Attachment[]}={}){
  const cleaned=content.trim();if(!cleaned&&!options.attachments?.length)throw new Error('Escreva uma mensagem ou anexe um arquivo.');if(cleaned.length>4000)throw new Error('A mensagem deve ter até 4.000 caracteres.');
  return addDoc(messagesRef(serverId,channelId),{authorId,content:cleaned,createdAt:serverTimestamp(),updatedAt:null,...(options.replyToId?{replyToId:options.replyToId}:{}),mentionIds:options.mentionIds??[],attachments:options.attachments??[]});
}
export async function editMessage(serverId:string,channelId:string,messageId:string,content:string){const{db}=requireFirebase();const cleaned=content.trim();if(!cleaned||cleaned.length>4000)throw new Error('A mensagem deve ter entre 1 e 4.000 caracteres.');await updateDoc(doc(db,'servers',serverId,'channels',channelId,'messages',messageId),{content:cleaned,updatedAt:serverTimestamp()});}
export async function deleteMessage(serverId:string,channelId:string,messageId:string){const{db,storage}=requireFirebase();const reference=doc(db,'servers',serverId,'channels',channelId,'messages',messageId);const snapshot=await getDoc(reference);const attachments=snapshot.exists()?snapshot.data().attachments as Attachment[]|undefined:undefined;for(const item of attachments??[])await deleteObject(ref(storage,item.path)).catch(()=>undefined);const reactions=await getDocs(collection(reference,'reactions'));for(let index=0;index<reactions.docs.length;index+=400){const batch=writeBatch(db);reactions.docs.slice(index,index+400).forEach(item=>batch.delete(item.ref));await batch.commit();}await deleteDoc(reference);}
function reactionId(uid:string,emoji:string){return`${uid}_${[...emoji].map(char=>char.codePointAt(0)?.toString(16)).join('-')}`;}
export async function toggleReaction(serverId:string,channelId:string,messageId:string,uid:string,emoji:string){const{db}=requireFirebase();const ref=doc(db,'servers',serverId,'channels',channelId,'messages',messageId,'reactions',reactionId(uid,emoji));await runTransaction(db,async transaction=>{const current=await transaction.get(ref);if(current.exists())transaction.delete(ref);else transaction.set(ref,{uid,emoji,createdAt:serverTimestamp()});});}
export function subscribeReactions(serverId:string,channelId:string,messageId:string,next:(rows:{uid:string;emoji:string}[])=>void){const{db}=requireFirebase();return onSnapshot(collection(db,'servers',serverId,'channels',channelId,'messages',messageId,'reactions'),snapshot=>next(snapshot.docs.map(item=>({uid:String(item.data().uid),emoji:String(item.data().emoji)}))));}
export async function uploadAttachment(serverId:string,channelId:string,userId:string,file:File,onProgress?:(value:number)=>void):Promise<Attachment>{
  if(file.size>10*1024*1024)throw new Error('O arquivo precisa ter menos de 10 MB.');
  const allowed=/^(image\/(png|jpeg|webp|gif)|application\/pdf|text\/plain)$/;if(!allowed.test(file.type))throw new Error('Formato não suportado. Use imagem, PDF ou texto.');
  const{storage}=requireFirebase();const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-120)||'arquivo';const path=`servers/${serverId}/channels/${channelId}/${userId}/${crypto.randomUUID()}-${safeName}`;const task:UploadTask=uploadBytesResumable(ref(storage,path),file,{contentType:file.type,customMetadata:{uploadedBy:userId}});
  await new Promise<void>((resolve,reject)=>task.on('state_changed',snapshot=>onProgress?.(snapshot.bytesTransferred/snapshot.totalBytes),reject,()=>resolve()));
  return{path,name:file.name,contentType:file.type,size:file.size};
}
export async function attachmentUrl(path:string){return URL.createObjectURL(await getBlob(ref(requireFirebase().storage,path)));}
export async function removeUnsentAttachment(path:string){await deleteObject(ref(requireFirebase().storage,path));}
export function subscribeTyping(serverId:string,channelId:string,next:(names:string[])=>void,onError:(message:string)=>void){
  const{db}=requireFirebase();const typing=query(collection(db,'servers',serverId,'channels',channelId,'typing'));
  return onSnapshot(typing,snapshot=>next(snapshot.docs.filter(item=>item.data().expiresAt?.toMillis()>Date.now()).map(item=>String(item.data().displayName))),error=>onError(error.message));
}
export async function setTyping(serverId:string,channelId:string,uid:string,displayName:string){const{db}=requireFirebase();await setDoc(doc(db,'servers',serverId,'channels',channelId,'typing',uid),{displayName,expiresAt:Timestamp.fromMillis(Date.now()+9000)});}
export async function clearTyping(serverId:string,channelId:string,uid:string){const{db}=requireFirebase();await deleteDoc(doc(db,'servers',serverId,'channels',channelId,'typing',uid)).catch(()=>undefined);}
export async function resolveMessageAuthor(uid:string){const{db}=requireFirebase();const snapshot=await getDoc(doc(db,'users',uid));return snapshot.exists()?snapshot.data():null;}
