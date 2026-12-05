// اختبار عدّاد الأقساط المتبقية في خطط التقسيط: العدد لازم يطابق المبلغ المتبقي.
// التشغيل: node tests/installments/remaining-count.test.js
const assert = require("assert");
const path = require("path");
const E = require("../forecast/load-engine.js")(path.join(__dirname, "../../index.src.html"));
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

const card1 = { id: 1, bank: "CIB", name: "Titanium", last4: "1016", subCardLast4: [], limit: 100500,
  openingDebt: 0, openingDebtDate: "2026-11-02", statementDay: 10, dueDay: 5, cycleType: "next-month-due", apr: 18 };
const card2 = { id: 2, bank: "AAIB", name: "Signature", last4: "3391", subCardLast4: [], limit: 100000,
  openingDebt: 0, openingDebtDate: "2026-11-01", statementDay: 1, dueDay: 25, cycleType: "next-month-due", apr: 18 };
const asOf = new Date(2026, 11, 5, 12, 0, 0);

const plan = (o) => ({ status: "active", adminFee: 0, adminFeePct: 0, isNewPurchase: false, linkedTxIds: [], ...o });

t("خطة فيها دفعة مقدمة قبل بداية الشهر: العدد يبقى 8 مش 5 (AIR GROUP)", () => {
  const p = plan({ id: "p1", cardId: 1, months: 12, monthlyAmount: 3795.83, totalAmount: 45550,
    paidAmount: 15183.32, startMonth: "سبتمبر", startYear: 2026 });
  const data = { cards: [card1], cardInstallments: [p], transactions: [
    { id: "adv", status: "paid", type: "expense", amount: 11387.49, date: "2026-08-20",
      method: "cib_savings", source: "card-payment-plan", linkedPlanId: "p1", linkedCardId: 1 }] };
  const info = E.computeCardInstallmentsInfo(data, card1, asOf);
  const r = info.plans[0];
  assert.strictEqual(Math.round(r.remainingAmount * 100) / 100, 30366.68);
  assert.strictEqual(r.remainingMonths, 8);
});

t("خطة متأخرة في السداد: العدد يتبع المبلغ (AAIB 4 من 6)", () => {
  const p = plan({ id: "p2", cardId: 2, months: 6, monthlyAmount: 4379.17, totalAmount: 26275,
    paidAmount: 8758.34, startMonth: "سبتمبر", startYear: 2026 });
  const data = { cards: [card2], cardInstallments: [p], transactions: [] };
  const r = E.computeCardInstallmentsInfo(data, card2, asOf).plans[0];
  assert.strictEqual(Math.round(r.remainingAmount * 100) / 100, 17516.66);
  assert.strictEqual(r.remainingMonths, 4);
});

t("خطة ماشية على الجدول: العدد زي ما هو (DUBAIPHONE 22 من 24)", () => {
  const p = plan({ id: "p3", cardId: 1, months: 24, monthlyAmount: 935.16, totalAmount: 22444,
    paidAmount: 1870.32, startMonth: "نوفمبر", startYear: 2026 });
  const data = { cards: [card1], cardInstallments: [p], transactions: [] };
  const r = E.computeCardInstallmentsInfo(data, card1, asOf).plans[0];
  assert.strictEqual(r.remainingMonths, 22);
});

t("خطة لسه ما بدأتش: العدد = كل الشهور (12 من 12)", () => {
  const p = plan({ id: "p4", cardId: 1, months: 12, monthlyAmount: 1444.5, totalAmount: 17334,
    paidAmount: 0, startMonth: "يناير", startYear: 2027 });
  const data = { cards: [card1], cardInstallments: [p], transactions: [] };
  const r = E.computeCardInstallmentsInfo(data, card1, asOf).plans[0];
  assert.strictEqual(r.remainingMonths, 12);
});

t("في كل الحالات: العدد × القسط يساوي المبلغ المتبقي (فرق أقل من قرشين)", () => {
  const plans = [
    plan({ id: "a", cardId: 1, months: 12, monthlyAmount: 3795.83, totalAmount: 45550, paidAmount: 15183.32, startMonth: "سبتمبر", startYear: 2026 }),
    plan({ id: "b", cardId: 1, months: 24, monthlyAmount: 935.16, totalAmount: 22444, paidAmount: 1870.32, startMonth: "نوفمبر", startYear: 2026 }),
    plan({ id: "c", cardId: 1, months: 3, monthlyAmount: 4610.57, totalAmount: 13831.72, paidAmount: 4610.57, startMonth: "نوفمبر", startYear: 2026 }),
  ];
  const data = { cards: [card1], cardInstallments: plans, transactions: [
    { id: "adv1", status: "paid", type: "expense", amount: 11387.49, date: "2026-08-20",
      method: "cib_savings", source: "card-payment-plan", linkedPlanId: "a", linkedCardId: 1 },
    { id: "adv2", status: "paid", type: "expense", amount: 4610.57, date: "2026-10-20",
      method: "cib_savings", source: "card-payment-plan", linkedPlanId: "c", linkedCardId: 1 }] };
  const info = E.computeCardInstallmentsInfo(data, card1, asOf);
  for (const r of info.plans) {
    const implied = r.remainingMonths * r.monthlyAmount;
    assert.ok(Math.abs(implied - r.remainingAmount) <= 2,
      `${r.id}: العدد ${r.remainingMonths} × ${r.monthlyAmount} = ${implied} مقابل متبقي ${r.remainingAmount}`);
  }
});

console.log(`\n${n} اختبار نجح`);
