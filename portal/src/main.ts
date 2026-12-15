import {brandLink,accessHeader} from './branding';
import {googleLogo,mountAccess,registrationView} from './access';
import './style.css';
import './brand.css';
import './usability.css';
import './customer.css';
import './mobile.css';
import {glyph,pageTitle,sections,viewSwitch} from './navigation';
import {showGuide,guideIcon,carIcon,bellIcon,standalone} from './guide';
import {api,setup,login,logout,ready,compressPhoto} from './client';
const sample=new URLSearchParams(location.search).get('demo')==='1';
type Row=Record<string,any>;
const root=document.querySelector<HTMLDivElement>('#app')!;
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const money=(v:number)=>new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(v/100);
const date=(v:string)=>v?new Intl.DateTimeFormat('es-CO',{day:'numeric',month:'short',year:'numeric',timeZone:'America/Bogota'}).format(new Date(v.length===10?v+'T12:00:00-05:00':v)):'Por definir';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const stateLabel=(j:Row)=>!['listo','entregado','cancelado'].includes(j.status)&&j.deadline<today()?'atrasado':j.status;
const labels:Row={programado:'Programado',en_proceso:'En proceso',listo:'Listo para entregar',entregado:'Entregado',atrasado:'Atrasado',cancelado:'Cancelado',pending:'Pendiente',paid:'Pagado',pendiente:'Pendiente',atendida:'Atendida',rechazada:'Rechazada'};
const pill=(s:string)=>`<span class="pill ${esc(s)}">${esc(labels[s]||s)}</span>`;
let me:Row|null=null,demo=false,busy=false,serverStatus:Row={},page='resumen',query='';
let preview=false,sessionVersion=0;
let data:Record<string,Row[]>={vehicles:[],jobs:[],invoices:[],requests:[],notifications:[],users:[],audit:[],privacyRequests:[]};
let showArchived=false,jobFilter='todos',vehicleFilter='',currentPhotos:Row[]=[];
let cursors:Record<string,string|null>={};
const toast=(text:string)=>{const host=document.querySelector('#toast');if(!host)return;host.textContent=text;setTimeout(()=>{if(host.textContent===text)host.textContent='';},6500);};
const vehicle=(id:string)=>data.vehicles.find(v=>v.id===id);
const carName=(id:string)=>{const v=vehicle(id);return v?`${v.brand} ${v.model} · ${v.plate}`:'Vehículo registrado';};
const clientName=(id:string)=>data.users.find(u=>u.id===id)?.name||'Cliente';
function view(){
 const value=location.hash.slice(1).split('?')[0];
 page=pageTitle(value,!!me?.admin)?value:'resumen';
 if(page!==value&&value&&value!=='instalar')history.replaceState(null,'',location.pathname+location.search+'#resumen');
 query='';jobFilter='todos';showArchived=false;
 vehicleFilter=new URLSearchParams(location.hash.split('?')[1]||'').get('vehiculo')||'';
 render();window.scrollTo({top:0,behavior:'instant'});
}
function guideFromLink(){
 if(location.hash!=='#instalar'||(!me&&new URLSearchParams(location.search).get('vista')==='cliente'))return;
 history.replaceState(null,'',location.pathname+location.search);
 showNoticesGuide();
}
window.addEventListener('hashchange',()=>{if(location.hash==='#instalar')guideFromLink();else if(me)view();});


window.addEventListener('offline',()=>toast('Sin conexión. Los cambios necesitan internet.'));
const btn=(action:string,text:string,kind='secondary',attrs='')=>`<button type="button" class="${kind}" data-action="${action}" ${attrs}>${text}</button>`;
function loginView(){root.innerHTML=`${accessHeader}<main class="login"><div class="login-visual">${brandLink}<div><span class="eyebrow">EL CUIDADO CONTINÚA</span><h1>Tu vehículo.<br>Siempre al día.</h1><p>El próximo mantenimiento, cada detalle del trabajo y la tranquilidad de tenerlo todo a mano.</p></div><div class="login-bottom"><span>01 / HISTORIAL</span><span>02 / REVISIONES</span><span>03 / CUIDADO</span></div></div><section class="login-panel"><a href="/" class="back">← Volver al sitio web</a><div class="login-box"><span class="eyebrow">PORTAL DE CLIENTES</span><h2>Bienvenido a tu espacio.</h2><p>${new URLSearchParams(location.search).get('vista')==='cliente'?'Ingresa con tu cuenta de Google para ver tu vehículo.':'Ingresa o regístrate para consultar fotos, servicios y próximas citas.'}</p><label class="consent"><input type="checkbox" id="consent"> <span>He leído el <a href="/portal/privacidad.html" target="_blank" rel="noopener">aviso de privacidad del portal</a> y autorizo el tratamiento de mis datos para gestionar mis servicios.</span></label>${btn('login',googleLogo+' Continuar con Google','primary wide',!ready||!serverStatus.configured?'disabled':'')}<div class="fine access-tools"><a href="/portal/?demo=1">${carIcon} Ver carro de ejemplo</a>${btn('install',standalone()?bellIcon+' Guía de avisos':guideIcon+' Instalar app y avisos','guide-shortcut')}</div>${!ready||!serverStatus.configured?'<div class="notice">Estamos preparando el portal. El acceso estará disponible cuando finalice la configuración.</div>':''}${import.meta.env.DEV?`<div class="demo-entry"><p>Vista previa local · datos de ejemplo</p>${btn('demo-client','Explorar como cliente')}${btn('demo-admin','Explorar administración')}</div>`:''}</div><footer><a href="/portal/privacidad.html" target="_blank" rel="noopener">Privacidad</a> · Detailing Experts</footer></section></main>`;bind();mountAccess(root.querySelector<HTMLElement>('.login-box')!,ready&&!!serverStatus.configured);}
async function load(){
 if(demo||!me)return;
 if(preview){
  const session=sessionVersion;
  const records=await api('client-preview');
  if(me&&preview&&session===sessionVersion){data=records;cursors={};}
  return;
 }
 const owner=me.uid;
 const pages:Record<string,{items:Row[];nextCursor:string|null}>=await api('dashboard');
 const next:Record<string,Row[]>={},pending:Record<string,string|null>={};
 for(const [collection,first] of Object.entries(pages)){
  next[collection]=first.items;
  let cursor=first.nextCursor;
  while(collection!=='audit'&&cursor&&me?.uid===owner){
   const page=await api('list',undefined,{collection,cursor});
   next[collection].push(...page.items);cursor=page.nextCursor;
  }
  pending[collection]=cursor;
 }
 if(me?.uid===owner){data={users:[],audit:[],...next};cursors=pending;}
}

