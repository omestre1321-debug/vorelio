import{getApp,getApps,initializeApp}from'firebase/app';
import{connectAuthEmulator,getAuth}from'firebase/auth';
import{connectDatabaseEmulator,getDatabase}from'firebase/database';
import{connectFirestoreEmulator,getFirestore}from'firebase/firestore';
import{initializeAppCheck,ReCaptchaV3Provider}from'firebase/app-check';

const env=import.meta.env;
export const firebaseConfig={apiKey:env.VITE_FIREBASE_API_KEY,authDomain:env.VITE_FIREBASE_AUTH_DOMAIN,projectId:env.VITE_FIREBASE_PROJECT_ID,messagingSenderId:env.VITE_FIREBASE_MESSAGING_SENDER_ID,appId:env.VITE_FIREBASE_APP_ID,databaseURL:env.VITE_FIREBASE_DATABASE_URL};
const required=[firebaseConfig.apiKey,firebaseConfig.authDomain,firebaseConfig.projectId,firebaseConfig.messagingSenderId,firebaseConfig.appId,firebaseConfig.databaseURL];
export const firebaseReady=required.every(value=>typeof value==='string'&&value.length>0&&!value.startsWith('your-'));
const app=firebaseReady?(getApps().length?getApp():initializeApp(firebaseConfig)):null;
const appCheckKey=env.VITE_FIREBASE_APPCHECK_SITE_KEY?.trim();
if(app&&appCheckKey&&env.VITE_FIREBASE_USE_EMULATORS!=='true'){
  const state=globalThis as typeof globalThis&{__vorelioAppCheckInitialized?:boolean};
  if(!state.__vorelioAppCheckInitialized){try{initializeAppCheck(app,{provider:new ReCaptchaV3Provider(appCheckKey),isTokenAutoRefreshEnabled:true});state.__vorelioAppCheckInitialized=true;}catch(error){console.error('App Check initialization failed',error);}}
}
export const auth=app?getAuth(app):null;
export const db=app?getFirestore(app):null;
export const realtimeDb=app?getDatabase(app):null;

if(app&&auth&&db&&realtimeDb&&env.VITE_FIREBASE_USE_EMULATORS==='true'){
  const state=globalThis as typeof globalThis&{__vorelioEmulatorsConnected?:boolean};
  if(!state.__vorelioEmulatorsConnected){
    connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
    connectFirestoreEmulator(db,'127.0.0.1',8080);
    connectDatabaseEmulator(realtimeDb,'127.0.0.1',9000);
    state.__vorelioEmulatorsConnected=true;
  }
}
export function requireFirebase(){if(!firebaseReady||!auth||!db||!realtimeDb)throw new Error('Configure as variáveis VITE_FIREBASE_* no arquivo .env para conectar ao Vorelio.');return{auth,db,realtimeDb};}
