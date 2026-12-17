// اختبار: (1) المسدّد على الخطة بيتحسب من أي صف سداد مربوط بيها (مش بس source=card-payment-plan)،
//         (2) القسط الجاي لكل خطة يطلع صح، (3) صف الشراء الأصلي ما يتحسبش سداد.
// التشغيل: node tests/installments/plan-paid-and-next.test.js
const assert = require("assert");
const path = require("path");
const src = path.join(__dirname, "../../index.src.html");
const extra = "globalThis.__planApi = { getPlanPaidAmount, getPlanDueRowsPaid, getPlanNextInstallment, computeInstallmentProgress, computeCardInstallmentsInfo };";
const E = require("../forecast/load-engine.js")(src, extra);
const api = globalThis.__planApi;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const r2 = (x) => Math.round(x * 100) / 100;

const card3 = {
  id: 3, bank: "CIB", name: "SWYPE", last4: "6015", subCardLast4: [], limit: 49500,
  openingDebt: 18573.8, openingDebtDate: "2026-11-02", statementDay: 1, dueDay: 10,
  cycleType: "next-month-due", apr: 18,
};

// نفس أرقام خطط سوايب الحقيقية (5 خطط)
const plans = [
  { id: "p-808", cardId: 3, status: "active", note: "تقسيط امازون", months: 3, monthlyAmount: 269.33,
    totalAmount: 808, interestTotal: 0, adminFee: 0, paidAmount: 269.33, startMonth: "ديسمبر", startYear: 2026, enrolledAt: "2026-11-21" },
  { id: "p-699", cardId: 3, status: "active", note: "مشتريات أمازون", months: 3, monthlyAmount: 233.32,
    totalAmount: 699.95, interestTotal: 0, adminFee: 0, paidAmount: 233.32, startMonth: "ديسمبر", startYear: 2026, enrolledAt: "2026-11-24" },
  { id: "p-1059", cardId: 3, status: "active", note: "مشتريات امازون بودة", months: 12, monthlyAmount: 104.3,
    totalAmount: 1059.2, financedTotal: 1059.2, interestTotal: 192.4, interestPct: 2.67, adminFee: 0,
    paidAmount: 104.3, startMonth: "ديسمبر", startYear: 2026, enrolledAt: "2026-11-25" },
  { id: "p-acc1", cardId: 3, status: "active", note: "ACCEPT FOR TECHNOLOGY (1)", months: 6, monthlyAmount: 4422.42,
    totalAmount: 26534.55, interestTotal: 0, adminFee: 0, paidAmount: 22112.1, startMonth: "أغسطس", startYear: 2026, enrolledAt: "2026-07-04" },
  { id: "p-acc2", cardId: 3, status: "active", note: "ACCEPT FOR TECHNOLOGY (2)", months: 6, monthlyAmount: 4884,
    totalAmount: 29304, interestTotal: 0, adminFee: 0, paidAmount: 24420, startMonth: "أغسطس", startYear: 2026, enrolledAt: "2026-07-04" },
];
const mk = (txs = [], pl = plans) => ({ cards: [card3], cardInstallments: pl, transactions: txs, deletedTxIds: [] });

t("القسط الجاي لكل خطة من الخمسة = يناير 2027 بالمبلغ الشهري", () => {
  const expected = { "p-808": 269.33, "p-699": 233.32, "p-1059": 104.3, "p-acc1": 4422.42, "p-acc2": 4884 };
  plans.forEach((p) => {
    const next = api.getPlanNextInstallment(p, card3);
    assert.ok(next, "next missing for " + p.id);
    assert.strictEqual(next.month, "يناير");
    assert.strictEqual(next.year, 2027);
    assert.strictEqual(r2(next.amount), r2(expected[p.id]));
    assert.strictEqual(next.cardLabel, "CIB SWYPE");
  });
});

