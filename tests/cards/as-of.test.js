const {test}=require('node:test'); const assert=require('node:assert/strict');const fs=require('node:fs'); const path=require('node:path');
const p=path.join(__dirname,'../../index.src.html');const src=fs.readFileSync(p,'utf8');const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+a.length));
const E=require('../forecast/load-engine')(p,slice('const computeCardAvailable =','/* ═══ V90 FIX #4')+'\nconst _projection={computeCardAvailable,computeTotalCardDebtNet};');
const card={id:1,bank:'CIB',name:'Titanium',providerKey:'cib',last4:'1016',limit:10000,openingDebt:3000,openingDebtDate:'2026-11-02',statementDay:10,dueDay:5,statementOverrides:{'2026-12':3000}};
const purchase={id:'expense',date:'2026-12-19',amount:250,status:'paid',type:'expense',method:'cib_card',linkedCardId:1};
const payment={id:'payment',date:'2026-12-20',amount:3000,status:'paid',type:'expense',method:'cib_savings',source:'card-payment-plan',linkedCardId:1};
const data={cards:[card],transactions:[purchase,payment],cardInstallments:[]};
const before=new Date(2026,11,16,12),after=new Date(2026,11,21,12);
test('date-scoped available limit and total debt exclude future approved rows',()=>{
 assert.equal(E.computeProjection.computeCardAvailable(data,card,before),7000);
 assert.equal(E.computeProjection.computeTotalCardDebtNet(data,before),3000);
 assert.equal(E.computeProjection.computeCardAvailable(data,card,after),9750);
 assert.equal(E.computeProjection.computeTotalCardDebtNet(data,after),250);
});
test('the card forecast does not call a statement paid before its recorded payment date',()=>{
 const old=E.computeCardPaymentPrediction(data,card,before);
 assert.equal(old.currentDebt,3000);assert.equal(old.statementBalance,3000);assert.equal(old.paymentsAfterStatement,0);
 const now=E.computeCardPaymentPrediction(data,card,after);
 assert.equal(now.currentDebt,250);assert.equal(now.statementBalance,0);assert.equal(now.paymentsAfterStatement,3000);
});
