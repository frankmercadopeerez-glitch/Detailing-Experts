import {initializeApp,FirebaseApp} from 'firebase/app';
import {initializeAuth,browserPopupRedirectResolver,GoogleAuthProvider,signInWithPopup,signOut,onAuthStateChanged,browserSessionPersistence,User,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,RecaptchaVerifier,signInWithPhoneNumber,ConfirmationResult,updateProfile} from 'firebase/auth';
import {initializeAppCheck,ReCaptchaEnterpriseProvider,getToken as appCheckToken,AppCheck} from 'firebase/app-check';
const env=import.meta.env;
export const config={apiKey:env.VITE_FIREBASE_API_KEY,authDomain:env.VITE_FIREBASE_AUTH_DOMAIN,projectId:env.VITE_FIREBASE_PROJECT_ID,appId:env.VITE_FIREBASE_APP_ID,messagingSenderId:env.VITE_FIREBASE_MESSAGING_SENDER_ID};
export const ready=Object.values(config).every(Boolean);
let app:FirebaseApp|undefined,auth:ReturnType<typeof initializeAuth>|undefined,check:AppCheck|undefined;
export function setup(callback:(user:User|null)=>void){if(!ready){callback(null);return;}app=initializeApp(config);auth=initializeAuth(app,{persistence:browserSessionPersistence,popupRedirectResolver:browserPopupRedirectResolver});onAuthStateChanged(auth,callback);}
function ensureCheck(){if(!check&&app&&env.VITE_FIREBASE_APPCHECK_SITE_KEY)check=initializeAppCheck(app,{provider:new ReCaptchaEnterpriseProvider(env.VITE_FIREBASE_APPCHECK_SITE_KEY),isTokenAutoRefreshEnabled:true});return check;}
export async function login(){if(!auth)throw new Error('El acceso está en preparación.');const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});await signInWithPopup(auth,provider);}

export const phoneEnabled=env.VITE_PHONE_AUTH_ENABLED==='true';
export async function emailLogin(email:string,password:string,register=false,details?:{name:string;plate:string}){
 if(!auth)throw new Error('El acceso está en preparación.');

 if(register){if(!details||details.name.length<3||! /^[A-Z0-9-]{4,10}$/.test(details.plate))throw new Error('Revisa el nombre y la placa.');sessionStorage.setItem('portal-registration',JSON.stringify({email:email.trim().toLowerCase(),...details}));const result=await createUserWithEmailAndPassword(auth,email,password);await updateProfile(result.user,{displayName:details.name});await sendEmailVerification(result.user,{url:location.origin+'/portal/'});}
 else await signInWithEmailAndPassword(auth,email,password);
}
export async function resetPassword(email:string){if(!auth)throw new Error('El acceso está en preparación.');await sendPasswordResetEmail(auth,email,{url:location.origin+'/portal/'});}
export async function refreshVerification(){if(!auth?.currentUser)return;await auth.currentUser.reload();await auth.currentUser.getIdToken(true);return auth.currentUser.emailVerified;}
export async function resendVerification(){if(auth?.currentUser)await sendEmailVerification(auth.currentUser,{url:location.origin+'/portal/'});}
let verifier:RecaptchaVerifier|undefined,confirmation:ConfirmationResult|undefined;
export async function phoneCode(phone:string){
 if(!auth||!phoneEnabled)throw new Error('El acceso por SMS aún no está habilitado.');
 if(!/^\+[1-9]\d{7,14}$/.test(phone))throw new Error('Incluye el indicativo, por ejemplo +573001234567.');
 verifier?.clear();verifier=new RecaptchaVerifier(auth,'phone-recaptcha',{size:'normal'});
 confirmation=await signInWithPhoneNumber(auth,phone,verifier);
}
export async function confirmPhone(code:string){if(!confirmation)throw new Error('Solicita primero un código.');await confirmation.confirm(code);confirmation=undefined;verifier?.clear();verifier=undefined;}
export async function logout(){
 if(auth){
  try{await disablePush();}catch{/* User can still sign out offline. */}
  await signOut(auth);
 }
}
export async function api(action:string,body?:unknown,params:Record<string,string>={},path='/api/portal'){
 const headers:Record<string,string>={};if(auth?.currentUser)headers.Authorization=`Bearer ${await auth.currentUser.getIdToken()}`;
 const protectedCheck=auth?.currentUser?ensureCheck():undefined;if(protectedCheck)headers['X-Firebase-AppCheck']=(await appCheckToken(protectedCheck)).token;
 if(body!==undefined)headers['Content-Type']='application/json';
 const url=path==='/api/photo'?path:`${path}?${new URLSearchParams({action,...params})}`;
 const res=await fetch(url,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(40000)});
 const data=await res.json();if(!res.ok)throw new Error(data.error||'No se pudo completar la operación.');return data;
}
export type PushInfo={publicKey:string|null;devices:string[]};
export const supportsPush=()=>window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
async function currentPush(){
 if(!supportsPush())return null;
 const registration=await navigator.serviceWorker.getRegistration('/portal/');
 return await registration?.pushManager.getSubscription()||null;
}
async function deviceId(sub:PushSubscription){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sub.endpoint));
 return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}
