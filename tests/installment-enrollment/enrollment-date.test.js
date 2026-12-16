const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const srcPath = path.join(__dirname, '../../index.src.html');
const src = fs.readFileSync(srcPath, 'utf8');
const helper = src.slice(src.indexOf('const formatInstallmentEnrollmentDate'), src.indexOf('const CardInstallmentsPanel'));
const format = new Function(helper + '\nreturn formatInstallmentEnrollmentDate;')();
const engine = require('../forecast/load-engine')(srcPath);

test('date-only enrollment preserves the bank day and displays DD/MM/YYYY', () => {
  assert.equal(format('2026-11-07'), '07/11/2026');
  assert.equal(format('2024-02-29'), '29/02/2024');
});
test('older plans and invalid dates do not display enrollment', () => {
  for (const value of [undefined, null, '', '2026-11', '2026-02-29', '2026-13-01', '2026-11-07T00:00:00Z']) assert.equal(format(value), '');
});
test('enrollment does not change the month, paid installments, or amount calculations', () => {
  const plan = { id: 'sample', cardId: 1, status: 'active', startMonth: 'ديسمبر', startYear: 2026, totalAmount: 17334, monthlyAmount: 1444.5, months: 12, paidAmount: 1444.5 };
  const data = { transactions: [] };
  const asOf = new Date(2026, 11, 16);
  const before = engine.computeCardInstallmentsInfo({ ...data, cardInstallments: [plan] }, { id: 1 }, asOf);
  const after = engine.computeCardInstallmentsInfo({ ...data, cardInstallments: [{ ...plan, enrolledAt: '2026-11-15' }] }, { id: 1 }, asOf);
  assert.equal(after.plans[0].enrolledAt, '2026-11-15');
  delete after.plans[0].enrolledAt;
  assert.deepEqual(after, before);
});
