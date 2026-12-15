const paths:Record<string,string>={
 resumen:'<rect x="3" y="3" width="7" height="8" rx="1.6"/><rect x="14" y="3" width="7" height="5" rx="1.6"/><rect x="3" y="15" width="7" height="6" rx="1.6"/><rect x="14" y="12" width="7" height="9" rx="1.6"/>',
 vehiculos:'<path d="m3 11 3-6h12l3 6m-18 0v7h18v-7Zm2 7v2m14-2v2M6 14h2m8 0h2"/>',
 trabajos:'<rect x="5" y="4.5" width="14" height="17" rx="2"/><rect x="9" y="2.5" width="6" height="4" rx="1.5" fill="#0a141c"/><path d="m8 13 2.5 2.5L16 10"/>',
 mantenimientos:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M7.5 3v4m9-4v4M8 14h2m4 0h2m-8 3.5h2"/>',
 pagos:'<rect x="2" y="5" width="20" height="15" rx="3"/><path d="M2 10h20M6 16h4"/>',
 avisos:'<path d="M6 9a6 6 0 1 1 12 0c0 4 1 6 2 8H4c1-2 2-4 2-8Zm4 11a2.5 2.5 0 0 0 4 0"/>',
 clientes:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-2a5 5 0 0 1 5-4h4a5 5 0 0 1 5 4v2m0-15a3.5 3.5 0 0 1 0 6.5m2 2a5 5 0 0 1 4 5V20"/>',
 solicitudes:'<path d="M4 4h16a1 1 0 0 1 1 1v12H9l-6 4V5a1 1 0 0 1 1-1Z M7 9h10M7 13h6"/>',
 actividad:'<path d="M2 12h4l4-8 4 16 4-8h4"/>',
 ajustes:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-4h6a5 5 0 0 1 5 4v2"/>',
 more:'<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
 refresh:'<path d="M20 10a8.3 8.3 0 1 0-1.5 7M20 4v6h-6"/>',
 exit:'<path d="M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5"/>',
 plus:'<path d="M12 4v16M4 12h16"/>',
 back:'<path d="m14 5-7 7 7 7"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>'
};
export function glyph(key:string){
 return `<svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" stroke="currentColor" aria-hidden="true">${paths[key]||''}</svg>`;
}
const pages:Record<string,string>={resumen:'Resumen',vehiculos:'Vehículos',trabajos:'Trabajos',mantenimientos:'Mantenimientos',pagos:'Pagos',avisos:'Avisos',clientes:'Clientes',solicitudes:'Solicitudes',actividad:'Actividad',ajustes:'Mi cuenta'};
const privatePages=new Set(['clientes','solicitudes','actividad']);
export const noticeActionLabel=(preview:boolean)=>preview?'Probar notificaciones':'Configurar avisos';
export function pageTitle(key:string,admin:boolean){
 if(!Object.hasOwn(pages,key)||(!admin&&privatePages.has(key)))return '';
 if(key==='mantenimientos'&&admin)return 'Agenda del taller';
 return pages[key];
}
export function sections(admin:boolean,more=false){
 const primary=admin?['resumen','trabajos','clientes','mantenimientos']:['resumen','trabajos','mantenimientos','avisos'];
 return Object.keys(pages).filter(k=>pageTitle(k,admin)&&(!more||!primary.includes(k))).map(key=>({
  key,label:pageTitle(key,admin),short:key==='mantenimientos'?'Agenda':pages[key],main:primary.includes(key),icon:glyph(key)
 }));
}
export function viewSwitch(client:boolean){
 const option=(key:string,text:string,icon:string,active:boolean)=>`<a href="/portal/?vista=${key}" ${active?'aria-current="true"':''}>${glyph(icon)}${text}</a>`;
 return `<nav class="view-switch" aria-label="Cambiar de vista">${option('admin','Administración','resumen',!client)}${option('cliente','Cliente','vehiculos',client)}</nav>`;
}
