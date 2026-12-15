import type {IncomingMessage,ServerResponse} from 'node:http';
import {timingSafeEqual,createHash} from 'node:crypto';
import {firebase} from '../server/firebase.js';
import {HttpError,todayBogota} from '../server/domain.js';
import {json,failure} from './portal.js';
import {pushConfig,deliverNotice} from '../server/push.js';
import type {Firestore} from '@google-cloud/firestore';

export async function createReminders(db:Firestore,now=new Date()){
 const day=(n:number)=>todayBogota(new Date(now.getTime()+n*86400000));
 const [reviews,appointments]=await Promise.all([
  db.collection('jobs').where('nextReview','>=',day(0)).where('nextReview','<=',day(7)).limit(200).get(),
  db.collection('jobs').where('appointmentAt','>=',now.toISOString()).where('appointmentAt','<',day(2)+'T05:00:00.000Z').limit(200).get()
 ]);
 let created=0;
 for(const [i,group] of [reviews,appointments].entries()){
  for(const doc of group.docs){
   const job=doc.data();
   if(job.status==='cancelado'||(i&&job.status!=='programado'))continue;
   const when=i?job.appointmentAt:job.nextReview;
   const key=createHash('sha256').update(doc.id+':'+when).digest('hex');
   const ref=db.collection('notifications').doc((i?'appointment-':'review-')+key);
   const date=i?new Date(when).toLocaleString('es-CO',{timeZone:'America/Bogota',dateStyle:'medium',timeStyle:'short'}):when;
   const saved=await db.runTransaction(async tx=>{
    if((await tx.get(ref)).exists)return false;
    const current=(await tx.get(doc.ref)).data();
    if(current?.ownerId!==job.ownerId||current?.status!==job.status||current?.[i?'appointmentAt':'nextReview']!==when)return false;
    tx.set(ref,{ownerId:job.ownerId,jobId:doc.id,read:false,delivery:'pending',updatedAt:now.toISOString(),
     title:i?'Recuerda tu cita':'Tu próxima revisión',
     body:i?'Te esperamos el '+date+' en el taller.':'Tienes una revisión recomendada para el '+date+'. Solicita una cita en el portal.'});
    return true;
   });
   if(saved)created++;
  }
 }
 return created;
}

export default async function handler(req:IncomingMessage,res:ServerResponse){try{
 if(req.method!=='GET')throw new HttpError(405,'Método no permitido.');
 const secret=process.env.CRON_SECRET;
 const auth=Buffer.from(req.headers.authorization||''),expected=Buffer.from('Bearer '+secret);
 if(!secret||auth.length!==expected.length||!timingSafeEqual(auth,expected))throw new HttpError(401,'No autorizado.');
 const {db}=firebase();
 const created=await createReminders(db);
 if(!pushConfig())return json(res,200,{created,sent:0,pushEnabled:false});
 const pending=await db.collection('notifications').where('delivery','==','pending').limit(100).get();
 let sent=0;
 for(let i=0;i<pending.size;i+=8){
  const batch=await Promise.allSettled(pending.docs.slice(i,i+8).map(doc=>deliverNotice(db,doc.id)));
  for(const r of batch)if(r.status==='fulfilled')sent+=r.value;else console.warn('Push pending for retry');
 }
 return json(res,200,{created,sent,pushEnabled:true});
}catch(e){failure(res,e);}}
