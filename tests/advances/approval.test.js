const fs = require('node:fs');
const path = require('node:path');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const src=fs.readFileSync(path.join(__dirname,'../../index.src.html'),'utf8');
const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+a.length));
const defs=[...src.matchAll(/^\s*const (?:ADVANCE_(?:CATEGORY|SETTLE_CATEGORY|UNNAMED)|FOR_OTHERS_CATEGORY) = .*;$/gm)].map(x=>x[0]).join('\n');
const advance = new Function(`const normalizeCategory=x=>x,safeNumber=x=>Number(x)||0,roundMoney=x=>Math.round(x*100)/100,isCarryoverMarker=()=>false; ${defs}\n${slice('const isAdvanceCategory =','const isBankFee =')}\n${slice('const computeAdvances =','const advanceMerchant =')}\nreturn computeAdvances;`)();
const who='مستفيد تجريبي';
const loan={id:'advance',type:'expense',category:'سلف شخصية للغير',date:'2026-12-16',amount:3000,status:'paid',beneficiaryName:who};
const payment={id:'repayment',type:'income',subType:'advance-settle',category:'سداد سلفة',date:'2027-01-05',amount:3000,status:'pending',beneficiaryName:who};
const expected={...payment,id:'expected',subType:'deposit',category:'تحويلات واردة',expectedReceivable:true};
const collection=(entry,deletedTxIds=[])=>advance({transactions:entry?[loan,entry]:[loan],deletedTxIds})[0];
for(const [label,row] of [['settlement entry',payment],['expected income entry',expected]]){
 test(`${label}: pending amount is visible without discounting the running or total balance`,()=>{
   const g=collection(row);assert.equal(g.balance,3000);assert.equal(g.rows[1].balance,3000);assert.equal(g.expectedTotal,3000);assert.equal(g.totalSettlements,0);assert.equal(g.count,1);
 });
 test(`${label}: paid reduces the balance exactly once`,()=>{
   const g=collection({...row,status:'paid'});assert.equal(g.balance,0);assert.equal(g.rows[1].balance,0);assert.equal(g.totalSettlements,3000);assert.equal(g.expectedTotal,0);
 });
 test(`${label}: reopening, deletion, void and cancellation restore the previous balance`,()=>{
   for(const changes of [{status:'pending'},{status:'cancelled'},{status:'rejected'},{status:'void'},{deleted:true}])assert.equal(collection({...row,status:'paid',...changes}).balance,3000);
   assert.equal(collection({...row,status:'paid'},[row.id]).balance,3000);
   assert.equal(collection(null).balance,3000);
 });
}
