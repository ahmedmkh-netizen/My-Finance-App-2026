// يختبر إن «التنبؤ بالسداد» بيخصم رصيد الكارت الدائن (دفعات بعد إصدار الكشف زيادة عن إجماليه)
// من المبلغ المطلوب الشهر الجاي، عشان الرقم يطابق الجدول والحركات.
// التشغيل: node tests/prediction-credit/prediction-credit.test.js
const assert = require("assert");
const path = require("path");
const E = require("../projection/load-projection.js")(path.join(__dirname, "../../index.src.html"));
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const r2 = (x) => Math.round(x * 100) / 100;
const asOf = new Date(2026, 11, 14, 12, 0, 0);

const card = { id: 2, bank: "AAIB", name: "Signature", last4: "3391", subCardLast4: [], limit: 100000,
  openingDebt: 13166.13, openingDebtDate: "2026-11-01", openingDate: "2026-11-01",
  statementDay: 1, dueDay: 25, cycleType: "next-month-due", apr: 18, lateFeeAmount: 0,
  statementOverrides: { "2026-12": 4207.79 } };
const plan = { id: "plan-aaib-main", status: "active", cardId: 2, months: 6, monthlyAmount: 4379.17,
  totalAmount: 26275, adminFee: 0, paidAmount: 13137.51, startMonth: "سبتمبر", startYear: 2026 };
const pay = (id, amount, date) => ({ id, status: "paid", type: "expense", amount, date, method: "aaib_savings",
  linkedCardId: 2, category: "الالتزامات البنكية والتمويلية" });
const mk = (txs) => ({ cards: [card], cardInstallments: [plan], transactions: txs });

t("الكشف مسدد بالكامل + دفعة زيادة 29.13: التنبؤ = قسط الشهر الجاي − الرصيد الدائن", () => {
  const data = mk([pay("p1", 4207.79, "2026-12-05"), pay("p2", 29.13, "2026-12-14")]);
  const pr = E.computeCardPaymentPrediction(data, card, asOf);
  assert.strictEqual(r2(pr.statementCredit), 29.13, "credit = 29.13");
  assert.strictEqual(r2(pr.totalMandatory), r2(4379.17 - 29.13), "due = installment total minus credit");
  assert.strictEqual(r2(pr.minPayment), r2(pr.totalMandatory), "min payment follows the same number");
  assert.strictEqual(r2(pr.installmentsThisMonth), 4379.17, "installments this month stay unchanged");
});

t("من غير دفعة زيادة: مفيش رصيد دائن والتنبؤ = قسط الشهر الجاي زي ما هو", () => {
  const data = mk([pay("p1", 4207.79, "2026-12-05")]);
  const pr = E.computeCardPaymentPrediction(data, card, asOf);
  assert.strictEqual(r2(pr.statementCredit), 0, "no credit");
  assert.strictEqual(r2(pr.totalMandatory), 4379.17, "full installment total");
});

t("الكشف لسه مش مسدد: التنبؤ بيخصم الدفعات من الكشف نفسه (سلوك زي ما هو)", () => {
  const data = mk([pay("p1", 1000, "2026-12-05")]);
  const pr = E.computeCardPaymentPrediction(data, card, asOf);
  assert.strictEqual(r2(pr.statementCredit), 0, "no credit while the statement is open");
  assert.strictEqual(r2(pr.totalMandatory), r2(4207.79 - 1000), "remaining statement balance");
});

t("دفعة زيادة أكبر من القسط: التنبؤ مابينزلش تحت الصفر", () => {
  const data = mk([pay("p1", 4207.79, "2026-12-05"), pay("p2", 5000, "2026-12-14")]);
  const pr = E.computeCardPaymentPrediction(data, card, asOf);
  assert.strictEqual(r2(pr.statementCredit), 5000, "credit is the full overpayment");
  assert.strictEqual(pr.totalMandatory, 0, "never negative");
});

console.log("\n" + n + " passed");
