import{createUserWithEmailAndPassword,deleteUser,GoogleAuthProvider,signInWithEmailAndPassword,signInWithPopup,signOut,updateProfile,type User as FirebaseUser}from'firebase/auth';
import{doc,getDoc,runTransaction,serverTimestamp,updateDoc}from'firebase/firestore';
import{deleteObject,ref}from'firebase/storage';
import{requireFirebase}from'../firebase';
import type{Presence,UserProfile}from'../types/models';

export async function ensureProfile(user:FirebaseUser):Promise<UserProfile>{
  const{db}=requireFirebase();const reference=doc(db,'users',user.uid);
  return runTransaction(db,async transaction=>{const current=await transaction.get(reference);if(!current.exists()){const profile:UserProfile={uid:user.uid,displayName:user.displayName?.trim()||user.email?.split('@')[0]||'Pessoa',avatarPath:null,status:'online',customStatus:''};transaction.set(reference,{displayName:profile.displayName,avatarPath:null,status:'online',customStatus:'',createdAt:serverTimestamp(),updatedAt:serverTimestamp()});return profile;}const data=current.data();return{uid:user.uid,displayName:String(data.displayName||user.displayName||'Pessoa'),avatarPath:typeof data.avatarPath==='string'?data.avatarPath:null,status:isPresence(data.status)?data.status:'online',customStatus:typeof data.customStatus==='string'?data.customStatus:''};});
}
function isPresence(value:unknown):value is Presence{return value==='online'||value==='idle'||value==='dnd'||value==='invisible';}
export async function register(email:string,password:string,displayName:string){
  const{auth}=requireFirebase();const credential=await createUserWithEmailAndPassword(auth,email.trim().toLowerCase(),password);
  try{await updateProfile(credential.user,{displayName:displayName.trim()});await ensureProfile(credential.user);}
  catch(error){await deleteUser(credential.user).catch(()=>undefined);throw error;}
  return credential.user;
}
export async function login(email:string,password:string){const{auth}=requireFirebase();return(await signInWithEmailAndPassword(auth,email.trim().toLowerCase(),password)).user;}
export async function loginWithGoogle(){const{auth}=requireFirebase();const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});const user=(await signInWithPopup(auth,provider)).user;await ensureProfile(user);return user;}
export async function logout(){const{auth}=requireFirebase();await signOut(auth);}
export async function saveProfile(userId:string,changes:{displayName?:string;avatarPath?:string|null;status?:Presence;customStatus?:string}){
  const{db,auth,storage}=requireFirebase();if(auth.currentUser?.uid!==userId)throw new Error('Você só pode editar o seu próprio perfil.');
  const profileRef=doc(db,'users',userId);const previous=changes.avatarPath!==undefined?await getDoc(profileRef):null;await updateDoc(profileRef,{...changes,updatedAt:serverTimestamp()});
  const oldPath=previous?.data()?.avatarPath;if(changes.avatarPath!==undefined&&oldPath&&oldPath!==changes.avatarPath)await deleteObject(ref(storage,String(oldPath))).catch(()=>undefined);
  if(changes.displayName!==undefined)await updateProfile(auth.currentUser,{displayName:changes.displayName});
}
