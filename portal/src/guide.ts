import {enablePush,disablePush,testPush,hasPush,supportsPush,type PushInfo} from './client';
import {noticeActionLabel} from './navigation';

type Device='ios'|'android'|'desktop';
type Prompt=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>};
let installPrompt:Prompt|undefined;
export const standalone=()=>matchMedia('(display-mode: standalone)').matches||(navigator as Navigator&{standalone?:boolean}).standalone===true;
let installed=standalone();
window.addEventListener('beforeinstallprompt',e=>{
 e.preventDefault();installPrompt=e as Prompt;
 window.dispatchEvent(new Event('installstate'));
});
window.addEventListener('appinstalled',()=>{
 installed=true;installPrompt=undefined;
 window.dispatchEvent(new Event('installstate'));
});
const icon=(path:string)=>`<svg width="20" height="20" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" fill="none" aria-hidden="true">${path}</svg>`;
export const guideIcon=icon('<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>');
export const carIcon=icon('<path d="M3 11l3-6h12l3 6m-18 0v7h18v-7Zm2 7v2m14-2v2M6 14h2m8 0h2"/>');
export const bellIcon=icon('<path d="M6 9a6 6 0 1 1 12 0c0 4 1 6 2 8H4c1-2 2-4 2-8Zm4 11a2.5 2.5 0 0 0 4 0"/>');
const share=icon('<path d="M7 9H4v12h16V9h-3M12 15V2m-4 4 4-4 4 4"/>');
const device:Device=/iPad|iPhone|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'ios':/Android/i.test(navigator.userAgent)?'android':'desktop';
const steps={
 ios:`En <b>Safari</b>, toca ${share} <b>Compartir</b> y luego <b>Agregar a Inicio</b>. Si aparece «Abrir como app web», actívalo. Toca <b>Agregar</b>.`,
 android:'En <b>Chrome</b>, abre el menú <b>⋮</b> y elige <b>Agregar a la pantalla principal</b> → <b>Instalar</b>.',
 desktop:'En <b>Chrome o Edge</b>, pulsa el icono de instalación en la barra de direcciones y confirma con <b>Instalar</b>.'
};
export function showGuide(info?:PushInfo,demo=false,onTest?:(notice:Record<string,any>)=>void){
 if(document.querySelector('.app-guide[open]'))return;
 const dialog=document.createElement('dialog');
 const compact=!!info&&standalone();
 const preview=!!onTest;
 const connectedTip=preview?'Al abrir Detailing, elige <b>Cliente</b> para ver tu vehículo de prueba.':'Activa los avisos solo en tus dispositivos personales.';
 const signInTip=preview?'Toca <b>Continuar con Google</b>, usa tu misma cuenta y elige <b>Cliente</b>.':'Abre Detailing, toca <b>Continuar con Google</b> y confirma tu nombre y placa la primera vez. El taller verificará tu vehículo.';
 const enableTip=`En <b>Avisos</b>, toca <b>${noticeActionLabel(preview)}</b>. Elige <b>Activar notificaciones</b> y luego <b>Permitir</b>.`;
 const testTip='Toca <b>Enviar notificación de prueba</b> y revisa el centro de notificaciones de este dispositivo.';
 dialog.className=compact?'app-guide installed-guide':'app-guide';
 dialog.setAttribute('aria-labelledby','guide-title');
 dialog.innerHTML=`<div class="dialog-heading"><div><span class="eyebrow">DETAILING EXPERTS</span><h2 id="guide-title">${compact?'Avisos en este dispositivo':'Tu carro en el celular'}</h2></div><button type="button" class="icon-button" aria-label="Cerrar guía">✕</button></div>
 <div class="guide-tabs" role="group" aria-label="Elige tu dispositivo"><button data-platform="ios">iPhone / iPad</button><button data-platform="android">Android</button><button data-platform="desktop">Computador</button></div>
 <ol class="guide-steps"></ol><div class="guide-actions"></div><p class="guide-result" role="status"></p>
 <p class="guide-tip">Los avisos son opcionales. Puedes cambiarlos en <b>Mi cuenta</b>. Al cerrar sesión se desactivan en este dispositivo.</p>`;
 document.body.append(dialog);
 let active=device;
 let enabled=false,working=false;
 const stepsHost=dialog.querySelector('ol')!;
 const actions=dialog.querySelector<HTMLElement>('.guide-actions')!;
 const status=dialog.querySelector<HTMLElement>('.guide-result')!;
 const tabs=dialog.querySelectorAll<HTMLButtonElement>('[data-platform]');
 const button=(id:string,text:string,secondary=false)=>`<button class="${secondary?'secondary':'primary'}" data-guide="${id}">${text}</button>`;
 function draw(){
  const local=device===active;
  const isInstalled=local&&(installed||standalone());
  const iosInstall=device==='ios'&&!standalone();
  const blocked=supportsPush()&&Notification.permission==='denied';
  tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.platform===active)));
  stepsHost.innerHTML=`<li><strong>${isInstalled?'App instalada':'Instala el portal'}</strong><p>${isInstalled?'Ya puedes abrir Detailing desde el icono de la app.':steps[active]}</p></li>
  <li><strong>${info&&local?'Tu cuenta está conectada':'Entra desde la app'}</strong><p>${info&&local?connectedTip:signInTip}</p></li>
  <li><strong>${local&&enabled?'Avisos activados':'Activa los avisos'}</strong><p>${local&&enabled?testTip:enableTip}${active==='ios'?' En iPhone y iPad, usa la app instalada con iOS o iPadOS 16.4 o posterior.':''}</p></li>`;
  if(compact){
   const heading=enabled?'Notificaciones activadas':preview?'Prueba en este dispositivo':'Recibe avisos del taller';
   const hint=preview?'Toca <b>Activar notificaciones</b> y elige <b>Permitir</b>. Podrás enviar una prueba solo a este dispositivo.':'Activa las notificaciones y elige <b>Permitir</b> para recibir novedades de tus trabajos y citas.';
   stepsHost.innerHTML=`<li>${bellIcon}<strong>${heading}</strong><p>${enabled?testTip:hint}</p></li>`;
  }
  actions.innerHTML='';
  if(!local){if(demo)actions.innerHTML='<a href="/portal/" class="secondary">Ir a mi portal →</a>';return;}
  if(!isInstalled&&installPrompt)actions.innerHTML+=button('install',guideIcon+' Instalar app',!!info);
  if(demo)actions.innerHTML+='<a href="/portal/" class="secondary">Ir a mi portal →</a>';
  else if(!info)actions.innerHTML+=button('access','Ir al ingreso',!!installPrompt);
  else if(enabled)actions.innerHTML+=button('test',bellIcon+' Enviar notificación de prueba')+button('off','Desactivar avisos',true);
  else if(iosInstall)status.textContent='Abre el icono de Detailing desde Inicio para activar los avisos.';
  else if(!supportsPush())status.textContent='Este navegador no admite notificaciones. Puedes leerlas en Avisos.';
  else if(blocked)status.textContent='Los avisos están bloqueados. Permítelos en los ajustes de la app o del navegador y vuelve aquí.';
  else if(!info.publicKey)status.textContent='No se pudieron activar los avisos. Puedes leerlos en el portal.';
  else actions.innerHTML+=button('on',bellIcon+' Activar notificaciones');
  actions.querySelectorAll('button').forEach(b=>b.disabled=working);
 }
 const refresh=async()=>{
  if(info)enabled=await hasPush(info).catch(()=>false);
  draw();
 };
 const update=()=>{status.textContent='';draw();};
 window.addEventListener('installstate',update);
 const resume=()=>{if(!working){status.textContent='';void refresh();}};
 window.addEventListener('focus',resume);
 dialog.addEventListener('close',()=>{window.removeEventListener('installstate',update);window.removeEventListener('focus',resume);dialog.remove();},{once:true});
 dialog.querySelector('.icon-button')!.addEventListener('click',()=>dialog.close());
 tabs.forEach(tab=>tab.addEventListener('click',()=>{active=tab.dataset.platform as Device;update();}));
 actions.addEventListener('click',async e=>{
  const action=(e.target as HTMLElement).closest('button')?.dataset.guide;
  if(!action||working)return;
  if(action==='access'){dialog.close();document.querySelector<HTMLElement>('[data-action="login"]')?.focus();return;}
  working=true;
  status.textContent='Un momento…';
  actions.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{
   if(action==='install'&&installPrompt){
    const prompt=installPrompt;
    await prompt.prompt();
    installPrompt=undefined;
    const choice=await prompt.userChoice;
    status.textContent=choice.outcome==='accepted'?'Abre la app desde el nuevo icono.':'Puedes instalarla más tarde desde el menú del navegador.';
   }
   if(action==='on'&&info){await enablePush(info);status.textContent='Ya puedes enviar una notificación de prueba.';}
   if(action==='test'&&info){
    const notice=await testPush(!!onTest);
    if(notice&&dialog.open)onTest?.(notice);
    status.textContent='Prueba enviada. Busca el aviso de Detailing Experts en este dispositivo.';
   }
   if(action==='off'&&info){await disablePush(info);status.textContent='Avisos desactivados en este dispositivo.';}
  }catch(err){
   status.textContent=err instanceof Error&&!(err instanceof DOMException)?err.message:'No se pudo completar. Comprueba los permisos y vuelve a intentarlo.';
  }finally{working=false;await refresh();}
 });
 draw();dialog.showModal();void refresh();
}