t("القسط الجاي بيكمل بعد يناير: فبراير للخطتين القصيرتين، ونوفمبر للخطة الطويلة", () => {
  const p1 = { ...plans[0], paidAmount: 538.66 };
  const n1 = api.getPlanNextInstallment(p1, card3);
  assert.strictEqual(n1.month, "فبراير"); assert.strictEqual(n1.year, 2027);
  const p3 = { ...plans[2], paidAmount: 1147.3 };
  const n3 = api.getPlanNextInstallment(p3, card3);
  assert.strictEqual(n3.month, "نوفمبر"); assert.strictEqual(n3.year, 2027);
});

t("الخطة المكتملة مالهاش قسط جاي", () => {
  const done = { ...plans[0], paidAmount: 808 };
  assert.strictEqual(api.getPlanNextInstallment(done, card3), null);
});

t("computeCardInstallmentsInfo بيرجّع nextInstallment والمجموع الشهري = 9,913.37", () => {
  const info = api.computeCardInstallmentsInfo(mk(), card3, new Date("2026-12-17T23:59:59"));
  assert.strictEqual(info.plans.length, 5);
  assert.strictEqual(r2(info.currentMonthly), 9913.37);
  info.plans.forEach((p) => assert.ok(p.nextInstallment, "nextInstallment missing for " + p.id));
});

const paySms = {
  id: "pay-sms-1", status: "paid", type: "expense", amount: 269.33, date: "2026-12-10",
  linkedPlanId: "p-808", linkedCardId: 3, category: "الالتزامات البنكية والتمويلية",
  description: "سداد بطاقة CIB SWYPE من رسالة البنك", source: "sms",
};

t("سداد مربوط بالخطة من مصدر رسالة بنك (sms) بيتحسب مسدّد", () => {
  assert.strictEqual(r2(api.getPlanPaidAmount(plans[0], mk([paySms]))), 269.33);
});

t("السداد المرتبط بيمنع العدّاد من الوقوف: خطة عدّادها صفر وسدادها مسجّل", () => {
  const fresh = { ...plans[0], paidAmount: 0 };
  const prog = api.computeInstallmentProgress(fresh, new Date("2026-12-17T23:59:59"), mk([paySms]));
  assert.strictEqual(r2(prog.paidAmount), 269.33);
  assert.strictEqual(prog.remainingMonths, 2);
});

t("السداد المرتبط ما بيتحسبش مرتين مع العدّاد (max مش جمع)", () => {
  const prog = api.computeInstallmentProgress(plans[0], new Date("2026-12-17T23:59:59"), mk([paySms]));
  assert.strictEqual(r2(prog.paidAmount), 269.33);
});

t("صف الشراء الأصلي ما يتحسبش سداد (حتى لو عليه linkedPlanId)", () => {
  const purchase = {
    id: "buy-1", status: "paid", type: "expense", amount: 808, date: "2026-11-19",
    linkedPlanId: "p-808", linkedCardId: 3, category: "مشتريات أونلاين", source: "sms",
    description: "مشتريات: Amazon Marketpl",
  };
  const purchaseRow = { ...purchase, id: "buy-2", source: "installment-purchase", amount: 808 };
  const data = mk([purchase, purchaseRow]);
  assert.strictEqual(api.getPlanPaidAmount(plans[0], data), 0);
});

t("سداد مش مربوط بالخطة ما يتحسبش عليها", () => {
  const other = {
    id: "pay-other", status: "paid", type: "expense", amount: 500, date: "2026-12-02",
    linkedCardId: 3, category: "الالتزامات البنكية والتمويلية", source: "card-payment-plan",
  };
  assert.strictEqual(api.getPlanPaidAmount(plans[0], mk([other])), 0);
});

t("سداد معلّق ما يتحسبش", () => {
  const pendingPay = {
    id: "pay-pending", status: "pending", type: "expense", amount: 269.33, date: "2027-01-10",
    linkedPlanId: "p-808", linkedCardId: 3, category: "الالتزامات البنكية والتمويلية", source: "card-payment-plan",
  };
  assert.strictEqual(api.getPlanPaidAmount(plans[0], mk([pendingPay])), 0);
});

console.log(`\n${n}/${n} passed`);
