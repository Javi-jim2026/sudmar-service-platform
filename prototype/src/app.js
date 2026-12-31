import {ticketStates,slaHelp,slaColors,requestQuestions,requestSummary,validateRequest,catalogKey,cedulaSummary,operationalGroup,resolutionSummary} from './operations.js';
import {activityCategories, checklistProgress, validateChecklist, validateActivity, MAX_WORK_ITEMS} from './checklist.js';
import {config} from './config.js';
import {sortTicketList,ticketPageLimit,filterTicketDatePresence,TICKET_PAGE_SIZES,TICKET_DATE_FIELDS,TICKET_DATE_PRESENCE} from './ticket-list.js';
import {repository} from './repository.js';
import {ticketExportRows,createTicketsXlsx,createTicketsPdf} from './ticket-export.js';
import {latestConcludedTicket,buildBitacora,createBitacoraPdf,bitacoraFileName} from './bitacora.js';
import {buildPrintableBitacora} from './bitacora-print.js';
import {evidenceFolders,evidenceRequestMessage} from './evidence-request.js';
import {armUnsaved,clearUnsaved,confirmDiscard,isUnsaved,installUnsavedProtection} from './unsaved-guard.js';
import {icon} from './icons.js';
import {inventoryStatuses,renderInventoryEquipment,renderInventoryDetails} from './inventory.js';
import {ticketsByVisibility,antecedentsBySerial,relatedTicketSerials} from './visibility.js';
import {multiEquipmentMarkup,changeMultiMode,refreshMultiCatalogs,handleMultiAction,readMultiEquipment,multiSummary,updateMultiProgress} from './multi-equipment.js';
import {normalized, clean, blankFilters, MULTI_FILTER_KEYS, isConcludedStatus, parseMultiFilter, isKnownStatus, isClosed, isActive, isOverdue, taskComplete, taskClosed, taskCategory, validSerial, unique, filterTickets, linkedTasks, metrics, countsBy, equipmentGroups, ticketSerials, safeEvidenceUrl, toCsv} from './core.js';

const $=id=>document.getElementById(id);
const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=value=>new Intl.NumberFormat('es-MX').format(value);
const fmt=(value,full=false)=>value ? new Intl.DateTimeFormat('es-MX',{day:'2-digit',month:'short',...(full?{year:'numeric'}:{})}).format(new Date(value.slice(0,10)+'T12:00:00')) : 'Sin fecha';
const today=new Intl.DateTimeFormat('en-CA',{timeZone:config.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const views={dashboard:{label:'Resumen',icon:'grid',title:'Centro de operaciones',subtitle:'La información de tu operación, en un solo lugar.'},tickets:{label:'Tickets',icon:'ticket',title:'Control de tickets',subtitle:'Consulta, filtra y sigue cada solicitud de servicio.'},tasks:{label:'Actividades',icon:'tasks',title:'Actividades de los tickets',subtitle:'Cada actividad ligada a un ticket, con responsable, estado y fecha compromiso.'},calendar:{label:'Calendario',icon:'calendar',title:'Calendario operativo',subtitle:'Planea aperturas de tickets y actividades por fecha, responsable y duración.'},team:{label:'Personal',icon:'users',title:'Personal y responsabilidades',subtitle:'Carga de trabajo, áreas, cargos y capacidad de atención en campo.'},equipment:{label:'Equipos',icon:'engine',title:'Equipos y servicios',subtitle:'Consulta los servicios registrados para cada número de serie.'},clients:{label:'Clientes',icon:'users',title:'Clientes y contactos',subtitle:'La operación por cliente y el directorio del Excel.'},prettl:{label:'Reporte Prettl',icon:'tasks',title:'Reporte de tickets Prettl',subtitle:'Consulta los tickets pendientes y concluidos, con sus avances y actividades por cerrar.'},reports:{label:'Reportes técnicos',icon:'tasks',title:'Reportes técnicos',subtitle:'Acceso a los formularios de servicio, evaluación y pruebas con carga.'}};
const filterLabels={q:'Búsqueda',folio:'Folio',priority:'SLA técnico',client:'Cliente',businessUnit:'Unidad de negocio',serviceCategory:'Categoría de servicio',area:'Área',equipmentType:'Tipo de equipo',owner:'Responsable del ticket',status:'Estado',model:'Modelo',serial:'Serie',from:'Desde',to:'Hasta',overdue:'Fuera de plazo',activeOnly:'Tickets activos'};
const statusStyle={
  abierto:{label:'Abierto',tone:'blue',color:'#2f80ed'},
  cerrado:{label:'Cerrado',tone:'green',color:'#16835f'},
  'en espera':{label:'En espera',tone:'amber',color:'#d68a00'},
  cobranza:{label:'Cobranza',tone:'purple',color:'#7c5ce7'},
  inactivo:{label:'Inactivo',tone:'slate',color:'#7b8794'},
  consigna:{label:'Consigna',tone:'cyan',color:'#0b9fa8'},
  cancelado:{label:'Cancelado',tone:'slate',color:'#7b8794'},
  cancelada:{label:'Cancelada',tone:'slate',color:'#7b8794'},
  nueva:{label:'Nueva',tone:'cyan',color:'#1597a5'},
  asignada:{label:'Asignada',tone:'blue',color:'#2f80ed'},
  aceptada:{label:'Aceptada',tone:'indigo',color:'#4f63d8'},
  'en proceso':{label:'En proceso',tone:'purple',color:'#7c5ce7'},
  pausada:{label:'Pausada',tone:'amber',color:'#d68a00'},
  'esperando info':{label:'Esperando info',tone:'orange',color:'#e1762d'},
  bloqueada:{label:'Bloqueada',tone:'red',color:'#c74444'},
  'pendiente validacion':{label:'Pendiente validación',tone:'cyan',color:'#0b9fa8'},
  'pendiente validación':{label:'Pendiente validación',tone:'cyan',color:'#0b9fa8'},
  aprobada:{label:'Aprobada',tone:'green',color:'#16835f'},
  aprobado:{label:'Aprobado',tone:'green',color:'#16835f'},
  concluida:{label:'Concluida',tone:'green',color:'#16835f'},
  concluido:{label:'Concluido',tone:'green',color:'#16835f'}
};
const state={data:null,personnel:[],view:'dashboard',prettlStatus:'all',prettlFrom:'',prettlTo:'',filters:blankFilters(),page:1,taskStatus:'all',taskOwner:'',taskCategory:'',calendarMonth:today.slice(0,7),calendarOwner:'',calendarClient:'',calendarKind:'all',calendarActivityStatus:'pending',clientTab:'operations',contactQuery:'',references:null,referenceError:false,inventoryTab:'inventory',inventoryQuery:'',inventoryStatus:'',inventoryArchiveMode:'active',inventoryPage:1,ticketVisibility:'visible',ticketSortField:'folio',ticketSortOrder:'desc',ticketPageSize:'20',ticketDateField:'dueAt',ticketDatePresence:'all',exportExcluded:new Set()};
let installEvent=null,toastTimer,searchTimer;
installUnsavedProtection();
const statusInfo=t=>statusStyle[normalized(t.status)]||(ticketStates[t.status]?{label:t.status,tone:t.status==='BLOQUEADO'?'red':'blue',color:'#2f80ed'}:{label:'Por clasificar',tone:'slate',color:'#788390'});
const badge=t=>`<span class="badge ${statusInfo(t).tone}" title="Estado del ticket: ${e(t.status||'Sin registrar')}">${statusInfo(t).label}</span>`;
const priority=t=>`<span class="priority p${['1','2','3','4'].includes(t.priority)?t.priority:'0'}"><i></i>${t.priority?`SLA-0${e(t.priority)}`:'Sin SLA'}</span>`;
const owner=name=>`<span class="avatar-owner"><span class="avatar">${e(clean(name).split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('')||'—')}</span><span class="owner-name">${e(name||'Sin asignar')}</span></span>`;
const sortRecent=items=>[...items].sort((a,b)=>(b.openedAt||'').localeCompare(a.openedAt||'')||b.folio.localeCompare(a.folio,'es',{numeric:true}));
const filtered=()=>{const list=filterTickets(ticketsByVisibility(state.data.tickets,state.view==='tickets'?state.ticketVisibility:'visible'),state.filters,today);return state.view==='tickets'?filterTicketDatePresence(list,state.ticketDateField,state.ticketDatePresence):list;};
const tasksInScope=()=>linkedTasks(filtered(),state.data.tasks);
const taskCategoryLabel=value=>({COMPRA:'Compras',COBRANZA:'Cobranza',FACTURACION:'Facturación',COTIZACION:'Cotización',CAMPO:'Campo / servicio',SEGUIMIENTO:'Seguimiento',OVERDUE:'Vencida'})[value]||value||'Seguimiento';
const activityType=task=>clean(task.taskType)||taskCategoryLabel(taskCategory(task));
const activityTypeTone=task=>{
 const type=normalized(activityType(task));
 if(type.includes('reparacion')) return 'indigo';
 if(type.includes('diagnostico')) return 'cyan';
 if(type.includes('mantenimiento')) return 'green';
 if(type.includes('instalacion')) return 'blue';
 if(type.includes('prueba')) return 'purple';
 if(type.includes('visita')) return 'cyan';
 if(type.includes('compra')) return 'amber';
 if(type.includes('cotizacion')) return 'blue';
 if(type.includes('facturacion')) return 'blue';
 if(type.includes('cobranza')) return 'purple';
 if(type.includes('reporte')) return 'slate';
 if(type.includes('administr')) return 'slate';
 return 'slate';
};
const activityOutcomeTone=value=>{
 const v=normalized(value);
 if(v==='realizada') return 'green';
 if(v.includes('cliente')) return 'slate';
 if(v.includes('tecnico')||v.includes('no realizada')) return 'red';
 if(v.includes('reprogramada')) return 'amber';
 return 'slate';
};
const activityStatusTone=task=>{
 if(taskComplete(task)) return 'green';
 if((task.isCancelled||['cancelada','cancelado'].includes(normalized(task.status)))) return 'slate';
 if(task.dueAt&&task.dueAt<today) return 'red';
 if(normalized(task.status)==='bloqueada') return 'red';
 if(['en proceso','en ejecucion'].includes(normalized(task.status))) return 'purple';
 if(normalized(task.status)==='en espera') return 'amber';
 return 'blue';
};
const currentTasks=()=>tasksInScope().filter(t=>{
 const complete=taskComplete(t),closed=taskClosed(t);
 const ownerMatch=!state.taskOwner||normalized(t.owner)===normalized(state.taskOwner);
 const statusMatch=state.taskStatus==='all'
   ||(state.taskStatus==='pending'&&!closed)
   ||(state.taskStatus==='complete'&&complete)
   ||(state.taskStatus==='cancelled'&&(t.isCancelled||['cancelada','cancelado'].includes(normalized(t.status))));
 let typeMatch=true;
 if(state.taskCategory==='OVERDUE') typeMatch=!closed&&Boolean(t.dueAt)&&t.dueAt<today;
 else if(state.taskCategory==='BLOCKED') typeMatch=normalized(t.status)==='bloqueada';
 else if(state.taskCategory==='WAITING') typeMatch=normalized(t.status)==='en espera';
 else if(state.taskCategory==='FIELD') typeMatch=['diagnostico','reparacion','mantenimiento','instalacion','pruebas','visita'].some(x=>normalized(activityType(t)).includes(x));
 else if(state.taskCategory) typeMatch=normalized(activityType(t))===normalized(state.taskCategory);
 return ownerMatch&&statusMatch&&typeMatch;
});

function hydrateIcons(root=document){root.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));root.querySelectorAll('[data-icon-before]').forEach(el=>{el.insertAdjacentHTML('afterbegin',icon(el.dataset.iconBefore));delete el.dataset.iconBefore;});}
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3800);}
const copyFeedbackTimers=new WeakMap();
function showCopySuccess(button,kind='texto'){
 if(!button)return;
 const previous=button.dataset.copyOriginalLabel||button.innerHTML;
 if(!button.dataset.copyOriginalLabel)button.dataset.copyOriginalLabel=previous;
 clearTimeout(copyFeedbackTimers.get(button));
 button.textContent=kind==='enlace'?'✓ Enlace copiado':'✓ Copiado';
 button.classList.add('copy-feedback-success');
 button.setAttribute('aria-live','polite');
 copyFeedbackTimers.set(button,setTimeout(()=>{
  if(button.isConnected){button.innerHTML=button.dataset.copyOriginalLabel;button.classList.remove('copy-feedback-success');}
  delete button.dataset.copyOriginalLabel;
  copyFeedbackTimers.delete(button);
 },2300));
}
function readLocation(){const params=new URLSearchParams(location.search);state.view=views[params.get('view')]?params.get('view'):'dashboard';const defaults=blankFilters();for(const key of Object.keys(defaults)){if(params.has(key)){const raw=params.get(key);if(MULTI_FILTER_KEYS.includes(key)){let parsed=raw;try{if(raw.startsWith('[')||raw.startsWith('{'))parsed=JSON.parse(raw);}catch{}defaults[key]=parseMultiFilter(parsed);}else defaults[key]=typeof defaults[key]==='boolean'?raw==='1':raw;}}if(!['openedAt','dueAt','closedAt'].includes(defaults.dateField))defaults.dateField='openedAt';for(const key of ['from','to'])if(defaults[key]&&!/^\d{4}-\d{2}-\d{2}$/.test(defaults[key]))defaults[key]='';state.filters=defaults;if(state.view==='tickets'&&params.has('dateField')&&Object.hasOwn(TICKET_DATE_FIELDS,defaults.dateField))state.ticketDateField=defaults.dateField;state.page=1;}
function writeLocation(){try{const params=new URLSearchParams();if(state.view!=='dashboard')params.set('view',state.view);const defaults=blankFilters();for(const[key,value]of Object.entries(state.filters))if(value&&value!==defaults[key])params.set(key,typeof value==='boolean'?'1':typeof value==='object'?JSON.stringify(value):value);history.replaceState(null,'',location.pathname+(params.size?'?'+params.toString():'')+location.hash);}catch{/* A standalone downloaded preview may restrict history. */}}
function navigate(view){if(!views[view])return;state.view=view;if(view==='tickets')state.filters.dateField=state.ticketDateField;state.page=1;render();window.scrollTo({top:0,behavior:'instant'});}

function renderNav(){for(const id of ['desktopNav','mobileNav']){$(id).innerHTML=Object.entries(views).map(([key,v])=>`<button class="${id==='desktopNav'?'nav-button ':''}${key===state.view?'active':''}" data-action="navigate" data-view="${key}" ${key===state.view?'aria-current="page"':''} aria-label="${v.label}">${icon(v.icon)}<span>${v.label}</span>${id==='desktopNav'&&key==='tickets'?`<small class="nav-count">${n(ticketsByVisibility(state.data.tickets).length)}</small>`:''}</button>`).join('');}}
function activeFilters(){return Object.entries(state.filters).filter(([key,value])=>key!=='dateField'&&Boolean(value));}
function filterMultiSummary(value,key){
 if(!value)return 'Todos';
 if(key==='status'&&value?.excludeConcluded)return 'Sin concluidos';
 const selected=Array.isArray(value)?value:[value];
 return selected.length===1?(selected[0]==='__EMPTY__'?'Sin registrar':key==='priority'?'SLA-0'+selected[0]:selected[0]):selected.length+' seleccionados';
}
function renderFilterChips(){const active=activeFilters();$('filterCount').textContent=active.length;$('filterCount').hidden=!active.length;$('filterChips').innerHTML=active.map(([key,value])=>`<button class="filter-chip" data-action="remove-filter" data-key="${key}" aria-label="Quitar filtro ${e(filterLabels[key])}"><span>${e(filterLabels[key])}${typeof value==='boolean'?'':': '+e(MULTI_FILTER_KEYS.includes(key)?filterMultiSummary(value,key):value==='__EMPTY__'?'Sin registrar':key==='priority'?'SLA-0'+value:value)}</span>${icon('close')}</button>`).join('')+(active.length?'<button class="clear-chips" data-action="clear">Limpiar todo</button>':'');}
function options(values,selected,placeholder='Todos'){return `<option value="">${e(placeholder)}</option>`+values.map(value=>`<option value="${e(value)}" ${value===selected?'selected':''}>${e(value||'Sin registrar')}</option>`).join('');}
function multiValues(key,selected){const prior=Array.isArray(selected)?selected:typeof selected==='string'&&selected?[selected]:[];const values=unique([...state.data.tickets.map(t=>t[key]),...prior.filter(x=>x!=='__EMPTY__')]);if(state.data.tickets.some(t=>!clean(t[key]))||prior.includes('__EMPTY__'))values.push('__EMPTY__');return values;}
function selectedMultiValue(selection,value,key){if(!selection)return true;if(key==='status'&&selection?.excludeConcluded)return !isConcludedStatus(value);return (Array.isArray(selection)?selection:[selection]).includes(value);}
function multiField(key,selection){const values=multiValues(key,selection);return `<fieldset class="filter-multi" data-multi-key="${e(key)}" data-multi-mode="${key==='status'&&selection?.excludeConcluded?'exclude':''}"><legend>${e(filterLabels[key])}</legend><details><summary><span class="filter-multi-current">${e(filterMultiSummary(selection,key))}</span><span aria-hidden="true">▾</span></summary><div class="filter-multi-menu"><div class="filter-multi-actions"><button type="button" data-action="multi-all" data-field="${e(key)}">Todos</button>${key==='status'?'<button type="button" data-action="multi-without-concluded" data-field="status">Sin concluidos</button>':''}</div><div class="filter-multi-options">${values.map(value=>`<div class="filter-multi-item"><label><input type="checkbox" name="${e(key)}" value="${e(value)}" ${selectedMultiValue(selection,value,key)?'checked':''}><span>${e(value==='__EMPTY__'?'Sin registrar':key==='priority'?'SLA-0'+value:value)}</span></label><button type="button" data-action="multi-only" data-field="${e(key)}" data-value="${e(value)}" aria-label="Seleccionar solo ${e(value==='__EMPTY__'?'Sin registrar':value)}">Solo</button></div>`).join('')}</div></div></details></fieldset>`;}
function updateMultiSummary(key){const group=$('filterFields')?.querySelector(`.filter-multi[data-multi-key="${key}"]`);if(!group)return;const all=[...group.querySelectorAll('input[type="checkbox"]')],chosen=all.filter(x=>x.checked);const without=key==='status'&&(group.dataset.multiMode==='exclude'||(chosen.length>0&&chosen.length<all.length&&all.every(x=>x.checked!==isConcludedStatus(x.value))));const summary=without?'Sin concluidos':chosen.length===all.length?'Todos':chosen.length===0?'Ninguno seleccionado':chosen.length===1?(chosen[0].value==='__EMPTY__'?'Sin registrar':key==='priority'?'SLA-0'+chosen[0].value:chosen[0].value):chosen.length+' seleccionados';group.querySelector('.filter-multi-current').textContent=summary;}
function openFilters(){if(state.view==='tickets')state.filters.dateField=state.ticketDateField;const f=state.filters;const selects=['status','priority','area','owner','client','businessUnit','serviceCategory','equipmentType','model','serial'];$('filterFields').innerHTML=`<label class="field">Folio del ticket<input name="folio" value="${e(f.folio)}" inputmode="numeric" placeholder="Ej. 2650"></label>`+selects.map(key=>{if(MULTI_FILTER_KEYS.includes(key))return multiField(key,f[key]);const values=unique(state.data.tickets.map(t=>t[key]));return `<label class="field">${filterLabels[key]}<select name="${key}">${options(values,f[key])}${state.data.tickets.some(t=>!t[key])?`<option value="__EMPTY__" ${f[key]==='__EMPTY__'?'selected':''}>Sin registrar</option>`:''}</select></label>`;}).join('')+`<label class="field full-width">Filtrar fechas por<select name="dateField"><option value="openedAt" ${f.dateField==='openedAt'?'selected':''}>Inicio del ticket</option><option value="dueAt" ${f.dateField==='dueAt'?'selected':''}>Meta de cierre</option><option value="closedAt" ${f.dateField==='closedAt'?'selected':''}>Cierre real</option></select></label><label class="field">Desde<input type="date" name="from" value="${e(f.from)}"></label><label class="field">Hasta<input type="date" name="to" value="${e(f.to)}"></label><label class="checkbox-field"><input type="checkbox" name="overdue" ${f.overdue?'checked':''}> Solo fuera de plazo</label><label class="checkbox-field"><input type="checkbox" name="activeOnly" ${f.activeOnly?'checked':''}> Solo tickets activos</label><p class="definition-note full-width">Puedes combinar varios valores dentro de cada filtro. Entre filtros distintos se aplican todas las condiciones. El estado y el área reflejan la operación actual.</p>`;$('filterError').textContent='';$('filtersDialog').showModal();}
function applyFormFilters(close=true){const form=new FormData($('filterForm'));const next={...state.filters};for(const key of Object.keys(next)){if(key==='q'||MULTI_FILTER_KEYS.includes(key))continue;next[key]=typeof next[key]==='boolean'?form.has(key):clean(form.get(key));}for(const key of MULTI_FILTER_KEYS){const group=$('filterFields').querySelector(`.filter-multi[data-multi-key="${key}"]`);if(!group)continue;const boxes=[...group.querySelectorAll('input[type="checkbox"]')];const chosen=boxes.filter(x=>x.checked).map(x=>x.value);if(key==='status'&&group.dataset.multiMode==='exclude'){next[key]={excludeConcluded:true};continue;}if(boxes.length&&!chosen.length){$('filterError').textContent='Selecciona al menos una opción en '+filterLabels[key]+', o pulsa Todos.';return false;}if(chosen.length===boxes.length){next[key]='';continue;}next[key]=key==='status'&&boxes.every(x=>x.checked!==isConcludedStatus(x.value))?{excludeConcluded:true}:chosen;}
 if(next.from&&next.to&&next.from>next.to){$('filterError').textContent='La fecha inicial debe ser anterior o igual a la fecha final.';return false;}state.filters=next;if(state.view==='tickets'&&Object.hasOwn(TICKET_DATE_FIELDS,next.dateField))state.ticketDateField=next.dateField;state.page=1;if(close)$('filtersDialog').close();render();return true;}
