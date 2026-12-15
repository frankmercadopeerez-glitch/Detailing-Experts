import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

test('Los enlaces, botones y plantillas del sitio y el portal no incluyen flechas',()=>{
 const files=['.','blog','servicios','portal','portal/src','css','js','scripts'].flatMap(folder=>
  readdirSync(folder).filter(name=>folder==='.'?name.endsWith('.html'):/\.(?:html|ts|css|js|py)$/.test(name))
   .map(name=>join(folder,name))
 );
 const arrows=/[\u2190-\u21ff\u2039\u203a\u2794-\u27bf]|\u00e2\u2020\u2019|&(?:[nsewrlud]*arr|[lr]saquo|#x219[\da-f]|#859[2-9]);|\\(?:u|0{0,2})219[\da-f]/i;
 const matches=files.filter(file=>arrows.test(readFileSync(file,'utf8')));
 assert.deepEqual(matches,[]);
});
