// Exporta a Excel y PDF los tickets ya filtrados en pantalla. Solo lectura: no consulta ni modifica Supabase.
import {SUDMAR_REPORT_LOGO} from './bitacora-logo.js';
import {taskClosed,taskComplete} from './core.js';
import {ticketStates,requestSummary} from './operations.js';

const val=v=>String(v??'').trim();
const isoDay=v=>/^\d{4}-\d{2}-\d{2}/.test(val(v))?val(v).slice(0,10):'';
const shortDay=v=>{const d=isoDay(v);return d?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):'—';};
export const exportStatus=t=>ticketStates[t.status]?t.status:(val(t.legacyStatus).toUpperCase()||val(t.status));

export function ticketExportRows(tickets,tasks=[]){
 const byFolio=new Map();
 for(const task of tasks){const key=val(task.ticketFolio);if(!byFolio.has(key))byFolio.set(key,[]);byFolio.get(key).push(task);}
 const names=list=>list.map(t=>val(t.title||t.taskType)||'Actividad sin título').join('\n');
 return tickets.map(t=>{
  const activities=byFolio.get(val(t.folio))||[];
  const units=t.isMultiEquipment&&t.linkedEquipment?.length?t.linkedEquipment:[{model:t.model,serial:t.serial}];
  return {folio:val(t.folio),client:val(t.client),businessUnit:val(t.businessUnit),area:val(t.area),category:val(t.serviceCategory),title:val(t.title),
   model:units.map(u=>val(u.model)).filter(Boolean).join('\n'),serial:units.map(u=>val(u.serial)).filter(Boolean).join('\n'),
   status:exportStatus(t),priority:val(t.priority)?'SLA-0'+val(t.priority):'',owner:val(t.owner),
   openedAt:isoDay(t.openedAt),dueAt:isoDay(t.dueAt),closedAt:isoDay(t.closedAt),
   request:val(t.description)||val(requestSummary(t.requestContext)),
   resolution:[['Hallazgos',t.technicalFindings],['Trabajos realizados',t.workPerformed],['Condición final',t.finalCondition]].filter(([,text])=>val(text)).map(([label,text])=>label+': '+val(text)).join('\n'),
   workPerformed:val(t.workPerformed),done:names(activities.filter(taskComplete)),pending:names(activities.filter(x=>!taskClosed(x))),
   findings:val(t.technicalFindings||t.diagnosis),finalCondition:val(t.finalCondition),log:val(t.log),evidence:val(t.evidenceUrl)};
 });
}

const COLUMNS=[['folio','Folio',9],['client','Cliente',24],['businessUnit','Unidad de negocio',16],['area','Área',18],['category','Categoría de servicio',24],['title','Servicio',38],['request','Solicitud / incidencia reportada',52],['resolution','Resolución / trabajos realizados',60],['model','Modelo',20],['serial','Serie',20],['status','Estado',20],['priority','SLA',9],['owner','Responsable',20],['openedAt','Inicio',12],['dueAt','Meta de cierre',14],['closedAt','Cierre real',12],['done','Actividades concluidas',34],['pending','Actividades pendientes',34],['findings','Hallazgo / diagnóstico',42],['log','Bitácora',42],['evidence','Carpeta de evidencias',34]];
const DATES=new Set(['openedAt','dueAt','closedAt']);

