import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {noticeActionLabel} from '../portal/src/navigation';

const script=readFileSync(new URL('../portal/sw.js',import.meta.url),'utf8');
const origin='https://portal.example.test';
function worker(windows:object[]=[]){
 const events:Record<string,(event:any)=>void>={};
 const notices:{title:string;body:string;data:unknown;icon:string;badge:string}[]=[];
 const opened:string[]=[];
 const self={
  location:{origin},
  addEventListener:(name:string,fn:(e:any)=>void)=>{events[name]=fn;},
  registration:{showNotification:(title:string,options:object)=>{notices.push({title,...options} as typeof notices[number]);}},
  clients:{matchAll:async()=>windows,openWindow:async(url:string)=>{opened.push(url);}}
 };
 runInNewContext(script,{self,URL});
 const fire=async(name:string,data:object)=>{
  let done:unknown;
  events[name]({...data,waitUntil:(p:unknown)=>{done=p;}});
  await done;
 };
 return {notices,opened,fire};
}
test('Una prueba abre Avisos de cliente y mantiene privados los datos del carro',async()=>{
 assert.equal(noticeActionLabel(true),'Probar notificaciones');
 const {notices,opened,fire}=worker();
 await fire('push',{data:{json:()=>({test:true,previewTest:true,body:'DEMO01'})}});
 assert.equal(notices.length,1);
 assert.equal(notices[0].title,'Experts');
 assert.equal(notices[0].icon,'/portal/icons/experts-192.png');
 assert.equal(notices[0].badge,'/portal/icons/experts-badge-96.png');
 assert.ok(!JSON.stringify(notices).includes('DEMO01'));
 await fire('notificationclick',{notification:{...notices[0],close(){}}});
 assert.deepEqual(opened,[origin+'/portal/?vista=cliente#avisos']);
});
test('Al tocar una prueba se reutiliza el portal abierto y se evita el ejemplo público',async()=>{
 let focused=false,received:unknown;
 const {opened,fire}=worker([
  {url:origin+'/portal/?demo=1',postMessage(){assert.fail('El ejemplo público está aislado');}},
  {url:origin+'/portal/?vista=admin',postMessage:(msg:unknown)=>{received=msg;},focus(){focused=true;}}
 ]);
 await fire('notificationclick',{notification:{data:{previewTest:true},close(){}}});
 assert.equal(focused,true);
 assert.equal(JSON.stringify(received),JSON.stringify({type:'open-notices',previewTest:true}));
 assert.equal(opened.length,0);
});
test('Un aviso normal abre el portal habitual',async()=>{
 assert.equal(noticeActionLabel(false),'Configurar avisos');
 const {opened,fire}=worker();
 await fire('notificationclick',{notification:{data:{},close(){}}});
 assert.deepEqual(opened,[origin+'/portal/#avisos']);
});
