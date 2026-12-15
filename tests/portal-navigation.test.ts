import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sections,pageTitle,viewSwitch} from '../portal/src/navigation';

for(const admin of [true,false]){
 test('Barra móvil y menú Más sin secciones duplicadas en '+(admin?'administración':'cliente'),()=>{
  const items=sections(admin),main=items.filter(i=>i.main),more=sections(admin,true);
  assert.equal(main.length,4);
  assert.deepEqual(new Set([...main,...more].map(i=>i.key)),new Set(items.map(i=>i.key)));
  assert.equal(main.length+more.length,items.length);
  assert.equal(items.every(i=>i.icon.includes('<svg')&&i.label&&i.short),true);
  assert.equal(items.some(i=>i.key==='clientes'),admin);
  assert.equal(items.some(i=>i.key==='avisos'),true);
  assert.equal(pageTitle('ajustes',admin),'Mi cuenta');
  assert.equal(pageTitle('constructor',admin),'');
  assert.ok(viewSwitch(!admin).includes('vista='+(admin?'admin':'cliente')+'" aria-current="true"'));
 });
}
test('Los enlaces del taller no se muestran en la vista del cliente',()=>{
 for(const key of ['clientes','solicitudes','actividad'])assert.equal(pageTitle(key,false),'');
});