function clearFilters(){state.filters=blankFilters();state.ticketDatePresence='all';if(state.view==='tickets')state.filters.dateField=state.ticketDateField;state.taskOwner='';state.taskStatus='all';state.taskCategory='';state.contactQuery='';state.page=1;$('globalSearch').value='';$('filtersDialog').close();render();}
function setFilter(key,value,view='tickets'){state.filters[key]=value;if(key==='status'){state.filters.activeOnly=false;state.filters.overdue=false;}navigate(view);}

function kpis(tickets){const m=metrics(tickets,state.data.tasks,today);const scopedTasks=tasksInScope();const pendingTasks=scopedTasks.filter(t=>!taskClosed(t)).length;const cards=[['total','Tickets en la vista',m.total,'ticket',`${n(m.closed)} cerrados`],['active','Tickets activos',m.active,'bolt',`${n(m.priority1)} con SLA-01`],['overdue','Fuera de plazo',m.overdue,'clock','Meta de cierre anterior a hoy'],['tasks','Actividades pendientes',pendingTasks,'tasks',`De ${n(scopedTasks.length)} actividades en alcance`]];return `<div class="overview-label"><h2>Tu operación en cifras</h2><span>Indicadores de la vista actual</span></div><div class="kpi-grid">${cards.map(([key,label,value,ico,note])=>`<button class="kpi-card" data-action="kpi" data-key="${key}" aria-label="${label}: ${value}"><span class="kpi-top"><span class="kpi-label">${label}</span><span class="kpi-icon">${icon(ico)}</span></span><strong class="kpi-number" data-metric="${key}">${n(value)}</strong><span class="kpi-bottom"><span>${e(note)}</span>${icon('arrow')}</span></button>`).join('')}</div>`;}
function statusPanel(tickets){const groups=countsBy(tickets,'status'),total=tickets.length;const areas=countsBy(tickets,'area');return `<section class="panel"><div class="operational-groups">${countsBy(tickets.map(t=>({group:operationalGroup(t.status)})),'group').map(g=>`<span>${e(g.name)}: <strong>${g.count}</strong></span>`).join('')}</div><div class="panel-header"><div><h2>Estado de la operación</h2><p>Distribución de los tickets seleccionados</p></div><span class="number-badge">${n(total)} tickets</span></div><div class="panel-body">${total?`<div class="stacked-bar">${groups.map(g=>`<button style="flex:${g.count};--bar-color:${statusInfo({status:g.name}).color}" data-action="filter" data-key="status" data-value="${e(g.name)}" aria-label="${e(g.name)}: ${g.count} tickets"></button>`).join('')}</div><div class="status-list">${groups.map(g=>`<button class="status-row" data-action="filter" data-key="status" data-value="${e(g.name)}" style="--bar-color:${statusInfo({status:g.name}).color}"><span class="color-dot"></span><span>${statusInfo({status:g.name}).label}</span><strong>${n(g.count)}</strong></button>`).join('')}</div><div class="section-divider"></div><div class="area-metrics">${areas.map(g=>`<button class="area-metric" data-action="filter" data-key="area" data-value="${e(g.name)}"><span>${e(g.name)}</span><strong>${n(g.count)}</strong><div class="area-track"><i style="width:${g.count/total*100}%"></i></div></button>`).join('')}</div>`:'<p class="empty-chart">Sin tickets para estos filtros.</p>'}</div></section>`;}
function trendPanel(tickets){const anchor=state.filters.to||today;const end=new Date(anchor.slice(0,7)+'-15T12:00:00');const months=Array.from({length:6},(_,i)=>{const d=new Date(end);d.setMonth(d.getMonth()-(5-i));const key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');return {key,label:new Intl.DateTimeFormat('es-MX',{month:'short'}).format(d),year:d.getFullYear(),count:tickets.filter(t=>t[state.filters.dateField]?.startsWith(key)).length};});const max=Math.max(1,...months.map(m=>m.count));const labels={openedAt:'Tickets por fecha de inicio',dueAt:'Tickets por meta de cierre',closedAt:'Tickets por fecha de cierre'};return `<section class="panel"><div class="panel-header"><div><h2>Actividad por mes</h2><p>${labels[state.filters.dateField]}</p></div>${icon('calendar')}</div><div class="panel-body"><div class="trend-chart">${months.map(m=>`<button class="trend-column" data-action="month" data-value="${m.key}" aria-label="${m.label} ${m.year}: ${m.count} tickets"><span class="trend-value">${n(m.count)}</span><span class="trend-bar" style="height:${Math.max(3,m.count/max*92)}px"></span></button>`).join('')}</div><div class="trend-labels">${months.map(m=>`<span>${e(m.label)}<br>${m.year}</span>`).join('')}</div><p class="trend-footnote">Selecciona un mes para explorar sus tickets.</p></div></section>`;}
function barsPanel(tickets,key,title,subtitle){const groups=countsBy(tickets,key).slice(0,6);const max=Math.max(1,...groups.map(g=>g.count));return `<section class="panel"><div class="panel-header"><div><h2>${title}</h2><p>${subtitle}</p></div><button class="text-action" data-action="filters">Ver filtros ${icon('arrow')}</button></div><div class="panel-body"><div class="bar-list">${groups.map(g=>`<button class="bar-row" data-action="filter" data-key="${key}" data-value="${e(g.name==='Sin registrar'?'__EMPTY__':g.name)}"><span class="bar-row-top"><span>${e(g.name)}</span><strong>${n(g.count)}</strong></span><div class="bar-track"><i style="width:${g.count/max*100}%"></i></div></button>`).join('')||'<p class="empty-chart">No hay registros en esta vista.</p>'}</div></div></section>`;}
function empty(message='Prueba con otro cliente, una búsqueda más corta o un rango de fechas diferente.'){return `<div class="empty-state">${icon('search')}<h2>Sin resultados para esta vista</h2><p>${e(message)}</p><button class="button secondary" data-action="clear">Limpiar filtros</button></div>`;}
function pagination(total,limit=config.pageSize,extra=''){const pages=Math.max(1,Math.ceil(total/limit));state.page=Math.max(1,Math.min(state.page,pages));const first=total?(state.page-1)*limit+1:0,last=Math.min(state.page*limit,total);return `<div class="pagination">${extra}<span class="pagination-label">${n(first)}–${n(last)} de ${n(total)} registros</span><div class="pagination-controls"><button class="button" data-action="page" data-delta="-1" ${state.page<=1?'disabled':''} aria-label="Página anterior">‹</button><span>${state.page} / ${pages}</span><button class="button" data-action="page" data-delta="1" ${state.page>=pages?'disabled':''} aria-label="Página siguiente">›</button></div></div>`;}
function pageSlice(items,limit=config.pageSize){state.page=Math.max(1,Math.min(state.page,Math.max(1,Math.ceil(items.length/limit))));return items.slice((state.page-1)*limit,state.page*limit);}
function ticketSortDescription(){return state.ticketSortField==='folio'?(state.ticketSortOrder==='desc'?'folio mayor a menor':'folio menor a mayor'):(state.ticketSortOrder==='desc'?TICKET_DATE_FIELDS[state.ticketDateField].label+' más reciente a más antigua':TICKET_DATE_FIELDS[state.ticketDateField].label+' más antigua a más reciente');}
function ticketDateControls(){
  return `<div class="ticket-date-controls">
    <label for="ticketDateField">Fecha visible
      <select id="ticketDateField" aria-label="Elegir qué fecha se muestra en la tabla">${Object.entries(TICKET_DATE_FIELDS).map(([value,entry])=>`<option value="${value}" ${state.ticketDateField===value?'selected':''}>${entry.label}</option>`).join('')}</select>
    </label>
    <label for="ticketDatePresence">Registros
      <select id="ticketDatePresence" aria-label="Filtrar tickets con fecha o sin fecha">${[['all','Todas las fechas'],['with','Con fecha'],['missing','Sin fecha']].map(([value,label])=>`<option value="${value}" ${state.ticketDatePresence===value?'selected':''}>${label}</option>`).join('')}</select>
    </label>
  </div>`;
}
function ticketDateDisplay(ticket,field=state.ticketDateField){
 const date=ticket[field];
 return date?fmt(date,true):TICKET_DATE_FIELDS[field].missing;
}
function ticketSortHeader(key,title){
  const active=state.ticketSortField===key,asc=state.ticketSortOrder==='asc';
  const next=active?(asc?(key==='folio'?'mayor a menor':'más reciente a más antigua'):(key==='folio'?'menor a mayor':'más antigua a más reciente')):(key==='folio'?'mayor a menor':'más reciente a más antigua');
  return `<th aria-sort="${active?(asc?'ascending':'descending'):'none'}"><button type="button" class="ticket-sort-button${active?' is-active':''}" data-action="ticket-sort" data-key="${key}" aria-label="Ordenar por ${title}, ${next}" title="Cambiar orden de ${title}">${title}<span class="ticket-sort-arrow" aria-hidden="true">${active?(asc?'↑':'↓'):'↕'}</span></button></th>`;
}
function ticketPageSizeControl(){return `<label class="ticket-page-size" for="ticketPageSize">Mostrar <select id="ticketPageSize" aria-label="Cantidad de tickets por página">${TICKET_PAGE_SIZES.map(x=>`<option value="${x}" ${state.ticketPageSize===x?'selected':''}>${x==='all'?'Todos':x}</option>`).join('')}</select> por página</label>`;}
function ticketMobileSort(){const label=TICKET_DATE_FIELDS[state.ticketDateField].label;const choices=[['folio','desc','Folio mayor a menor'],['folio','asc','Folio menor a mayor'],['date','desc',label+' más reciente'],['date','asc',label+' más antigua']];return `<label class="ticket-mobile-sort" for="ticketMobileSort">Ordenar <select id="ticketMobileSort" aria-label="Ordenar tickets">${choices.map(([key,order,label])=>`<option value="${key}:${order}" ${state.ticketSortField===key&&state.ticketSortOrder===order?'selected':''}>${label}</option>`).join('')}</select></label>`;}

const exportSelection=tickets=>tickets.filter(t=>!state.exportExcluded.has(t.id));
function exportSelectionText(tickets){const chosen=exportSelection(tickets).length;return chosen===tickets.length?`Se exportarán los ${n(chosen)} tickets`:`Se exportarán ${n(chosen)} de ${n(tickets.length)} tickets`;}
function exportSelectionBar(tickets){return `<div class="export-selection"><span id="exportSelectionCount" aria-live="polite">${exportSelectionText(tickets)}</span><button type="button" class="text-action" data-action="export-select-all">Marcar todos</button><button type="button" class="text-action" data-action="export-select-none">Desmarcar todos</button><small>Desmarca los que no quieras incluir en Excel o PDF. No modifica los tickets.</small></div>`;}
const exportCheckbox=t=>`<label class="export-pick"><input type="checkbox" data-export-ticket="${e(t.id)}" aria-label="Incluir ticket ${e(t.folio)} al exportar" ${state.exportExcluded.has(t.id)?'':'checked'}></label>`;
function updateExportSelection(){const tickets=filtered(),count=$('exportSelectionCount');if(count)count.textContent=exportSelectionText(tickets);const empty=!exportSelection(tickets).length;document.querySelectorAll('[data-action="export-tickets-xlsx"],[data-action="export-tickets-pdf"]').forEach(b=>{b.disabled=empty;});}
function renderTickets(tickets,preview=false){const sorted=preview?sortRecent(tickets):sortTicketList(tickets,state.ticketSortField,state.ticketSortOrder,state.ticketDateField),limit=ticketPageLimit(state.ticketPageSize,tickets.length),list=preview?sorted.slice(0,6):pageSlice(sorted,limit);const modes=[['all','Todos'],['active','Activos'],['wait','En espera'],['validation','Por validar']];const selected=state.filters.activeOnly?'active':state.filters.status==='EN ESPERA'?'wait':state.filters.status==='PENDIENTE DE VALIDACIÓN'?'validation':'all';const header=preview?`<div class="panel-header"><div><h2>Últimos tickets registrados</h2><p>Abre un ticket para consultar su seguimiento</p></div><button class="text-action" data-action="navigate" data-view="tickets">Ver todos ${icon('arrow')}</button></div>`:`<div class="list-toolbar"><div><h2>${n(tickets.length)} tickets</h2><p>Ordenados por ${ticketSortDescription()} · ${n(ticketsByVisibility(state.data.tickets,'hidden').length)} desactivados conservados</p></div>${ticketDateControls()}<button class="button secondary" type="button" data-action="navigate" data-view="prettl">${icon('tasks')} Reporte Prettl</button><button class="button primary" type="button" data-action="export-tickets-xlsx" ${exportSelection(tickets).length?'':'disabled'}>${icon('download')} Excel</button><button class="button primary" type="button" data-action="export-tickets-pdf" ${exportSelection(tickets).length?'':'disabled'}>${icon('download')} PDF</button><div class="visibility-control"><label for="ticketVisibility">Visibilidad</label><select id="ticketVisibility" aria-label="Mostrar tickets según visibilidad"><option value="visible" ${state.ticketVisibility==='visible'?'selected':''}>Visibles</option><option value="hidden" ${state.ticketVisibility==='hidden'?'selected':''}>Desactivados</option><option value="all" ${state.ticketVisibility==='all'?'selected':''}>Todos</option></select></div><div class="segments" aria-label="Filtros rápidos de estado">${modes.map(([key,label])=>`<button class="${selected===key?'active':''}" data-action="quick" data-key="${key}">${label}</button>`).join('')}</div></div>`;return `<section class="panel">${header}${preview?'':ticketMobileSort()+(tickets.length?exportSelectionBar(tickets):'')}${list.length?`<div class="table-wrap"><table class="ticket-table"><thead><tr>${preview?'<th>Ticket / equipo</th>':ticketSortHeader('folio','Ticket / equipo')}<th>Cliente</th><th class="priority-column">Atención</th><th>Estado operativo</th><th class="owner-column">Responsable</th>${preview?'<th>Meta de cierre</th>':ticketSortHeader('date',TICKET_DATE_FIELDS[state.ticketDateField].label)}<th><span class="sr-only">Abrir</span></th></tr></thead><tbody>${list.map(t=>`<tr style="--ticket-state-color:${slaColors[t.priority]||'#788390'}"><td>${preview?'':exportCheckbox(t)}<button class="ticket-title" data-action="ticket" data-id="${e(t.id)}"><span class="folio">#${e(t.folio)}</span><strong title="${e(t.title)}">${e(t.title||'Sin título')}</strong><small>${e(t.model||'Modelo no registrado')}${t.serial?' · '+e(t.serial):''}</small></button></td><td class="client-cell"><span title="${e(t.client)}">${e(t.client||'Sin cliente')}</span><small>${e(t.businessUnit)}</small></td><td class="priority-column">${priority(t)}</td><td>${badge(t)}</td><td class="owner-column">${owner(t.owner)}</td><td class="date-cell ${state.ticketDateField==='dueAt'&&isOverdue(t,today)?'overdue':''}">${preview?fmt(t.dueAt,true):ticketDateDisplay(t)}</td><td><button class="icon-button" data-action="ticket" data-id="${e(t.id)}" aria-label="Abrir ticket ${e(t.folio)}">${icon('chevron','row-arrow')}</button></td></tr>`).join('')}</tbody></table></div><div class="mobile-ticket-list">${list.map(t=>`${preview?'':'<div class="mobile-pick">'+exportCheckbox(t)}<button class="mobile-ticket" style="--ticket-state-color:${slaColors[t.priority]||'#788390'}" data-action="ticket" data-id="${e(t.id)}"><span class="mobile-ticket-top"><span class="folio">#${e(t.folio)}</span>${badge(t)}</span><h3>${e(t.title||'Sin título')}</h3><p>${e(t.client||'Sin cliente')} · ${e(t.model||'Sin modelo')}</p>${preview?'':`<span class="mobile-ticket-date">${e(TICKET_DATE_FIELDS[state.ticketDateField].label)}: ${e(ticketDateDisplay(t))}</span>`}<span class="mobile-ticket-bottom">${priority(t)}<span>${e(t.equipmentType||'')}</span>${icon('chevron')}</span></button>${preview?'':'</div>'}`).join('')}</div>`:empty()}${preview?'':pagination(tickets.length,limit,ticketPageSizeControl())}</section>`;}
function taskRow(task,compact=false){
 const context='Ticket #'+e(task.ticketFolio);
 const type=activityType(task);
 const statusLabel=task.status||'POR INICIAR';
 return `<button class="task-row" data-action="task" data-id="${e(task.id)}"><span class="task-check ${taskComplete(task)?'done':''}">${taskComplete(task)?icon('check'):''}</span><span class="task-row-title">${e(task.title||'Actividad sin descripción')}<small><span class="badge ${activityTypeTone(task)}">${e(type)}</span> · ${context}</small>${progressMarkup(task)}</span><span class="badge ${activityStatusTone(task)}">${e(statusLabel)}</span>${priority(task)}${owner(task.owner)}${compact?'':`<span class="task-date">${fmt(task.dueAt,true)}</span>${icon('chevron','row-arrow')}`}</button>`;
}
function renderTasks(){
 const list=currentTasks().sort((a,b)=>Number(taskClosed(a))-Number(taskClosed(b))||(a.dueAt||'9999').localeCompare(b.dueAt||'9999')||(b.startAt||'').localeCompare(a.startAt||''));
 const owners=unique([...state.personnel.map(p=>p.name),...tasksInScope().map(t=>t.owner)]);
 const types=unique(tasksInScope().map(activityType));
 const categories=[['','Todos los tipos'],['OVERDUE','Vencidas'],['BLOCKED','Bloqueadas'],['WAITING','En espera'],...types.map(type=>[type,type])];
 return `<div class="view-summary"><span><strong>${n(list.length)}</strong> actividades en el alcance actual</span><div class="local-filters"><label><span class="sr-only">Responsable de actividad</span><select id="taskOwner">${options(owners,state.taskOwner,'Todos los responsables')}</select></label><label><span class="sr-only">Tipo de actividad</span><select id="taskCategory">${categories.map(([value,label])=>`<option value="${e(value)}" ${state.taskCategory===value?'selected':''}>${e(label)}</option>`).join('')}</select></label><label><span class="sr-only">Estado de actividad</span><select id="taskStatus"><option value="all" ${state.taskStatus==='all'?'selected':''}>Todas</option><option value="pending" ${state.taskStatus==='pending'?'selected':''}>Pendientes</option><option value="complete" ${state.taskStatus==='complete'?'selected':''}>Completadas</option><option value="cancelled" ${state.taskStatus==='cancelled'?'selected':''}>Canceladas</option></select></label></div></div><section class="panel"><div class="task-list">${list.length?pageSlice(list).map(t=>taskRow(t)).join(''):empty('No hay actividades que coincidan con los filtros seleccionados.')}</div>${pagination(list.length)}</section><p class="definition-note">Toda actividad pertenece a un ticket. Los tipos y estados adicionales se guardan en sus catálogos.</p>`;
}
function operationalTaskPanel(){
 const pending=tasksInScope().filter(t=>!taskClosed(t));
 const overdue=pending.filter(t=>t.dueAt&&t.dueAt<today).length;
 const blocked=pending.filter(t=>normalized(t.status)==='bloqueada').length;
 const waiting=pending.filter(t=>normalized(t.status)==='en espera').length;
 const repairs=pending.filter(t=>normalized(activityType(t)).includes('reparacion')).length;
 const field=pending.filter(t=>['diagnostico','reparacion','mantenimiento','instalacion','pruebas','visita'].some(x=>normalized(activityType(t)).includes(x))).length;
 const cards=[
  ['OVERDUE','Actividades vencidas',overdue,'Fecha compromiso anterior a hoy'],
  ['BLOCKED','Bloqueadas',blocked,'Requieren destrabe o decisión'],
  ['WAITING','En espera',waiting,'Dependencia externa o pendiente'],
  ['REPARACIÓN','Reparaciones',repairs,'Actividades de reparación pendientes'],
  ['FIELD','Campo / servicio',field,'Diagnóstico, visita, pruebas y servicio']
 ];
 return `<section class="panel task-control-panel"><div class="panel-header"><div><h2>Pendientes críticos</h2><p>Actividades que requieren seguimiento operativo</p></div><button class="text-action" data-action="navigate" data-view="tasks">Ver todas ${icon('arrow')}</button></div><div class="task-control-grid">${cards.map(([key,label,value,note])=>`<button class="task-control-card" data-action="task-category" data-category="${key}"><span><small>${label}</small><strong>${n(value)}</strong></span><p>${note}</p>${icon('arrow')}</button>`).join('')}</div></section>`;
}

const isoParts=iso=>{const [y,m,d]=String(iso||'').slice(0,10).split('-').map(Number);return {y,m,d};};
const isoUtc=iso=>{const {y,m,d}=isoParts(iso);return new Date(Date.UTC(y,m-1,d));};
const isoFromUtc=date=>date.toISOString().slice(0,10);
const addDays=(iso,days)=>{const d=isoUtc(iso);d.setUTCDate(d.getUTCDate()+days);return isoFromUtc(d);};
const daysInclusive=(from,to)=>{
 if(!from)return 0;
 const end=to&&to>=from?to:from;
 return Math.floor((isoUtc(end)-isoUtc(from))/86400000)+1;
};
const shiftMonth=(month,delta)=>{
 const [y,m]=month.split('-').map(Number);
 const d=new Date(Date.UTC(y,m-1+delta,1));
 return d.toISOString().slice(0,7);
};
const monthRange=month=>{
 const [y,m]=month.split('-').map(Number);
 const first=`${month}-01`;
 const last=isoFromUtc(new Date(Date.UTC(y,m,0)));
 return {first,last};
};
const monthLabel=month=>{
 const [y,m]=month.split('-').map(Number);
 return new Intl.DateTimeFormat('es-MX',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,1)));
};
const shortDate=iso=>iso?new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',timeZone:'UTC'}).format(isoUtc(iso)):'';
function calendarActivityTasks(tickets){
 const ticketIds=new Set(tickets.map(t=>t.folio));
 let tasks=state.data.tasks.filter(t=>ticketIds.has(t.ticketFolio));
 if(state.calendarOwner) tasks=tasks.filter(t=>normalized(t.owner)===normalized(state.calendarOwner));
 if(state.calendarClient) tasks=tasks.filter(t=>{
   const ticket=state.data.tickets.find(x=>x.folio===t.ticketFolio);
   return normalized(ticket?.client)===normalized(state.calendarClient);
 });
 if(state.calendarActivityStatus==='pending') tasks=tasks.filter(t=>!taskClosed(t));
 if(state.calendarActivityStatus==='complete') tasks=tasks.filter(taskComplete);
 if(state.calendarActivityStatus==='cancelled') tasks=tasks.filter(t=>(t.isCancelled||['cancelada','cancelado'].includes(normalized(t.status))));
 return tasks;
}
function calendarTicketSet(tickets){
 let list=tickets;
 if(state.calendarOwner) list=list.filter(t=>normalized(t.owner)===normalized(state.calendarOwner));
 if(state.calendarClient) list=list.filter(t=>normalized(t.client)===normalized(state.calendarClient));
 return list;
}
function activityCalendarClass(task){
 if(taskComplete(task)) return 'complete';
 if((task.isCancelled||['cancelada','cancelado'].includes(normalized(task.status)))) return 'cancelled';
 if(normalized(task.status)==='bloqueada') return 'blocked';
 if(task.dueAt&&task.dueAt<today) return 'overdue';
 if(normalized(task.status)==='en espera') return 'waiting';
 return 'planned';
}
function renderCalendar(tickets){
 const month=state.calendarMonth||today.slice(0,7);
 const {first,last}=monthRange(month);
 const ticketSet=calendarTicketSet(tickets);
 const tasks=calendarActivityTasks(tickets);
 const opened=ticketSet.filter(t=>t.openedAt>=first&&t.openedAt<=last);
 const starts=tasks.filter(t=>t.startAt>=first&&t.startAt<=last);
 const due=tasks.filter(t=>t.dueAt>=first&&t.dueAt<=last);
 const overlap=tasks.filter(t=>{
   if(!t.startAt)return false;
   const end=t.dueAt&&t.dueAt>=t.startAt?t.dueAt:t.startAt;
   return t.startAt<=last&&end>=first;
 });
 const plannedDays=overlap.reduce((sum,t)=>{
   const end=t.dueAt&&t.dueAt>=t.startAt?t.dueAt:t.startAt;
   const clippedStart=t.startAt<first?first:t.startAt;
   const clippedEnd=end>last?last:end;
   return sum+daysInclusive(clippedStart,clippedEnd);
 },0);
 const owners=unique([...state.personnel.map(p=>p.name),...state.data.tasks.map(t=>t.owner),...state.data.tickets.map(t=>t.owner)]);
 const clients=unique(tickets.map(t=>t.client));
 const firstDate=isoUtc(first);
 const mondayOffset=(firstDate.getUTCDay()+6)%7;
 const gridStart=addDays(first,-mondayOffset);
 const lastDate=isoUtc(last);
 const sundayOffset=6-((lastDate.getUTCDay()+6)%7);
 const gridEnd=addDays(last,sundayOffset);
 const days=[];
 for(let d=gridStart;d<=gridEnd;d=addDays(d,1)) days.push(d);
 const weekdayNames=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
 const kind=state.calendarKind;
 const eventCells=days.map(date=>{
   const inMonth=date.slice(0,7)===month;
   const isToday=date===today;
   const ticketEvents=(kind==='all'||kind==='tickets')?ticketSet.filter(t=>t.openedAt===date):[];
   const activityEvents=(kind==='all'||kind==='activities')?tasks.filter(t=>{
     if(!t.startAt)return false;
     const end=t.dueAt&&t.dueAt>=t.startAt?t.dueAt:t.startAt;
     return t.startAt<=date&&end>=date;
   }):[];
   const allEvents=[
     ...ticketEvents.map(t=>({sort:'0'+t.folio,html:`<button class="calendar-event ticket-open" data-action="ticket" data-id="${e(t.id)}" title="Ticket #${e(t.folio)} abierto el ${e(fmt(t.openedAt,true))}"><strong>#${e(t.folio)}</strong><span>${e(t.client||'Sin cliente')}</span><small>${e(t.title||'Sin título')}</small></button>`})),
     ...activityEvents.map(t=>{
       const end=t.dueAt&&t.dueAt>=t.startAt?t.dueAt:t.startAt;
       const duration=daysInclusive(t.startAt,end);
       const start=date===t.startAt,endHere=date===end;
       const range=start?(duration>1?`${shortDate(t.startAt)}–${shortDate(end)} · ${duration} días`:'1 día'):(endHere?'Vence hoy':`En curso · ${duration} días`);
       return {sort:'1'+(t.dueAt||'9999')+t.title,html:`<button class="calendar-event activity-event ${activityCalendarClass(t)} ${start?'activity-start':''} ${endHere?'activity-end':''}" data-action="task" data-id="${e(t.id)}" title="${e(t.title)} · ${e(t.owner||'Sin asignar')} · ${e(range)}"><strong>${e(activityType(t))}${checklistProgress(t)?' · '+checklistProgress(t).percent+'%':''}</strong><span>${e(t.title||'Actividad')}</span><small>${e(range)} · ${e(t.owner||'Sin asignar')}</small></button>`};
     })
   ].sort((a,b)=>a.sort.localeCompare(b.sort,'es',{numeric:true}));
   const visible=allEvents.slice(0,5);
   const hidden=allEvents.length-visible.length;
   return `<div class="calendar-day ${inMonth?'':'outside'} ${isToday?'today':''}"><div class="calendar-date"><strong>${Number(date.slice(8,10))}</strong>${isToday?'<span>HOY</span>':''}</div><div class="calendar-day-events">${visible.map(x=>x.html).join('')}${hidden?'<span class="calendar-more">+'+hidden+' más</span>':''}</div></div>`;
 }).join('');
 return `<section class="calendar-controls panel">
   <div class="calendar-month-nav">
     <button class="button secondary small" data-action="calendar-month-shift" data-delta="-1">‹ Anterior</button>
     <label class="calendar-month-picker"><span>Mes</span><input id="calendarMonthPicker" type="month" value="${e(month)}"></label>
     <button class="button secondary small" data-action="calendar-month-shift" data-delta="1">Siguiente ›</button>
     <button class="button ghost small" data-action="calendar-today">Hoy</button>
   </div>
   <div class="calendar-filters">
     <label>Responsable<select id="calendarOwner">${options(owners,state.calendarOwner,'Todos')}</select></label>
     <label>Cliente<select id="calendarClient">${options(clients,state.calendarClient,'Todos')}</select></label>
     <label>Mostrar<select id="calendarKind"><option value="all" ${state.calendarKind==='all'?'selected':''}>Tickets + actividades</option><option value="tickets" ${state.calendarKind==='tickets'?'selected':''}>Solo aperturas de tickets</option><option value="activities" ${state.calendarKind==='activities'?'selected':''}>Solo actividades</option></select></label>
     <label>Actividades<select id="calendarActivityStatus"><option value="pending" ${state.calendarActivityStatus==='pending'?'selected':''}>Pendientes / planeadas</option><option value="all" ${state.calendarActivityStatus==='all'?'selected':''}>Todas</option><option value="complete" ${state.calendarActivityStatus==='complete'?'selected':''}>Completadas</option><option value="cancelled" ${state.calendarActivityStatus==='cancelled'?'selected':''}>Canceladas</option></select></label>
   </div>
 </section>
 <div class="calendar-summary">
   <article><span>Tickets abiertos</span><strong>${n(opened.length)}</strong><small>durante ${e(monthLabel(month))}</small></article>
   <article><span>Actividades iniciadas</span><strong>${n(starts.length)}</strong><small>fecha de inicio en el mes</small></article>
   <article><span>Actividades por vencer</span><strong>${n(due.length)}</strong><small>fecha compromiso en el mes</small></article>
   <article><span>Días planificados</span><strong>${n(plannedDays)}</strong><small>suma de duración dentro del mes</small></article>
 </div>
 <section class="panel calendar-panel">
   <div class="calendar-heading"><div><span class="eyebrow">PLANEACIÓN OPERATIVA</span><h2>${e(monthLabel(month))}</h2></div><div class="calendar-legend"><span><i class="legend-ticket"></i>Inicio de ticket</span><span><i class="legend-activity"></i>Actividad</span><span><i class="legend-overdue"></i>Vencida/bloqueada</span></div></div>
   <div class="calendar-scroll">
     <div class="calendar-weekdays">${weekdayNames.map(x=>'<span>'+x+'</span>').join('')}</div>
     <div class="calendar-grid">${eventCells}</div>
   </div>
 </section>
 <p class="definition-note">La duración de una actividad se calcula desde su fecha de inicio hasta su fecha compromiso, incluyendo ambos días. Las actividades sin fecha compromiso se muestran como una actividad de un día.</p>`;
}

function personWorkload(person,tickets=filtered(),tasks=tasksInScope()){
 const personName=normalized(person.name);
 const ownedTickets=tickets.filter(t=>normalized(t.owner)===personName);
 const assignedTasks=tasks.filter(t=>normalized(t.owner)===personName);
 const pending=assignedTasks.filter(t=>!taskClosed(t));
 const overdue=pending.filter(t=>t.dueAt&&t.dueAt<today);
 return {ownedTickets,assignedTasks,pending,overdue};
}
function teamWorkloadPanel(tickets){
 const people=state.personnel||[];const tasks=tasksInScope();
 const rows=people.map(person=>({person,...personWorkload(person,tickets,tasks)})).sort((a,b)=>b.pending.length-a.pending.length||a.person.name.localeCompare(b.person.name,'es'));
 const max=Math.max(1,...rows.map(row=>row.pending.length));
 return `<section class="panel workload-panel"><div class="panel-header"><div><h2>Carga de trabajo por persona</h2><p>Actividades pendientes de la operación actual</p></div><button class="text-action" data-action="navigate" data-view="team">Ver personal ${icon('arrow')}</button></div><div class="panel-body"><div class="workload-list">${rows.map(row=>`<button class="workload-row" data-action="team-person" data-person="${e(row.person.name)}"><span class="workload-person">${owner(row.person.name)}<small>${e(row.person.title)} · ${e(row.person.area)}</small></span><span class="workload-count"><strong>${n(row.pending.length)}</strong><small>pendientes${row.overdue.length?' · '+n(row.overdue.length)+' vencidas':''}</small></span><span class="workload-track"><i style="width:${row.pending.length/max*100}%"></i></span></button>`).join('')}</div></div></section>`;
}
function renderTeam(tickets){
 const people=state.personnel||[];const tasks=tasksInScope();
 const fieldTeam=people.filter(p=>p.fieldTechnician);
 const cards=people.map(person=>{const w=personWorkload(person,tickets,tasks);return `<button class="person-card" data-action="team-person" data-person="${e(person.name)}"><span class="person-card-top"><span class="avatar large">${e(person.name.split(/\s+/).slice(0,2).map(x=>x[0]).join(''))}</span><span class="number-badge">${n(w.pending.length)} pendientes</span></span><h2>${e(person.name)}</h2><h3>${e(person.title)}</h3><p>${e((person.operationalAreas||[person.area]).join(' · '))}</p><div class="person-tags">${person.fieldTechnician?'<span class="badge blue">Técnico de campo</span>':''}${person.fieldLead?'<span class="badge green">Responsable de campo</span>':''}</div><span class="entity-card-foot"><span><strong>${n(w.ownedTickets.length)}</strong> tickets</span><span><strong>${n(w.assignedTasks.length)}</strong> actividades</span><span>${n(w.overdue.length)} vencidas</span></span></button>`;}).join('');
 return `<div class="team-summary"><section class="panel"><div class="panel-header"><div><h2>Equipo de campo</h2><p>Personal habilitado para atención técnica en sitio</p></div><span class="number-badge">${fieldTeam.length} técnicos</span></div><div class="panel-body"><div class="field-team">${fieldTeam.map(person=>`<div class="field-person"><span class="avatar">${e(person.name.split(/\s+/).slice(0,2).map(x=>x[0]).join(''))}</span><span><strong>${e(person.name)}</strong><small>${e(person.fieldRole||'Técnico de campo')}</small></span></div>`).join('')}</div></div></section></div><div class="person-grid">${cards}</div>`;
}
function renderEquipmentHistory(tickets){const groups=equipmentGroups(tickets).sort((a,b)=>b.tickets.length-a.tickets.length);return `<div class="view-summary"><span><strong>${n(groups.length)}</strong> series registradas en esta vista</span><span>${n(tickets.filter(t=>!ticketSerials(t).some(validSerial)).length)} tickets sin serie identificable</span></div><div class="card-grid">${pageSlice(groups).map(g=>`<button class="entity-card" data-action="equipment" data-value="${e(g.serial)}"><span class="entity-card-top"><span class="entity-icon">${icon('engine')}</span><span class="number-badge">${g.tickets.length} tickets</span></span><h2>${e(g.models[0]||'Modelo sin registrar')}</h2><p>Serie: ${e(g.serial)}</p><p>${e(g.clients[0]||'Cliente sin registrar')}${g.clients.length>1?' y otros':''}</p><span class="entity-card-foot"><span><strong>${g.tickets.filter(isActive).length}</strong> activos</span><span>Ver servicios ↗</span></span></button>`).join('')}</div>${groups.length?pagination(groups.length):empty('Los tickets seleccionados no contienen un número de serie identificable.')}<p class="definition-note">Agrupación por serie registrada. Se conservan todos los modelos asociados; los movimientos anteriores que no están en el Excel quedan pendientes de incorporar.</p>`;}
function renderEquipment(tickets){
 const inventory=state.data.inventory||[];
 const tabs='<div class="view-summary inv-tabs"><div class="segments"><button data-action="inventory-tab" data-value="inventory" class="'+(state.inventoryTab==='inventory'?'active':'')+'">Inventario ('+n(inventory.filter(x=>!x.archived).length)+')</button><button data-action="inventory-tab" data-value="services" class="'+(state.inventoryTab==='services'?'active':'')+'">Historial de equipos con tickets</button></div></div>';
 if(state.inventoryTab==='services')return tabs+renderEquipmentHistory(tickets);
 const display=renderInventoryEquipment({inventory,tickets:state.data.tickets,query:state.inventoryQuery,status:state.inventoryStatus,archiveMode:state.inventoryArchiveMode,page:state.inventoryPage,pageSize:config.pageSize});
 state.inventoryPage=display.page;
 return tabs+display.html;
}
function showInventoryDetail(id){
 const row=(state.data.inventory||[]).find(x=>x.id===id);if(!row)return;
 openDetail(detailHeader('FICHA DE EQUIPO','Inventario · '+row.serial_number)+renderInventoryDetails(row,state.data.inventory,state.data.tickets));
}
function readInventoryChanges(){
 const get=id=>$(id)?.value?.trim()||'',quantity=Number(get('invQuantity'));
 if(!get('invSerial'))throw Error('El equipo necesita número de serie.');
 if(!get('invModel'))throw Error('El modelo no puede estar vacío.');
 if(!Number.isInteger(quantity)||quantity<1||quantity>10000)throw Error('La cantidad debe ser un entero válido.');
 if(!inventoryStatuses.includes(get('invStatus')))throw Error('Selecciona un estado válido.');
 return {serial_number:get('invSerial'),model:get('invModel'),extraction_ref:get('invExtraction')||null,product_line:get('invLine')||null,equipment_type:get('invType')||null,quantity,status:get('invStatus'),client_name:get('invClient')||null,notes:get('invNotes')||null};
}
async function saveInventoryChange(button,archive=false){
 const row=(state.data.inventory||[]).find(x=>x.id===button.dataset.id);
 if(!row)return;
 if(archive&&!window.confirm(row.archived?'¿Restaurar este registro en el inventario activo?':'¿Archivar este registro? Podrás recuperarlo en la vista Archivados.'))return;
 button.disabled=true;
 try{
  const changes=archive?{archived:!row.archived}:readInventoryChanges();
  await repository.updateInventory(row.id,changes,row.updated_at);
  await refreshOperationalData();
  if(archive){$('detailDialog').close();toast(changes.archived?'Registro archivado; puedes restaurarlo desde Archivados.':'Registro restaurado.');}
  else{showInventoryDetail(row.id);toast('Equipo actualizado en Supabase.');}
 }catch(err){toast(err.message||'No se pudo actualizar el equipo.');}
 finally{button.disabled=false;}
}
function contacts(){const rows=state.references?.CLIENTES?.rows||[];return rows.filter(r=>r.row>1&&(r.cells.B||r.cells.G)).map(r=>({id:r.row,name:clean(r.cells.B),email:clean(r.cells.C),phone:clean(r.cells.D),role:clean(r.cells.E),company:clean(r.cells.G),type:clean(r.cells.H),address:clean(r.cells.J),city:clean(r.cells.K),region:clean(r.cells.L)}));}
function selectedContacts(){const q=normalized(state.contactQuery);const matchingClients=new Set(filtered().map(t=>normalized(t.client)));const scoped=activeFilters().length>0;return contacts().filter(c=>(!scoped||matchingClients.has(normalized(c.company)))&&(!q||[c.name,c.company,c.email,c.city].some(v=>normalized(v).includes(q))));}
function renderClients(tickets){const groups=countsBy(tickets,'client');let content='';const tabs=`<div class="view-summary"><div class="segments"><button data-action="client-tab" data-value="operations" class="${state.clientTab==='operations'?'active':''}">Operación por cliente</button><button data-action="client-tab" data-value="directory" class="${state.clientTab==='directory'?'active':''}">Directorio del Excel</button></div><span>${state.clientTab==='operations'?n(groups.length)+' clientes':state.references?n(contacts().length)+' contactos en el archivo':'Cargando directorio…'}</span></div>`;
 if(state.clientTab==='operations'){content=`<div class="card-grid">${pageSlice(groups).map(g=>{const ts=tickets.filter(t=>(t.client||'Sin registrar')===g.name);return `<button class="entity-card" data-action="filter" data-key="client" data-value="${e(g.name==='Sin registrar'?'__EMPTY__':g.name)}"><span class="entity-card-top"><span class="entity-icon">${icon('users')}</span><span class="number-badge">${g.count} tickets</span></span><h2>${e(g.name)}</h2><p>${unique(ts.map(t=>t.businessUnit)).map(e).join(' · ')}</p><span class="entity-card-foot"><span><strong>${ts.filter(isActive).length}</strong> activos</span><span>Ver operación ↗</span></span></button>`;}).join('')}</div>${groups.length?pagination(groups.length):empty()}`;}
 else if(!state.references){if(!state.referenceError)loadReferences();content=state.referenceError?`<div class="empty-state"><h2>No se pudo cargar el directorio</h2><button class="button" data-action="retry-references">Reintentar</button></div>`:'<div class="loading-state"><div class="loading-ring"></div></div>';}
 else{const list=selectedContacts();content=`<div class="view-summary"><input class="inline-search" id="contactSearch" value="${e(state.contactQuery)}" placeholder="Buscar contacto o compañía" aria-label="Buscar en el directorio"><span>${n(list.length)} contactos en esta vista</span></div>${activeFilters().length?'<p class="notice neutral">El directorio muestra coincidencias exactas con los clientes de los tickets filtrados.</p>':''}<div class="card-grid contact-grid">${pageSlice(list).map(c=>`<article class="contact-card"><h2>${e(c.name||'Contacto sin nombre')}</h2><h3>${e(c.company)}</h3><p>${e(c.role||c.type)}</p><p>${e([c.city,c.region].filter(Boolean).join(', '))}</p>${c.email?`<a href="mailto:${encodeURIComponent(c.email)}">${icon('mail')}${e(c.email)}</a>`:''}${c.phone?`<a href="tel:${c.phone.replace(/[^+\d]/g,'')}">${icon('phone')}${e(c.phone)}</a>`:''}${c.address?`<p style="margin-top:12px">${e(c.address)}</p>`:''}</article>`).join('')}</div>${list.length?pagination(list.length):empty('No hay contactos coincidentes. Puedes limpiar los filtros generales para consultar todo el directorio.')}`;}
 const clientNames=unique(state.data.tickets.map(t=>t.client));
 const bitacoraPanel=state.clientTab==='operations'?'<section class="bitacora-client-panel" aria-label="Generar bitácora por cliente"><div><h3>Bitácoras PDF por cliente</h3><p>Consulta el último servicio concluido, ordenado por fecha real de cierre.</p></div><label>Cliente<select id="bitacoraClientSelect" aria-label="Cliente para generar bitácora"><option value="">Selecciona un cliente</option>'+clientNames.map(name=>'<option value="'+e(name)+'">'+e(name)+'</option>').join('')+'</select></label><button type="button" class="button primary" data-action="preview-bitacora-client">Generar bitácora</button></section>':'';
 return tabs+bitacoraPanel+content;
}
let referencesLoading=false;
async function loadReferences(){if(referencesLoading)return;referencesLoading=true;try{state.references=await repository.references();state.referenceError=false;}catch{state.referenceError=true;}finally{referencesLoading=false;if(state.view==='clients')render();}}

function fillWriteSelect(id,values,placeholder='Seleccionar'){
 const el=$(id);if(!el)return;
 el.innerHTML=options(unique(values.filter(Boolean)),'',placeholder);
}
function activityTicketOptions(query='',selected=''){
 const queryText=normalized(query);
 const all=[...state.data.tickets].sort((a,b)=>Number(isClosed(a))-Number(isClosed(b))||(b.openedAt||'').localeCompare(a.openedAt||'')||b.folio.localeCompare(a.folio,'es',{numeric:true}));
 let matches=all;
 if(queryText){
   matches=all.filter(t=>normalized([t.folio,t.title,t.client,t.model,t.serial,t.status].join(' ')).includes(queryText));
 }else{
   matches=all.filter(t=>!isClosed(t)&&!t.operationalHidden).slice(0,40);
 }
 if(selected&&!matches.some(t=>String(t.folio)===String(selected))){
   const selectedTicket=all.find(t=>String(t.folio)===String(selected));
   if(selectedTicket) matches=[selectedTicket,...matches];
 }
 return matches.slice(0,80);
}
function renderActivityTicketOptions(query='',selected=''){
 const select=$('newTaskTicket');if(!select)return;
 const matches=activityTicketOptions(query,selected);
 select.innerHTML='<option value="">Seleccionar ticket</option>'+matches.map(t=>`<option value="${e(t.folio)}" ${String(t.folio)===String(selected)?'selected':''}>#${e(t.folio)} · ${e(t.client||'Sin cliente')} · ${e(t.title||'Sin título')}${t.model?' · '+e(t.model):''}${isClosed(t)?' · '+e(t.status):''}${t.operationalHidden?' · DESACTIVADO':''}</option>`).join('');
 const help=$('newTaskTicketSearch')?.closest('.field')?.querySelector('.field-help');
 if(help) help.textContent=normalized(query)?(matches.length+' coincidencia'+(matches.length===1?'':'s')+' encontradas.'):'Mostrando los 40 tickets activos más recientes. Escribe para buscar en todos.';
 renderNewTaskSerialHistory();
}
function renderNewTaskSerialHistory(){
 const target=$('newTaskSerialHistory');if(!target)return;
 const folio=$('newTaskTicket')?.value||'';
 const ticket=state.data.tickets.find(t=>t.folio===folio);
 target.innerHTML=ticket?serialHistoryMarkup(ticket,false):'';
}
function progressMarkup(task){
 const p=checklistProgress(task);
 if(!p)return '';
 return `<span class="work-progress"><progress max="100" value="${p.percent}" aria-label="Avance de trabajos"></progress><span>${p.percent}% · ${p.completed} de ${p.total} trabajos</span></span>`;
}
function categoryOptions(value=''){
 return '<option value="">Seleccionar categoría</option>'+activityCategories.map(c=>`<option ${c===value?'selected':''}>${c}</option>`).join('');
}
function checklistEditor(id,category,items=[]){
 return `<section id="${id}" class="work-editor full-width" ><h3>Lista de trabajos ${help("Trabajos internos de esta actividad. El avance no cambia automáticamente su estado.")}</h3><div class="work-items">${items.map(workItemRow).join('')}</div><p class="work-summary" aria-live="polite"></p><button type="button" class="button secondary small" data-action="add-work">+ Agregar trabajo</button></section>`;
}
function workItemRow(item){
 return `<div class="work-item" data-work-id="${e(item.id)}"><input type="checkbox" class="work-completed" aria-label="Trabajo completado" ${item.completed?'checked':''}><input type="text" class="work-text" aria-label="Descripción del trabajo" maxlength="1000" value="${e(item.text)}" placeholder="Escribe el trabajo a realizar"><button type="button" class="button ghost small" data-action="remove-work" aria-label="Eliminar trabajo">Eliminar</button></div>`;
}
function readChecklist(editor){
 return [...editor.querySelectorAll('.work-item')].map(row=>({id:row.dataset.workId,text:row.querySelector('.work-text').value,completed:row.querySelector('.work-completed').checked}));
}
function updateWorkSummary(editor){
 if(!editor)return;
 const p=checklistProgress({category:'OPERACIONES',checklist:readChecklist(editor)});
 editor.querySelector('.work-summary').textContent=`${p.percent}% · ${p.completed} de ${p.total} trabajos completados`;
 editor.querySelector('[data-action="add-work"]').disabled=p.total>=MAX_WORK_ITEMS;
}
function formPayload(form){return Object.fromEntries([...new FormData(form).entries()].map(([key,value])=>[key,clean(value)]));}
function updateSourceTotals(){const visible=ticketsByVisibility(state.data.tickets).length,hidden=ticketsByVisibility(state.data.tickets,'hidden').length;$('sourceTotals').textContent=`${n(visible)} tickets visibles${hidden?' · '+n(hidden)+' desactivados':''} · ${n(state.data.tasks.length)} actividades`;}
async function refreshOperationalData(){state.data=await repository.loadSupabase();updateSourceTotals();render();}
async function submitNewTicket(event){
 event.preventDefault();const error=$('newTicketError');error.textContent='';
 if(!repository.canWrite()){error.textContent='La conexión de escritura con Supabase todavía no está disponible.';return;}
 const button=event.submitter;button.disabled=true;
 try{await repository.createTicket({...readTicketFields('newTicket'),isTest:$('newTicketIsTest')?.checked===true});clearUnsaved($('newTicketDialog'));$('newTicketDialog').close();await refreshOperationalData();toast('Ticket creado y guardado en Supabase.');}
 catch(err){error.textContent=err.message||'No se pudo guardar el ticket.';if(err.ticketCreatedId){clearUnsaved($('newTicketDialog'));$('newTicketDialog').close();await refreshOperationalData();showTicketDetail(err.ticketCreatedId);toast(err.message);}}finally{button.disabled=false;}
}
async function submitNewTask(event){
 event.preventDefault();const error=$('newTaskError');error.textContent='';
 if(!repository.canWrite()){error.textContent='La conexión de escritura con Supabase todavía no está disponible.';return;}
 let payload;try{payload={...readActivityFields('newTask'),ticketFolio:$('newTaskTicket').value};}catch(err){showNewTaskValidation('⚠ '+err.message);return;}
 if(!payload.ticketFolio){showNewTaskValidation('⚠ Selecciona el ticket al que pertenece la actividad.',$('newTaskTicket'));return;}
 const button=event.submitter;button.disabled=true;
 try{
   payload.checklist=validateChecklist(readChecklist($('newTaskChecklist')));
   validateActivity(payload);
   await repository.createTask(payload);
   clearUnsaved($('newTaskDialog'));
   $('newTaskDialog').close();
   await refreshOperationalData();
   const ticket=state.data.tickets.find(t=>t.folio===payload.ticketFolio);
   if(ticket) showTicketDetail(ticket.id);
   toast('Actividad creada y ligada al ticket #'+payload.ticketFolio+'.');
 } catch(err){showNewTaskValidation('⚠ '+(err.message||'No se pudo guardar la actividad.'));}
 finally{button.disabled=false;}
}

function renderTechnicalReports(){
 const forms=[
  {title:'Servicio y diagnóstico',description:'Inspección técnica, diagnóstico y evidencia de servicios.',url:'https://javi-jim2026.github.io/sudmar-diagnostico/'},
  {title:'Evaluación de fabricantes',description:'Inspección de calidad, ensamble y equipamiento de nuevos fabricantes.',url:'https://javi-jim2026.github.io/sudmar-diagnostico/evaluacion-fabricantes.html'},
  {title:'Pruebas con carga',description:'Registro y resultados de pruebas de funcionamiento con carga.',url:'https://javi-jim2026.github.io/sudmar-pruebas-carga/'}
 ];
 return `<section class="technical-reports" aria-label="Formularios técnicos"><div class="technical-reports-grid">${forms.map(f=>`<article class="technical-report-card"><h2>${e(f.title)}</h2><p>${e(f.description)}</p><a class="button primary" href="${e(f.url)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir ${e(f.title)} en una nueva pestaña">Abrir formulario ${icon('external')}</a></article>`).join('')}</div><p class="technical-reports-footnote">Los formularios se abren en una pestaña independiente; los tickets y las actividades de SUDMAR permanecen sin cambios.</p></section>`;
}
function prettlTicketRows(){
 const tickets=ticketsByVisibility(state.data.tickets,'visible').filter(t=>(normalized(t.client).includes('prettl')||normalized(t.businessUnit).includes('prettl'))&&(!state.prettlFrom||(t.openedAt&&t.openedAt>=state.prettlFrom))&&(!state.prettlTo||(t.openedAt&&t.openedAt<=state.prettlTo))&&!['cancelado','cancelada'].includes(normalized(t.status)));
 return sortRecent(tickets).map(ticket=>{
  const activities=state.data.tasks.filter(task=>String(task.ticketFolio)===String(ticket.folio));
  const pending=activities.filter(task=>!taskClosed(task));
  const completed=activities.filter(task=>taskComplete(task));
  const latest=[...activities].sort((a,b)=>String(b.updatedAt||b.completedAt||b.createdAt||b.startAt||'').localeCompare(String(a.updatedAt||a.completedAt||a.createdAt||a.startAt||'')))[0];
  return {ticket,pending,completed,activities,latest};
 });
}
const prettlBilling=t=>!ticketStates[t.status]&&normalized(t.legacyStatus)==='cobranza';
const prettlPending=t=>!isClosed(t)&&!prettlBilling(t);
function prettlRowsForView(){
 const all=prettlTicketRows();
 if(state.prettlStatus==='completed')return all.filter(x=>isConcludedStatus(x.ticket.status));
 if(state.prettlStatus==='all')return all;
 if(state.prettlStatus==='billing')return all.filter(x=>prettlBilling(x.ticket));
 return all.filter(x=>prettlPending(x.ticket));
}
function renderPrettlReport(){
 const all=prettlTicketRows();
 const rows=prettlRowsForView();
 const pendingCount=all.filter(x=>prettlPending(x.ticket)).length;
 const completedCount=all.filter(x=>isConcludedStatus(x.ticket.status)).length;
 const withoutOwner=all.filter(x=>prettlPending(x.ticket)&&!clean(x.ticket.owner)).length;
 const activityText=items=>items.map(t=>clean(t.title||t.taskType)||'Actividad sin título').join(' · ');
 return `<section class="kpi-grid">
  <article class="kpi-card"><span class="kpi-label">Tickets pendientes</span><strong class="kpi-value">${n(pendingCount)}</strong><span class="kpi-note">Aún requieren atención o cierre</span></article>
  <article class="kpi-card"><span class="kpi-label">Tickets concluidos</span><strong class="kpi-value">${n(completedCount)}</strong><span class="kpi-note">Con estado concluido o concluida</span></article>
  <article class="kpi-card"><span class="kpi-label">Pendientes sin responsable</span><strong class="kpi-value">${n(withoutOwner)}</strong><span class="kpi-note">Requieren asignación</span></article>
 </section>
 <section class="panel" style="margin-top:18px">
  <div class="panel-header"><div><h2>Reporte de tickets Prettl</h2><p>Consulta el trabajo realizado y lo que falta por concluir en cada ticket.</p></div><button class="button primary" data-action="export-prettl" ${rows.length?'':'disabled'}>↓ Descargar CSV para Excel</button></div>
  <div class="filter-row" style="padding:0 18px 16px"><label class="field" style="max-width:260px">Mostrar tickets<select id="prettlStatus"><option value="pending" ${state.prettlStatus==='pending'?'selected':''}>Pendientes</option><option value="completed" ${state.prettlStatus==='completed'?'selected':''}>Concluidos</option><option value="billing" ${state.prettlStatus==='billing'?'selected':''}>En cobranza</option><option value="all" ${state.prettlStatus==='all'?'selected':''}>Todos</option></select></label><label class="field">Apertura desde<input type="date" id="prettlFrom" value="${e(state.prettlFrom)}" max="${e(state.prettlTo)}"></label><label class="field">Apertura hasta<input type="date" id="prettlTo" value="${e(state.prettlTo)}" min="${e(state.prettlFrom)}"></label><span class="definition-note">${n(rows.length)} tickets en esta vista. Los cancelados no se incluyen.</span></div>
  ${rows.length?`<div class="table-wrap"><table class="ticket-table"><thead><tr><th>Ticket</th><th>Equipo</th><th>Estado</th><th>Responsable</th><th>Trabajo realizado / avances</th><th>Por concluir</th><th>Último seguimiento</th><th></th></tr></thead><tbody>${rows.map(({ticket,pending,completed,latest})=>`<tr><td><button class="ticket-title" data-action="ticket" data-id="${e(ticket.id)}"><span class="folio">#${e(ticket.folio)}</span><strong>${e(ticket.title||'Sin título')}</strong></button><small>Apertura: ${e(fmt(ticket.openedAt,true))}</small></td><td>${e(ticket.model||'Sin modelo')}<small>${e(ticket.serial||'Sin serie')}</small></td><td>${badge(ticket)}</td><td>${e(ticket.owner||'Sin asignar')}</td><td>${e(ticket.workPerformed||activityText(completed)||'Sin avance documentado')}${ticket.technicalFindings?`<small>Hallazgo: ${e(ticket.technicalFindings)}</small>`:''}</td><td>${e(pending.length?activityText(pending):(!isClosed(ticket)?'Sin actividades pendientes registradas':'Ticket concluido'))}</td><td>${e(latest?.updatedAt||latest?.completedAt||latest?.createdAt||latest?.startAt?fmt(latest.updatedAt||latest.completedAt||latest.createdAt||latest.startAt,true):'Sin seguimiento')}</td><td><button class="icon-button" data-action="ticket" data-id="${e(ticket.id)}" aria-label="Abrir ticket ${e(ticket.folio)}">${icon('chevron','row-arrow')}</button></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty-state"><h3>No hay tickets en esta categoría</h3><p>Prueba con otra opción del filtro para consultar los tickets Prettl.</p></div>'}
 </section>`;
}
function render(){if(!state.data)return;const tickets=filtered();const view=views[state.view];$('pageTitle').textContent=view.title;$('pageSubtitle').textContent=view.subtitle;$('breadcrumbTitle').textContent=view.label;$('globalSearch').value=state.filters.q;renderNav();renderFilterChips();$('resultAnnouncement').textContent=`${tickets.length} tickets coinciden con los filtros.`;
 if(state.view==='dashboard')$('content').innerHTML=kpis(tickets)+operationalTaskPanel()+`<div class="grid-main">${statusPanel(tickets)}${trendPanel(tickets)}</div>`+teamWorkloadPanel(tickets)+renderTickets(tickets,true)+`<div class="grid-even" style="margin-top:18px">${barsPanel(tickets,'equipmentType','Tipos de equipo','Equipos en la vista actual')}${barsPanel(tickets,'businessUnit','Unidades de negocio','Participación dentro de la vista actual')}</div>`;
 if(state.view==='tickets')$('content').innerHTML=renderTickets(tickets);
 if(state.view==='tasks')$('content').innerHTML=renderTasks();
 if(state.view==='calendar')$('content').innerHTML=renderCalendar(tickets);
 if(state.view==='team')$('content').innerHTML=renderTeam(tickets);
 if(state.view==='equipment')$('content').innerHTML=renderEquipment(tickets);
 if(state.view==='clients')$('content').innerHTML=renderClients(tickets);
 if(state.view==='reports')$('content').innerHTML=renderTechnicalReports();
 if(state.view==='prettl')$('content').innerHTML=renderPrettlReport();
 $('exportButton').disabled=state.view==='clients'&&state.clientTab==='directory'&&!state.references;writeLocation();
}

function detailHeader(eyebrow,title){return `<div class="dialog-header"><div><span class="eyebrow">${e(eyebrow)}</span><h2 id="detailTitle">${e(title)}</h2></div><button class="icon-button" data-action="close-dialog" aria-label="Cerrar detalle">${icon('close')}</button></div>`;}
function openDetail(html){
 const dialog=$('detailDialog');
 if(!confirmDiscard(dialog))return false;
 $('detailContent').innerHTML=html;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
 if($('ticketEditfolio')||$('taskEditstatus'))armUnsaved(dialog,$('detailContent'));
 return true;
}
function detailField(label,value){return `<div class="detail-field"><span>${label}</span><strong>${e(value||'Sin registrar')}</strong></div>`;}
function showEquipment(serial){const list=antecedentsBySerial(state.data.tickets,serial);const models=unique(list.map(t=>t.model));openDetail(detailHeader('SERVICIOS REGISTRADOS','Serie '+serial)+`<div class="detail-heading-title"><h3>${models.map(e).join(' · ')||'Modelo sin registrar'}</h3><p class="definition-note">Modelos tal como figuran en los tickets. El Excel no documenta necesariamente el motivo de sus diferencias.</p></div><div class="detail-section"><h3>${list.length} tickets asociados</h3>${sortRecent(list).map(t=>`<button class="task-row" data-action="ticket" data-id="${t.id}"><span class="entity-icon">${icon('ticket')}</span><span class="task-row-title">#${e(t.folio)} · ${e(t.title)}<small>${fmt(t.openedAt,true)} · ${e(t.client)}</small></span><span>${badge(t)}</span></button>`).join('')}</div>`);}
function showSource(){const m=state.data.metadata;openDetail(detailHeader('INFORMACIÓN DE DATOS','Fuente operativa')+`<div class="dialog-body"><p>La operación actual se consulta desde Supabase. El Excel se conserva como fuente histórica de los tickets migrados.</p><div class="source-list">${[['Archivo',m.sourceFile],['Modificado en origen',fmt(m.sourceModifiedAt,true)],['Importado',fmt(m.importedAt,true)],['Tickets',n(m.counts.tickets)],['Actividades operativas',n(m.counts.tasks)],['Actividades históricas archivadas',n(m.archivedTaskCount||0)],['Actividades sin descripción',n(m.quality.tasksWithoutTitle)],['Estados sin clasificar',n(state.data.tickets.filter(t=>!isKnownStatus(t)).length)]].map(([label,value])=>`<div class="source-item"><span>${label}</span><strong>${e(value)}</strong></div>`).join('')}</div><p class="definition-note">Activos: estados reconocidos que no están cerrados ni cancelados. Fuera de plazo: tickets activos con meta anterior al ${fmt(today,true)}. Una carpeta enlazada no acredita que contenga evidencias.</p><p class="definition-note">Los valores originales permanecen en el histórico de cada ticket. Los filtros por fecha muestran registros del periodo; no reconstruyen cómo estaban los tickets en esa fecha.</p><details class="extra-details"><summary>Hojas conservadas del archivo</summary><div class="source-list">${m.sheets.map(s=>`<div class="source-item"><span>${e(s.name)}</span><strong>${n(s.nonemptyRows)} filas con contenido</strong></div>`).join('')}</div><p>Las hojas de referencia, instrucciones, resumen y calendario se conservan como datos de origen. Los tickets se calculan desde TICKETS. Las tareas operativas se calculan únicamente desde TAREAS_PLATAFORMA; la hoja TAREAS anterior se conserva como histórico y no participa en los indicadores.</p></details><button class="button secondary" data-action="install" style="margin-top:22px">Instalar en el teléfono ${icon('download')}</button></div>`);}

function getSavedViews(){try{const data=JSON.parse(localStorage.getItem(config.storageKey)||'[]');return Array.isArray(data)?data.filter(v=>typeof v.name==='string'&&v.filters&&typeof v.filters==='object').slice(0,10):[];}catch{return [];}}
function renderSavedViews(){const list=getSavedViews();$('savedViews').innerHTML='<option value="">Mis vistas</option>'+list.map((v,i)=>`<option value="${i}">${e(v.name)}</option>`).join('');}
function ticketFilterText(){return [...$('filterChips').querySelectorAll('.filter-chip')].map(x=>x.textContent.trim()).join(' · ');}
function exportTickets(kind){
 const all=filtered(),chosen=exportSelection(all);if(!chosen.length){toast('Marca al menos un ticket para exportar.');return;}
 const list=sortTicketList(chosen,state.ticketSortField,state.ticketSortOrder,state.ticketDateField),rows=ticketExportRows(list,state.data.tasks);
 const pdf=kind==='pdf',bytes=pdf?createTicketsPdf(rows,{filters:[ticketFilterText(),chosen.length<all.length?'Selección manual':''].filter(Boolean).join(' · '),generated:fmt(today,true)}):createTicketsXlsx(rows);
 const url=URL.createObjectURL(new Blob([bytes],{type:pdf?'application/pdf':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
 const a=document.createElement('a');a.href=url;a.download=`SUDMAR_tickets_${today}.${kind}`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 toast(`${n(rows.length)} tickets exportados a ${pdf?'PDF':'Excel'}.`);
}
function exportView(){let records,columns,label;if(state.view==='prettl'){records=prettlRowsForView().map(({ticket,pending,completed,latest})=>({folio:ticket.folio,cliente:ticket.client,titulo:ticket.title,modelo:ticket.model,serie:ticket.serial,unidad_negocio:ticket.businessUnit,estado:prettlBilling(ticket)?'COBRANZA':ticket.status,responsable:ticket.owner,fecha_apertura:ticket.openedAt,fecha_compromiso:ticket.dueAt,fecha_cierre:ticket.closedAt,trabajo_realizado:ticket.workPerformed,actividades_concluidas:completed.map(t=>t.title||t.taskType||'Actividad sin título').join(' | '),pendientes_por_concluir:pending.map(t=>t.title||t.taskType||'Actividad sin título').join(' | '),hallazgos_diagnostico:ticket.technicalFindings||ticket.diagnosis,condicion_final:ticket.finalCondition,ultimo_seguimiento:latest?.updatedAt||latest?.completedAt||latest?.createdAt||latest?.startAt||'',bitacora:ticket.log,carpeta_evidencias:ticket.evidenceUrl}));columns=[['folio','Folio'],['cliente','Cliente'],['unidad_negocio','Unidad de negocio'],['titulo','Título del ticket'],['modelo','Modelo'],['serie','Número de serie'],['estado','Estatus'],['responsable','Responsable'],['fecha_apertura','Fecha de apertura'],['fecha_compromiso','Fecha compromiso'],['fecha_cierre','Fecha de cierre'],['trabajo_realizado','Trabajo realizado'],['actividades_concluidas','Actividades concluidas'],['pendientes_por_concluir','Pendientes por concluir'],['hallazgos_diagnostico','Hallazgos / diagnóstico'],['condicion_final','Condición final'],['ultimo_seguimiento','Último seguimiento'],['bitacora','Bitácora'],['carpeta_evidencias','Carpeta de evidencias']];label='reporte_tickets_prettl_'+state.prettlStatus+(state.prettlFrom?'_desde_'+state.prettlFrom:'')+(state.prettlTo?'_hasta_'+state.prettlTo:'');}else if(state.view==='calendar'){const tickets=calendarTicketSet(filtered());const {first,last}=monthRange(state.calendarMonth||today.slice(0,7));const activities=calendarActivityTasks(filtered()).filter(t=>t.startAt&&t.startAt<=last&&(t.dueAt&&t.dueAt>=t.startAt?t.dueAt:t.startAt)>=first).map(t=>({...t,durationDays:daysInclusive(t.startAt,t.dueAt&&t.dueAt>=t.startAt?t.dueAt:t.startAt)}));records=[...tickets.filter(t=>t.openedAt>=first&&t.openedAt<=last).map(t=>({recordType:'TICKET',folio:t.folio,client:t.client,title:t.title,owner:t.owner,start:t.openedAt,due:'',durationDays:1,status:t.status})),...activities.map(t=>({recordType:'ACTIVIDAD',folio:t.ticketFolio,client:t.client,title:t.title,owner:t.owner,start:t.startAt,due:t.dueAt,durationDays:t.durationDays,status:t.status}))];columns=[['recordType','Tipo'],['folio','Ticket'],['client','Cliente'],['title','Concepto'],['owner','Responsable'],['start','Inicio'],['due','Fecha compromiso'],['durationDays','Duración días'],['status','Estado']];label='calendario_'+(state.calendarMonth||today.slice(0,7));}else if(state.view==='equipment'&&state.inventoryTab==='inventory'){records=(state.data.inventory||[]).filter(r=>state.inventoryArchiveMode==='archived'?r.archived:!r.archived).map(r=>({serie:r.serial_number,modelo:r.model,extraccion:r.extraction_ref,linea:r.product_line,tipo:r.equipment_type,cantidad:r.quantity,estado:r.status,cliente:r.client_name,observaciones:r.notes,renglon:r.source_row}));columns=[['serie','Serie'],['modelo','Equipo'],['extraccion','Extracción'],['linea','Línea'],['tipo','Tipo'],['cantidad','Cantidad'],['estado','Estado'],['cliente','Cliente / destino'],['observaciones','Observaciones'],['renglon','Renglón de origen']];label='inventario_equipos';}else if(state.view==='tasks'){records=currentTasks().map(task=>({...task,category:taskCategoryLabel(taskCategory(task))}));columns=[['ticketFolio','Ticket'],['category','Tipo'],['title','Actividad'],['client','Cliente / tercero'],['owner','Responsable'],['area','Área'],['startAt','Inicio'],['dueAt','Fin programado'],['status','Estado'],['completedAt','Realización'],['notes','Observaciones / requerimiento'],['outcome','Resultado'],['resolution','Resolución']];label='actividades';}else if(state.view==='team'){records=state.personnel.map(p=>{const w=personWorkload(p);return {...p,pendingTasks:w.pending.length,overdueTasks:w.overdue.length,assignedTasks:w.assignedTasks.length,ownedTickets:w.ownedTickets.length};});columns=[['name','Nombre'],['title','Cargo'],['area','Área'],['parentArea','Área principal'],['fieldRole','Rol de campo'],['ownedTickets','Tickets'],['assignedTasks','Tareas'],['pendingTasks','Pendientes'],['overdueTasks','Vencidas']];label='personal';}else if(state.view==='clients'&&state.clientTab==='directory'){records=selectedContacts();columns=[['name','Contacto'],['company','Compañía'],['role','Cargo'],['email','Correo'],['phone','Teléfono'],['address','Dirección'],['city','Ciudad'],['region','Estado']];label='contactos';}else{records=filtered();columns=[['folio','Folio'],['priority','Nivel SLA'],['title','Título'],['client','Cliente'],['businessUnit','Unidad de negocio'],['area','Área'],['equipmentType','Tipo de equipo'],['owner','Responsable'],['openedAt','Inicio'],['dueAt','Meta de cierre'],['closedAt','Cierre real'],['model','Modelo'],['serial','Serie'],['status','Estado'],['log','Bitácora'],['technicalFindings','Hallazgo / diagnóstico'],['workPerformed','Trabajo realizado'],['finalCondition','Resultado / condición final'],['evidenceUrl','Carpeta']];label='tickets';}const blob=new Blob([toCsv(records,columns.map(([key,label])=>({key,label})))],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`SUDMAR_${label}_${today}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);toast(`${n(records.length)} registros exportados a CSV.`);}

let previewPdfUrl='',previewPdfName='',previewBitacoraRecord=null;
function openBitacoraPreview(ticket) {
 try {
  if(!ticket)throw Error('No se encontró el ticket solicitado.');
  const record=buildBitacora(ticket,state.data.tasks);
  const pdf=createBitacoraPdf(record);
  previewBitacoraRecord=record;
  const dialog=$('bitacoraDialog');
  if(previewPdfUrl)URL.revokeObjectURL(previewPdfUrl);
  previewPdfUrl=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));
  previewPdfName=bitacoraFileName(record);
  $('bitacoraSummary').textContent='Cliente: '+record.client+' · Ticket #'+record.folio+' · '+record.status+' · '+record.activities.length+' actividad(es) · '+record.equipment.length+' equipo(s).';
  $('bitacoraNotice').textContent=record.isConcluded?'Información consultada de SUDMAR. Documento sin aprobación ni firma.':'Este ticket no está concluido. La bitácora se genera como documento preliminar, sin aprobación ni firma.';
  $('bitacoraFrame').src=previewPdfUrl;
  if(!dialog.open)dialog.showModal();
 }catch(error){toast(error.message||'No se pudo generar la bitácora PDF.');}
}
function printBitacoraLikeReports(){
 if(!previewBitacoraRecord)return;
 const html=buildPrintableBitacora(previewBitacoraRecord);
 const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
 window.location.href=url;
}
function downloadBitacora() {
 if(!previewPdfUrl)return;
 const link=document.createElement('a');
 link.href=previewPdfUrl;link.download=previewPdfName;document.body.append(link);link.click();link.remove();
 toast('Bitácora PDF preparada para descargar.');
}

async function install(){if(installEvent){await installEvent.prompt();installEvent=null;return;}openDetail(detailHeader('ACCESO DESDE EL TELÉFONO','Instalar SUDMAR')+`<div class="dialog-body"><p>Cuando la plataforma esté disponible en una dirección HTTPS, podrás añadirla a la pantalla de inicio.</p><div class="source-list"><div class="source-item"><span>Android</span><strong>Menú del navegador → Instalar app o Añadir a pantalla de inicio.</strong></div><div class="source-item"><span>iPhone / iPad</span><strong>Safari → Compartir → Añadir a pantalla de inicio.</strong></div></div><p class="definition-note">Un archivo descargado o una vista previa local no permite la instalación completa. La consulta de datos requiere conexión; esta versión no permite editar sin conexión.</p></div>`);}

document.addEventListener('click',event=>{const b=event.target.closest('[data-action]');if(!b)return;const a=b.dataset.action;if(!state.data&&!['close-dialog'].includes(a))return;
 if(a==='navigate')navigate(b.dataset.view);
 if(a==='ticket-sort'){const key=b.dataset.key;if(['folio','date'].includes(key)){state.ticketSortOrder=state.ticketSortField===key?(state.ticketSortOrder==='desc'?'asc':'desc'):'desc';state.ticketSortField=key;state.page=1;render();}}
 if(a==='filters')openFilters();
 if(['multi-all','multi-without-concluded','multi-only'].includes(a)){const group=b.closest('.filter-multi'),key=b.dataset.field;if(group?.dataset.multiKey!==key)return;group.dataset.multiMode=a==='multi-without-concluded'?'exclude':'';for(const box of group.querySelectorAll('input[type="checkbox"]'))box.checked=a==='multi-all'||(a==='multi-without-concluded'?!isConcludedStatus(box.value):box.value===b.dataset.value);updateMultiSummary(key);}
 if(a==='add-work'){
   const editor=b.closest('.work-editor');
   if(readChecklist(editor).length>=MAX_WORK_ITEMS)return;
   editor.querySelector('.work-items').insertAdjacentHTML('beforeend',workItemRow({id:crypto.randomUUID(),text:'',completed:false}));
   updateWorkSummary(editor);editor.querySelector('.work-item:last-child .work-text').focus();
 }
 if(['multi-add','multi-duplicate','multi-remove','multi-apply-work'].includes(a)){
    try{handleMultiAction(b,catalogs());if(a==='multi-add'||a==='multi-duplicate')b.closest('dialog')?.querySelector('.multi-unit:last-child .multi-model')?.focus();}
    catch(error){toast(error.message||'No se pudo modificar la lista de equipos.');}
  }
  if(a==='remove-work'){const editor=b.closest('.work-editor');b.closest('.work-item').remove();updateWorkSummary(editor);}
 if(a==='new-ticket')openNewTicket();
 if(a==='new-task'){
  if(b.closest('#detailDialog')&&isUnsaved($('detailDialog'))){
   if(!confirmDiscard($('detailDialog')))return;
   const ticket=state.data.tickets.find(t=>t.folio===b.dataset.folio);
   if(ticket)showTicketDetail(ticket.id);
  }
  openNewTask(b.dataset.folio||'');
 }
 if(a==='close-dialog'){const dialog=b.closest('dialog');if(dialog&&confirmDiscard(dialog))dialog.close();}
 if(a==='clear')clearFilters();
 if(a==='remove-filter'){state.filters[b.dataset.key]=blankFilters()[b.dataset.key];state.page=1;render();}
 if(a==='filter')setFilter(b.dataset.key,b.dataset.value);
 if(a==='ticket')showTicketDetail(b.dataset.id);
 if(a==='copy-ticket-link')copyTicketDirectLink(b.dataset.id);
 if(a==='serial-history-ticket')showTicketDetail(b.dataset.id);
 if(a==='delete-ticket')confirmTicketDeletion(b.dataset.id);
 if(a==='toggle-ticket-visibility'){(async()=>{
  const ticket=state.data.tickets.find(t=>t.id===b.dataset.id);
  if(!ticket||!repository.canWrite())return;
  if(isUnsaved($('detailDialog'))&&!window.confirm('Hay cambios sin guardar en este ticket. Si continúas, se descartarán. ¿Continuar?'))return;
  const hiding=!ticket.operationalHidden;
  const message=hiding
   ?'¿Desactivar el ticket #'+ticket.folio+'? No aparecerá en resumen, calendario ni listados operativos. Permanecerá guardado como antecedente y podrás reactivarlo.'
   :'¿Reactivar el ticket #'+ticket.folio+' y devolverlo a las vistas operativas?';
  if(!window.confirm(message))return;
  b.disabled=true;
  try{
   await repository.updateTicketVisibility(ticket.id,ticket.operationalHidden);
   clearUnsaved($('detailDialog'));
   await refreshOperationalData();showTicketDetail(ticket.id);
   toast(hiding?'Ticket desactivado y conservado en antecedentes.':'Ticket reactivado en Operaciones.');
  }catch(error){toast(error.message||'No se pudo cambiar la visibilidad del ticket.');}
  finally{b.disabled=false;}
 })();}
 if(a==='save-ticket-update'){(async()=>{
  b.disabled=true;
  try{
    const original=state.data.tickets.find(t=>t.id===b.dataset.id);
    const updated=await repository.updateTicket(b.dataset.id,{...readTicketFields('ticketEdit',original),
      technicalFindings:$('ticketEditTechnicalFindings').value,
      workPerformed:$('ticketEditWorkPerformed').value,finalCondition:$('ticketEditFinalCondition').value});
    clearUnsaved($('detailDialog'));
    if(state.filters.folio===original.folio)state.filters.folio=updated.folio;
    if(state.filters.q===original.folio)state.filters.q=updated.folio;
    await refreshOperationalData();
    showTicketDetail(b.dataset.id);
    toast('Ticket actualizado en Supabase.');
  }catch(err){toast(err.message||'No se pudo actualizar el ticket.');}
  finally{b.disabled=false;}
 })();}
 if(a==='task'){showTaskDetail(b.dataset.id);updateWorkSummary($('taskEditChecklist'));}
 if(a==='save-task-update'){(async()=>{
  b.disabled=true;
  try{
    const task=state.data.tasks.find(t=>t.id===b.dataset.id);
    const changes=readActivityFields('taskEdit',task);
    validateActivity(changes);
    if(changes.taskType===task.taskType)delete changes.title;
    await repository.updateTask(b.dataset.id,changes,task.updatedAt);
    clearUnsaved($('detailDialog'));
    await refreshOperationalData();
    showTaskDetail(b.dataset.id);
    updateWorkSummary($('taskEditChecklist'));
    toast('Actividad actualizada con su resolución.');
  }catch(err){toast(err.message||'No se pudo actualizar la actividad.');}
  finally{b.disabled=false;}
 })();}
 if(a==='inventory-tab'){state.inventoryTab=b.dataset.value==='services'?'services':'inventory';state.inventoryPage=1;state.page=1;render();}
 if(a==='inventory-page'){state.inventoryPage=Math.max(1,state.inventoryPage+(Number(b.dataset.delta)||0));render();}
 if(a==='inventory-detail')showInventoryDetail(b.dataset.id);
 if(a==='inventory-save')saveInventoryChange(b);
 if(a==='inventory-archive')saveInventoryChange(b,true);
 if(a==='equipment')showEquipment(b.dataset.value);
 if(a==='team-person'){state.taskOwner=b.dataset.person;state.taskStatus='pending';state.taskCategory='';navigate('tasks');}
 if(a==='task-category'){state.taskCategory=b.dataset.category||'';state.taskStatus='pending';state.taskOwner='';navigate('tasks');}
 if(a==='calendar-month-shift'){state.calendarMonth=shiftMonth(state.calendarMonth||today.slice(0,7),Number(b.dataset.delta)||0);render();}
 if(a==='calendar-today'){state.calendarMonth=today.slice(0,7);render();}
 if(a==='source')showSource();
 if(a==='preview-bitacora-client'){
  const name=$('bitacoraClientSelect')?.value;
  const ticket=latestConcludedTicket(state.data.tickets,name);
  if(!name){toast('Selecciona un cliente para generar su bitácora.');return;}
  if(!ticket){toast('Este cliente no tiene servicios CONCLUIDOS con fecha real de cierre.');return;}
  openBitacoraPreview(ticket);
 }
 if(a==='preview-bitacora-ticket')openBitacoraPreview(state.data.tickets.find(t=>t.id===b.dataset.id));
 if(a==='download-bitacora')downloadBitacora();
 if(a==='print-bitacora')printBitacoraLikeReports();
 if(a==='export')exportView();
 if(a==='export-tickets-xlsx')exportTickets('xlsx');
 if(a==='export-tickets-pdf')exportTickets('pdf');
 if(a==='export-select-all'||a==='export-select-none'){for(const t of filtered()){if(a==='export-select-all')state.exportExcluded.delete(t.id);else state.exportExcluded.add(t.id);}render();}
 if(a==='export-prettl')exportView();
 if(a==='install')install();
 if(a==='page'){state.page+=Number(b.dataset.delta);render();window.scrollTo({top:160,behavior:'instant'});}
 if(a==='quick'){state.filters.status=b.dataset.key==='wait'?'EN ESPERA':b.dataset.key==='validation'?'PENDIENTE DE VALIDACIÓN':'';state.filters.activeOnly=b.dataset.key==='active';state.filters.overdue=false;state.page=1;render();}
 if(a==='kpi'){const key=b.dataset.key;if(key==='tasks'){state.taskStatus='pending';state.taskOwner='';state.taskCategory='';navigate('tasks');}else{if(key==='active')state.filters.activeOnly=true;if(key==='overdue')state.filters.overdue=true;navigate('tickets');}}
 if(a==='month'){state.filters.from=b.dataset.value+'-01';const [y,m]=b.dataset.value.split('-').map(Number);state.filters.to=`${y}-${String(m).padStart(2,'0')}-${new Date(y,m,0).getDate()}`;navigate('tickets');}
 if(a==='client-tab'){state.clientTab=b.dataset.value;state.page=1;render();}
 if(a==='retry-references'){state.referenceError=false;loadReferences();render();}
 if(a==='save-view'){if($('filtersDialog').open&&!applyFormFilters(false))return;$('saveDialog').showModal();}
});
$('filterForm').addEventListener('submit',event=>{event.preventDefault();applyFormFilters();});
$('newTicketForm').addEventListener('submit',submitNewTicket);
$('newTaskForm').addEventListener('submit',submitNewTask);
$('bitacoraDialog').addEventListener('close',()=>{
 $('bitacoraFrame').removeAttribute('src');
 if(previewPdfUrl){URL.revokeObjectURL(previewPdfUrl);previewPdfUrl='';previewPdfName='';previewBitacoraRecord=null;}
});

function showNewTaskValidation(message,control=null){
 const error=$('newTaskError');if(!error)return;
 error.textContent=message;
 error.setAttribute('role','alert');
 error.style.display='block';
 error.style.color='#b91c1c';
 error.style.fontWeight='700';
 error.style.padding='10px 12px';
 error.style.border='1px solid #fca5a5';
 error.style.background='#fff1f2';
 error.style.borderRadius='8px';
 error.scrollIntoView({block:'center',behavior:'smooth'});
 if(control){control.setAttribute('aria-invalid','true');control.classList.add('sudmar-invalid-input');}
}
$('newTaskForm').addEventListener('invalid',event=>{
 event.preventDefault();
 const control=event.target;
 const label=control.closest('label,.field')?.querySelector('label')?.textContent?.trim()
   ||control.closest('label')?.textContent?.trim()
   ||({'newTaskTicket':'Ticket principal','newTaskstartAt':'Fecha de inicio','newTaskowner':'Responsable','newTasktaskType':'Tipo de actividad'})[control.id]
   ||control.getAttribute('aria-label')||'Campo obligatorio';
 showNewTaskValidation('⚠ No se puede guardar la actividad. Revisa el campo: '+label+'. '+(control.validity.valueMissing?'Es obligatorio.':control.validationMessage),control);
},true);
$('newTaskForm').addEventListener('input',event=>{
 const control=event.target;
 if(control?.matches('input,select,textarea')&&control.checkValidity()){
  control.removeAttribute('aria-invalid');control.classList.remove('sudmar-invalid-input');
 }
},true);
$('newTaskForm').addEventListener('change',event=>{
 const control=event.target;
 if(control?.matches('input,select,textarea')&&control.checkValidity()){
  control.removeAttribute('aria-invalid');control.classList.remove('sudmar-invalid-input');
 }
},true);

$('globalSearch').addEventListener('input',event=>{clearTimeout(searchTimer);const value=event.target.value;searchTimer=setTimeout(()=>{state.filters.q=value;state.page=1;render();},160);});
document.addEventListener('change',event=>{
 if(event.target.matches('.filter-multi input[type="checkbox"]')){event.target.closest('.filter-multi').dataset.multiMode='';updateMultiSummary(event.target.name);}
 if(event.target.matches('.work-completed'))updateWorkSummary(event.target.closest('.work-editor'));
 if(['newTaskCategory','taskEditCategory'].includes(event.target.id)){
   const editor=$(event.target.id==='newTaskCategory'?'newTaskChecklist':'taskEditChecklist');
   editor.hidden=event.target.value!=='OPERACIONES';updateWorkSummary(editor);
 }
 if(event.target.classList.contains('multi-enabled')){
    const prefix=event.target.id.replace('MultiEnabled','');
    changeMultiMode(prefix,catalogs());
    if(prefix==='newTicket')renderNewTicketAntecedents();
  }
  if(event.target.classList.contains('multi-model')){const row=event.target.closest('.multi-unit');refreshMultiCatalogs(row,catalogs(),true);}
  if(event.target.classList.contains('multi-status')){updateMultiProgress(event.target.closest('.multi-unit')?.dataset.prefix);}
  if(event.target.classList.contains('multi-serial')&&event.target.closest('.multi-unit')?.dataset.prefix==='newTicket')renderNewTicketAntecedents();
  if(event.target.id==='ticketVisibility'){state.ticketVisibility=['visible','hidden','all'].includes(event.target.value)?event.target.value:'visible';state.page=1;render();}
   if(event.target.id==='ticketDateField'&&Object.hasOwn(TICKET_DATE_FIELDS,event.target.value)){
     state.ticketDateField=event.target.value;state.filters.dateField=event.target.value;state.page=1;render();
   }
   if(event.target.id==='ticketDatePresence'&&TICKET_DATE_PRESENCE.includes(event.target.value)){
     state.ticketDatePresence=event.target.value;state.page=1;render();
   }
   if(event.target.id==='ticketPageSize'){const value=event.target.value;if(TICKET_PAGE_SIZES.includes(value)){state.ticketPageSize=value;state.page=1;render();}}
   if(event.target.id==='ticketMobileSort'){const [key,order]=event.target.value.split(':');if(['folio','dueAt'].includes(key)&&['asc','desc'].includes(order)){state.ticketSortField=key;state.ticketSortOrder=order;state.page=1;render();}}
  if(event.target.id==='newTaskTicket')renderNewTaskSerialHistory();
 if(event.target.id==='taskStatus'){state.taskStatus=event.target.value;state.page=1;render();}
 if(event.target.id==='taskOwner'){state.taskOwner=event.target.value;state.page=1;render();}
 if(event.target.id==='taskCategory'){state.taskCategory=event.target.value;state.page=1;render();}
 if(event.target.id==='calendarMonthPicker'){state.calendarMonth=event.target.value||today.slice(0,7);render();}
 if(event.target.id==='calendarOwner'){state.calendarOwner=event.target.value;render();}
 if(event.target.id==='calendarClient'){state.calendarClient=event.target.value;render();}
 if(event.target.id==='calendarKind'){state.calendarKind=event.target.value;render();}
 if(event.target.id==='calendarActivityStatus'){state.calendarActivityStatus=event.target.value;render();}
 if(['newTicketmodel','newTicketserial'].includes(event.target.id))renderNewTicketAntecedents();
  if(event.target.id==='newTicketOwner'){}
 if(event.target.id==='newTaskOwner'){}
 if(event.target.id==='ticketEditStage'){
   const field=$('ticketNewStageField');
   if(field) field.style.display=event.target.value==='__NEW_STAGE__'?'':'none';
   if(event.target.value==='__NEW_STAGE__') $('ticketEditNewStage')?.focus();
 }
});
document.addEventListener('input',event=>{
 if(event.target.classList?.contains('multi-serial')&&event.target.closest('.multi-unit')?.dataset.prefix==='newTicket')renderNewTicketAntecedents();
  if(event.target.id==='newTaskTicketSearch'){
   const selected=$('newTaskTicket')?.value||'';
   renderActivityTicketOptions(event.target.value,selected);
 }
 if(event.target.id==='contactSearch'){
   clearTimeout(searchTimer);
   const value=event.target.value,position=event.target.selectionStart;
   searchTimer=setTimeout(()=>{state.contactQuery=value;state.page=1;render();const el=$('contactSearch');el?.focus();el?.setSelectionRange(position,position);},180);
 }
});
$('saveViewForm').addEventListener('submit',event=>{event.preventDefault();const name=clean(new FormData(event.target).get('viewName'));if(!name)return;const saved=getSavedViews().filter(v=>v.name!==name);saved.unshift({name,filters:{...state.filters},view:state.view});try{localStorage.setItem(config.storageKey,JSON.stringify(saved.slice(0,10)));$('saveDialog').close();renderSavedViews();toast('Vista guardada en este navegador.');}catch{toast('El navegador no permitió guardar esta vista.');}});
$('savedViews').addEventListener('change',event=>{if(event.target.value==='')return;const view=getSavedViews()[Number(event.target.value)];if(!view)return;const defaults=blankFilters();for(const key of Object.keys(defaults)){if(MULTI_FILTER_KEYS.includes(key))defaults[key]=parseMultiFilter(view.filters[key]);else if(typeof view.filters[key]===typeof defaults[key])defaults[key]=view.filters[key];}state.filters=defaults;navigate(view.view||'dashboard');});
// Cerrar cada ayuda (i) cuando se pulsa fuera de ella.
document.addEventListener('click',event=>{
 const selected=event.target.closest?.('details.context-help');
 document.querySelectorAll('details.context-help[open]').forEach(item=>{if(item!==selected)item.open=false;});
});
// Escape cierra la ayuda sin cerrar el cuadro completo.
document.addEventListener('keydown',event=>{
 if(event.key!=='Escape')return;
 const items=document.querySelectorAll('details.context-help[open]');
 if(!items.length)return;
 items.forEach(item=>item.open=false);
 event.preventDefault();
 event.stopImmediatePropagation();
},true);
document.addEventListener('keydown',event=>{if(event.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)&&!document.querySelector('dialog[open]')){event.preventDefault();$('globalSearch').focus();}});
window.addEventListener('popstate',()=>{readLocation();render();});
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installEvent=event;});

async function init(){hydrateIcons();document.documentElement.style.setProperty('--primary',config.brand.primary);document.documentElement.style.setProperty('--accent',config.brand.accent);document.querySelectorAll('[data-brand-name]').forEach(el=>el.textContent=config.brand.name);document.querySelectorAll('[data-brand-mark]').forEach(el=>{el.textContent=config.brand.initials;if(config.brand.logoUrl){const img=new Image();img.src=config.brand.logoUrl;img.alt=config.brand.name;img.onload=()=>el.replaceChildren(img);}});renderSavedViews();readLocation();try{const [operationData,people]=await Promise.all([repository.load(),repository.personnel().catch(()=>[])]);state.data=operationData;state.personnel=people;$('sourceDate').textContent=(state.data.metadata.mode==='supabase'?'Supabase en línea · ':'Datos actualizados · ')+fmt(state.data.metadata.sourceModifiedAt||state.data.metadata.importedAt,true);updateSourceTotals();$('exportButton').disabled=false;render();openLinkedTicket();}catch(error){$('sourceDate').textContent='Datos no disponibles';$('content').innerHTML=`<div class="panel empty-state">${icon('alert')}<h2>No pudimos cargar la operación</h2><p>${e(error.message)} Revisa tu conexión e inténtalo nuevamente.</p><button class="button primary" id="retryLoad">Reintentar</button></div>`;$('retryLoad').addEventListener('click',init);}if('serviceWorker'in navigator&&!globalThis.__SUDMAR_SNAPSHOT__&&location.protocol!=='file:'){navigator.serviceWorker.register('./sw.js').catch(()=>{/* Read access still works without installation support. */});}}
init();


const catalogs=()=>state.data.catalogs||{clients:[],models:[],serials:[],categories:[],types:[],statuses:[]};
const help=(text)=>`<details class="context-help"><summary aria-label="Consultar ayuda">ⓘ</summary><span>${e(text)}</span></details>`;
const field=(label,control,hint='')=>`<div class="field"><label>${label}${control}</label>${hint?help(hint):''}</div>`;
const selectControl=(id,name,rows,value='',placeholder='Seleccionar')=>`<select id="${id}" name="${name}">${options(rows,value,placeholder)}</select>`;
const catalogControl=(prefix,name,label,rows,value='',add='')=>field(label,`<input id="${prefix}${name}" name="${name}" list="${prefix}${name}List" value="${e(value)}" autocomplete="off"><datalist id="${prefix}${name}List">${unique(rows).map(v=>`<option value="${e(v)}"></option>`).join('')}</datalist>${add?`<button type="button" class="text-action" data-action="add-catalog" data-kind="${add}" data-prefix="${prefix}">+ Agregar ${label.toLowerCase()}</button>`:''}`);
function clientControl(prefix,value=''){
 const names=unique(catalogs().clients.map(x=>x.name)).sort((a,b)=>a.localeCompare(b,'es'));
 return field('Cliente',`<input id="${prefix}clientSearch" type="search" placeholder="Buscar cliente por nombre" autocomplete="off" aria-label="Buscar cliente"><select id="${prefix}client" name="client" required><option value="">Seleccionar cliente (${names.length})</option>${names.map(name=>`<option value="${e(name)}" ${catalogKey(name)===catalogKey(value)?'selected':''}>${e(name)}</option>`).join('')}</select><button type="button" class="text-action" data-action="add-catalog" data-kind="clients" data-prefix="${prefix}">+ Agregar cliente</button>`);
}
function renderClientOptions(prefix){
 const input=$(prefix+'clientSearch'),select=$(prefix+'client');if(!input||!select)return;
 const query=input.value.trim().toLocaleLowerCase('es'),selected=select.value;
 const names=unique(catalogs().clients.map(x=>x.name)).sort((a,b)=>a.localeCompare(b,'es')).filter(name=>name.toLocaleLowerCase('es').includes(query));
 select.innerHTML=`<option value="">${names.length?'Seleccionar cliente ('+names.length+')':'Sin coincidencias; agrega un cliente'}</option>`+names.map(name=>`<option value="${e(name)}">${e(name)}</option>`).join('');
 if(names.includes(selected))select.value=selected;
}
const slaSelect=(id,value)=>field('SLA técnico',`<select id="${id}" name="priority">${[1,2,3,4].map(v=>`<option value="${v}" ${String(value||3)===String(v)?'selected':''}>SLA-0${v}</option>`).join('')}</select>`,slaHelp);
function ticketFields(prefix,t={}){
 const c=catalogs(),model=c.models.find(m=>m.id===t.catalogModelId),category=c.categories.find(x=>x.id===t.serviceCategoryId);
 return `<h3 class="full-width">Cliente y servicio</h3>`+
 field('Número de ticket / folio',`<input id="${prefix}folio" name="folio" value="${e(t.folio??String(state.data.tickets.reduce((max,t)=>/^\d+$/.test(t.folio)&&Number.isSafeInteger(Number(t.folio))?Math.max(max,Number(t.folio)):max,0)+1))}" required autocomplete="off">`,'Puedes escribir o cambiar el folio. No puede repetirse en otro ticket.')+
 field('Unidad de negocio',`<select id="${prefix}businessUnit" name="businessUnit"><option value="">Seleccionar</option>${['SUDMAR','PRETTL'].map(x=>`<option ${x===t.businessUnit?'selected':''}>${x}</option>`).join('')}${t.businessUnit&&!['SUDMAR','PRETTL'].includes(t.businessUnit)?`<option selected value="${e(t.businessUnit)}">${e(t.businessUnit)} (histórico)</option>`:''}</select>`)+
 clientControl(prefix,t.client)+
 catalogControl(prefix,'serviceCategory','Categoría de servicio',c.categories.filter(x=>x.business_unit===t.businessUnit).map(x=>x.name),category?.name||'','service_categories')+
 slaSelect(prefix+'priority',t.priority)+
 field('Estado operativo',selectControl(prefix+'status','status',Object.keys(ticketStates),t.status||'REGISTRADO',t.status==='POR CLASIFICAR'?'Requiere clasificación':'Seleccionar'),Object.entries(ticketStates).map(([k,v])=>k+': '+v).join(' '))+
 field('Coordinador del ticket',selectControl(prefix+'owner','owner',[...new Set([...state.personnel.map(x=>x.name),...(t.id&&t.owner?[t.owner]:[])])],t.owner||(t.id?'':'Javier Jimenez'),'Sin asignar'))+
 field('Área del responsable',`<input id="${prefix}area" name="area" value="${e(t.area||(!t.id?'Operaciones':''))}" readonly>`)+
 field('Fecha de inicio',`<input id="${prefix}openedAt" name="openedAt" type="date" value="${e(t.openedAt||today)}" required>`)+
 field('Fecha objetivo',`<input id="${prefix}dueAt" name="dueAt" type="date" value="${e(t.dueAt||'')}">`)+
 `<h3 class="full-width">Equipo</h3>`+
   `<div id="${prefix}SingleEquipment" class="full-width"><div class="filter-fields">`+
  catalogControl(prefix,'model','Modelo',c.models.map(x=>x.name),model?.name||t.model||'','equipment_models')+
 catalogControl(prefix,'serial','Número de serie',c.serials.filter(x=>x.model_id===model?.id).map(x=>x.serial_number),t.serial||'','equipment_serials')+
 field('Tipo de equipo',`<input id="${prefix}equipmentType" value="${e(model?.equipment_type||t.equipmentType||'')}" readonly>`)+
 `</div></div>`+multiEquipmentMarkup(prefix,t,c)+
 (prefix==='newTicket'?'<div id="newTicketAntecedents" class="full-width ticket-antecedents" role="status" aria-live="polite"></div>':'')+
 `<h3 class="full-width">Solicitud / incidencia reportada</h3>`+
 Object.entries(requestQuestions).map(([key,label])=>field(label,`<textarea id="${prefix}${key}" name="${key}" rows="2" maxlength="700" required>${e(t.requestContext?.[key]||'')}</textarea>`)).join('')+
 `<div class="full-width"><p id="${prefix}summary" class="note-text" aria-live="polite">${e(t.description||'El resumen se generará con los cuatro campos.')}</p></div>`;
}
function readTicketFields(prefix,original={}){
 const val=k=>clean($(prefix+k)?.value),c=catalogs();
 const client=c.clients.find(x=>catalogKey(x.name)===catalogKey(val('client')));if(!client)throw Error('Selecciona un cliente existente o agrega uno nuevo.');
 const businessUnit=val('businessUnit');if(!['SUDMAR','PRETTL'].includes(businessUnit)&&businessUnit!==original.businessUnit)throw Error('Selecciona SUDMAR o PRETTL.');
 const category=c.categories.find(x=>x.business_unit===businessUnit&&catalogKey(x.name)===catalogKey(val('serviceCategory')));
 if(['SUDMAR','PRETTL'].includes(businessUnit)&&!category)throw Error('Selecciona o agrega una categoría para esta unidad.');
 const model=c.models.find(x=>catalogKey(x.name)===catalogKey(val('model'))),serial=c.serials.find(x=>x.model_id===model?.id&&catalogKey(x.serial_number)===catalogKey(val('serial')));
 // No validar el campo de una sola serie cuando se activa multiequipo.
 // Los input[type=text] normalizan los saltos de línea de tickets históricos.
 const multiMode=$(prefix+'MultiEnabled')?.checked===true;
 const historicalSerialUnchanged=Boolean(original.id&&val('model')===original.model&&
   val('serial').replace(/\s/g,'')===String(original.serial||'').replace(/\s/g,''));
 if(!multiMode){
   if(val('model')&&!model&&val('model')!==original.model)throw Error('Selecciona o agrega el modelo al catálogo.');
   if(val('serial')&&!serial&&!historicalSerialUnchanged)throw Error('Selecciona o agrega una serie de este modelo.');
 }
 const requestContext=Object.fromEntries(Object.keys(requestQuestions).map(k=>[k,val(k)]));
 const hasRequest=Object.values(requestContext).some(Boolean);
 if(!original.id||hasRequest)validateRequest(requestContext);
 if(!val('status'))throw Error('Selecciona el estado operativo.');
 if(val('dueAt')&&val('dueAt')<val('openedAt'))throw Error('La fecha objetivo no puede ser anterior al inicio.');
 const linkedEquipment=readMultiEquipment(prefix,c);
 return {folio:val('folio'),client:client.name,businessUnit,serviceCategoryId:category?.id||'',priority:val('priority'),status:val('status'),owner:val('owner'),area:val('area'),openedAt:val('openedAt'),dueAt:val('dueAt'),...(linkedEquipment?{catalogModelId:linkedEquipment[0].modelId,catalogSerialId:linkedEquipment[0].serialId}:(model?{catalogModelId:model.id,catalogSerialId:serial?.id||''}:{})),multiEquipment:Boolean(linkedEquipment),linkedEquipment:linkedEquipment||[],...(!original.id||hasRequest?{requestContext}:{})};
}
function renderNewTicketAntecedents(){
 const target=$('newTicketAntecedents');if(!target)return;
 const multi=$('newTicketMultiEnabled')?.checked;
  const serials=multi?[...document.querySelectorAll('#newTicketMultiRows .multi-serial')].map(x=>clean(x.value)).filter(Boolean):[$('newTicketserial')?.value||''];
  const matches=[...new Map(serials.flatMap(serial=>antecedentsBySerial(state.data.tickets,serial)).map(t=>[t.id,t])).values()];
  const serial=multi?serials.join(' · '):serials[0];
 target.innerHTML=matches.length?`<strong>Antecedentes del equipo: ${matches.length} ticket(s)</strong><p>Esta serie ya tiene registros previos, incluidos los desactivados.</p><ul>${matches.slice(0,8).map(t=>`<li>Ticket #${e(t.folio)} · ${e(t.client||'Sin cliente')} · ${e(t.status||'Sin estado')}${t.operationalHidden?' · Desactivado':''}</li>`).join('')}</ul>${matches.length>8?'<p>Consulta el historial completo para ver todos los registros.</p>':''}`:'';
}
function openNewTicket(){
 $('newTicketForm').querySelector('.filter-fields').innerHTML=ticketFields('newTicket')+(config.features.testTicketDeletion?'<label class="full-width"><input id="newTicketIsTest" type="checkbox"> Ticket de prueba (solo podrá eliminarse mientras no registre trabajo real)</label>':'');$('newTicketError').textContent='';changeMultiMode('newTicket',catalogs());$('newTicketDialog').showModal();armUnsaved($('newTicketDialog'),$('newTicketForm'));
}
function serialHistoryMarkup(ticket,interactive=true){
 if(!ticket)return '';
 const groups=relatedTicketSerials(state.data.tickets,ticket);
 if(!groups.length)return '';
 const total=new Set(groups.flatMap(group=>group.tickets.map(t=>t.id))).size;
 return `<aside class="ticket-serial-history" aria-label="Historial relacionado por número de serie">
  <div class="ticket-serial-history-heading"><span class="ticket-serial-history-icon" aria-hidden="true">↻</span><div>
   <strong>Reincidencia de equipo · antecedentes por número de serie</strong>
   <p>${n(total)} ticket${total===1?'':'s'} relacionado${total===1?'':'s'} con este equipo, incluidos los desactivados.</p>
  </div></div>
  ${groups.map(group=>`<div class="ticket-serial-history-group">
   <div class="ticket-serial-history-serial">Serie <strong>${e(group.serial)}</strong> · ${n(group.tickets.length)} registro${group.tickets.length===1?'':'s'} relacionado${group.tickets.length===1?'':'s'}</div>
   <div class="ticket-serial-history-links">${group.tickets.slice(0,5).map(other=>{
    const label=`Ticket #${other.folio} · ${other.status||'Sin estado'} · ${other.client||'Sin cliente'} · ${other.openedAt?fmt(other.openedAt,true):'Sin fecha'}${other.operationalHidden?' · Desactivado':''}`;
    return interactive?`<button type="button" class="ticket-serial-history-link" data-action="serial-history-ticket" data-id="${e(other.id)}" title="Abrir atención relacionada">${e(label)}</button>`:`<span class="ticket-serial-history-link static">${e(label)}</span>`;
   }).join('')}</div>
   ${group.tickets.length>5&&interactive?`<button type="button" class="ticket-serial-history-more" data-action="equipment" data-value="${e(group.serial)}">Ver historial completo de la serie ↗</button>`:''}
  </div>`).join('')}
  <p class="ticket-serial-history-note">La coincidencia de serie documenta atenciones relacionadas, pero no confirma que sea la misma falla.</p>
 </aside>`;
}
function ticketVisibilitySection(ticket){
 const hidden=ticket.operationalHidden===true;
 return `<section class="detail-section ticket-visibility-section"><h3>Visibilidad en Operaciones</h3>
  <p class="definition-note">${hidden?'Este ticket está desactivado: no se incluye en resumen, lista normal ni calendario. Sigue disponible en antecedentes e historial.':'Oculta este ticket de indicadores, listas operativas y calendario sin eliminarlo ni modificar sus estados o actividades.'}</p>
  ${hidden?`<p class="visibility-hidden-note">Ticket desactivado${ticket.operationalHiddenAt?' · '+fmt(ticket.operationalHiddenAt,true):''}</p>`:''}
  ${repository.canWrite()?`<button type="button" class="button secondary" data-action="toggle-ticket-visibility" data-id="${e(ticket.id)}">${hidden?'Reactivar ticket':'Desactivar y ocultar ticket'}</button>`:'<p class="definition-note">Edición no disponible.</p>'}
 </section>`;
}
function ticketHeaderSummary(t){
 const equipment=t.isMultiEquipment&&t.linkedEquipment?.length
   ?t.linkedEquipment
   :[{model:t.model,serial:t.serial}];
 const models=[...new Set(equipment.map(x=>String(x.model||'').trim()).filter(Boolean))];
 const serials=[...new Set(equipment.map(x=>String(x.serial||'').trim()).filter(Boolean))];
 const fields=[
  ['Cliente',t.client],
  ['Unidad',t.businessUnit],
  ['Equipo',models.length?models.join(' · '):'Sin modelo registrado'],
  ['Núm. de serie',serials.length?serials.join(' · '):'Sin serie registrada'],
  ['Fecha de inicio',t.openedAt?fmt(t.openedAt,true):'Sin fecha'],
  ['Responsable',t.owner]
 ];
 return `<section class="ticket-header-summary" aria-label="Datos principales del ticket">
  ${fields.map(([label,value])=>`<div class="ticket-header-fact"><span>${e(label)}</span><strong>${e(value||'Sin registrar')}</strong></div>`).join('')}
  ${t.isMultiEquipment?`<div class="ticket-header-equipment-count">${n(equipment.length)} equipos registrados en este ticket</div>`:''}
 </section>`;
}
const initialLinkedTicket=new URLSearchParams(location.search).get('ticket');
function ticketDirectUrl(ticket){const url=new URL(location.href);url.search='';url.searchParams.set('view','tickets');url.searchParams.set('ticket',ticket.id);url.hash='';return url.toString();}
async function copyTicketDirectLink(id){
 const ticket=state.data?.tickets.find(t=>t.id===id);
 if(!ticket){toast('No se encontró el ticket.');return;}
 const url=ticketDirectUrl(ticket);
 const value='Enlace a la plataforma SUDMAR: '+url;
 let copied=false;
 try{await navigator.clipboard.writeText(value);copied=true;}
 catch{
  const copy=document.createElement('textarea');copy.value=value;copy.style.position='fixed';copy.style.opacity='0';document.body.append(copy);copy.select();
  try{copied=document.execCommand('copy');}catch{}copy.remove();
 }
 if(copied){
  toast('✅ Enlace copiado · Ticket #'+ticket.folio);
  const button=document.querySelector('#detailContent [data-action="copy-ticket-link"]');
  showCopySuccess(button,'enlace');
 }else window.prompt('Copia el enlace del ticket:',value);
}
function openLinkedTicket(){const id=initialLinkedTicket;if(!id||!state.data)return;const found=state.data.tickets.find(t=>t.id===id||String(t.folio)===id);if(found){state.view='tickets';render();showTicketDetail(found.id);}else toast('El ticket del enlace no está disponible.');}
function showTicketDetail(id){
 const t=state.data.tickets.find(t=>t.id===id);if(!t)return;
 const tasks=state.data.tasks.filter(x=>x.ticketFolio===t.folio),url=safeEvidenceUrl(t.evidenceUrl),hasEvidenceFolders=evidenceFolders(t,tasks).length>0;
 if(!openDetail(detailHeader('SEGUIMIENTO DEL SERVICIO','Ticket #'+t.folio)+`<div class="ticket-share-action"><button type="button" class="button secondary" data-action="copy-ticket-link" data-id="${e(t.id)}" title="Copiar enlace directo al ticket #${e(t.folio)}">🔗 Copiar enlace del ticket</button><button type="button" class="button secondary" data-action="preview-bitacora-ticket" data-id="${e(t.id)}" title="Vista previa y exportación de la bitácora de este ticket">📄 Exportar bitácora PDF</button></div><div class="detail-heading-title"><h3>${e(t.title)}</h3><div class="detail-badges">${badge(t)}${priority(t)}${multiSummary(t)}${t.operationalHidden?'<span class="badge slate">Desactivado</span>':''}</div></div>
 ${ticketHeaderSummary(t)}
 ${serialHistoryMarkup(t)}
 <section class="detail-section sudmar-dual-summary"><h3>RESUMEN PARA CÉDULA</h3><p class="definition-note">Dos textos independientes, generados desde la captura guiada. Se actualizan al editar los campos.</p><div class="sudmar-summary-card"><h4>Solicitud / incidencia reportada</h4><p class="note-text" id="cedulaRequestText">${e(t.description||requestSummary(t.requestContext)||t.title||'Sin solicitud documentada.')}</p><button type="button" class="button secondary" data-action="copy-request">📋 Copiar solicitud</button></div><div class="sudmar-summary-card"><h4>Resolución / trabajos realizados</h4><p class="note-text" id="cedulaResolutionText">${e(resolutionSummary(t))}</p><button type="button" class="button secondary" data-action="copy-resolution">📋 Copiar resolución</button></div>${hasEvidenceFolders?`<div class="sudmar-evidence-request-action"><button type="button" class="button secondary" data-action="copy-evidence-request" data-id="${e(t.id)}" title="Copiar mensaje para solicitar evidencias de este ticket">📁 Copiar solicitud de evidencias</button><p class="definition-note">Mensaje con folio, cliente, servicio y enlaces de las actividades.</p></div>`:''}</section>
 <section class="detail-section"><div class="filter-fields">${ticketFields('ticketEdit',t)}
 <h3 class="full-width">Resolución y cierre</h3>
 ${field('¿Qué encontramos?',`<textarea id="ticketEditTechnicalFindings" rows="3" maxlength="5000">${e(t.technicalFindings)}</textarea>`,'Hallazgo / diagnóstico técnico: qué se encontró realmente al revisar.')}
 ${field('¿Qué hicimos?',`<textarea id="ticketEditWorkPerformed" rows="3" maxlength="5000">${e(t.workPerformed)}</textarea>`,'Trabajo realizado / resolución: qué se hizo operativamente.')}
 ${field('¿Cómo quedó?',`<textarea id="ticketEditFinalCondition" rows="3" maxlength="5000">${e(t.finalCondition)}</textarea>`,'Resultado / condición final del equipo o servicio.')}
  </div><button class="button primary" data-action="save-ticket-update" data-id="${e(id)}">Guardar cambios</button></section>
 ${t.legacyStatus||t.legacyStage||t.legacyDiagnosis?`<details class="detail-section"><summary>Información histórica conservada</summary><p>Estado original: ${e(t.legacyStatus)} · Etapa original: ${e(t.legacyStage)}</p><p class="note-text">${e(t.legacyDiagnosis)}</p></details>`:''}
 <section class="detail-section"><h3>Actividades del ticket (${tasks.length})</h3><button class="button primary" data-action="new-task" data-folio="${e(t.folio)}">+ Agregar actividad</button>${tasks.map(x=>taskRow(x,true)).join('')}</section>
 ${ticketDeletionSection(t)}
 <section class="detail-section"><p>Cierre real: ${e(t.closedAt||'Sin cierre')}</p>${url?`<a href="${e(url)}" target="_blank" rel="noopener noreferrer">Abrir evidencias</a>`:''}</section>${ticketVisibilitySection(t)}`))return;
  changeMultiMode('ticketEdit',catalogs());
}
function activityFields(prefix,task={}){
 const c=catalogs();
 return catalogControl(prefix,'taskType','Tipo de actividad',c.types.map(x=>x.name),task.taskType||'','activity_types')+
 field('Responsable',selectControl(prefix+'owner','owner',[...new Set([...state.personnel.map(x=>x.name),...(task.id&&task.owner?[task.owner]:[])])],task.owner))+
 field('Área del responsable',`<input id="${prefix}area" name="area" value="${e(task.area||'')}" readonly>`)+
 slaSelect(prefix+'priority',task.priority)+
 field('Estado de actividad',`<select id="${prefix}status" name="status">${c.statuses.map(s=>`<option value="${e(s.name)}" ${(task.status||'POR INICIAR')===s.name?'selected':''}>${e(s.name)}</option>`).join('')}</select><button type="button" class="text-action" data-action="add-catalog" data-kind="activity_statuses" data-prefix="${prefix}">+ Agregar estado</button>`,c.statuses.map(s=>s.name+': '+s.description).join(' '))+
 catalogControl(prefix,'antecedentFolio','Ticket antecedente / reincidencia',state.data.tickets.filter(t=>t.folio!==task.ticketFolio).map(t=>`${t.folio} · ${t.client} · ${t.model} · ${t.serial}`),task.antecedentFolio||'')+help('Opcional. Otra atención previa relacionada. Busca por folio, cliente, modelo o serie.')+
 field('Fecha de inicio',`<input type="date" id="${prefix}startAt" name="startAt" value="${e(task.startAt||today)}" required>`)+
 field('Fecha objetivo / término',`<input type="date" id="${prefix}dueAt" name="dueAt" value="${e(task.dueAt||'')}">`)+
 `<div class="full-width">${checklistEditor(prefix+'Checklist','OPERACIONES',task.checklist||[])}</div>`+
 field('Observaciones / requerimiento',`<textarea id="${prefix}notes" name="notes" rows="3" maxlength="5000">${e(task.notes||'')}</textarea>`)+
 field('Resultado / condición final',`<input id="${prefix}outcome" name="outcome" value="${e(task.outcome||'')}" maxlength="500">`,'Registra aquí reprogramación, no realizada, técnico no acudió u otra incidencia.')+
 field('Resolución',`<textarea id="${prefix}resolution" name="resolution" rows="3" maxlength="5000">${e(task.resolution||'')}</textarea>`,'Qué ocurrió realmente al ejecutar o cerrar la actividad.');
}
function readActivityFields(prefix,task={}){
 const v=k=>clean($(prefix+k)?.value),type=catalogs().types.find(t=>catalogKey(t.name)===catalogKey(v('taskType')));
 if(!type&&v('taskType')!==task.taskType)throw Error('Selecciona o agrega un tipo de actividad.');
 if(!v('owner'))throw Error('Selecciona un responsable.');
 const status=catalogs().statuses.find(s=>s.name===v('status'));if(!status)throw Error('Selecciona un estado.');
 if(status.group_code==='CERRADA'&&(!v('outcome')||!v('resolution')))throw Error('Registra el resultado y la resolución antes de cerrar.');
 const antecedent=v('antecedentFolio').split(' · ')[0];if(antecedent&&!state.data.tickets.some(t=>t.folio===antecedent))throw Error('Selecciona un ticket antecedente existente.');
 return {title:type?.name||task.title,taskType:type?.name||task.taskType,owner:v('owner'),area:v('area'),priority:v('priority'),status:v('status'),startAt:v('startAt'),dueAt:v('dueAt'),antecedentFolio:antecedent,notes:v('notes'),outcome:v('outcome'),resolution:v('resolution'),checklist:validateChecklist(readChecklist($(prefix+'Checklist')))};
}
function openNewTask(ticketFolio=''){
 const form=$('newTaskForm');form.reset();
 form.querySelector('.filter-fields').innerHTML=field('Buscar ticket principal','<input id="newTaskTicketSearch" placeholder="Folio, cliente, modelo o serie">')+field('Ticket de esta actividad','<select id="newTaskTicket" name="ticketFolio" required></select>')+'<div id="newTaskSerialHistory" class="full-width" aria-live="polite"></div>'+activityFields('newTask',{ticketFolio});
 renderActivityTicketOptions('',ticketFolio);updateWorkSummary($('newTaskChecklist'));$('newTaskError').textContent='';$('newTaskDialog').showModal();armUnsaved($('newTaskDialog'),$('newTaskForm'));
}
function showTaskDetail(id){
 const task=state.data.tasks.find(x=>x.id===id);if(!task)return;
 const parent=state.data.tickets.find(t=>String(t.folio)===String(task.ticketFolio));
 const parentSummary=`<section class="activity-parent-summary" aria-label="Ticket al que pertenece la actividad"><span>Ticket principal de esta actividad</span><div class="activity-parent-main"><strong>Ticket #${e(task.ticketFolio||'Sin folio')}</strong>${parent?`<button type="button" class="button secondary" data-action="ticket" data-id="${e(parent.id)}">Abrir ticket ↗</button>`:'<span class="activity-parent-unavailable">Ticket no disponible para abrir</span>'}</div>${parent?`<p>${e(parent.client||'Cliente sin registrar')} · ${e(parent.model||'Modelo sin registrar')} · ${e(parent.serial||'Serie sin registrar')}</p>`:'<p>La actividad conserva el folio registrado.</p>'}</section>`;
 if(!openDetail(detailHeader('ACTIVIDAD · '+task.platformId,task.taskType||task.title)+parentSummary+serialHistoryMarkup(parent)+`<section class="detail-section">${task.title!==task.taskType?`<details><summary>Descripción histórica</summary><p>${e(task.title)}</p></details>`:''}${progressMarkup(task)}<div class="filter-fields">${activityFields('taskEdit',task)}</div><button class="button primary" data-action="save-task-update" data-id="${e(id)}">Guardar cambios</button></section>`))return;updateWorkSummary($('taskEditChecklist'));
}

function openCatalog(kind,prefix,multiRow=null){
 const labels={clients:'nuevo cliente',service_categories:'nueva categoría',equipment_models:'nuevo modelo',equipment_serials:'nuevo número de serie',activity_types:'nuevo tipo de actividad',activity_statuses:'nuevo estado de actividad'};
 let dialog=$('catalogDialog');if(!dialog){dialog=document.createElement('dialog');dialog.id='catalogDialog';dialog.className='small-dialog';document.body.append(dialog);}
 dialog.innerHTML=`<form id="catalogForm"><div class="dialog-header"><h2>Agregar ${labels[kind]}</h2><button type="button" data-action="close-dialog" class="icon-button" aria-label="Cerrar">×</button></div><div class="dialog-body">${field(kind==='equipment_serials'?'Número de serie':'Nombre','<input name="name" required maxlength="120" autocomplete="off">')}${kind==='equipment_models'?field('Tipo de equipo',`<input name="equipment_type" list="equipmentKinds" required maxlength="120"><datalist id="equipmentKinds">${unique(catalogs().models.map(m=>m.equipment_type)).map(t=>`<option value="${e(t)}"></option>`).join('')}</datalist>`):''}${kind==='activity_statuses'?field('Grupo estadístico obligatorio',selectControl('catalogGroup','group_code',['POR INICIAR','EN CURSO','DETENIDA','CERRADA']))+field('Definición','<textarea name="description" required maxlength="500" rows="2"></textarea>')+'<label><input type="checkbox" name="is_cancelled"> Es una cancelación (solo grupo CERRADA)</label>':''}<p id="catalogError" class="form-error" role="alert"></p></div><div class="dialog-footer"><button class="button primary" type="submit">Guardar en catálogo</button></div></form>`;
 $('catalogForm').onsubmit=async event=>{
  event.preventDefault();const button=event.submitter;button.disabled=true;
  try{
   const values=formPayload(event.target),name=values.name.replace(/\s+/g,' ').trim();let body={name};
   const c=catalogs();let existing;
   if(kind==='clients')existing=c.clients.find(x=>catalogKey(x.name)===catalogKey(name));
   if(kind==='service_categories'){body.business_unit=$(prefix+'businessUnit').value;if(!['SUDMAR','PRETTL'].includes(body.business_unit))throw Error('Selecciona primero SUDMAR o PRETTL.');existing=c.categories.find(x=>x.business_unit===body.business_unit&&catalogKey(x.name)===catalogKey(name));}
   if(kind==='equipment_models'){body.equipment_type=values.equipment_type.trim();existing=c.models.find(x=>catalogKey(x.name)===catalogKey(name));}
   if(kind==='equipment_serials'){const modelName=multiRow?multiRow.querySelector('.multi-model').value:$(prefix+'model').value;const model=c.models.find(x=>catalogKey(x.name)===catalogKey(modelName));if(!model)throw Error('Selecciona primero un modelo del catálogo.');body={model_id:model.id,serial_number:name};existing=c.serials.find(x=>x.model_id===model.id&&catalogKey(x.serial_number)===catalogKey(name));}
   if(kind==='activity_types')existing=c.types.find(x=>catalogKey(x.name)===catalogKey(name));
   if(kind==='activity_statuses'){body={name:name.toUpperCase(),group_code:values.group_code,description:values.description,is_cancelled:new FormData(event.target).has('is_cancelled')};if(!body.group_code)throw Error('Selecciona un grupo estadístico.');if(body.is_cancelled&&body.group_code!=='CERRADA')throw Error('Una cancelación debe pertenecer a CERRADA.');}
   const row=existing||await repository.addCatalog(kind,body);
   if(!existing){
    const group={clients:'clients',service_categories:'categories',equipment_models:'models',equipment_serials:'serials',activity_types:'types',activity_statuses:'statuses'}[kind];
    if(!Array.isArray(c[group]))c[group]=[];
    c[group].push(row);
    c[group].sort((a,b)=>String(a.name||a.serial_number||'').localeCompare(String(b.name||b.serial_number||''),'es',{numeric:true}));
   }
   const target={clients:'client',service_categories:'serviceCategory',equipment_models:'model',equipment_serials:'serial',activity_types:'taskType',activity_statuses:'status'}[kind];
   const input=multiRow?.querySelector(kind==='equipment_models'?'.multi-model':'.multi-serial')||$(prefix+target);
   if(multiRow)refreshMultiCatalogs(multiRow,catalogs());
   if(kind==='activity_statuses')input.innerHTML=catalogs().statuses.map(s=>`<option value="${e(s.name)}">${e(s.name)}</option>`).join('');
   if(kind==='clients'){const search=$(prefix+'clientSearch');search.value='';renderClientOptions(prefix);}
   input.value=row.name||row.serial_number;input.dispatchEvent(new Event('change',{bubbles:true}));dialog.close();toast(existing?'Se reutilizó el registro existente.':'Guardado en catálogo.');
  }catch(error){$('catalogError').textContent=error.message||'No se pudo guardar en el catálogo.';$('catalogError').scrollIntoView({block:'nearest'});}finally{button.disabled=false;}
 };
 dialog.showModal();
}
document.addEventListener('click',async event=>{
 const b=event.target.closest('[data-action]');if(!b)return;
 if(b.dataset.action==='add-catalog')openCatalog(b.dataset.kind,b.dataset.prefix);
  if(b.dataset.action==='multi-catalog'){const row=b.closest('.multi-unit');openCatalog(b.dataset.kind,row.dataset.prefix,row);}
 if(['copy-request','copy-resolution'].includes(b.dataset.action)){const text=$(b.dataset.action==='copy-request'?'cedulaRequestText':'cedulaResolutionText')?.textContent||'';try{await navigator.clipboard.writeText(text);showCopySuccess(b);toast('✅ Texto copiado para cédula.');}catch{toast('No se pudo copiar. Selecciona el resumen y cópialo manualmente.');}}
 if(b.dataset.action==='copy-evidence-request'){
  const ticket=state.data.tickets.find(t=>t.id===b.dataset.id);
  const activities=state.data.tasks.filter(task=>task.ticketFolio===ticket?.folio);
   const message=evidenceRequestMessage(ticket,activities);
  if(!message){toast('Este ticket no tiene un enlace válido de carpeta de evidencias.');return;}
  try{await navigator.clipboard.writeText(message);showCopySuccess(b);toast('✅ Solicitud de evidencias copiada. Lista para enviar por WhatsApp o correo.');}
  catch{toast('No se pudo copiar la solicitud. Revisa los permisos del portapapeles.');}
 }
});
document.addEventListener('change',event=>{
 for(const prefix of ['newTicket','ticketEdit','newTask','taskEdit']){
  if(event.target.id===prefix+'owner'){
   const p=state.personnel.find(p=>p.name===event.target.value),areas=p?.operationalAreas||[p?.area||''];
   const old=$(prefix+'area');if(old){const select=document.createElement('select');select.id=old.id;select.name='area';select.innerHTML=areas.map(a=>`<option>${e(a)}</option>`).join('');if(!areas.length)select.innerHTML='<option value="">Sin área</option>';old.replaceWith(select);}
  }
  if(!['newTicket','ticketEdit'].includes(prefix))continue;
  if(event.target.id===prefix+'businessUnit'){$(prefix+'serviceCategory').value='';$(prefix+'serviceCategoryList').innerHTML=catalogs().categories.filter(x=>x.business_unit===event.target.value).map(x=>`<option value="${e(x.name)}"></option>`).join('');}
  if(event.target.id===prefix+'model'){
   const m=catalogs().models.find(x=>catalogKey(x.name)===catalogKey(event.target.value));$(prefix+'equipmentType').value=m?.equipment_type||'';$(prefix+'serial').value='';$(prefix+'serialList').innerHTML=catalogs().serials.filter(x=>x.model_id===m?.id).map(x=>`<option value="${e(x.serial_number)}"></option>`).join('');
  }
 }
});
document.addEventListener('input',event=>{
 if(event.target.id==='newTicketserial')renderNewTicketAntecedents();
  for(const prefix of ['newTicket','ticketEdit'])if(event.target.id===prefix+'clientSearch')renderClientOptions(prefix);
 for(const prefix of ['newTicket','ticketEdit'])if(Object.keys(requestQuestions).some(k=>event.target.id===prefix+k)){const text=requestSummary(Object.fromEntries(Object.keys(requestQuestions).map(k=>[k,$(prefix+k).value])));$(prefix+'summary').textContent=text;if(prefix==='ticketEdit'&&$('cedulaRequestText'))$('cedulaRequestText').textContent=text;}
 if(['ticketEditTechnicalFindings','ticketEditWorkPerformed','ticketEditFinalCondition'].includes(event.target.id)&&$('cedulaResolutionText')){$('cedulaResolutionText').textContent=resolutionSummary({technicalFindings:$('ticketEditTechnicalFindings')?.value,workPerformed:$('ticketEditWorkPerformed')?.value,finalCondition:$('ticketEditFinalCondition')?.value});}
});


document.addEventListener('change',event=>{
 if(event.target.dataset.exportTicket){const id=event.target.dataset.exportTicket;if(event.target.checked)state.exportExcluded.delete(id);else state.exportExcluded.add(id);document.querySelectorAll('[data-export-ticket]').forEach(x=>{if(x.dataset.exportTicket===id)x.checked=event.target.checked;});updateExportSelection();}
 if(event.target.id==='prettlStatus'){state.prettlStatus=event.target.value;render();}
 if(event.target.id==='prettlFrom'){state.prettlFrom=event.target.value;render();}
 if(event.target.id==='prettlTo'){state.prettlTo=event.target.value;render();}
 if(event.target.id==='inventoryStatus'){state.inventoryStatus=event.target.value;state.inventoryPage=1;render();}
 if(event.target.id==='inventoryArchiveMode'){state.inventoryArchiveMode=event.target.value;state.inventoryPage=1;render();}
});
document.addEventListener('input',event=>{
 if(event.target.id!=='inventorySearch')return;
 const value=event.target.value,position=event.target.selectionStart;
 state.inventoryQuery=value;state.inventoryPage=1;render();
 const input=$('inventorySearch');if(input){input.focus();input.setSelectionRange(position,position);}
});

function ticketDeletionSection(t){
 if(!config.features.testTicketDeletion||!repository.canWrite())return '';
 return '<section class="detail-section"><h3>Eliminación temporal de pruebas</h3><p>Solo tickets nuevos marcados como prueba y sin actividad real. Los tickets con historial deben cancelarse/archivarse.</p>'+(t.isTest?'<button class="button secondary" data-action="delete-ticket" data-id="'+e(t.id)+'">Eliminar ticket</button>':'<p>Ticket protegido: no fue creado como prueba.</p>')+'</section>';
}
function confirmTicketDeletion(id){
 const t=state.data.tickets.find(x=>x.id===id);if(!t?.isTest)return;
 const used=state.data.tasks.some(x=>x.ticketFolio===t.folio||String(x.antecedentFolio)===t.folio)||t.evidenceUrl||t.log||t.technicalFindings||t.workPerformed||t.finalCondition||t.closedAt||t.status!=='REGISTRADO';
 let dialog=$('deleteTicketDialog');if(!dialog){dialog=document.createElement('dialog');dialog.id='deleteTicketDialog';dialog.className='small-dialog';document.body.append(dialog);}
 dialog.innerHTML='<form id="deleteTicketForm"><div class="dialog-header"><h2>Eliminar ticket #'+e(t.folio)+'</h2><button type="button" class="icon-button" data-action="close-dialog" aria-label="Cerrar">×</button></div><div class="dialog-body">'+(used?'<p>El ticket tiene actividades, evidencias o seguimiento. Debe cancelarse/archivarse; no puede eliminarse.</p>':'<p>Esta acción elimina definitivamente el ticket de prueba. La base de datos comprobará nuevamente que no tenga historial operativo.</p><label for="deleteTicketFolio">Escribe el folio '+e(t.folio)+' para confirmar</label><input id="deleteTicketFolio" autocomplete="off" required><p id="deleteTicketError" role="alert"></p>')+'</div><div class="dialog-footer"><button type="button" class="button secondary" data-action="close-dialog">Volver</button>'+(used?'':'<button type="submit" id="confirmDeleteTicket" class="button primary" disabled>Eliminar definitivamente</button>')+'</div></form>';
 if(!used){
  let busy=false;
  $('deleteTicketFolio').addEventListener('input',()=>{$('confirmDeleteTicket').disabled=busy||$('deleteTicketFolio').value!==t.folio;});
  $('deleteTicketForm').addEventListener('submit',async event=>{
   event.preventDefault();if(busy||$('deleteTicketFolio').value!==t.folio)return;
   busy=true;$('confirmDeleteTicket').disabled=true;$('deleteTicketError').textContent='';
   try{
    await repository.deleteTestTicket(t.id,$('deleteTicketFolio').value);
    dialog.close();$('detailDialog').close();state.data.tickets=state.data.tickets.filter(x=>x.id!==t.id);render();
    try{await refreshOperationalData();toast('Ticket de prueba eliminado definitivamente.');}catch{toast('Ticket eliminado. No se pudo actualizar la vista; recarga la página.');}
   }catch(err){$('deleteTicketError').textContent=err.message;}
   finally{busy=false;if($('confirmDeleteTicket'))$('confirmDeleteTicket').disabled=$('deleteTicketFolio').value!==t.folio;}
  });
 }
 dialog.showModal();if(!used)$('deleteTicketFolio').focus();
}
