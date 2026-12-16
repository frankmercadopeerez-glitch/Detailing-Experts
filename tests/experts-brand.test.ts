import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import sharp from 'sharp';
import {brandLink} from '../portal/src/branding';

const read=(path:string)=>readFileSync(new URL('..'+path,import.meta.url));
const manifest=JSON.parse(read('/portal/manifest.webmanifest').toString());

test('Experts conserva la identidad de la instalación y los accesos al portal',async()=>{
 assert.equal(manifest.name,'Experts');
 assert.equal(manifest.short_name,'Experts');
 for(const key of ['id','scope','start_url'])assert.equal(manifest[key],'/portal/');
 assert.match(brandLink,/src="\/portal\/icon.svg"/);
 assert.match(brandLink,/>Experts</);
 const svg=read('/portal/icon.svg').toString();
 assert.equal(svg.match(/<path /g)?.length,3);
 assert.doesNotMatch(svg,/<image|<text|data:image/);
 for(const page of ['index.html','privacidad.html','offline.html']){
  const html=read('/portal/'+page).toString();
  assert.match(html,/<title>[^<]*Experts<\/title>/);
  assert.match(html,/name="apple-mobile-web-app-title" content="Experts"/);
  assert.match(html,/rel="icon"[^>]*href="\/portal\/icon.svg"/);
  assert.match(html,/rel="apple-touch-icon"[^>]*href="\/portal\/icons\/experts-180.png"/);
  assert.match(html,/rel="manifest" href="\/portal\/manifest.webmanifest"/);
  assert.doesNotMatch(html,/<(?:img|link)[^>]*(?:brand-icon|Detailing|app-180)/i);
 }
 assert.equal(JSON.parse(read('/manifest.json').toString()).short_name,'Detailing Experts');
 for(const shortcut of manifest.shortcuts){
  assert.ok(shortcut.url.startsWith('/portal/'));
  assert.deepEqual(shortcut.icons[0],manifest.icons[0]);
 }
});

test('Los iconos tienen los tamaños declarados y el formato adecuado para cada uso',async()=>{
 for(const {src,sizes} of manifest.icons){
  const {width,height,hasAlpha}=await sharp(read(src)).metadata();
  assert.equal(sizes,width+'x'+height);
  assert.equal(hasAlpha,false);
 }
 for(const [name,size,alpha] of [['experts-180',180,false],['experts-favicon-32',32,true],['experts-badge-96',96,true],['experts-x-4096',4096,true]] as const){
  const {width,height,hasAlpha}=await sharp(read('/portal/icons/'+name+'.png')).metadata();
  assert.deepEqual([width,height,hasAlpha],[size,size,alpha]);
 }
 const mask=manifest.icons.find((icon:{purpose:string})=>icon.purpose==='maskable');
 const {data,info}=await sharp(read(mask.src)).raw().toBuffer({resolveWithObject:true});
 const side=info.width;
 let blue=0,maxRadius=0;
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  if(data[(y*side+x)*info.channels+2]<48)continue;
  blue++;
  maxRadius=Math.max(maxRadius,Math.hypot(x+.5-side/2,y+.5-side/2));
 }
 assert.ok(blue>side*side*.08);
 assert.ok(maxRadius<=side*.4,'Los extremos de la X deben quedar dentro del círculo seguro');
});
