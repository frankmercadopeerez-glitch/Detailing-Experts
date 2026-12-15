import {createHash,createECDH,ECDH} from 'node:crypto';
import type {Firestore,DocumentSnapshot} from '@google-cloud/firestore';
import webpush from 'web-push';
import {z} from 'zod';
import {HttpError} from './domain.js';

// Only accept browser push services. No custom hosts, redirects or user-specified payloads.
export function isPushEndpoint(value:string){
 try{
  const url=new URL(value);
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash||url.href!==value)return false;
  switch(url.hostname){
   case 'fcm.googleapis.com':return /^\/(fcm\/send|wp)\/[a-zA-Z0-9_:-]+$/.test(url.pathname);
   case 'updates.push.services.mozilla.com':return /^\/wpush\/v[12]\/[a-zA-Z0-9_-]+$/.test(url.pathname);
   case 'web.push.apple.com':return /^\/[a-zA-Z0-9_-]+$/.test(url.pathname);
   default:return /^[a-z0-9.-]+\.notify\.windows\.com$/.test(url.hostname)&&url.pathname.startsWith('/w/');
  }
 }catch{return false;}
}
export const subscriptionSchema=z.object({
 endpoint:z.string().min(30).max(2048).refine(isPushEndpoint),
 expirationTime:z.number().nullable().optional(),
 keys:z.object({
  auth:z.string().regex(/^[\w-]{22}$/),
  p256dh:z.string().regex(/^[\w-]{87}$/).refine(key=>{
    try{return ECDH.convertKey(Buffer.from(key,'base64url'),'prime256v1').length===65;}catch{return false;}
  })
 }).strict()
}).strict();
type Subscription=z.infer<typeof subscriptionSchema>;
export function pushConfig(){
 if(process.env.NOTIFICATIONS_ENABLED!=='true'||!process.env.WEB_PUSH_PRIVATE_KEY)return null;
 try{
  const signer=createECDH('prime256v1');
  signer.setPrivateKey(Buffer.from(process.env.WEB_PUSH_PRIVATE_KEY.trim(),'base64url'));
  return {subject:process.env.APP_ORIGIN||'https://detailing-experts.vercel.app',
    publicKey:signer.getPublicKey().toString('base64url'),privateKey:signer.getPrivateKey().toString('base64url')};
 }catch{return null;}
}
const deviceId=(endpoint:string)=>createHash('sha256').update(endpoint).digest('hex');
const devices=(db:Firestore,ownerId:string)=>db.collection('pushDevices').where('ownerId','==',ownerId).limit(10);
export async function pushInfo(db:Firestore,uid:string){
 const publicKey=pushConfig()?.publicKey;
 if(!publicKey)return {publicKey:null,devices:[]};
 return {publicKey,devices:(await devices(db,uid).get()).docs.map(d=>d.id)};
}
type Send=(sub:Subscription,notice:string|null,previewTest?:boolean)=>Promise<number>;
export const sendWebPush:Send=async (sub,notice,previewTest=false)=>{
 const vapidDetails=pushConfig();
 if(!vapidDetails)return 503;
 const payload=JSON.stringify(notice?{notificationId:notice}:{test:true,previewTest});
 const req=webpush.generateRequestDetails(sub,payload,{TTL:notice?86400:120,urgency:'normal',vapidDetails});
 const result=await fetch(req.endpoint,{method:'POST',headers:req.headers as HeadersInit,
   body:new Uint8Array(req.body as Buffer),redirect:'error',signal:AbortSignal.timeout(6000)});
 await result.body?.cancel();
 return result.status;
};
async function discard(db:Firestore,device:DocumentSnapshot){
 await db.runTransaction(async tx=>{
  const current=await tx.get(device.ref);
  if(current.updateTime?.isEqual(device.updateTime!))tx.delete(device.ref);
 });
}
export async function managePush(db:Firestore,uid:string,body:unknown,send:Send=sendWebPush,previewTest=false){
 const {operation,subscription}=z.object({operation:z.enum(['subscribe','unsubscribe','test']),subscription:subscriptionSchema}).strict().parse(body);
 const key=deviceId(subscription.endpoint);
 const ref=db.collection('pushDevices').doc(key);
 if(operation==='unsubscribe'){
  await db.runTransaction(async tx=>{if((await tx.get(ref)).data()?.ownerId===uid)tx.delete(ref);});
  return {enabled:false};
 }
 if(!pushConfig())throw new HttpError(503,'Los avisos están en mantenimiento.');
 if(operation==='subscribe'){
  await db.runTransaction(async tx=>{
   const current=await tx.get(ref);
   if(current.exists&&current.data()?.ownerId!==uid)throw new HttpError(409,'Desactiva los avisos de la otra cuenta en este dispositivo.');
   if(!current.exists&&(await tx.get(devices(db,uid))).size>=10)throw new HttpError(409,'Desactiva los avisos en otro dispositivo antes de continuar.');
   tx.set(ref,{ownerId:uid,subscription,enabledAt:current.data()?.enabledAt||new Date().toISOString()});
  });
  return {enabled:true};
 }
 const device=await ref.get();
 if(device.data()?.ownerId!==uid)throw new HttpError(403,'Activa primero los avisos en este dispositivo.');
 const status=await send(subscriptionSchema.parse(device.data()!.subscription),null,previewTest).catch(()=>503);
 if(status===404||status===410){await discard(db,device);throw new HttpError(410,'Este permiso venció. Activa los avisos de nuevo.');}
 if(status<200||status>=300)throw new HttpError(503,'No pudimos enviar la prueba. Inténtalo más tarde.');
 return {enabled:true};
}

// A transactional lease coordinates immediate dispatch with the daily retry job.
export async function deliverNotice(db:Firestore,key:string,send:Send=sendWebPush){
 if(!pushConfig())return 0;
 const ref=db.collection('notifications').doc(key);
 const lease=await db.runTransaction(async tx=>{
  const notice=(await tx.get(ref)).data();
  if(notice?.delivery!=='pending'||(notice.leaseUntil||0)>Date.now())return;
  if(notice.read||!notice.updatedAt||Date.parse(notice.updatedAt)<Date.now()-2*86400000){
   tx.update(ref,{delivery:'in_app'});return;
  }
  const targets=(await tx.get(devices(db,notice.ownerId))).docs.filter(d=>
   d.data().enabledAt<=notice.updatedAt&&!notice.deliveredTo?.includes(d.id));
  if(!targets.length){tx.update(ref,{delivery:notice.deliveredTo?.length?'sent':'in_app'});return;}
  const until=Date.now()+120000;
  tx.update(ref,{leaseUntil:until});
  return {targets,notice,until};
 });
 if(!lease)return 0;
 const sent:string[]=[];
 let retry=false;
 await Promise.all(lease.targets.map(async device=>{
  const sub=subscriptionSchema.safeParse(device.data().subscription);
  if(!sub.success)return;
  const code=await send(sub.data,key).catch(()=>503);
  if(code>=200&&code<300)sent.push(device.id);
  else if(code===404||code===410)await discard(db,device);
  else if(code===429||code>=500)retry=true;
 }));
 await db.runTransaction(async tx=>{
  const current=(await tx.get(ref)).data();
  if(current?.leaseUntil!==lease.until||current.ownerId!==lease.notice.ownerId)return;
  const deliveredTo=[...(current.deliveredTo||[]),...sent];
  tx.update(ref,{delivery:retry?'pending':deliveredTo.length?'sent':'in_app',leaseUntil:0,deliveredTo});
 });
 return sent.length;
}
