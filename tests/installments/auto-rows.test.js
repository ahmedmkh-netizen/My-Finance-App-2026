// اختبار توليد صف القسط المستحق تلقائيًا (source="installment-due").
// التشغيل: node tests/installments/auto-rows.test.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const src = path.join(__dirname, "../../index.src.html");
const text = fs.readFileSync(src, "utf8").replace(/\r\n/g, "\n");
const i = text.indexOf("const materializeInstallmentRows");
const j = text.indexOf("const materializeRecurringItems", i);
const extra = "const sortTransactions = (a) => a;\n" + text.slice(i, j) + "\nglobalThis.__mat = materializeInstallmentRows;";
const E = require("../forecast/load-engine.js")(src, extra);
const mat = globalThis.__mat;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const r2 = (x) => Math.round(x * 100) / 100;

const card2 = { id: 2, bank: "AAIB", name: "Signature", last4: "3391", subCardLast4: [], limit: 100000,
  openingDebt: 13166.13, openingDebtDate: "2026-11-01", statementDay: 1, dueDay: 25, cycleType: "next-month-due", apr: 18 };
const aaib = { id: "plan-aaib-main", status: "active", cardId: 2, months: 6, monthlyAmount: 4379.17, totalAmount: 26275,
  adminFee: 0, paidAmount: 13137.51, startMonth: "سبتمبر", startYear: 2026, note: "تقسيط العربي الأفريقي" };
const mk = (plans, txs = [], mr = {}) => ({ cards: [card2], cardInstallments: plans, transactions: txs, materializedRecurring: mr, deletedTxIds: [] });

