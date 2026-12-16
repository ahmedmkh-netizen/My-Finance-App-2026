const {test}=require('node:test');const assert=require('node:assert/strict');const path=require('node:path');
const E=require('../projection/load-projection')(path.join(__dirname,'../../index.src.html'));
const date=(yy,mm,dd)=>new Date(yy,mm-1,dd,23,59,59,999);
const now=date(2026,12,16);
const data=(over={})=>({recurringItems:[{id:'future-plan',title:'قسط تجريبي',type:'income',active:true,startMonth:'2027-02',endMonth:'2027-04',amount:935,day:5,...over}]});
test('does not report planned receipts before their start month',()=>{
 const [r]=E.computeReceivables(data(),now,now);assert.equal(r.count,3);assert.equal(r.amount,2805);assert.equal(r.last,'2027-04');assert.equal(r.dueCount,0);
});
test('prediction does not count early receipts in cash-flow horizon',()=>{
 const [jan]=E.computeReceivables(data(),date(2027,1,31),now);assert.equal(jan.amount,2805);assert.equal(jan.dueAmount,0);
 const [feb]=E.computeReceivables(data(),date(2027,2,28),now);assert.equal(feb.dueAmount,935);assert.equal(feb.amount,1870);
});
test('old records without a start date still count from the current month; invalid end is ignored',()=>{
 const [r]=E.computeReceivables(data({startMonth:undefined}),now,now);assert.equal(r.amount,3740);
 assert.deepEqual(E.computeReceivables(data({endMonth:'2027-13'}),now,now),[]);
 assert.deepEqual(E.computeReceivables(data({startMonth:'2027-05'}),now,now),[]);
});
