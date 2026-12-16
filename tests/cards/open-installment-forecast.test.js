const assert=require('node:assert/strict');const {test}=require('node:test');const fs=require('node:fs');const path=require('node:path');
const src=path.join(__dirname,'../../index.src.html');
const E=require('../forecast/load-engine')(src,'const _projection={readPlanPurchaseIds,planPurchasesInLedger,getPlanChargeDates};');
const round=x=>Math.round(x*100)/100;
const now=new Date(2026,11,16,12);const bankCard=(ext={})=>({id:4,bank:'ADIB Egypt',name:'Tainum',providerKey:'adib',last4:'9982',statementDay:30,dueDay:26,openingDebt:49710,openingDebtDate:'2026-11-02',limit:99000,...ext});
const basePlan=(extra={})=>({id:'p',cardId:4,months:3,startMonth:'نوفمبر',startYear:2026,totalAmount:13831.72,monthlyAmount:4610.57,paidAmount:4610.57,status:'active',...extra});
const buy=(id,amount,date,ext={})=>({id,amount,date,status:'paid',type:'expense',method:'adib_card',linkedCardId:4,...ext});
const pay=(id,amount,date,ext={})=>buy(id,amount,date,{method:'cib_savings',source:'card-payment-plan',...ext});

test('ADIB: November upfront counts once; December bill excludes the January installment',()=>{
 const card=bankCard({openingDebt:58931.15,statementOverrides:{'2026-11':49700.8}});
 const txs=[buy('origin',13831.72,'2026-10-15',{source:'installment-purchase',installmentPlanId:'p'}),pay('upfront',4610.57,'2026-10-20',{linkedPlanId:'p'}),pay('statement-payment',49710,'2026-12-03'),buy('retail',13192.50,'2026-12-12')];
 const result=E.buildCardStatementEngine(card,{cards:[card],cardInstallments:[basePlan()],transactions:txs},now);
 const open=result.openCycle;
 assert.equal(open.statementDateISO,'2026-12-30');assert.equal(open.dueDateISO,'2027-01-26');
 assert.equal(open.installmentsDue,4610.57);assert.equal(round(open.closingBalance),22413.65);
 assert.equal(round(open.unbilledPrincipal),4610.57);assert.equal(round(open.totalDue),17803.08);
 assert.equal(result.currentStatement.totalDue,49700.8);assert.equal(result.currentStatement.effectiveClosingBalance,0);
});

test('SWYPE: links original Amazon purchases; previous bank bill and new installments net the credit only once',()=>{
 const c=bankCard({id:3,bank:'CIB',name:'SWYPE',providerKey:'cib',last4:'6015',dueDay:10,statementDay:1,openingDebt:18657.81,statementOverrides:{'2026-12':9934.54}});
 const plan=(id,amount,monthly,more={})=>basePlan({id,cardId:3,totalAmount:amount,months:3,monthlyAmount:monthly,paidAmount:monthly,startMonth:'ديسمبر',note:'أمازون',...more});
 const a=plan('a',808,269.33,{linkedTxIds:"['buy-a']"});
 const b=plan('b',699.95,233.32,{linkedTxIds:"['buy-b']"});
 const m=plan('m',1059.2,104.30,{months:12,enrolledAt:'2026-11-25',linkedTxIds:'[]'});
 const x=plan('x',26534.55,4422.42,{months:6,startMonth:'أغسطس',paidAmount:22112.1,note:'Accept'});
 const y=plan('y',29304,4884,{months:6,startMonth:'أغسطس',paidAmount:24420,note:'Accept'});
 const t=(id,v,day,ext={})=>buy(id,v,day,{method:'cib_swype',linkedCardId:3,...ext});
 const txs=[t('buy-a',808,'2026-11-19',{description:'Amazon Marketplace',installmentPlanId:'a'}),t('buy-b',699.95,'2026-11-23',{description:'Amazon Retail'}),t('buy-m',1059.2,'2026-11-24',{description:'Amazon Marketplace'}),pay('p',10024.96,'2026-12-02',{linkedCardId:3})];
 const data={cards:[c],transactions:txs,cardInstallments:[a,b,m,x,y]};
 for(const [p,id] of [[a,'buy-a'],[b,'buy-b'],[m,'buy-m']])assert.deepEqual(E.computeProjection.planPurchasesInLedger(p,data,c).map(t=>t.id),[id]);
 const open=E.buildCardStatementEngine(c,data,now).openCycle;
 assert.equal(open.dueDateISO,'2027-01-10');assert.equal(round(open.closingBalance),11200);assert.ok(open.unbilledPrincipal>1000);
 assert.equal(open.estimateBasis,'previous-bank-statement');assert.equal(open.installmentsDue,9913.37);assert.equal(open.totalDue,9822.95);
 assert.equal(E.computeCardPaymentPrediction(data,c,now).nextCycleEstimate,9822.95);
 assert.deepEqual(E.computeProjection.planPurchasesInLedger(m,{...data,transactions:[...txs,{...txs[2],id:'ambiguous'}]},c),[]);
});

test('explicit charge date after closing goes into the next statement only',()=>{
 const c=bankCard({statementDay:10,dueDay:26,openingDebt:2000});
 const p=basePlan({startMonth:'ديسمبر',chargeDay:15,months:2,paidAmount:0,monthlyAmount:1000,totalAmount:2000});
 const tr=buy('origin',2000,'2026-11-20',{source:'sms',installmentPlanId:'p'});
 const data={cards:[c],transactions:[tr],cardInstallments:[p]};
 const dec=E.buildCardStatementEngine(c,data,now).cycles.find(x=>x.cycleKey==='2026-12');
 const jan=E.buildCardStatementEngine(c,data,now).cycles.find(x=>x.cycleKey==='2027-01');
 assert.equal(dec.installmentsDue,0);assert.equal(jan.installmentsDue,1000);
});
