// اختبار interestStartMonth: بداية جدول الفايدة لوحده، من غير ما يلمس جدول الأقساط.
// التشغيل: node tests/installments/interest-start.test.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const src = path.join(__dirname, "../../index.src.html");
const text = fs.readFileSync(src, "utf8").replace(/\r\n/g, "\n");
const i = text.indexOf("const materializeInterestRows");
const j = text.indexOf("const materializeRecurringItems", i);
const extra = "const sortTransactions = (a) => a;\nconst KIND = { FINANCIAL: \"financial\" };\n" + text.slice(i, j) + "\nglobalThis.__mat = materializeInterestRows;";
const E = require("../forecast/load-engine.js")(src, extra);
const mat = globalThis.__mat;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

const card3 = { id: 3, bank: "CIB", name: "SWYPE", last4: "6015", subCardLast4: [], limit: 49500,
  openingDebt: 18573.8, openingDebtDate: "2026-11-02", statementDay: 1, dueDay: 10, cycleType: "next-month-due", apr: 18 };
const plan = { id: "p1", status: "active", cardId: 3, months: 12, monthlyAmount: 104.3, totalAmount: 1059.2, adminFee: 0,
  interestPct: 2.67, interestPeriod: "monthly", interestTotal: 192.4, actualInstallment: 104.3,
  startMonth: "ديسمبر", startYear: 2026, note: "امازون" };
const mk = (p, txs = []) => ({ cards: [card3], cardInstallments: [p], transactions: txs, materializedRecurring: {}, deletedTxIds: [] });
const rows = (u) => (u ? u.transactions.filter((x) => x.source === "installment-interest") : []);

t("من غير الحقل: السلوك زي ما هو، الصف الأول 31/12", () => {
  const r = rows(mat(mk(plan), "2026-12-31"));
  assert.strictEqual(r.length, 1); assert.strictEqual(r[0].date, "2026-12-31"); assert.strictEqual(r[0].installmentNo, 1);
});
t("interestStartMonth = نوفمبر: الصف الأول 30/11 والتاني 31/12", () => {
  const p = { ...plan, interestStartMonth: "نوفمبر", interestStartYear: 2026 };
  const r = rows(mat(mk(p), "2026-12-31")).sort((a, b) => a.installmentNo - b.installmentNo);
  assert.deepStrictEqual(r.map((x) => [x.installmentNo, x.date]), [[1, "2026-11-30"], [2, "2026-12-31"]]);
  assert.strictEqual(r[1].amount, 26.21);
});
t("صف يدوي «فايدة» 30/11 بيمنع صف نوفمبر المتولد، والتاني 31/12 بيطلع 26.21 مش 28.24", () => {
  const manual = [{ id: "m", status: "paid", type: "expense", amount: 28.23, date: "2026-11-30", linkedCardId: 3,
    description: "فايدة قسط امازون (Month.Interest)", category: "رسوم بنكية شهرية", source: "manual" }];
  const p = { ...plan, interestStartMonth: "نوفمبر", interestStartYear: 2026 };
  const r = rows(mat(mk(p, manual), "2026-12-31"));
  assert.strictEqual(r.length, 1); assert.strictEqual(r[0].date, "2026-12-31"); assert.strictEqual(r[0].amount, 26.21);
  assert.strictEqual(r[0].installmentNo, 2);
});
t("إجمالي الجدول 12 صف ≈ 192.40 وآخر صف 31/10/2027", () => {
  const p = { ...plan, interestStartMonth: "نوفمبر", interestStartYear: 2026 };
  const u = mat(mk(p), "2027-12-31");
  const r = rows(u);
  assert.strictEqual(r.length, 12);
  assert.ok(Math.abs(r.reduce((s, x) => s + x.amount, 0) - 192.4) < 0.05);
  assert.strictEqual(r.map((x) => x.date).sort().pop(), "2027-10-31");
});
t("جدول الأقساط ما بيتأثرش: computeCardInstallmentsInfo نفسها بالحقل وبدونه", () => {
  const info = (p) => E.computeCardInstallmentsInfo(mk(p), card3, new Date(2026, 11, 9)).plans[0];
  const a = info(plan), b = info({ ...plan, interestStartMonth: "نوفمبر", interestStartYear: 2026 });
  for (const k of ["monthsElapsed", "dueAmount", "remainingAmount", "remainingMonths", "paidAmount", "progressPct", "monthlyAmount", "effMonths"]) {
    assert.strictEqual(b[k], a[k], k);
  }
});
t("قيمة غلط أو سنة ناقصة: يرجع لشهر بداية الخطة", () => {
  for (const extra of [{ interestStartMonth: "xx", interestStartYear: 2026 }, { interestStartMonth: "نوفمبر" }]) {
    const r = rows(mat(mk({ ...plan, ...extra }), "2026-12-31"));
    assert.strictEqual(r[0].date, "2026-12-31");
  }
});
console.log(n + " tests passed");
