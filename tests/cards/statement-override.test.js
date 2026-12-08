// اختبار مبلغ كشف البنك لكل دورة (card.statementOverrides).
// التشغيل: node tests/cards/statement-override.test.js
const assert = require("assert");
const path = require("path");
const E = require("../projection/load-projection.js")(path.join(__dirname, "../../index.src.html"));
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const r2 = (x) => Math.round(x * 100) / 100;
const asOf = new Date(2026, 11, 7, 12, 0, 0);

const card = (o = {}) => ({ id: 3, bank: "CIB", name: "SWYPE", last4: "6015", subCardLast4: [], limit: 49500,
  openingDebt: 18573.8, openingDebtDate: "2026-11-02", openingDate: "2026-11-02",
  statementDay: 1, dueDay: 10, cycleType: "next-month-due", apr: 18, lateFeeAmount: 0, ...o });

const purchases = [
  { id: "p1", status: "paid", type: "expense", amount: 808, date: "2026-11-19", method: "cib_swype", linkedCardId: 3, category: "مشتريات أونلاين" },
  { id: "p2", status: "paid", type: "expense", amount: 699.95, date: "2026-11-23", method: "cib_swype", linkedCardId: 3, category: "مشتريات أونلاين" },
  { id: "p3", status: "paid", type: "expense", amount: 5.6, date: "2026-11-24", method: "cib_swype", linkedCardId: 3, category: "مشتريات أونلاين" },
  { id: "p4", status: "paid", type: "expense", amount: 1059.2, date: "2026-11-24", method: "cib_swype", linkedCardId: 3, category: "الملابس والمستلزمات الشخصية" },
  { id: "p5", status: "paid", type: "expense", amount: 21.18, date: "2026-11-25", method: "cib_swype", linkedCardId: 3, category: "رسوم بنكية شهرية" },
  { id: "p6", status: "paid", type: "expense", amount: 29, date: "2026-11-28", method: "cib_swype", linkedCardId: 3, category: "محافظ الكترونية" },
];
const pays = [
  { id: "s1", status: "paid", type: "expense", amount: 9930.07, date: "2026-12-02", method: "cib_savings",
    linkedCardId: 3, category: "الالتزامات البنكية والتمويلية", source: "card-payment-plan" },
  { id: "s2", status: "paid", type: "expense", amount: 59.75, date: "2026-12-04", method: "cib_savings",
    linkedCardId: 3, category: "الالتزامات البنكية والتمويلية", source: "card-payment-plan" },
];
const mk = (c, txs) => ({ cards: [c], cardInstallments: [], transactions: txs });

t("من غير الحقل: المحرك زي ما هو (تقدير) والتنبؤ بيوري الباقي", () => {
  const c = card(), data = mk(c, [...purchases, ...pays]);
  const st = E.buildCardStatementEngine(c, data, asOf);
  const cy = st.cycles.find((x) => x.cycleKey === "2026-12");
  assert.strictEqual(r2(cy.totalDue), 21196.73);
  assert.strictEqual(cy.statementOverride, null);
  const pr = E.computeCardPaymentPrediction(data, c, asOf);
  assert.strictEqual(r2(pr.statementBalance), 11206.91);
});

t("بمبلغ البنك: الكشف 9,934.54 والسدادات 9,989.82 يبقى مفيش مستحق", () => {
  const c = card({ statementOverrides: { "2026-12": 9934.54 } }), data = mk(c, [...purchases, ...pays]);
  const st = E.buildCardStatementEngine(c, data, asOf);
  const cy = st.cycles.find((x) => x.cycleKey === "2026-12");
  assert.strictEqual(r2(cy.totalDue), 9934.54);
  assert.strictEqual(cy.statementOverride, 9934.54);
  assert.strictEqual(cy.isPaid, true);
  assert.strictEqual(r2(cy.effectiveClosingBalance), 0);
  assert.ok(cy.minDue <= cy.totalDue + 0.005); // الحد الأدنى المحسوب مينفعش يعدي الإجمالي
  const pr = E.computeCardPaymentPrediction(data, c, asOf);
  assert.strictEqual(r2(pr.statementBalance), 0);
  assert.strictEqual(r2(pr.totalMandatory), 0);
  assert.strictEqual(r2(pr.minPayment), 0);
  assert.strictEqual(pr.urgency !== "urgent", true);
});

t("الحد الأدنى من البنك بيتحفظ زي ما هو", () => {
  const c = card({ statementOverrides: { "2026-12": { total: 9934.54, min: 9914.41 } } }), data = mk(c, [...purchases, ...pays]);
  const cy = E.buildCardStatementEngine(c, data, asOf).cycles.find((x) => x.cycleKey === "2026-12");
  assert.strictEqual(r2(cy.minDue), 9914.41);
  assert.strictEqual(r2(cy.totalDue), 9934.54);
});