t("قبل ميعاد القسط: مفيش صف", () => {
  assert.strictEqual(mat(mk([aaib]), "2026-12-07"), null);
});
t("يوم الاستحقاق: صف معلّق واحد على نفس الكارت، من غير أي أثر على المديونية", () => {
  const d = mk([aaib]);
  const u = mat(d, "2026-12-31");
  assert.ok(u);
  const rows = u.transactions.filter((x) => x.source === "installment-due");
  assert.strictEqual(rows.length, 1);
  const r = rows[0];
  assert.strictEqual(r.status, "pending"); assert.strictEqual(r.amount, 4379.17);
  assert.strictEqual(r.category, "الالتزامات البنكية والتمويلية");
  assert.strictEqual(r.linkedCardId, 2); assert.strictEqual(r.date, "2026-12-31");
  assert.ok(u.materializedRecurring["inst_plan-aaib-main_2026-ديسمبر"]);
  // المديونية قبل/بعد التوليد وقبل/بعد الاعتماد
  const base = r2(E.computeCardDebt(d, card2, "2027-01-15"));
  assert.strictEqual(r2(E.computeCardDebt(u, card2, "2027-01-15")), base);
  const approved = { ...u, transactions: u.transactions.map((x) => x.id === r.id ? { ...x, status: "paid" } : x) };
  assert.strictEqual(r2(E.computeCardDebt(approved, card2, "2027-01-15")), base);
  // الاعتماد بيزوّد المسدّد
  const p = E.computeCardInstallmentsInfo(approved, card2, new Date(2027, 0, 15)).plans[0];
  assert.strictEqual(r2(p.paidAmount), 17516.68); assert.strictEqual(p.remainingMonths, 2);
  // وقبل الاعتماد المسدّد زي ما هو
  const p0 = E.computeCardInstallmentsInfo(u, card2, new Date(2027, 0, 15)).plans[0];
  assert.strictEqual(r2(p0.paidAmount), 13137.51);
});
t("ما بيكررش: تشغيل تاني، أو صف قسط موجود للشهر، أو مفتاح متسجل", () => {
  const u = mat(mk([aaib]), "2026-12-31");
  assert.strictEqual(mat(u, "2026-12-31"), null);
  const ex = [{ id: "x", status: "pending", source: "installment-due", installmentPlanId: "plan-aaib-main", date: "2026-12-30", type: "expense", amount: 1 }];
  assert.strictEqual(mat(mk([aaib], ex), "2026-12-31"), null);
  assert.strictEqual(mat(mk([aaib], [], { "inst_plan-aaib-main_2026-ديسمبر": "deleted" }), "2026-12-31"), null);
  const paidRow = [{ id: "y", status: "paid", source: "card-payment-plan", linkedPlanId: "plan-aaib-main", date: "2026-12-10", type: "expense", amount: 5, linkedCardId: 2 }];
  assert.strictEqual(mat(mk([aaib], paidRow), "2026-12-31"), null);
});
t("chargeDay بيحدد اليوم", () => {
  const u = mat(mk([{ ...aaib, chargeDay: 30 }]), "2026-12-30");
  assert.strictEqual(u.transactions[0].date, "2026-12-30");
  assert.strictEqual(mat(mk([{ ...aaib, chargeDay: 30 }]), "2026-12-29"), null);
});
t("خطة ملغية أو مكتملة أو بيانات نصية", () => {
  assert.strictEqual(mat(mk([{ ...aaib, status: "cancelled" }]), "2026-12-31"), null);
  assert.strictEqual(mat(mk([{ ...aaib, paidAmount: 26275 }]), "2027-06-30"), null);
  const s = { ...aaib, id: "s", months: "6", startYear: "2026", paidAmount: 22112.1, monthlyAmount: 4422.42, totalAmount: 26534.55, startMonth: "أغسطس" };
  const u = mat(mk([s]), "2027-01-31");
  assert.strictEqual(u.transactions[0].date, "2027-01-31"); // 5 مدفوعين من أغسطس: الجاي يناير
  assert.strictEqual(u.transactions[0].amount, 4422.42);
});
t("آخر قسط بيتحدد بالمتبقي", () => {
  const u = mat(mk([{ ...aaib, paidAmount: 26275 - 100 }]), "2027-02-28");
  assert.strictEqual(u.transactions[0].amount, 100);
});
t("الصف المعلّق القديم بيتلغي لما عدّاد الخطة يعدّيه", () => {
  const old = { ...aaib, paidAmount: 8758.34, chargeDay: 30 };
  const u1 = mat(mk([old]), "2026-11-30");
  const stale = u1.transactions.find((x) => x.source === "installment-due");
  assert.strictEqual(stale.date, "2026-11-30"); assert.strictEqual(stale.installmentNo, 3);
  const synced = { ...u1, cardInstallments: [{ ...old, paidAmount: 13137.51, chargeDay: 15 }] };
  const u2 = mat(synced, "2026-12-07");
  const after = u2.transactions.find((x) => x.id === stale.id);
  assert.strictEqual(after.status, "void");
  assert.strictEqual(after.voidReason, "plan-paid-advanced");
  assert.strictEqual(u2.transactions.filter((x) => x.source === "installment-due" && x.status === "pending").length, 0);
  assert.strictEqual(r2(E.computeCardDebt(u2, card2, "2027-01-15")), r2(E.computeCardDebt(synced, card2, "2027-01-15")));
});
t("الصف المعتمد أو اليدوي مش بيتلمس", () => {
  const plan = { ...aaib, paidAmount: 13137.51, chargeDay: 15 };
  const paidRow = [{ id: "p1", status: "paid", source: "installment-due", installmentPlanId: "plan-aaib-main", date: "2026-11-30", type: "expense", amount: 4379.17, linkedCardId: 2, installmentNo: 3 }];
  const manual = [{ id: "m1", status: "pending", source: "manual", installmentPlanId: "plan-aaib-main", date: "2026-11-30", type: "expense", amount: 10, linkedCardId: 2 }];
  assert.strictEqual(mat(mk([plan], paidRow), "2026-12-07"), null);
  assert.strictEqual(mat(mk([plan], manual), "2026-12-07"), null);
});
console.log(n + " tests passed");
