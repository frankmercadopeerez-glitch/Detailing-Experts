import {clientPreview,previewCollections,readPreviewNotice,savePreviewTest} from '../server/client-preview';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import webpush from 'web-push';
import {Firestore} from '@google-cloud/firestore';
import {managePush,deliverNotice,pushInfo} from '../server/push';
import {createReminders} from '../api/reminders';
import {dashboard,mutate,list} from '../server/service';
import {todayBogota} from '../server/domain';

test('Registro, vinculación, avisos privados, recordatorios y baja del dispositivo',async()=>{
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8087');
 const db=new Firestore({projectId:'demo-detailing-experts'});
 const client={uid:'owner1',admin:false,name:'Camila',email:'camila@example.test'};
 const admin={...client,uid:'staff1',admin:true};
 const sub={endpoint:'https://web.push.apple.com/only-an-example',keys:{p256dh:webpush.generateVAPIDKeys().publicKey,auth:randomBytes(16).toString('base64url')}};
 process.env.NOTIFICATIONS_ENABLED='true';
 process.env.WEB_PUSH_PRIVATE_KEY=webpush.generateVAPIDKeys().privateKey;
 const sent:(string|null)[]=[];
 const send=async(subscription:typeof sub,notice:string|null)=>{assert.equal(subscription.endpoint,sub.endpoint);sent.push(notice);return 201;};
 const push=(operation:string,uid=client.uid)=>managePush(db,uid,{operation,subscription:sub},send);
 try{
  const contact=await mutate(db,admin,'customer-vehicle',{customer:{name:'Camila Rojas',phone:'+573009990102',email:'client@example.test'},vehicle:{plate:'DEMO12',brand:'Porsche',model:'Panamera',year:2023}});
  await mutate(db,client,'profile',{consent:true,name:'Camila Rojas',plate:'DEMO12'});
  assert.equal((await list(db,client,'vehicles')).items.length,0);
  await push('subscribe');
  await assert.rejects(()=>push('test','other'));
  await assert.rejects(()=>push('subscribe','other'));
  await push('unsubscribe','other');
  assert.equal((await pushInfo(db,client.uid)).devices.length,1);
  await push('test');
  assert.deepEqual(sent,[null]);
  let deliveredPreview=false;
  await managePush(db,client.uid,{operation:'test',subscription:sub},async(target,key,preview)=>{
   deliveredPreview=target.endpoint===sub.endpoint&&key===null&&preview===true;
   return 201;
  },true);
  assert.equal(deliveredPreview,true);
  const result=await mutate(db,admin,'link-customer',{contactId:contact.customerId,accountId:client.uid,confirmed:true});
  assert.ok('noticeId' in result&&result.noticeId);
  const key=result.noticeId;
  const summary=await dashboard(db,client);
  assert.equal(summary.vehicles.items[0].plate,'DEMO12');
  assert.ok(!('users' in summary)&&!('audit' in summary));
  assert.equal((await dashboard(db,{...client,uid:'other'})).vehicles.items.length,0);
  await Promise.all([deliverNotice(db,key,send),deliverNotice(db,key,send)]);
  assert.deepEqual(sent,[null,key]);
  const tomorrow=new Date(Date.now()+86400000);
  await db.collection('jobs').doc('reminder-test').set({ownerId:client.uid,nextReview:todayBogota(tomorrow),appointmentAt:tomorrow.toISOString(),status:'programado'});
  await createReminders(db);await createReminders(db);
  const reminders=(await list(db,client,'notifications')).items.filter(n=>n.jobId==='reminder-test');
  assert.equal(reminders.length,2);
  assert.equal(await deliverNotice(db,reminders[0].id,async()=>410),0);
  assert.deepEqual((await pushInfo(db,client.uid)).devices,[]);
  await push('subscribe');
  assert.equal(await deliverNotice(db,reminders[1].id,send),0);
  await push('unsubscribe');
  assert.equal((await pushInfo(db,client.uid)).devices.length,0);
 }finally{await db.terminate();}
});

test('La vista personal de prueba exige el administrador de Google vinculado y no modifica el taller',async()=>{
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8087');
 const db=new Firestore({projectId:'demo-detailing-experts'});
 const actor={uid:'previewOwner',admin:true,googleVerified:true,name:'Taller',email:'taller@example.test'};
 const ownerId=actor.uid;
 try{
  await db.collection('clientPreviews').doc(ownerId).set({
   enabled:true,version:1,ownerId,vehicles:[{ownerId,plate:'DEMO01'},{ownerId:'foreign',plate:'OTHER'}],
   notifications:[{ownerId,id:'notice1',read:false}],jobs:[{ownerId,id:'job1'}]
  });
  for(const other of [{...actor,googleVerified:false},{...actor,admin:false},{...actor,uid:'otherAdmin'}]){
   assert.equal(await clientPreview(db,other),null);
   await assert.rejects(()=>previewCollections(db,other),{status:403});
   await assert.rejects(()=>readPreviewNotice(db,other,'notice1'),{status:403});
   await assert.rejects(()=>savePreviewTest(db,other),{status:403});
  }
  const records=await previewCollections(db,actor);
  assert.deepEqual(records.vehicles,[{ownerId,plate:'DEMO01'}]);
  assert.deepEqual(records.users,[]);assert.deepEqual(records.audit,[]);
  await readPreviewNotice(db,actor,'notice1');
  assert.equal((await previewCollections(db,actor)).notifications[0].read,true);
  const notice=await savePreviewTest(db,actor);
  assert.equal((await previewCollections(db,actor)).notifications[0].id,notice.id);
  await readPreviewNotice(db,actor,notice.id);
  assert.equal((await previewCollections(db,actor)).notifications[0].read,true);
  assert.equal((await dashboard(db,actor)).vehicles.items.some(v=>v.plate==='DEMO01'),false);
  assert.equal((await list(db,actor,'notifications')).items.length,0);
  await assert.rejects(()=>list(db,actor,'clientPreviews'),{status:400});
  await assert.rejects(()=>readPreviewNotice(db,actor,'other'),{status:404});
  assert.equal(actor.admin,true);
 }finally{await db.terminate();}
});