t("قيمة غلط أو دورة تانية: يرجع للتقدير", () => {
  const bad = card({ statementOverrides: { "2026-12": "abc" } });
  const cy1 = E.buildCardStatementEngine(bad, mk(bad, purchases), asOf).cycles.find((x) => x.cycleKey === "2026-12");
  assert.strictEqual(cy1.statementOverride, null);
  assert.strictEqual(r2(cy1.totalDue), 21196.73);
  const other = card({ statementOverrides: { "2026-11": 9267.35 } });
  const cy2 = E.buildCardStatementEngine(other, mk(other, purchases), asOf).cycles.find((x) => x.cycleKey === "2026-12");
  assert.strictEqual(cy2.statementOverride, null);
});

t("الحقل مش بيغيّر مديونية الكارت", () => {
  const c1 = card(), c2 = card({ statementOverrides: { "2026-12": 9934.54 } });
  const d1 = mk(c1, [...purchases, ...pays]), d2 = mk(c2, [...purchases, ...pays]);
  assert.strictEqual(r2(E.computeCardDebt(d1, c1, "2026-12-07")), r2(E.computeCardDebt(d2, c2, "2026-12-07")));
});
t("الرصيد المتبقي = صافي بعد خصم القسط والرصيد الدائن (تعريف مثبت)", () => {
  const est = card(), over = card({ statementOverrides: { "2026-12": 9934.54 } });
  for (const c of [est, over]) {
    const st = E.buildCardStatementEngine(c, mk(c, [...purchases, ...pays]), asOf);
    for (const cy of st.cycles) {
      assert.strictEqual(r2(cy.effectiveClosingBalance), r2(Math.max(0, cy.totalDue - cy.paymentsAfterStatement)));
    }
    const open = st.cycles.find((x) => !x.isPaid && x.effectiveClosingBalance > 0);
    if (open) assert.strictEqual(r2(open.effectiveClosingBalance), r2(Math.max(0, open.totalDue - open.paymentsAfterStatement)));
    if (open) assert.ok(open.paymentsAfterStatement <= open.totalDue + 0.01);
  }
});

t("زيادة السداد عن الكشف: الرصيد صفر والزيادة رصيد دائن", () => {
  const c = card({ statementOverrides: { "2026-12": 500 } });
  const st = E.buildCardStatementEngine(c, mk(c, [...purchases, ...pays]), asOf);
  const cy = st.cycles.find((x) => x.cycleKey === "2026-12");
  assert.strictEqual(r2(cy.effectiveClosingBalance), 0);
  assert.ok(r2(cy.creditOut) > 0);
});

const payTx = (id, amount, date) => ({ id, status: "paid", type: "expense", amount, date,
  method: "cib_savings", category: "الالتزامات البنكية والتمويلية", linkedCardId: 3 });
const asOf16 = new Date(2026, 11, 16, 12, 0, 0);

// مقياس الأثر الحقيقي = المديونية (computeCardDebt)، مش مجموع «الباقي» عبر الدورات
// لأن كل دورة بتحتوي على اللي قبلها.
t("الدفعة قبل الكشف: الأثر على المديونية = مبلغ الدفعة مرة واحدة (مش الضعف)", () => {
  const c = card();
  const base = mk(c, [...purchases, ...pays]);
  const paid = mk(c, [...purchases, ...pays, payTx("x1", 3000, "2026-12-05")]);
  const d1 = E.computeCardDebt(base, c, "2026-12-16");
  const d2 = E.computeCardDebt(paid, c, "2026-12-16");
  assert.strictEqual(r2(d1 - d2), 3000);
  const cy = E.buildCardStatementEngine(c, paid, asOf16).cycles.find((x) => x.cycleKey === "2026-12");
  assert.ok(cy.paymentsAfterStatement <= cy.totalDue + 0.01);
});

t("الدفعة بعد الكشف أكبر من مبلغه: الأثر = مبلغ الدفعة مرة واحدة، والزيادة متتخصمش تاني كرصيد", () => {
  const c = card();
  const base = mk(c, [...purchases, ...pays]);
  const paid = mk(c, [...purchases, ...pays, payTx("x2", 12000, "2026-12-15")]);
  const d1 = E.computeCardDebt(base, c, "2026-12-16");
  const d2 = E.computeCardDebt(paid, c, "2026-12-16");
  assert.strictEqual(r2(d1 - d2), 12000);
  const s1 = E.buildCardStatementEngine(c, paid, asOf16);
  const cy = s1.cycles.find((x) => x.cycleKey === "2026-12");
  assert.strictEqual(cy.isPaid, true);
  assert.strictEqual(r2(cy.paymentsAfterStatement), r2(cy.totalDue));
  assert.strictEqual(r2(cy.creditOut), r2(9989.82 + 12000 - cy.totalDue));
  const next = s1.cycles.find((x) => x.cycleKey === "2027-01");
  assert.strictEqual(next.paymentsAfterStatement, 0);
  assert.strictEqual(r2(next.effectiveClosingBalance), r2(next.totalDue));
});

console.log(n + " tests passed");
