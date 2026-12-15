// Local fixture. Never uses a session, a customer record or an external API.
export function demoData(admin=false){
 const now=new Date();
 const day=(offset:number)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).format(now.getTime()+offset*86400000);
 const ownerId='demo-client',vehicleId='car-1';
 const current=now.toISOString(),previous=day(-85)+'T16:00:00.000Z';
 const owner={name:'Camila Rojas',email:'camila@ejemplo.test',registrationPlate:'DEMO01',plateVerification:'verified',consent:true};
 return {
  me:{uid:ownerId,name:admin?'Equipo Detailing':owner.name,email:owner.email,admin,profile:owner},
  users:[{id:ownerId,...owner}],
  vehicles:[{id:vehicleId,ownerId,brand:'Porsche',model:'Panamera Turbo',plate:'DEMO01',year:2023,color:'Negro',updatedAt:current}],
  jobs:[
   {id:'job-1',ownerId,vehicleId,service:'Mantenimiento de cerámico',status:'en_proceso',deadline:day(1),appointmentAt:'',nextReview:day(90),warrantyUntil:day(280),
    notes:'La pintura conserva el brillo y la protección repele bien el agua. Falta revisar los acabados bajo luz directa antes de la entrega.',
    assignedTo:'Equipo técnico',updatedAt:current,checklist:[{label:'Inspección de pintura',done:true},{label:'Lavado y descontaminación',done:true},{label:'Refuerzo de la capa protectora',done:true},{label:'Control de calidad y entrega',done:false}]},
   {id:'job-3',ownerId,vehicleId,service:'Revisión de cortesía',status:'programado',deadline:day(7),appointmentAt:day(7)+'T14:00:00.000Z',nextReview:'',warrantyUntil:day(280),
    notes:'Te esperamos en Cartagena a las 9 a. m. Revisaremos el sellado de la carrocería y los cristales. Duración estimada de 30 minutos.',assignedTo:'Equipo técnico',updatedAt:day(-1)+'T17:00:00.000Z',checklist:[{label:'Revisar el sellado de la pintura',done:false},{label:'Comprobar la repelencia del agua',done:false}]},
   {id:'job-2',ownerId,vehicleId,service:'Protección cerámica de pintura',status:'entregado',deadline:day(-85),appointmentAt:'',nextReview:'',warrantyUntil:day(280),
    notes:'Corregimos las marcas superficiales y aplicamos el recubrimiento. Para conservarlo, usa champú de pH neutro y seca con microfibra limpia.',assignedTo:'Equipo técnico',updatedAt:previous,checklist:[{label:'Lavado técnico',done:true},{label:'Corrección y pulido de pintura',done:true},{label:'Aplicación de cerámico',done:true},{label:'Inspección y entrega',done:true}]}
  ],
  invoices:[
   {id:'invoice-1',jobId:'job-1',ownerId,description:'Mantenimiento de cerámico',amountCents:28000000,status:'pending',reference:'DE-DEMO-02',dueDate:day(1)},
   {id:'invoice-2',jobId:'job-2',ownerId,description:'Protección cerámica de pintura',amountCents:145000000,status:'paid',paymentMethod:'transfer',paidAt:previous,reference:'DE-DEMO-01',dueDate:day(-85)}
  ],
  requests:[{id:'request-1',ownerId,vehicleId,reason:'Quisiera revisar el sellado de la pintura.',preferredDate:day(7),status:'atendida',reply:'Confirmamos tu cita para las 9 a. m.'}],
  notifications:[
   {id:'notice-1',ownerId,jobId:'job-1',title:'Ya hay fotos del mantenimiento',body:'Terminamos el lavado y aplicamos el refuerzo. Consulta las fotos y el avance del trabajo.',read:false,updatedAt:current},
   {id:'notice-2',ownerId,jobId:'job-3',title:'Cita confirmada',body:'Reservamos un espacio para tu revisión de cortesía. En Mantenimientos encontrarás la fecha y la hora.',read:false,updatedAt:day(-1)},
   {id:'notice-3',ownerId,jobId:'job-2',title:'Protección cerámica entregada',body:'El pago está registrado. Consulta la garantía y los consejos de cuidado en el detalle.',read:true,updatedAt:previous}
  ],audit:[],privacyRequests:[]
 };
}
export function demoPhotos(jobId:string){
 const wash={id:'wash',url:'/images/portal-care.webp',stage:'Durante',caption:'Lavado de la carrocería'};
 const finish={id:'finish',url:'/images/portal-hero.webp',stage:'Después',caption:'Acabado de la pintura'};
 return (jobId==='job-1'?[wash]:jobId==='job-2'?[wash,finish]:[]).map(p=>({...p,jobId}));
}
