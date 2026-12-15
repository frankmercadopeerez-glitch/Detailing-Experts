import type {Firestore} from '@google-cloud/firestore';
import {HttpError,id} from './domain.js';
import type {Actor,Row} from './service.js';

// Kept out of shop collections: test amounts, dates and plates must never affect live operations.
export async function clientPreview(db:Firestore,actor:Actor){
 if(!actor.admin||!actor.googleVerified)return null;
 const ref=db.collection('clientPreviews').doc(actor.uid);
 const data=(await ref.get()).data();
 if(!data||data.enabled!==true||data.ownerId!==actor.uid||data.version!==1)return null;
 return {ref,data};
}
export async function requirePreview(db:Firestore,actor:Actor){
 const preview=await clientPreview(db,actor);
 if(!preview)throw new HttpError(403,'Tu cuenta no tiene un vehículo de prueba vinculado.');
 return preview;
}
export async function previewCollections(db:Firestore,actor:Actor){
 const {data}=await requirePreview(db,actor);
 const own=(name:string):Row[]=>(data[name]||[]).filter((row:Row)=>row.ownerId===actor.uid);
 const notifications=own('notifications');
 if(data.lastTest?.ownerId===actor.uid)notifications.unshift(data.lastTest);
 const read=new Set(data.readIds||[]);
 return {vehicles:own('vehicles'),jobs:own('jobs'),requests:own('requests'),invoices:own('invoices'),
  photos:own('photos'),notifications:notifications.map((row):Row=>({...row,read:!!row.read||read.has(row.id)})),
  users:[],audit:[],privacyRequests:[]};
}
export async function readPreviewNotice(db:Firestore,actor:Actor,rawId:unknown){
 const key=id.parse(rawId);
 const {ref}=await requirePreview(db,actor);
 await db.runTransaction(async tx=>{
  const data=(await tx.get(ref)).data();
  if(!data?.enabled||data.ownerId!==actor.uid)throw new HttpError(403,'Vista de cliente no disponible.');
  if(data.lastTest?.id===key){tx.update(ref,{'lastTest.read':true});return;}
  if(!data.notifications.some((row:Row)=>row.id===key&&row.ownerId===actor.uid))throw new HttpError(404,'No encontramos este aviso.');
  tx.update(ref,{readIds:[...new Set([...(data.readIds||[]),key])]});
 });
 return {ok:true};
}
export async function savePreviewTest(db:Firestore,actor:Actor){
 const {ref}=await requirePreview(db,actor);
 const lastTest={id:'test-'+Date.now(),ownerId:actor.uid,read:false,updatedAt:new Date().toISOString(),
  title:'Prueba de notificaciones',body:'Enviamos un aviso a este dispositivo. Comprueba si aparece en el centro de notificaciones.'};
 await ref.update({lastTest});
 return lastTest;
}
