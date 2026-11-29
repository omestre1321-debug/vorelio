import{deleteObject,getBlob,ref,uploadBytesResumable}from'firebase/storage';
import{requireFirebase}from'../firebase';

export async function uploadAvatar(uid:string,file:File,onProgress?:(value:number)=>void){
  if(file.size>5*1024*1024)throw new Error('A imagem de perfil precisa ter menos de 5 MB.');
  if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type))throw new Error('Use uma imagem PNG, JPEG, WebP ou GIF.');
  const{storage}=requireFirebase();const extension=file.type.split('/')[1]?.replace('jpeg','jpg')||'img';const path=`users/${uid}/avatar/${crypto.randomUUID()}.${extension}`;const task=uploadBytesResumable(ref(storage,path),file,{contentType:file.type});
  await new Promise<void>((resolve,reject)=>task.on('state_changed',snapshot=>onProgress?.(snapshot.bytesTransferred/snapshot.totalBytes),reject,()=>resolve()));return path;
}
export async function uploadServerIcon(serverId:string,uid:string,file:File,onProgress?:(value:number)=>void){
  if(file.size>3*1024*1024)throw new Error('O ícone precisa ter menos de 3 MB.');
  if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type))throw new Error('Use uma imagem PNG, JPEG, WebP ou GIF.');
  const{storage}=requireFirebase();const extension=file.type.split('/')[1]?.replace('jpeg','jpg')||'img';const path=`servers/${serverId}/icon/${uid}/${crypto.randomUUID()}.${extension}`;const task=uploadBytesResumable(ref(storage,path),file,{contentType:file.type});
  await new Promise<void>((resolve,reject)=>task.on('state_changed',snapshot=>onProgress?.(snapshot.bytesTransferred/snapshot.totalBytes),reject,()=>resolve()));return path;
}
export async function avatarDownloadUrl(path:string|null|undefined){if(!path)return null;try{return URL.createObjectURL(await getBlob(ref(requireFirebase().storage,path)));}catch{return null;}}
export async function deleteAvatar(path:string|null|undefined){if(!path)return;await deleteObject(ref(requireFirebase().storage,path)).catch(()=>undefined);}
