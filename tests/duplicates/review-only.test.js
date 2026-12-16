const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const src = fs.readFileSync(path.join(__dirname, '../../index.src.html'), 'utf8');
const helpers = src.slice(src.indexOf('const duplicateCleanupKey ='), src.indexOf('/* ═══════════════ DUPLICATES CONTENT'));
const engine = new Function(`
 const HANY_TAB_METHOD='hany_tab';
 const isCarryoverMarker=t=>t.hanyEffect==='carryover-marker',isHanySettleTx=t=>t.hanyEffect==='settle',isHanyRefund=t=>t.hanyEffect==='refund';
 const compareTransactions=(a,b)=>b.id.localeCompare(a.id);
 const isMonthClosed=(data,year,month)=>Boolean(data?.closedMonths?.includes(year+'-'+month));
 ${src.slice(src.indexOf('const canonJSON ='), src.indexOf('const sameRow ='))}
 ${helpers}
 return { planDuplicateCleanup, getConfirmedDuplicateCleanupIds };`)();
const { planDuplicateCleanup: plan, getConfirmedDuplicateCleanupIds: confirm } = engine;
const raw = {amount:50,method:'cib_card',category:'Purchases',date:'2026-12-16',year:2026,month:'ديسمبر',type:'expense',status:'paid',source:'sms',smsBank:'CIB',cardLast4:'1234',description:'Sample merchant',smsRef:'ref-1'};
const pair = (a={},b={})=>[{...raw,id:'a',...a},{...raw,id:'b',...b}];
test('incident pattern: old heuristic would discard 50 legitimate lookalikes', () => {
 const groups = Array.from({length:50},(_,i)=>{
   const a=i<33?{sourceRecurringId:`plan-a-${i}`,installmentPlanId:`plan-a-${i}`} :i<43?{linkedTransferId:`transfer-a-${i}`} :{smsRef:undefined, description:`Purchase a ${i}`};
   const b=i<33?{sourceRecurringId:`plan-b-${i}`,installmentPlanId:`plan-b-${i}`} :i<43?{linkedTransferId:`transfer-b-${i}`} :{smsRef:undefined, description:`Purchase b ${i}`};
   return pair({...a,id:`a${i}`,amount:i+1},{...b,id:`b${i}`,amount:i+1});
 });
 const oldKey=t=>[t.amount,t.method,t.category,t.date,t.cardLast4].join('_');
 assert.equal(groups.flat().length-new Set(groups.flat().map(oldKey)).size,50);
 assert.deepEqual(plan(groups.flat(),{}),[]);
});
test('must have same reference, description, status, date, and all other business fields', () => {
 for (const changed of [{smsRef:'other'},{description:'Other purchase'},{status:'pending'},{date:'2026-12-15'},{time:'12:01'},{cardLast4:'8888'},{smsRef:undefined}]) assert.deepEqual(plan(pair({},changed),{}), []);
 assert.deepEqual(plan(pair(),{closedMonths:['2026-ديسمبر']}),[]);
});
test('review keeps one exact copy; stale review never deletes or expands', () => {
 const tx=pair({createdAt:'earlier'},{createdAt:'later'});const groups=plan(tx,{});
 assert.equal(groups[0].keep.id,'b'); assert.deepEqual(confirm(groups,tx,{}),['a']);
 assert.deepEqual(confirm(groups,[...tx,{...tx[0],id:'extra'}],{}),[]);
 assert.deepEqual(confirm(groups,pair({linkedTransferId:'shared'},{linkedTransferId:'shared'}),{}),[]);
 assert.deepEqual(confirm(groups,pair({amount:55}),{}),[]);
});
test('confirmation lists transactions, with audit recording only the checked IDs', () => {
 const panel=src.slice(src.indexOf('const DuplicatesContent ='),src.indexOf('/* ═══════════════ DATA HEALTH CONTENT'));
 assert.match(panel, /تأكيد حذف/);assert.match(panel, /t\.description/);assert.match(panel, /t\.date/);assert.match(panel, /fmt\(t\.amount\)/);assert.match(panel, /rowLabel\(t\)/);
 const handler=src.slice(src.indexOf('const handleDuplicateCleanup ='),src.indexOf('const handleResetPersonalData ='));
 assert.match(handler,/getConfirmedDuplicateCleanupIds/);assert.match(handler,/before: \{ count: ids.length, ids \}/);assert.doesNotMatch(handler,/expandTransferLinks/);
});
