import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import webpush from 'web-push';
import {isPushEndpoint,subscriptionSchema,pushConfig,sendWebPush} from '../server/push';
import {demoData,demoPhotos} from '../portal/src/demo';

test('El ejemplo enlaza servicios, historial, fotos, avisos y pagos al mismo carro',()=>{
 const data=demoData();
 assert.equal(data.me.admin,false);
 assert.equal(data.vehicles.length,1);
 assert.ok(data.jobs.every(j=>j.ownerId===data.me.uid&&j.vehicleId===data.vehicles[0].id));
 assert.ok(data.jobs.some(j=>j.status==='entregado'&&demoPhotos(j.id).length>1));
 assert.ok(data.jobs.some(j=>j.appointmentAt&&j.status==='programado'));
 assert.ok(data.jobs.some(j=>j.nextReview&&j.status==='en_proceso'));
 assert.ok([...data.notifications,...data.invoices].every(n=>data.jobs.some(j=>j.id===n.jobId)));
});

test('Solo suscripciones de servicios de notificaciones compatibles',()=>{
 for(const value of ['https://fcm.googleapis.com/fcm/send/device:example-2','https://web.push.apple.com/ABC_def-009','https://updates.push.services.mozilla.com/wpush/v2/12345','https://wns2-db3p.notify.windows.com/w/?token=mock']){
  assert.ok(isPushEndpoint(value));
 }
 for(const value of ['http://fcm.googleapis.com/fcm/send/test','https://web.push.apple.com.other.test/abc','https://web.push.apple.com:8080/abc','https://someone@web.push.apple.com/abc','https://127.0.0.1/x','https://fcm.googleapis.com/other/abc']){
  assert.equal(isPushEndpoint(value),false);
 }
});
test('Firma y cifrado Web Push sin salir a la red',async t=>{
 const pair=webpush.generateVAPIDKeys();
 process.env.NOTIFICATIONS_ENABLED='false';
 process.env.WEB_PUSH_PRIVATE_KEY=pair.privateKey;
 assert.equal(pushConfig(),null);
 process.env.NOTIFICATIONS_ENABLED='true';
 assert.equal(pushConfig()?.publicKey,pair.publicKey);
 const subscription={endpoint:'https://web.push.apple.com/only-an-example',keys:{p256dh:webpush.generateVAPIDKeys().publicKey,auth:randomBytes(16).toString('base64url')}};
 assert.equal(subscriptionSchema.safeParse({...subscription,keys:{...subscription.keys,p256dh:'A'.repeat(87)}}).success,false);
 t.mock.method(globalThis,'fetch',async(url:string,details:RequestInit)=>{
  assert.equal(url,subscription.endpoint);
  assert.equal(details.redirect,'error');
  const headers=new Headers(details.headers);
  assert.equal(headers.get('content-encoding'),'aes128gcm');
  assert.match(headers.get('authorization')||'',/^vapid /);
  assert.ok(!Buffer.from(details.body as Uint8Array).toString().includes('sample-key'));
  return new Response(null,{status:201});
 });
 assert.equal(await sendWebPush(subscriptionSchema.parse(subscription),'sample-key'),201);
});