/* ---------- Excel (.xlsx) ---------- */
const xml=v=>String(v??'').replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const column=i=>{let s='';for(i+=1;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;};
const serialDay=d=>Math.round((Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10))-Date.UTC(1899,11,30))/86400000);
function crc32(bytes){let c=~0;for(const b of bytes){c^=b;for(let k=0;k<8;k++)c=c&1?(c>>>1)^0xEDB88320:c>>>1;}return ~c>>>0;}
function zip(files){
 const enc=new TextEncoder(),parts=[],central=[];let offset=0;
 const pack=list=>{const out=new Uint8Array(list.reduce((n,[size])=>n+size,0)),view=new DataView(out.buffer);let p=0;for(const [size,n] of list){if(size===2)view.setUint16(p,n,true);else view.setUint32(p,n,true);p+=size;}return out;};
 for(const [name,content] of files){
  const path=enc.encode(name),data=enc.encode(content),crc=crc32(data);
  const common=[[2,20],[2,0x0800],[2,0],[2,0],[2,0x5C21],[4,crc],[4,data.length],[4,data.length],[2,path.length],[2,0]];
  const local=pack([[4,0x04034b50],...common]);
  parts.push(local,path,data);
  central.push(pack([[4,0x02014b50],[2,20],...common,[2,0],[2,0],[2,0],[4,0],[4,offset]]),path);
  offset+=local.length+path.length+data.length;
 }
 const size=central.reduce((n,p)=>n+p.length,0),end=pack([[4,0x06054b50],[2,0],[2,0],[2,files.length],[2,files.length],[4,size],[4,offset],[2,0]]);
 const all=[...parts,...central,end],out=new Uint8Array(all.reduce((n,p)=>n+p.length,0));let p=0;
 for(const part of all){out.set(part,p);p+=part.length;}
 return out;
}
export function createTicketsXlsx(rows){
 const text=(ref,style,value)=>`<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(String(value).slice(0,32000))}</t></is></c>`;
 const cell=(row,key,ref)=>{
  const value=row[key];if(!value)return `<c r="${ref}" s="2"/>`;
  if(DATES.has(key))return `<c r="${ref}" s="3"><v>${serialDay(value)}</v></c>`;
  if(key==='folio'&&/^[1-9]\d{0,9}$/.test(value))return `<c r="${ref}" s="2"><v>${value}</v></c>`;
  return text(ref,2,value);
 };
 const last=column(COLUMNS.length-1)+(rows.length+1),head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',main='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const sheet=head+`<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>${COLUMNS.map((c,i)=>`<col min="${i+1}" max="${i+1}" width="${c[2]}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1" ht="24" customHeight="1">${COLUMNS.map((c,i)=>text(column(i)+1,1,c[1])).join('')}</row>${rows.map((row,r)=>`<row r="${r+2}">${COLUMNS.map((c,i)=>cell(row,c[0],column(i)+(r+2))).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`;
 const styles=head+`<styleSheet xmlns="${main}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0A2C4D"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf><xf xfId="0" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf><xf xfId="0" numFmtId="164" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
 const type='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 return zip([
  ['[Content_Types].xml',head+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}styles+xml"/></Types>`],
  ['_rels/.rels',head+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
  ['xl/workbook.xml',head+`<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Tickets" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Tickets!$A$1:$${column(COLUMNS.length-1)}$${rows.length+1}</definedName></definedNames></workbook>`],
  ['xl/_rels/workbook.xml.rels',head+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
  ['xl/styles.xml',styles],['xl/worksheets/sheet1.xml',sheet]
 ]);
}

/* ---------- PDF horizontal, tamaño carta ---------- */
const W=792,H=612,M=30,SIZE=7.5,LEAD=9.6;
const PDF_COLUMNS=[['folio','Folio',34],['unit','Cliente / equipo',126],['state','Estado / responsable',88],['dates','Fechas',72],['request','Solicitud / incidencia reportada',196],['advance','Resolución / trabajos realizados',216]];
const cp1252={'€':128,'…':133,'‘':145,'’':146,'“':147,'”':148,'•':149,'–':150,'—':151,'™':153};
const pdfText=t=>[...String(t).replace(/[\r\n\t]/g,' ')].map(c=>{const n=c.codePointAt(0),b=(n>=32&&n<=126)||(n>=160&&n<=255)?n:cp1252[c]??63,s=String.fromCharCode(b);return '\\()'.includes(s)?'\\'+s:s;}).join('');
const width=(t,size)=>{let n=0;for(const c of t)n+=('MW@%'.includes(c)?.89:'iljI.,;:!|\' '.includes(c)?.28:/[A-ZÁÉÍÓÚÑ]/.test(c)?.71:.56)*size;return n;};
function wrap(text,max,limit=Infinity){
 const lines=[];
 for(const raw of String(text||'').split(/\r?\n/)){
  let line='';
  for(let word of raw.trim().split(/\s+/).filter(Boolean)){
   while(width(word,SIZE)>max){
    if(line){lines.push(line);line='';}
    let cut=1;while(cut<word.length&&width(word.slice(0,cut+1),SIZE)<=max)cut++;
    lines.push(word.slice(0,cut));word=word.slice(cut);
   }
   if(line&&width(line+' '+word,SIZE)>max){lines.push(line);line=word;}else line+=(line?' ':'')+word;
  }
  if(line)lines.push(line);
 }
 return lines.length>limit?[...lines.slice(0,limit-1),lines[limit-1].slice(0,-2)+'…']:lines;
}
export function createTicketsPdf(rows,{filters='',generated=''}={}){
 const pages=[];let cmds,y;
 const text=(x,at,label,size=SIZE,bold=false,color='0.12 0.17 0.22')=>cmds.push(`BT /F${bold?2:1} ${size} Tf ${color} rg 1 0 0 1 ${x.toFixed(2)} ${at.toFixed(2)} Tm (${pdfText(label)}) Tj ET`);
 const rect=(x,at,w,h,color)=>cmds.push(`q ${color} rg ${x.toFixed(2)} ${at.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f Q`);
 const page=first=>{
  cmds=[];pages.push(cmds);
  if(first){
   rect(0,H-58,W,58,'0.04 0.15 0.29');rect(0,H-61,W,3,'0.87 0.65 0.26');rect(M,H-51,136,44,'1 1 1');
   cmds.push(`q 126 0 0 ${(126*SUDMAR_REPORT_LOGO.height/SUDMAR_REPORT_LOGO.width).toFixed(2)} ${M+5} ${H-48} cm /Logo Do Q`);
   text(M+152,H-28,'REPORTE DE TICKETS',14,true,'1 1 1');text(M+152,H-43,`${rows.length} tickets · Generado el ${generated}`,8.5,false,'1 1 1');
   y=H-77;for(const line of wrap('Filtros: '+(filters||'ninguno'),W-2*M,3)){text(M,y,line,SIZE,false,'0.34 0.42 0.48');y-=LEAD;}y-=6;
  }else y=H-M;
  rect(M,y-14,W-2*M,16,'0.04 0.15 0.29');let x=M+4;for(const [,label,w] of PDF_COLUMNS){text(x,y-9,label,SIZE,true,'1 1 1');x+=w;}
  y-=14;
 };
 page(true);
 rows.forEach((r,i)=>{
  const row={folio:r.folio,
   unit:[r.client,r.model.replace(/\n/g,', '),r.serial&&'Serie '+r.serial.replace(/\n/g,', ')].filter(Boolean).join('\n'),
   state:r.status+'\n'+(r.owner||'Sin asignar'),dates:'Inicio: '+shortDay(r.openedAt)+'\nMeta: '+shortDay(r.dueAt),
   request:[r.title,r.request!==r.title&&r.request].filter(Boolean).join('\n'),
   advance:[r.resolution||(r.done&&'Actividades concluidas: '+r.done.replace(/\n/g,', '))||'Sin resolución documentada',r.pending&&'Por concluir: '+r.pending.replace(/\n/g,', ')].filter(Boolean).join('\n')};
  const cells=PDF_COLUMNS.map(([key,,w])=>wrap(row[key],w-8,40)),height=Math.max(1,...cells.map(c=>c.length))*LEAD+7;
  if(y-height<36)page(false);
  if(i%2)rect(M,y-height,W-2*M,height,'0.95 0.97 0.985');
  let x=M+4;cells.forEach((lines,c)=>{lines.forEach((line,k)=>text(x,y-9.5-k*LEAD,line,SIZE,c===0));x+=PDF_COLUMNS[c][2];});
  y-=height;rect(M,y,W-2*M,.4,'0.8 0.85 0.89');
 });
 if(!rows.length)text(M+4,y-16,'No hay tickets con estos filtros.',9);
 pages.forEach((p,i)=>{cmds=p;text(M,18,'SUDMAR Energy · Service Platform',7,false,'0.34 0.42 0.48');text(W-M-55,18,`Página ${i+1} de ${pages.length}`,7,false,'0.34 0.42 0.48');});
 const logo=atob(SUDMAR_REPORT_LOGO.rgbDeflateBase64),kids=pages.map((_,i)=>6+i*2);
 const objects=['<< /Type /Catalog /Pages 2 0 R >>',`<< /Type /Pages /Count ${pages.length} /Kids [${kids.map(k=>k+' 0 R').join(' ')}] >>`,
  ...['Helvetica','Helvetica-Bold'].map(f=>`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`),
  `<< /Type /XObject /Subtype /Image /Width ${SUDMAR_REPORT_LOGO.width} /Height ${SUDMAR_REPORT_LOGO.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${logo.length} >>\nstream\n${logo}\nendstream`];
 pages.forEach((p,i)=>{const s=p.join('\n');objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Logo 5 0 R >> >> /Contents ${kids[i]+1} 0 R >>`,`<< /Length ${s.length} >>\nstream\n${s}\nendstream`);});
 let pdf='%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';const offsets=[];
 objects.forEach((o,i)=>{offsets.push(pdf.length);pdf+=`${i+1} 0 obj\n${o}\nendobj\n`;});
 const start=pdf.length;
 pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
 return Uint8Array.from(pdf,c=>c.charCodeAt(0));
}
