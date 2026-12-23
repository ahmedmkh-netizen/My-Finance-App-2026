const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

/* «مشتريات للغير» بقت بتتحسب على المستفيد زي «سلف شخصية للغير»، والسدادات مابقتش إيراد.
   التشغيل: node --test tests/advances/for-others.test.js */
const src = fs.readFileSync(path.join(__dirname, '../../index.src.html'), 'utf8').replace(/\r\n/g, '\n');
const slice = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a) + a.length));

const consts = [...src.matchAll(/^\s*const (ADVANCE_CATEGORY|ADVANCE_SETTLE_CATEGORY|FOR_OTHERS_CATEGORY|ADVANCE_UNNAMED) = .*;$/gm)]
  .map((x) => x[0])
  .join('\n');
const helpers = slice('const isAdvanceCategory =', 'const isBankFee =');
const advance = new Function(
  `const normalizeCategory=x=>x,safeNumber=x=>Number(x)||0,roundMoney=x=>Math.round(x*100)/100,isCarryoverMarker=()=>false;\n${consts}\n${helpers}\n${slice('const computeAdvances =', 'const advanceMerchant =')}\nreturn { computeAdvances, countsAsReportIncome, isAdvanceTx, isForOthersPurchaseTx };`,
)();

const who = 'م. سيد دسوقى';
const forOthers = { id: 'buy', type: 'expense', category: 'مشتريات للغير', date: '2026-12-23', amount: 1648, status: 'paid', beneficiaryName: who, method: 'adib_card' };
const settle = { id: 'pay', type: 'income', subType: 'advance-settle', category: 'سداد سلفة', date: '2026-12-23', amount: 1650, status: 'paid', beneficiaryName: who, method: 'cib_savings' };
const loan = { id: 'loan', type: 'expense', category: 'سلف شخصية للغير', date: '2026-12-16', amount: 3000, status: 'paid', beneficiaryName: who, method: 'cash' };
const group = (rows) => advance.computeAdvances({ transactions: rows });

test('«مشتريات للغير» مع اسم مستفيد بتظهر على حسابه كشراء', () => {
  const g = group([forOthers]);
  assert.equal(g.length, 1);
  assert.equal(g[0].name, who);
  assert.equal(g[0].balance, 1648);
  assert.equal(g[0].count, 1);
});

test('سداد 1,650 مقابل شراء 1,648 بيخلي الرصيد −2.00 (الفرق ظاهر)', () => {
  const g = group([forOthers, settle])[0];
  assert.equal(g.totalPurchases, 1648);
  assert.equal(g.totalSettlements, 1650);
  assert.equal(g.balance, -2);
});

test('صف «مشتريات للغير» من غير اسم مستفيد مابيتحسبش على حد (البيانات القديمة ماتتغيرش)', () => {
  const orphan = { ...forOthers, id: 'orphan', beneficiaryName: undefined };
  assert.equal(group([orphan]).length, 0);
  assert.equal(advance.isForOthersPurchaseTx(orphan), false);
  assert.equal(advance.isForOthersPurchaseTx({ ...orphan, beneficiaryName: '  ' }), false);
});

test('السلوك القديم لـ«سلف شخصية للغير» زي ما هو', () => {
  assert.equal(group([loan])[0].balance, 3000);
  assert.equal(group([loan, { ...settle, amount: 3000 }])[0].balance, 0);
  assert.equal(group([loan, { ...settle, amount: 3000, status: 'pending' }])[0].balance, 3000);
});

test('السداد مايتحسبش إيراد في التقرير، والدخل العادي بيتحسب', () => {
  assert.equal(advance.countsAsReportIncome(settle), false);
  assert.equal(advance.countsAsReportIncome({ ...settle, category: 'تحويلات واردة', subType: 'deposit' }), true);
  assert.equal(advance.countsAsReportIncome({ ...settle, status: 'pending' }), false);
  assert.equal(advance.countsAsReportIncome({ ...forOthers }), false, 'المصروف مش دخل');
});

test('مبلغ الشراء نفسه مايتغيرش — الحساب بس', () => {
  const g = group([forOthers, settle])[0];
  assert.equal(g.rows[0].tx.amount, 1648);
  assert.equal(g.rows[1].tx.amount, 1650);
});
