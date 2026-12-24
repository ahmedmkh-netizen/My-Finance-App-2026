const {test}=require('node:test');const assert=require('node:assert/strict');const path=require('node:path');
const E=require('../projection/load-projection')(path.join(__dirname,'../../index.src.html'));
const date=(yy,mm,dd)=>new Date(yy,mm-1,dd,23,59,59,999);
const now=date(2026,12,16);
const item=(over={})=>({id:'future-plan',title:'قسط تجريبي',type:'income',active:true,startMonth:'2027-02',endMonth:'2027-04',amount:935,day:5,...over});
const paidRow=(over={})=>({id:'rec-future-plan-2027-فبراير',type:'income',status:'paid',amount:935,sourceRecurringId:'future-plan',year:2027,month:'فبراير',date:'2026-12-16',...over});
const data=(rows=[],over={})=>({recurringItems:[item(over)],transactions:rows});

test('القسط المتحصّل مقدماً مايتعدّش ضمن الباقي',()=>{
  const [r]=E.computeReceivables(data([paidRow()]),now,now);
  assert.equal(r.count,2);
  assert.equal(r.amount,1870);
  assert.equal(r.last,'2027-04');
});

test('القسط المتحصّل بأي ترتيب (فبراير ومارس) بيتشال من العد',()=>{
  const rows=[paidRow(),paidRow({id:'rec-future-plan-2027-مارس',month:'مارس'})];
  const [r]=E.computeReceivables(data(rows),now,now);
  assert.equal(r.count,1);
  assert.equal(r.amount,935);
  assert.equal(r.last,'2027-04');
});

test('صف غير مدفوع مايشيلش القسط من الباقي',()=>{
  const rows=[paidRow({status:'pending'})];
  const [r]=E.computeReceivables(data(rows),now,now);
  assert.equal(r.count,3);
  assert.equal(r.amount,2805);
});

test('صف مدفوع لشهر برّه الخطة مايأثرش على العد',()=>{
  const rows=[paidRow({id:'rec-future-plan-2027-يونيو',month:'يونيو'})];
  const [r]=E.computeReceivables(data(rows),now,now);
  assert.equal(r.count,3);
});

test('بدون صفوف مدفوعة السلوك زي الأول',()=>{
  const [r]=E.computeReceivables(data(),now,now);
  assert.equal(r.count,3);
  assert.equal(r.last,'2027-04');
});