export async function hasPush(info:PushInfo){
 const sub=await currentPush();
 return !!sub&&Notification.permission==='granted'&&info.devices.includes(await deviceId(sub));
}
export async function enablePush(info:PushInfo){
 if(!supportsPush()||!info.publicKey)throw new Error('Este dispositivo no admite avisos en este momento.');
 const granted=await Notification.requestPermission();
 if(granted!=='granted')throw new Error('Para recibir avisos, permite las notificaciones en los ajustes de la app o de este sitio.');
 const registration=await navigator.serviceWorker.getRegistration('/portal/');
 if(!registration?.active)throw new Error('La app se está preparando. Vuelve a intentarlo en unos segundos.');
 let sub=await currentPush();
 if(sub&&!info.devices.includes(await deviceId(sub))){
  await sub.unsubscribe();
  sub=null;
 }
 const raw=atob(info.publicKey.replaceAll('-','+').replaceAll('_','/')+'=');
 const applicationServerKey=Uint8Array.from(raw,c=>c.charCodeAt(0));
 sub??=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});
 try{
  await api('push',{operation:'subscribe',subscription:sub});
  info.devices.push(await deviceId(sub));
 }catch(e){await sub.unsubscribe().catch(()=>false);throw e;}
}
export async function disablePush(info?:PushInfo){
 const sub=await currentPush();
 if(!sub)return;
 try{await api('push',{operation:'unsubscribe',subscription:sub});}
 finally{
  await sub.unsubscribe().catch(()=>false);
  const id=await deviceId(sub);
  if(info)info.devices=info.devices.filter(k=>k!==id);
 }
}
export async function testPush(preview=false){
 const subscription=await currentPush();
 if(!subscription)throw new Error('Activa primero los avisos en este dispositivo.');
 if(preview)return (await api('preview-test',{subscription})).notice;
 await api('push',{operation:'test',subscription});
}
export async function compressPhoto(file:File){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Selecciona una foto JPG, PNG o WebP. Si usas HEIC, expórtala como JPG.');
 if(file.size>20000000)throw new Error('La foto original debe pesar menos de 20 MB.');
 const bitmap=await createImageBitmap(file);try{if(bitmap.width*bitmap.height>80000000)throw new Error('La resolución de la foto es demasiado alta.');const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height);
  let quality=.78;let blob:Blob|null=null;do{blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',quality));quality-=.1;}while(blob&&blob.size>1000000&&quality>=.38);
  if(!blob||blob.size>1000000)throw new Error('No se pudo reducir la foto a menos de 1 MB.');
  const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob!);});return {base64,bytes:blob.size,original:file.size};
 }finally{bitmap.close();}
}

export function registrationDraft():{name:string;plate:string}|null{try{const d=JSON.parse(sessionStorage.getItem('portal-registration')||'null');return d?.email===auth?.currentUser?.email?.toLowerCase()?d:null;}catch{return null;}}
export function clearRegistrationDraft(){sessionStorage.removeItem('portal-registration');}