const empty=(title:string,text:string)=>`<div class="empty"><span class="empty-icon">◇</span><h3>${title}</h3><p>${text}</p></div>`;
function jobCard(j:Row){return `<button class="job-card" data-action="job-detail" data-id="${esc(j.id)}"><div class="row">${pill(stateLabel(j))}<span class="small">${date(j.deadline)}</span></div><h3>${esc(j.service)}</h3><p>${esc(carName(j.vehicleId))}</p><div class="job-foot"><span>${me?.admin?esc(clientName(j.ownerId)):'Ver trabajo y fotografías'}</span><span>↗</span></div></button>`;}
function stats(){const open=data.jobs.filter(j=>!['entregado','cancelado'].includes(j.status));const overdue=open.filter(j=>stateLabel(j)==='atrasado');return `<div class="stats"><article><span>${me?.admin?'Trabajos activos':'Mis vehículos'}</span><strong>${me?.admin?open.length:data.vehicles.length.toString().padStart(2,'0')}</strong><small>${me?.admin?'Programados o en curso':'Vinculados a tu cuenta'}</small></article><article><span>${me?.admin?'Necesitan atención':'Próximas revisiones'}</span><strong>${me?.admin?overdue.length:data.jobs.filter(j=>j.nextReview&&j.nextReview>=today()&&j.status!=='cancelado').length}</strong><small>${me?.admin?'Con fecha límite vencida':'Cuidado programado'}</small></article><article><span>Pagos pendientes</span><strong class="amount">${money(data.invoices.filter(i=>i.status==='pending').reduce((s,i)=>s+i.amountCents,0))}</strong><small>${me?.admin?'Cobros registrados':'Saldo por servicios registrados'}</small></article></div>`;}
function overview(){if(!me?.admin)return customerOverview();const next=data.jobs.filter(j=>j.nextReview>=today()&&j.status!=='cancelado').sort((a,b)=>a.nextReview.localeCompare(b.nextReview))[0];return `${stats()}<div class="quick-actions">${btn('new-job',glyph('plus')+'Nuevo trabajo','primary')}${btn('new-vehicle',glyph('vehiculos')+'Cliente y vehículo','secondary')}<a class="secondary" href="#solicitudes">${glyph('solicitudes')}Solicitudes${data.requests.some(r=>r.status==='pendiente')?' · '+data.requests.filter(r=>r.status==='pendiente').length:''}</a></div><div class="overview-grid"><section><div class="section-title"><h2>${me?.admin?'En el taller':'Tus trabajos'}</h2><a href="#trabajos">Ver todos ↗</a></div><div class="cards">${data.jobs.slice(0,4).map(jobCard).join('')||empty('Aún no hay trabajos','Aquí verás el avance y el historial de los trabajos.')}</div></section><aside><div class="review-card"><span class="eyebrow">PRÓXIMA REVISIÓN</span><div class="calendar-mark">↗</div><h2>${next?date(next.nextReview):'Sin fecha programada'}</h2><p>${next?`${esc(next.service)}<br>${esc(carName(next.vehicleId))}`:'Aquí aparecerá la siguiente revisión recomendada.'}</p><a class="primary" href="#mantenimientos">${me?.admin?'Revisar agenda':'Ver mantenimientos'} →</a></div></aside></div>`;}
function vehicles(){return `<div class="section-title"><p>Consulta cada vehículo y su historial.</p>${me?.admin?btn('new-vehicle','+ Registrar vehículo','primary'):''}</div><div class="cards">${data.vehicles.filter(v=>showArchived||!v.archived).filter(matches).map(v=>`<article class="vehicle-card"><div class="row"><span class="eyebrow">${esc(v.brand)}</span><span class="plate">${esc(v.plate)}</span></div>${demo||preview?'<img class="sample-vehicle-photo" src="/images/portal-hero.webp" alt="Porsche Panamera negro">':`<svg viewBox="0 0 240 100" aria-hidden="true" class="car-art"><path d="M30 62 44 37Q48 31 61 31h86q13 0 25 17l25 8q14 3 14 17v7H22V69q0-6 8-7z"/><path d="M59 35 48 57h112l-18-22z"/><circle cx="63" cy="78" r="13"/><circle cx="170" cy="78" r="13"/></svg>`}<h2>${esc(v.model)}</h2><p>${esc(v.year)} · ${esc(v.color||'Color no registrado')}</p>${me?.admin?`<p>${esc(clientName(v.ownerId))}</p>`:''}<a href="#trabajos?vehiculo=${esc(v.id)}">Ver historial →</a>${v.archived?'<p class="archived-label">Archivado</p>':''}${me?.admin?`<div class="record-actions">${btn('edit-vehicle','Editar','secondary',`data-id="${esc(v.id)}"`)}${btn('archive-vehicle',v.archived?'Restaurar':'Archivar','secondary',`data-id="${esc(v.id)}"`)}</div>`:''}</article>`).join('')||empty('Aún no hay vehículos',me?.admin?'Registra un vehículo o revisa la búsqueda.':'El taller verificará tu placa y vinculará tu historial.')}</div>${more('vehicles')}`;}
function matches(row:Row){const related=[row.vehicleId?carName(row.vehicleId):'',row.ownerId?clientName(row.ownerId):''];return (JSON.stringify(row)+' '+related.join(' ')).toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es'));}
function jobMatches(j:Row){return matches(j)&&(!vehicleFilter||j.vehicleId===vehicleFilter)&&(jobFilter==='todos'||stateLabel(j)===jobFilter);}
function more(collection:string){return cursors[collection]?btn('load-more','Cargar más registros','secondary',`data-collection="${collection}"`):'';}
function jobs(){
 const states=['todos','programado','en_proceso','listo','atrasado','entregado','cancelado'];
 return `<div class="section-title"><p>Consulta el avance, la entrega y las fotos de cada servicio.</p>${me?.admin?btn('new-job','+ Nuevo trabajo','primary'):''}</div>${vehicleFilter?`<div class="notice">Historial de ${esc(carName(vehicleFilter))} · <a href="#trabajos">Ver todos los vehículos</a></div>`:''}<label class="job-status-select">Estado<select id="job-status">${states.map(s=>`<option value="${s}" ${jobFilter===s?'selected':''}>${labels[s]||'Todos'}</option>`).join('')}</select></label><div class="filters">${states.map(s=>btn('filter',labels[s]||'Todos','chip '+(jobFilter===s?'selected':''),`data-filter="${s}" aria-pressed="${jobFilter===s}"`)).join('')}</div><div class="cards" id="job-list">${data.jobs.filter(jobMatches).map(jobCard).join('')||(query||jobFilter!=='todos'?empty('Sin coincidencias','Prueba otro estado o cambia la búsqueda.'):empty('Sin trabajos registrados','Aquí aparecerán los servicios registrados por el taller.'))}</div>${more('jobs')}`;}
const guideButton=(label:string,style='secondary')=>btn('install',bellIcon+' '+label,style);
function agenda(jobs:Row[]){
 const now=Date.now();
 return jobs.filter(j=>j.status!=='cancelado').flatMap(j=>{
  const events=[];
  if(j.appointmentAt&&j.status==='programado'&&Date.parse(j.appointmentAt)>=now)
   events.push({job:j,when:j.appointmentAt,review:false});
  if(j.nextReview)events.push({job:j,when:j.nextReview,review:true});
  return events;
 }).sort((a,b)=>Number(a.when<today())-Number(b.when<today())||a.when.localeCompare(b.when));
}
const timeOf=(v:string)=>new Date(v).toLocaleTimeString('es-CO',{hour:'numeric',minute:'2-digit',timeZone:'America/Bogota'});
const numberPlate=(v:Row)=>`<span class="car-plate">${esc(v.plate)}</span>`;
function customerOverview(){
 const cars=data.vehicles.filter(v=>!v.archived);
 const car=cars.find(v=>v.id===vehicleFilter)||cars[0];
 if(!car)return `<section class="first-car"><span class="eyebrow">REGISTRO COMPLETO</span>
  <h2>Estamos verificando tu vehículo</h2><p>Placa registrada ${numberPlate({plate:me?.profile?.registrationPlate})}</p>
  <p>El taller comprobará tus datos antes de mostrarte fotos, servicios y pagos. Activa los avisos para saber cuándo esté listo.</p>
  <div class="record-actions">${guideButton('Activar notificaciones','primary')}<a class="secondary" href="/portal/?demo=1">Ver carro de ejemplo</a></div>
  <a href="https://wa.me/573016501515" target="_blank" rel="noopener noreferrer">Consultar al taller por WhatsApp ↗</a></section>`;
 const jobs=data.jobs.filter(j=>j.vehicleId===car.id);
 const current=jobs.find(j=>['en_proceso','listo','atrasado'].includes(stateLabel(j)));
 const events=agenda(jobs);
 const next=events.find(e=>e.when>=today());
 const review=events.find(e=>e.review&&e.when>=today());
 const focus=current||next?.job||jobs[0];
 const tasks:Row[]=focus?.checklist||[],count=tasks.filter(t=>t.done).length;
 const history=jobs.filter(j=>j!==focus);
 const invoices=data.invoices.filter(i=>jobs.some(j=>j.id===i.jobId));
 const due=invoices.filter(i=>i.status==='pending').reduce((sum,i)=>sum+i.amountCents,0);
 const warranty=jobs.filter(j=>j.status!=='cancelado'&&j.warrantyUntil>=today()).sort((a,b)=>b.warrantyUntil.localeCompare(a.warrantyUntil))[0];
 return `${cars.length>1?`<nav class="car-switch" aria-label="Seleccionar vehículo">${cars.map(v=>`<a href="#resumen?vehiculo=${esc(v.id)}" aria-current="${v.id===car.id}">${esc(v.plate)}</a>`).join('')}</nav>`:''}
  <div class="garage">
   <section class="car-summary ${demo||preview?'sample-car':''}">
    <div class="car-id"><span class="eyebrow">MI VEHÍCULO</span>${numberPlate(car)}</div>
    <h2>${esc(car.brand)} ${esc(car.model)}</h2><p>${[car.year,car.color].filter(Boolean).map(esc).join(' · ')}</p>
    ${focus?`<div class="car-progress"><div class="row">${pill(stateLabel(focus))}${tasks.length?`<small>${count} de ${tasks.length} tareas</small>`:''}</div>
     <h3>${esc(focus.service)}</h3>
     ${tasks.length?`<progress aria-label="Avance del servicio" max="${tasks.length}" value="${count}"></progress>`:''}
     <div class="car-action">${btn('job-detail','Ver trabajo y fotos →','primary',`data-id="${esc(focus.id)}"`)}${current?`<span>Entrega prevista<br><b>${date(current.deadline)}</b></span>`:''}</div>
    </div>`:'<p>El primer servicio aparecerá aquí cuando lo registre el taller.</p>'}
   </section>
   <aside class="car-dates">
    <a class="next-date" href="#mantenimientos"><span class="eyebrow">${next&&!next.review?'CITA CONFIRMADA':'PRÓXIMA REVISIÓN'} ↗</span>
     <strong>${next?date(next.when):'Por programar'}${next&&!next.review?' · '+timeOf(next.when):''}</strong>
     ${next?`<span>${esc(next.job.service)}</span>`:'<span>Ver mantenimientos</span>'}
    </a>
    ${review&&review!==next?`<a href="#mantenimientos"><span>Revisión sugerida</span><strong>${date(review.when)}</strong></a>`:''}
    ${warranty?`<button data-action="job-detail" data-id="${esc(warranty.id)}"><span>Garantía hasta</span><strong>${date(warranty.warrantyUntil)}</strong></button>`:''}
    <a href="#pagos"><span>${demo||preview?'Saldo de ejemplo':'Saldo pendiente'}</span><strong>${money(due)} ↗</strong></a>
    ${guideButton(demo?'Cómo recibir avisos':guideLabel(),'guide-link')}
   </aside>
  </div>
  <section class="car-history"><div class="section-title"><h2>Servicios del vehículo</h2><a href="#trabajos?vehiculo=${esc(car.id)}">Ver todos ↗</a></div>
   <div class="cards">${history.slice(0,4).map(jobCard).join('')||(!focus?empty('Sin servicios registrados','Cuando el taller programe un servicio, lo verás aquí.'):jobCard(focus))}</div>
  </section>`;
}
function maintenance(){
 const events=agenda(data.jobs);
 return `<div class="section-title"><p>Las citas incluyen hora de llegada. Las revisiones son fechas sugeridas por el taller.</p>${me?.admin?btn('new-job','Programar trabajo','primary'):demo||preview?'':btn('new-request','Solicitar una cita','primary')}</div>
 <div class="timeline">${events.map(({job,when,review})=>`<article><div class="timeline-date">${date(when)}</div><div>
 <span class="eyebrow">${review?'REVISIÓN RECOMENDADA':'CITA CONFIRMADA · '+timeOf(when)}</span>
 <h3>${esc(job.service)}</h3><p>${esc(carName(job.vehicleId))}</p>${review&&when<today()?pill('atrasado'):''}</div>${btn('job-detail','Ver detalle','secondary',`data-id="${esc(job.id)}"`)}</article>`).join('')||empty('Tu agenda está al día','Cuando haya una revisión o una cita, la encontrarás aquí.')}</div>${more('jobs')}${!me?.admin?`<h2 class="spaced">Mis solicitudes</h2>${requestsList()}`:''}`;
}
function payments(){return `<div class="section-title"><p>${demo||preview?'Valores ficticios en pesos colombianos. No se realizarán cobros.':'Consulta tus cobros y los pagos confirmados.'}</p>${me?.admin?btn('new-invoice','+ Crear cobro','primary'):''}</div>${!demo&&!preview&&!me?.admin&&!serverStatus.payments&&data.invoices.some(i=>i.status==='pending')?'<div class="notice">Para pagar por transferencia o en efectivo, consulta al taller.</div>':''}<div class="invoice-list">${data.invoices.filter(matches).map(i=>`<article><div><span class="eyebrow">${esc(i.reference)}</span><h3>${esc(i.description)}</h3><p>${i.status==='paid'&&i.paidAt?'Pagado el '+date(i.paidAt):'Vence el '+date(i.dueDate)}</p>${pill(i.status)}</div><div class="invoice-amount"><strong>${money(i.amountCents)}</strong>${i.status==='pending'&&me?.admin?btn('manual-payment','Registrar pago recibido','secondary',`data-id="${esc(i.id)}"`):''}${i.status==='pending'?demo||preview?'<span class="small">Saldo de ejemplo</span>':serverStatus.payments?btn('pay','Pagar con Wompi ↗','primary',`data-id="${esc(i.id)}"`):'':`<span class="paid-label">✓ Pago registrado${i.paymentMethod==='cash'?' · Efectivo':i.paymentMethod==='transfer'?' · Transferencia':''}</span>`}</div></article>`).join('')||empty('Sin cobros pendientes','Los cobros emitidos por el equipo aparecerán aquí.')}</div>${more('invoices')}`;}
function notices(){
 const support=demo?'Consulta cómo recibir avisos en tu cuenta.':preview?'Activa las notificaciones y envíate una prueba a este dispositivo.':'Recibe avisos de citas y cambios en tus trabajos.';
 return `<div class="section-title notice-heading"><p>${support}</p>${guideButton(demo?'Cómo recibir avisos':preview?'Probar notificaciones':'Configurar avisos','primary')}</div>
 <div class="notice-list">${data.notifications.map(n=>`<article class="${n.read?'read':''}"><span class="notice-dot"></span><div><h3>${esc(n.title)}</h3><p>${esc(n.body)}</p><small>${date(n.updatedAt)}${n.updatedAt?.includes('T')?' · '+timeOf(n.updatedAt):''}</small>
 ${n.jobId?btn('job-detail','Ver trabajo →','text-button',`data-id="${esc(n.jobId)}"`):''}</div>${!n.read?btn('read','Marcar como leído','secondary',`data-id="${esc(n.id)}"`):'<span class="small">Leído</span>'}</article>`).join('')||empty('Todo al día','Aquí aparecerán las novedades de tus trabajos y revisiones.')}</div>${more('notifications')}`;
}
function settings(){
 return `<div class="settings-grid"><section class="panel"><h2>Mi cuenta</h2><p>${esc(me?.name)}<br>${esc(me?.email)}</p>
 ${me?.hasPreview?`<p>${preview?'Estás viendo el Porsche de prueba. Puedes volver al taller sin cerrar sesión.':'Puedes consultar el vehículo de prueba con esta misma cuenta.'}</p>
 <a class="secondary" href="/portal/?vista=${preview?'admin':'cliente'}">${preview?'Volver a administración':'Ver como cliente'}</a>`:''}
 <div class="record-actions">${demo?'<a href="/portal/" class="secondary">Ir a mi portal</a>':btn('logout','Cerrar sesión')}</div></section>
 <section class="panel"><h2>Notificaciones</h2><p>Activa o desactiva los avisos y comprueba si llegan a este dispositivo.</p>${guideButton(guideLabel(),'primary')}</section>
 ${demo||preview?'':`<section class="panel"><h2>Privacidad y datos</h2>${privacyList()}<p>Puedes solicitar una copia de tus datos o la eliminación de tu cuenta.</p>
 <a href="/portal/privacidad.html" target="_blank" rel="noopener">Leer aviso de privacidad ↗</a>
 <div class="actions">${btn('export-data','Descargar mis datos')}${btn('export-request','Solicitar una copia')}${btn('delete-request','Solicitar eliminación')}</div></section>`}</div>`;
}
function requestsList(){return (me?.admin?privacyList():'')+(data.requests.filter(matches).map(r=>`<article class="request-card"><div class="row">${pill(r.status)}<span class="small">Fecha solicitada · ${date(r.preferredDate)}</span></div><h3>${esc(carName(r.vehicleId))}</h3><p>${esc(r.reason)}</p>${r.reply?`<div class="notice">${esc(r.reply)}</div>`:''}${me?.admin&&r.status==='pendiente'?btn('resolve-request','Responder solicitud','secondary',`data-id="${esc(r.id)}"`):''}</article>`).join('')||empty('No hay solicitudes','Las solicitudes de cita se mostrarán aquí.'))+more('requests');}
function privacyList(){return (data.privacyRequests||[]).map(r=>`<article class="request-card"><strong>${r.type==='delete'?'Eliminación de datos':'Copia de datos'}</strong> ${pill(r.status)}<p>${me?.admin?esc(clientName(r.ownerId)):''} · ${date(r.updatedAt)}</p>${r.reply?`<p>${esc(r.reply)}</p>`:''}${me?.admin&&r.status==='pendiente'?btn('resolve-privacy','Responder','secondary',`data-id="${esc(r.id)}"`):''}</article>`).join('')+more('privacyRequests');}

function clients(){return `<div class="section-title"><p>Registra un cliente junto con su vehículo, aunque todavía no tenga cuenta.</p>${btn('new-vehicle','+ Cliente y vehículo','primary')}</div><div class="table-wrap customer-list"><table><thead><tr><th>Cliente</th><th>Correo o teléfono</th><th>Registro</th><th>Placa declarada</th><th>Acción</th></tr></thead><tbody>${data.users.filter(u=>showArchived||!u.archived).filter(matches).map(u=>`<tr><td>${esc(u.name)}</td><td>${[u.email,u.phone].filter(Boolean).map(esc).join('<br>')}</td><td>${u.accountStatus==='pending'?'Pendiente de vinculación':u.accountStatus==='linked'?'Historial vinculado':u.plateVerification==='pending'?'Por verificar':'Cuenta registrada'}</td><td>${esc(u.registrationPlate||'Pendiente')}</td><td>${btn('edit-customer','Editar','secondary',`data-id="${esc(u.id)}"`)}${btn('archive-customer',u.archived?'Restaurar':'Archivar','secondary',`data-id="${esc(u.id)}"`)}${u.accountStatus==='pending'&&!u.archived?btn('link-customer','Vincular cuenta','primary',`data-id="${esc(u.id)}"`):''}${u.accountStatus!=='linked'&&!u.archived?btn('new-vehicle','Registrar vehículo','secondary',`data-owner="${esc(u.id)}"`):''}</td></tr>`).join('')}</tbody></table>${!data.users.some(u=>(showArchived||!u.archived)&&matches(u))?empty(query?'Sin coincidencias':'Aún no hay clientes',query?'Busca por placa, nombre o teléfono.':'Registra el primer cliente junto con su vehículo.'):''}</div>${more('users')}`;}
function showNoticesGuide(){
 showGuide(!demo&&me?me.push:undefined,demo,preview?notice=>{
  data.notifications=[notice,...data.notifications.filter(n=>!n.id.startsWith('test-'))];
  render();
 }:undefined);
}
const guideLabel=()=>sample?'Cómo recibir avisos':preview?'Probar notificaciones':standalone()?'Configurar avisos':'Instalar app y recibir avisos';
const searchHint=()=>({clientes:'Nombre o placa',vehiculos:'Modelo o placa',trabajos:'Servicio o placa',pagos:'Concepto o referencia',solicitudes:'Motivo o placa'} as Record<string,string>)[page];
function menuLink(key:string,label:string,short:string,icon:string,main:boolean){
 const unread=key==='avisos'?data.notifications.filter(n=>!n.read).length:key==='solicitudes'?data.requests.filter(n=>n.status==='pendiente').length:0;
 return `<a href="#${key}" class="${main?'nav-main':'nav-extra'} ${page===key?'active':''}" ${page===key?'aria-current="page"':''}>
  ${icon}${label===short?label:`<b class="nav-long">${label}</b><b class="nav-short">${short}</b>`}
  ${unread?`<i class="unread" aria-label="${unread} sin revisar"></i>`:''}</a>`;
}
function render(){
 if(!me){loginView();return;}
 const admin=!!me.admin;
 const menu=sections(admin);
 const isMain=menu.find(m=>m.key===page)?.main;
 const title=page==='resumen'?(admin?'Resumen del taller':`Hola, ${esc(me.name.trim().split(' ')[0]||'cliente')}`):pageTitle(page,admin);
 const body=page==='resumen'?overview():page==='vehiculos'?vehicles():page==='trabajos'?jobs():page==='mantenimientos'?maintenance():page==='pagos'?payments():page==='avisos'?notices():page==='ajustes'?settings():page==='clientes'?clients():page==='solicitudes'?requestsList():activity();
 const label=admin?'Administración':preview?'Vista de cliente':'Portal de clientes';
 const allowSwitch=!!me.hasPreview;
 const install=standalone()||preview;
 const search=searchHint();
 const topBrand=brandLink.replace('href="/"','href="#resumen"');
 root.innerHTML=`<div class="app-shell ${admin?'admin-shell':'client-shell'}">
 <aside class="sidebar">${topBrand}<div class="workspace-label">${label}</div>
 <nav aria-label="Portal">${menu.map(m=>menuLink(m.key,m.label,m.short,m.icon,m.main)).join('')}
 ${btn('more-nav',glyph('more')+'Más','mobile-more '+(!isMain?'active':''),'aria-haspopup="dialog"')}</nav>
 <div class="sidebar-bottom"><a href="/">Sitio web ↗</a>${sample?'<a href="/portal/">Ir a mi portal →</a>':btn('logout',glyph('exit')+'Cerrar sesión','ghost')}</div></aside>
 <main class="workspace">
 <header class="topbar">${topBrand}<span class="portal-area">${label}</span>
 ${btn('install',(install?bellIcon:guideIcon)+`<span>${install?'Notificaciones':'Instalar app y avisos'}</span>`,'top-guide',`aria-label="${install?'Configurar notificaciones':'Instalar app y gestionar avisos'}" aria-haspopup="dialog"`)}
 <button class="account-avatar" data-action="account" aria-label="Abrir mi cuenta">${esc(String(me.name).charAt(0).toUpperCase())}</button></header>
 <div class="content">
 ${allowSwitch?viewSwitch(preview):''}
 ${sample?'<div class="demo-banner"><span><b>Ejemplo</b> · Datos ficticios</span><a href="/portal/">Ir a mi portal →</a></div>':preview?'<div class="preview-note">Vehículo de prueba · Sin cobros ni reservas reales</div>':demo?`<div class="demo-banner">Vista de desarrollo ${btn('switch-demo',admin?'Ver como cliente':'Ver administración','ghost')}</div>`:''}
 <div class="page-heading ${page==='resumen'?'welcome':''}"><h1>${title}</h1>
 ${demo?'':btn('refresh',glyph('refresh')+'<span>Actualizar</span>','secondary refresh-button','aria-label="Actualizar información"')}</div>
 ${search?`<div class="search-group"><label class="search-label">Buscar<input id="search" type="search" placeholder="${search}" value="${esc(query)}" autocomplete="off"></label>
 ${admin&&['clientes','vehiculos'].includes(page)?btn('toggle-archived',showArchived?'Ocultar archivados':'Ver archivados','secondary',`aria-pressed="${showArchived}"`):''}</div>`:''}
 ${body}
 ${!standalone()&&!preview&&!['resumen','ajustes','avisos'].includes(page)?`<div class="install-strip"><span><strong>Recibe avisos en tu celular.</strong> Consulta las novedades desde la pantalla de inicio.</span>${btn('install','Ver guía de instalación')}</div>`:''}
 <footer class="workspace-footer">Detailing Experts · Cartagena <a href="/portal/privacidad.html" target="_blank" rel="noopener">Privacidad</a></footer>
 </div></main></div>`;
 bind();
}
function activity(){
 const names:Record<string,string>={
  'job.save':'Trabajo guardado','vehicle.save':'Vehículo guardado','customer.link':'Cuenta vinculada',
  'customer-vehicle.create':'Cliente y vehículo registrados','privacy.resolve':'Solicitud de datos atendida','customer-edit':'Datos del cliente actualizados',
  'record.archive':'Registro archivado','record.restore':'Registro restaurado','manual-payment':'Pago confirmado',
  'invoice.create':'Cobro creado','photo-edit':'Foto actualizada','photo.upload':'Foto agregada','request.resolve':'Solicitud respondida'
 };
 return `<div class="panel audit-list">${data.audit.map(a=>`<p><strong>${esc(names[a.action]||'Registro actualizado')}</strong>${date(a.createdAt)} · ${timeOf(a.createdAt)}<small>${esc(a.entityId)}</small></p>`).join('')||'<p>Aún no hay cambios registrados.</p>'}${more('audit')}</div>`;
}
function moreNavigation(){
 const extras=sections(!!me?.admin,true);
 modal('Más opciones',`<nav class="more-grid" aria-label="Otras secciones">${extras.map(m=>menuLink(m.key,m.label,m.label,m.icon,true)).join('')}</nav>
 <div class="menu-options">${btn('install',bellIcon+guideLabel(),'secondary')}<a href="/">Sitio web ↗</a>
 ${btn('logout',glyph('exit')+(sample?'Ir a mi portal':'Cerrar sesión'),'ghost')}</div>`);
 const dialog=root.querySelector('dialog')!;
 dialog.classList.add('more-sheet');
 dialog.querySelector('nav')?.addEventListener('click',e=>{if((e.target as HTMLElement).closest('a'))dialog.close();});
}

function modal(title:string,content:string){root.querySelector('dialog')?.remove();const dialog=document.createElement('dialog');dialog.setAttribute('aria-labelledby','dialog-title');dialog.innerHTML=`<div class="dialog-heading"><h2 id="dialog-title">${title}</h2>${btn('close',glyph('close'),'icon-button','aria-label="Cerrar"')}</div>${content}`;root.append(dialog);dialog.showModal();dialog.addEventListener('close',()=>dialog.remove(),{once:true});bind(dialog);dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});}
const input=(name:string,label:string,value:unknown='',type='text',extra='')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const select=(name:string,label:string,options:[string,string][],value='')=>`<label>${label}<select name="${name}" required>${options.map(([v,l])=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
const formFooter=()=>'<p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" data-action="close" class="secondary">Cancelar</button><button type="submit" class="primary">Guardar</button></div>';
function jobForm(existing?:Row){if(!data.vehicles.some(v=>!v.archived)){toast('Registra primero un vehículo para un cliente.');return;}const j=existing||{};const local=j.appointmentAt?new Date(new Date(j.appointmentAt).getTime()-5*3600000).toISOString().slice(0,16):'';modal(existing?'Editar trabajo':'Nuevo trabajo',`<form id="job-form" data-id="${esc(j.id||'')}"><div class="form-grid">${select('vehicleId','Vehículo',data.vehicles.filter(v=>!v.archived).map(v=>[v.id,`${v.plate} · ${v.brand} ${v.model}`]),j.vehicleId)}${input('service','Servicio',j.service||'','text','required maxlength="120"')}${select('status','Estado',Object.entries(labels).filter(([k])=>['programado','en_proceso','listo','entregado','atrasado','cancelado'].includes(k)) as [string,string][],j.status||'programado')}${input('deadline','Fecha límite de entrega',j.deadline||today(),'date','required')}${input('appointment','Cita confirmada · hora de Colombia',local,'datetime-local')}${input('durationMinutes','Duración de la cita (minutos)',j.durationMinutes||60,'number','required min="15" max="480" step="15"')}${select('bay','Puesto de atención',[['puesto-1','Puesto 1'],['puesto-2','Puesto 2'],['puesto-3','Puesto 3'],['puesto-4','Puesto 4']],j.bay||'puesto-1')}${input('nextReview','Próxima revisión recomendada',j.nextReview,'date')}${input('warrantyUntil','Garantía hasta',j.warrantyUntil,'date')}${input('assignedTo','Responsable',j.assignedTo,'text','maxlength="100"')}</div><label>Notas visibles para el cliente<textarea name="notes" maxlength="3000">${esc(j.notes)}</textarea></label><h3>Tareas del servicio</h3><div id="checklist-editor" class="checklist-editor">${(j.checklist||[{label:'Inspección de ingreso',done:false},{label:'Control de calidad',done:false}]).map(checklistRow).join('')}</div><button type="button" class="secondary" id="add-task">+ Añadir tarea</button><p class="fine">Puedes añadir hasta 20 tareas. El cliente verá las notas y el progreso.</p>${formFooter()}</form>`);bindChecklist();}
async function jobDetail(key:string){const j=data.jobs.find(j=>j.id===key);if(!j)return;modal(esc(j.service),`<div class="row">${pill(stateLabel(j))}<span>${esc(carName(j.vehicleId))}</span></div><div class="detail-grid"><div><small>${j.status==='entregado'?'Entrega':'Entrega prevista'}</small><strong>${date(j.deadline)}</strong></div><div><small>Próxima revisión</small><strong>${date(j.nextReview)}</strong></div><div><small>Garantía hasta</small><strong>${date(j.warrantyUntil)}</strong></div></div>${j.appointmentAt?`<p>Cita · ${date(j.appointmentAt)} · ${timeOf(j.appointmentAt)}</p>`:''}<p class="notes">${esc(j.notes||'Sin observaciones adicionales.')}</p><h3>Avance del trabajo</h3><ul class="checklist">${(j.checklist||[]).map((c:Row)=>`<li>${c.done?'✓':'○'} ${esc(c.label)}</li>`).join('')||'<li>El equipo aún no ha agregado tareas.</li>'}</ul><h3>${demo||preview?'Fotografías ilustrativas':'Fotografías del trabajo'}</h3><div id="photo-list" class="photo-grid"><p>Cargando fotografías…</p></div>${me?.admin?`<div class="actions">${btn('edit-job','Editar trabajo','primary',`data-id="${esc(j.id)}"`)}${btn('upload-photo','Subir fotos','secondary',`data-id="${esc(j.id)}" ${!serverStatus.photos&&!demo||preview?'disabled':''}`)}</div>`:''}`);const target=document.querySelector('#photo-list');let photos;try{photos=preview?{items:data.photos.filter(p=>p.jobId===key)}:demo?{items:(await import('./demo')).demoPhotos(key)}:await api('photos',undefined,{jobId:key});}catch(e){const host=document.querySelector('#photo-list');if(host&&host===target)host.textContent='No se pudieron cargar las fotos. Cierra el detalle y vuelve a intentarlo.';throw e;}if(!target?.isConnected)return;currentPhotos=photos.items;const list=document.querySelector('#photo-list');if(list)list.innerHTML=photos.items.map((p:Row)=>`<figure class="${p.archived?'archived':''}"><button type="button" class="photo-open" data-action="photo-preview" data-job="${esc(key)}" data-id="${esc(p.id)}" aria-label="Ampliar foto de ${esc(p.caption||j.service)}"><img src="${esc(p.url)}" alt="${esc(p.caption||'Fotografía del trabajo')}" loading="lazy" referrerpolicy="no-referrer"></button><figcaption>${esc(p.stage)} · ${esc(p.caption)}${p.archived?' · Oculta al cliente':''}</figcaption>${me?.admin?btn('photo-edit','Editar / ocultar','secondary',`data-id="${esc(p.id)}" data-job="${esc(key)}"`):''}</figure>`).join('')||'<p class="fine">Aún no se han registrado fotos de este trabajo.</p>';if(list)bind(list);}
async function save(action:string,body:unknown){if(demo||preview){toast('Los datos de prueba no modifican los registros del taller.');document.querySelector('dialog')?.close();return;}await api(action,body);document.querySelector('dialog')?.close();try{await load();render();toast('Cambios guardados.');}catch{toast('El cambio se guardó, pero no se pudo actualizar la vista. Pulsa Actualizar para ver los cambios.');}}
function bind(scope:ParentNode=root){
 scope.querySelector<HTMLSelectElement>('#job-status')?.addEventListener('change',e=>{
  jobFilter=(e.target as HTMLSelectElement).value;render();
  document.querySelector<HTMLSelectElement>('#job-status')?.focus({preventScroll:true});
 });
 scope.querySelectorAll<HTMLElement>('[data-action]').forEach(el=>el.addEventListener('click',async()=>{if(busy)return;try{await act(el.dataset.action!,el);}catch(e){toast(e instanceof Error?e.message:'No se pudo completar la acción.');}}));scope.querySelector<HTMLInputElement>('#search')?.addEventListener('input',e=>{query=(e.target as HTMLInputElement).value;const pos=(e.target as HTMLInputElement).selectionStart??query.length;render();const s=document.querySelector<HTMLInputElement>('#search');s?.focus({preventScroll:true});s?.setSelectionRange(pos,pos);});scope.querySelectorAll<HTMLFormElement>('form').forEach(f=>f.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;busy=true;const submit=f.querySelector<HTMLButtonElement>('[type=submit]')!;submit.disabled=true;try{await submitForm(f);}catch(error){f.querySelector('.form-error')!.textContent=error instanceof Error?error.message:'No se pudo guardar.';}finally{busy=false;submit.disabled=false;}}));}
async function act(action:string,el:HTMLElement){const key=el.dataset.id||'';
 if(action==='more-nav')moreNavigation();
 if(action==='toggle-archived'){showArchived=!showArchived;render();}
 if(action==='export-data')await exportAccount();
 if(action==='photo-preview'){const p=currentPhotos.find(p=>p.id===key)!;modal('Fotografía del trabajo',`<img class="photo-full" src="${esc(p.url)}" alt="${esc(p.caption||'Foto del vehículo')}"><p>${esc(p.caption)}</p>${btn('job-detail','← Volver al trabajo','secondary',`data-id="${esc(el.dataset.job)}"`)}`);}
 if(action==='login'){
  const button=el as HTMLButtonElement;
  const restore=()=>{button.disabled=false;button.removeAttribute('aria-busy');button.innerHTML=googleLogo+' Continuar con Google';};
  button.disabled=true;button.setAttribute('aria-busy','true');button.innerHTML=googleLogo+' Elige tu cuenta en Google…';
  const retry=window.setTimeout(restore,4500);
  try{await login();}catch(e){
   const code=(e as {code?:string}).code;
   if(code==='auth/popup-blocked')toast('Permite las ventanas emergentes de este sitio para entrar con Google.');
   else if(code!=='auth/popup-closed-by-user'&&code!=='auth/cancelled-popup-request')toast('No se pudo ingresar con Google. Abre el portal en Safari o Chrome e inténtalo de nuevo.');
  }finally{window.clearTimeout(retry);restore();}
 }
 if(action==='demo-client'||action==='demo-admin'||action==='switch-demo'){if(!import.meta.env.DEV||sample)return;await enterDemo(action==='demo-admin'||action==='switch-demo'&&!me?.admin);}
 if(action==='logout'){if(sample){location.replace('/portal/');return;}if(!demo)await logout();demo=false;preview=false;currentPhotos=[];me=null;data={vehicles:[],jobs:[],invoices:[],requests:[],notifications:[],users:[],audit:[],privacyRequests:[]};cursors={};loginView();}
 if(action==='account')location.hash='ajustes';
 if(action==='refresh'){
  const button=el as HTMLButtonElement;button.disabled=true;button.setAttribute('aria-busy','true');
  try{await load();render();toast('Información actualizada.');}
  finally{button.disabled=false;button.removeAttribute('aria-busy');}
 }
 if(action==='close')document.querySelector('dialog')?.close();
 if(action==='install'){root.querySelector<HTMLDialogElement>('dialog[open]')?.close();showNoticesGuide();}


 if(action==='delete-request'||action==='export-request')modal(action==='delete-request'?'Solicitar eliminación':'Solicitar copia de datos',`<form id="privacy-form" data-type="${action==='delete-request'?'delete':'export'}"><p>El equipo recibirá la solicitud asociada a tu cuenta y revisará los datos y obligaciones de conservación antes de responder.</p>${formFooter()}</form>`);
 if(action==='pay'){if(demo||preview)return;const r=await api('checkout',{id:key});const url=new URL(r.url);if(url.origin!=='https://checkout.wompi.co')throw new Error('Destino de pago inválido.');location.assign(url.href);}
 if(action==='read'){if(preview||demo){if(preview&&!demo)await api('preview-read',{id:key});data.notifications.find(n=>n.id===key)!.read=true;render();return;}await save('read-notification',{id:key});}
 if(action==='load-more'){if(demo||preview)return;const c=el.dataset.collection!;const result=await api('list',undefined,{collection:c,cursor:cursors[c]!});data[c]=[...data[c],...result.items];cursors[c]=result.nextCursor;render();}
 if(action==='filter'){jobFilter=el.dataset.filter||'todos';render();}

 if(action==='job-detail')await jobDetail(key);
 if(!me?.admin&&['new-job','edit-job','new-vehicle','new-invoice','resolve-request','upload-photo','link-customer','resolve-privacy','edit-customer','edit-vehicle','archive-customer','archive-vehicle','manual-payment','photo-edit'].includes(action))throw new Error('Acceso reservado a administración.');
 if(action==='edit-customer')customerEditor(key);
 if(action==='edit-vehicle')vehicleEditor(key);
 if(action==='archive-customer')archiveDialog('users',key);
 if(action==='archive-vehicle')archiveDialog('vehicles',key);
 if(action==='manual-payment')manualPayment(key);
 if(action==='photo-edit'){const p=currentPhotos.find(p=>p.id===key)!;modal('Editar fotografía',`<form id="photo-edit-form" data-id="${esc(key)}" data-job="${esc(el.dataset.job)}">${select('stage','Etapa',[['antes','Antes'],['proceso','En proceso'],['despues','Después']],p.stage)}${input('caption','Descripción',p.caption,'text','maxlength="200"')}<label class="consent"><input type="checkbox" name="archived" ${p.archived?'checked':''}><span>Ocultar esta foto al cliente. Se conserva para poder restaurarla.</span></label>${formFooter()}</form>`);}
 if(action==='link-customer'){

  const accounts=data.users.filter(u=>!u.archived&&u.consent===true&&u.source!=='admin');if(!accounts.length){toast('El cliente debe crear y verificar su cuenta primero. Carga más clientes si no aparece.');return;}
  const contact=data.users.find(u=>u.id===key)!;
  const matchesPlate=(u:Row)=>u.registrationPlate?.replaceAll('-','')===contact.registrationPlate?.replaceAll('-','');
  accounts.sort((a,b)=>Number(matchesPlate(b))-Number(matchesPlate(a)));
  modal('Vincular historial a una cuenta',`<form id="link-form" data-id="${esc(key)}"><p>Historial de <strong>${esc(contact.name)}</strong> · placa ${esc(contact.registrationPlate)}. La cuenta elegida podrá consultar todos sus vehículos, trabajos, fotos y cobros.</p>${select('accountId','Cuenta del cliente',[['','Elige una cuenta verificada'],...accounts.map((u):[string,string]=>[u.id,(matchesPlate(u)?'Coincide la placa · ':'')+u.name+' · '+u.email+' · '+u.registrationPlate])])}<label class="consent"><input type="checkbox" name="confirmed" required><span>Comprobé con el cliente que esta cuenta le pertenece y corresponde a este historial.</span></label>${formFooter()}</form>`);
 }
 if(action==='resolve-privacy')modal('Responder solicitud de datos',`<form id="privacy-reply-form" data-id="${esc(key)}"><p>Registra la respuesta después de gestionar la solicitud. Esta acción no elimina datos ni genera una exportación.</p><label>Respuesta al cliente<textarea name="reply" required minlength="3" maxlength="1000"></textarea></label>${formFooter()}</form>`);
 if(action==='new-job')jobForm();if(action==='edit-job')jobForm(data.jobs.find(j=>j.id===key));
 if(action==='new-vehicle'){
  modal('Registrar vehículo',`<form id="vehicle-form"><h3>Datos del vehículo</h3><div class="form-grid">${input('plate','Placa','','text','required pattern="[A-Za-z0-9\\-]{4,10}" maxlength="10" autocomplete="off" placeholder="ABC123"')}${input('brand','Marca','','text','required maxlength="60" placeholder="Toyota"')}${input('model','Modelo','','text','required maxlength="80" placeholder="Corolla"')}${input('year','Año',new Date().getFullYear(),'number','required min="1900" max="2100"')}${input('color','Color','','text','maxlength="50"')}</div><h3>Propietario</h3>${select('ownerId','Cliente',[['','Crear cliente nuevo'],...data.users.filter(u=>u.accountStatus!=='linked'&&!u.archived).map(u=>[u.id,u.name+' · '+(u.phone||u.email||'Sin contacto')] as [string,string])],el.dataset.owner)}<fieldset id="new-customer"><legend>Datos del cliente nuevo</legend><div class="form-grid">${input('customerName','Nombre completo','','text','required maxlength="120" autocomplete="name"')}${input('customerPhone','Teléfono / WhatsApp','','tel','required maxlength="24" autocomplete="tel" placeholder="+57 300 123 4567"')}${input('customerEmail','Correo electrónico (opcional)','','email','maxlength="254" autocomplete="email"')}</div><p class="fine">Puedes crear trabajos y programar revisiones desde ahora. Este contacto no tendrá acceso al portal hasta que el equipo vincule su cuenta verificada.</p></fieldset>${formFooter()}</form>`);
  const form=document.querySelector<HTMLFormElement>('#vehicle-form')!;const owner=form.elements.namedItem('ownerId') as HTMLSelectElement;owner.required=false;
  const preset=data.users.find(u=>u.id===owner.value);
  if(preset?.plateVerification==='pending')(form.elements.namedItem('plate') as HTMLInputElement).value=preset.registrationPlate||'';
  const group=form.querySelector<HTMLFieldSetElement>('#new-customer')!;const toggle=()=>{group.disabled=!!owner.value;group.hidden=!!owner.value;};owner.addEventListener('change',toggle);toggle();
 }
 if(action==='new-invoice'){if(!data.jobs.length){toast('Registra primero el trabajo.');return;}modal('Crear cobro',`<form id="invoice-form">${select('jobId','Trabajo',data.jobs.map(j=>[j.id,`${j.service} · ${carName(j.vehicleId)}`]))}${input('description','Concepto','','text','required maxlength="150"')}${input('amount','Valor en pesos colombianos','','number','required min="100" max="20000000" step="1"')}${input('dueDate','Fecha de vencimiento',today(),'date','required')}<p class="fine">El cobro se registra en el portal. No se realiza ningún cargo automático a la tarjeta.</p>${formFooter()}</form>`);}
 if(action==='new-request'&&!preview){if(!data.vehicles.some(v=>!v.archived)){toast('El equipo debe vincular tu vehículo primero.');return;}modal('Solicitar una cita',`<form id="request-form">${select('vehicleId','Vehículo',data.vehicles.filter(v=>!v.archived).map(v=>[v.id,`${v.brand} ${v.model} · ${v.plate}`]))}${input('preferredDate','Fecha que prefieres','','date',`required min="${today()}"`)}<label>¿Qué necesitas?<textarea name="reason" required maxlength="1000"></textarea></label><p class="fine">El taller revisará la disponibilidad. Verás tu cita con fecha y hora en la agenda cuando esté confirmada.</p>${formFooter()}</form>`);}
 if(action==='resolve-request')modal('Responder solicitud',`<form id="resolve-form" data-id="${esc(key)}">${select('status','Respuesta',[['atendida','Atendida'],['rechazada','No disponible']])}<label>Mensaje para el cliente<textarea name="reply" required maxlength="1000"></textarea></label><p class="fine">Para confirmar una cita, registra también su fecha y hora en el trabajo.</p>${formFooter()}</form>`);
 if(action==='upload-photo')modal('Fotografías del trabajo',`<form id="photo-form" data-id="${esc(key)}">${select('stage','Etapa',[['antes','Antes'],['proceso','En proceso'],['despues','Después']])}${input('caption','Descripción','','text','maxlength="200"')}<label>Selecciona hasta 5 fotos<input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple required></label><div class="notice">Las fotos se comprimen a 1 MB o menos y se eliminan los datos de ubicación.</div><p id="upload-progress" role="status"></p>${formFooter()}</form>`);
}
async function submitForm(form:HTMLFormElement){const fields=Object.fromEntries(new FormData(form).entries()) as Record<string,string>;const key=form.dataset.id;
 if(form.id==='edit-vehicle-form'){const old=vehicle(key!)!;await save('vehicle',{id:key,version:old.updatedAt,data:{...fields,year:Number(fields.year),ownerId:old.ownerId}});}
 if(form.id==='customer-form'){const old=data.users.find(u=>u.id===key)!;await save('customer-edit',{id:key,version:old.updatedAt,...fields});}
 if(form.id==='archive-form'){const c=form.dataset.collection!,old=data[c].find(r=>r.id===key)!;await save('archive',{id:key,collection:c,version:old.updatedAt,archived:!old.archived});}
 if(form.id==='payment-form')await save('manual-payment',{id:key,...fields,confirmed:fields.confirmed==='on'});
 if(form.id==='photo-edit-form'){await save('photo-edit',{id:key,caption:fields.caption,stage:fields.stage,archived:fields.archived==='on'});if(!demo)await jobDetail(form.dataset.job!);}
 if(form.id==='link-form')await save('link-customer',{contactId:key,accountId:fields.accountId,confirmed:fields.confirmed==='on'});
 if(form.id==='privacy-reply-form')await save('resolve-privacy',{id:key,reply:fields.reply});
 if(form.id==='vehicle-form'){
  const {customerName,customerPhone,customerEmail,ownerId,...rest}=fields;const vehicleData={...rest,year:Number(fields.year)};
  if(ownerId)await save('vehicle',{data:{...vehicleData,ownerId}});
  else await save('customer-vehicle',{customer:{name:customerName,phone:customerPhone,email:customerEmail||''},vehicle:vehicleData});
 }
 if(form.id==='job-form'){const old=data.jobs.find(j=>j.id===key);const v=vehicle(fields.vehicleId)!;const checklist=Array.from(form.querySelectorAll('.checklist-row')).map(row=>({label:row.querySelector<HTMLInputElement>('input[type=text]')!.value.trim(),done:row.querySelector<HTMLInputElement>('input[type=checkbox]')!.checked}));const {appointment,...rest}=fields;await save('job',{id:key||undefined,version:old?.updatedAt,data:{...rest,ownerId:v.ownerId,checklist,durationMinutes:Number(fields.durationMinutes),appointmentAt:appointment?new Date(appointment+'-05:00').toISOString():''}});}
 if(form.id==='invoice-form'){const job=data.jobs.find(j=>j.id===fields.jobId)!;await save('invoice',{data:{jobId:fields.jobId,ownerId:job.ownerId,description:fields.description,amountCents:Math.round(Number(fields.amount)*100),dueDate:fields.dueDate}});}
 if(form.id==='request-form')await save('request',fields);
 if(form.id==='resolve-form')await save('resolve-request',{id:key,...fields});
 if(form.id==='privacy-form')await save('privacy-request',{type:form.dataset.type});
 if(form.id==='photo-form'){if(demo){toast('Demostración: no se han subido archivos.');return;}const files=Array.from(form.querySelector<HTMLInputElement>('[name=photos]')!.files||[]);if(files.length>5)throw new Error('Selecciona un máximo de 5 fotos por carga.');let done=0;for(const file of files){const compressed=await compressPhoto(file);form.querySelector('#upload-progress')!.textContent=`Subiendo ${done+1}/${files.length}: ${Math.round(compressed.bytes/1024)} KB (original ${Math.round(compressed.original/1024)} KB)`;try{await api('upload',{jobId:key,stage:fields.stage,caption:fields.caption,base64:compressed.base64},{},'/api/photo');}catch(error){form.querySelector<HTMLInputElement>('[name=photos]')!.value='';throw new Error(`${done} fotos guardadas. La siguiente carga no se confirmó. Cierra esta ventana y revisa las fotos antes de repetirla. ${error instanceof Error?error.message:''}`);}done++;const remaining=new DataTransfer();files.slice(done).forEach(file=>remaining.items.add(file));form.querySelector<HTMLInputElement>('[name=photos]')!.files=remaining.files;}toast(`${done} fotos comprimidas y guardadas.`);await jobDetail(key!);}
}
function initialClientView(info:Row){
 const explicit=new URLSearchParams(location.search).get('vista');
 const key='portal-view-'+info.uid;
 if(!info.admin||!info.hasPreview)return false;
 if(explicit==='cliente'||explicit==='admin'){
  try{localStorage.setItem(key,explicit);}catch{}
  return explicit==='cliente';
 }
 if(location.pathname.startsWith('/portal/admin')||['#clientes','#solicitudes','#actividad'].includes(location.hash))return false;
 try{return (localStorage.getItem(key)||((standalone()||matchMedia('(max-width: 760px)').matches)?'cliente':'admin'))==='cliente';}catch{return standalone();}
}
async function openAccount(user:any){
 const seq=++sessionVersion;
 currentPhotos=[];preview=false;me=null;demo=false;
 data={vehicles:[],jobs:[],invoices:[],requests:[],notifications:[],users:[],audit:[],privacyRequests:[]};
 cursors={};
 document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(d=>d.close());
 if(!user){loginView();return;}
 if(!user.emailVerified&&!user.phoneNumber){registrationView(root,false,()=>openAccount(user));return;}
 root.innerHTML=accessHeader+'<p class="loading" role="status">Abriendo tu portal…</p>';
 try{
  const info=await api('me');
  if(seq!==sessionVersion)return;
  if(!info.admin&&!info.profile?.registrationPlate){registrationView(root,true,()=>openAccount(user),user.displayName||'');return;}
  preview=initialClientView(info);
  me={...info,admin:info.admin&&!preview,name:info.profile?.name||info.name||'Cliente'};
  await load();
  if(seq===sessionVersion)view();
 }catch(e){
  if(seq!==sessionVersion)return;
  const error=e instanceof Error?e.message:'No se pudo abrir tu cuenta.';
  const back=preview?'<a class="secondary" href="/portal/?vista=admin">Volver a administración</a>':'';
  me=null;preview=false;
  root.innerHTML=accessHeader+`<div class="registration-scene"><section class="registration panel"><h1>No pudimos cargar el portal</h1><p role="alert">${esc(error)}</p><div class="record-actions"><button class="primary" id="retry-login">Reintentar</button>${back}${btn('logout','Cerrar sesión')}</div></section></div>`;
  bind();document.getElementById('retry-login')?.addEventListener('click',()=>void openAccount(user));
 }
}
async function openNotices(test:boolean){
 if(sample||demo)return;
 if(test&&!preview){
  location.assign('/portal/?vista=cliente#avisos');return;
 }
 document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(d=>d.close());
 location.hash='avisos';
 if(!me)return;
 await load().catch(()=>toast('Actualiza el portal para ver los últimos avisos.'));
 render();
}
async function enterDemo(admin=false){
 demo=true;
 const {demoData}=await import('./demo');
 const {me:person,...collections}=demoData(admin&&import.meta.env.DEV);
 me=person;data=collections;serverStatus={photos:true,payments:false};
 preview=false;
 view();
}
async function start(){
 if('serviceWorker'in navigator){
  navigator.serviceWorker.register('/portal/sw.js',{scope:'/portal/'}).catch(()=>{});
  navigator.serviceWorker.addEventListener('message',async e=>{
   if(e.data?.type==='open-notices')await openNotices(e.data.previewTest===true);

  });
 }
 if(sample){await enterDemo();guideFromLink();return;}
 try{serverStatus=await api('status');}catch{serverStatus={};}
 setup(user=>{void openAccount(user).then(guideFromLink);});
}
void start();

function checklistRow(task:Row={label:'',done:false}){return `<div class="checklist-row"><input type="checkbox" aria-label="Tarea completada" ${task.done?'checked':''}><input type="text" aria-label="Descripción de la tarea" value="${esc(task.label)}" maxlength="100" required><div class="task-order"><button type="button" data-task="up" aria-label="Subir tarea">↑</button><button type="button" data-task="down" aria-label="Bajar tarea">↓</button><button type="button" data-task="remove" aria-label="Quitar tarea">×</button></div></div>`;}
function bindChecklist(){const form=document.querySelector('#job-form');if(!form)return;const list=form.querySelector('#checklist-editor')!;form.querySelector('#add-task')!.addEventListener('click',()=>{if(list.children.length>=20){toast('Puedes agregar hasta 20 tareas.');return;}list.insertAdjacentHTML('beforeend',checklistRow());(list.lastElementChild?.querySelector('input[type=text]') as HTMLInputElement)?.focus();});list.addEventListener('click',e=>{const button=(e.target as HTMLElement).closest<HTMLButtonElement>('[data-task]');if(!button)return;const row=button.closest('.checklist-row')!;if(button.dataset.task==='remove')row.remove();if(button.dataset.task==='up'&&row.previousElementSibling)list.insertBefore(row,row.previousElementSibling);if(button.dataset.task==='down'&&row.nextElementSibling)list.insertBefore(row.nextElementSibling,row);});}
function vehicleEditor(key:string){const v=vehicle(key)!;modal('Editar vehículo',`<form id="edit-vehicle-form" data-id="${esc(key)}"><p>Propietario: ${esc(clientName(v.ownerId))}. El historial conservará su asociación.</p><div class="form-grid">${input('plate','Placa',v.plate,'text','required pattern="[A-Za-z0-9\\-]{4,10}" maxlength="10"')}${input('brand','Marca',v.brand,'text','required maxlength="60"')}${input('model','Modelo',v.model,'text','required maxlength="80"')}${input('year','Año',v.year,'number','required min="1900" max="2100"')}${input('color','Color',v.color,'text','maxlength="50"')}</div>${formFooter()}</form>`);}
function customerEditor(key:string){const u=data.users.find(u=>u.id===key)!;modal('Editar cliente',`<form id="customer-form" data-id="${esc(key)}">${input('name','Nombre',u.name,'text','required minlength="3" maxlength="120"')}${input('phone','Teléfono',u.phone,'tel','maxlength="24"')}${input('email','Correo',u.email,'email',u.source==='admin'?'':'readonly')}<p class="fine">El correo de una cuenta registrada solo puede cambiarlo su titular. Editar un contacto no concede acceso al historial.</p>${formFooter()}</form>`);}
function archiveDialog(collection:string,key:string){const row=data[collection].find(r=>r.id===key)!;modal(row.archived?'Restaurar registro':'Archivar registro',`<form id="archive-form" data-id="${esc(key)}" data-collection="${collection}"><p>${row.archived?'El registro volverá a aparecer en las listas activas.':'El registro se ocultará de las listas activas. Su historial se conserva y podrás restaurarlo con Mostrar archivados.'}</p><p><strong>${esc(row.name||row.plate)}</strong></p>${formFooter()}</form>`);}
function manualPayment(key:string){const invoice=data.invoices.find(i=>i.id===key)!;modal('Registrar pago recibido',`<form id="payment-form" data-id="${esc(key)}"><p>${esc(invoice.description)} · <strong>${money(invoice.amountCents)}</strong></p>${select('method','Método',[['cash','Efectivo'],['transfer','Transferencia bancaria']])}${input('reference','Referencia o número de recibo','','text','required minlength="3" maxlength="120"')}<label class="consent"><input name="confirmed" type="checkbox" required><span>Confirmé que se recibió el importe completo. Se registrará mi usuario como responsable.</span></label>${formFooter()}</form>`);}

async function exportAccount(ownerId?:string){if(demo){toast('Los datos de demostración no se exportan.');return;}const result=await api('export-data',{...(ownerId?{ownerId}:{})});const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='detailing-experts-datos.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Copia de datos descargada.');}
