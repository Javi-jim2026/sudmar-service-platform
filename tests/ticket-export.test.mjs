import test from 'node:test';import assert from 'node:assert/strict';
import {ticketExportRows,createTicketsXlsx,createTicketsPdf} from '../prototype/src/ticket-export.js';
const tickets=[{folio:'10',client:'KARENTAL',businessUnit:'PRETTL',title:'Batería & <tablero>',model:'ESE 190',serial:'0012',status:'EN EJECUCIÓN',openedAt:'2026-12-10'},{folio:'11',client:'PRETTL',businessUnit:'PRETTL',status:'POR CLASIFICAR',legacyStatus:'COBRANZA'}];
const tasks=[{ticketFolio:'10',title:'Enviar cotización',status:'EN EJECUCIÓN',statusGroup:'ABIERTA'},{ticketFolio:'10',title:'Visita',status:'COMPLETADA',statusGroup:'CERRADA'}];
const latin=b=>Buffer.from(b).toString('latin1');
test('exporta actividades pendientes, concluidas y estado histórico',()=>{
 const rows=ticketExportRows(tickets,tasks);
 assert.equal(rows[0].pending,'Enviar cotización');assert.equal(rows[0].done,'Visita');assert.equal(rows[1].status,'COBRANZA');
});
test('Excel y PDF tienen formato válido y protegen caracteres especiales',()=>{
 const rows=ticketExportRows(tickets,tasks),xlsx=createTicketsXlsx(rows),pdf=latin(createTicketsPdf(rows,{filters:'Unidad: PRETTL',generated:'hoy'}));
 assert.equal(latin(xlsx.slice(0,4)),'PK\x03\x04');assert.match(Buffer.from(xlsx).toString('utf8'),/Batería &amp; &lt;tablero&gt;/);
 assert.ok(pdf.startsWith('%PDF-1.4'));assert.match(pdf,/REPORTE DE TICKETS/);assert.match(pdf,/KARENTAL/);
});
test('sin tickets sigue generando archivos',()=>{assert.ok(createTicketsXlsx([]).length>500);assert.ok(createTicketsPdf([]).length>500);});
test('filtra por categoría de servicio, incluidos los tickets sin categoría',async()=>{
 const {filterTickets,blankFilters}=await import('../prototype/src/core.js');
 const list=[{folio:'1',serviceCategory:'Garantía'},{folio:'2',serviceCategory:'Almacén fiscal'},{folio:'3',serviceCategory:''}];
 const run=value=>filterTickets(list,{...blankFilters(),serviceCategory:value},'2026-12-30').map(t=>t.folio).join();
 assert.equal(run(['Garantía']),'1');assert.equal(run(['Garantía','__EMPTY__']),'1,3');assert.equal(run(''),'1,2,3');
});
