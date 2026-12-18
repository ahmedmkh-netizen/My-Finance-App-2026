// الصفوف الملغية (void) ماينفعش تتحسب في شاشة الحركات ولا كشف الفئة ولا ملخص الفئات.
// الحادثة: بيبسي 45 اتسجل مرتين (صف ملغي + صف تطبيق العيلة) فظهر مرتين في شاشة الفئة والإجمالي بقى 90.
// التشغيل: node tests/void/void-not-counted.test.js
const fs = require("fs"), path = require("path");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");

const def = (name) => {
  const m = new RegExp("^      const " + name + "\\b", "m").exec(src);
  if (!m) throw new Error("missing " + name);
  const rest = src.slice(m.index + 1 + 10);
  const end = rest.search(/^      (const |let |\/\*)/m);
  return src.slice(m.index, m.index + 11 + (end < 0 ? rest.length : end));
};

const body = [
  'const isCarryoverMarker = (t) => !!t && t.hanyEffect === "carryover-marker";',
  'const isInstallmentDueTx = (t) => !!t && t.source === "installment-due";',
  "const compareTransactions = (a, b) => String(b.date || \"\").localeCompare(String(a.date || \"\"));",
  def("isVoidedTx"),
  def("visibleMonthTx"),
  def("categoryTxRows"),
].join("\n");
const { isVoidedTx, visibleMonthTx, categoryTxRows } = new Function(body + "\nreturn { isVoidedTx, visibleMonthTx, categoryTxRows };")();

const row = (o) => ({ month: "ديسمبر", year: 2026, type: "expense", status: "pending", amount: 45, date: "2026-12-18", category: "مشتريات محل هاني", ...o });

test("isVoidedTx catches both ways the app marks a cancelled row", () => {
  assert.equal(isVoidedTx(row({ status: "void" })), true);
  assert.equal(isVoidedTx(row({ source: "void" })), true);
  assert.equal(isVoidedTx(row({ status: "paid" })), false);
  assert.equal(isVoidedTx(row({ status: "pending" })), false);
  assert.equal(isVoidedTx(null), false);
  assert.equal(isVoidedTx(undefined), false);
});

test("visibleMonthTx drops void rows, carryover markers and other months", () => {
  const paid = row({ id: "paid", status: "paid", amount: 100 });
  const pending = row({ id: "pending", amount: 20 });
  const voided = row({ id: "voided", status: "void", amount: 45 });
  const voidSource = row({ id: "voidsrc", source: "void", amount: 30 });
  const carry = row({ id: "carry", hanyEffect: "carryover-marker", amount: 999 });
  const otherMonth = row({ id: "nov", month: "نوفمبر", amount: 500 });
  const otherYear = row({ id: "y2025", year: 2025, amount: 700 });
  const kept = visibleMonthTx([paid, pending, voided, voidSource, carry, otherMonth, otherYear], "ديسمبر", 2026);
  assert.deepEqual(kept.map((t) => t.id).sort(), ["paid", "pending"]);
  // الشاشة بتعرض عدد الحركات من نفس الفلتر — الملغي مش من ضمنها
  assert.equal(kept.length, 2);
  assert.equal(kept.reduce((s, t) => s + t.amount, 0), 120);
});

test("incident: بيبسي مسجّل مرتين (ملغي + تطبيق العيلة) بيتحسب مرة واحدة", () => {
  const mine = row({ id: "2e76b41c", amount: 45, status: "void", source: "instinct", createdBy: "instinct", description: "بيبسي" });
  const family = row({ id: "fam-71acff08", amount: 45, status: "pending", source: "family-app", createdBy: "ahmed", category: "مشتريات محل هاني", description: "بيبسي" });
  const rice = row({ id: "rice", amount: 45, status: "pending", description: "أرز بلبن" });
  const rows = categoryTxRows([mine, family, rice], "مشتريات محل هاني", "ديسمبر", 2026);
  assert.equal(rows.length, 2, "الصف الملغي مش بيتعدّ");
  const totalPending = rows.filter((t) => t.status !== "paid").reduce((s, t) => s + t.amount, 0);
  assert.equal(totalPending, 90, "الإجمالي 90 (تطبيق العيلة + الأرز) مش 135");
  const onlyPepsi = rows.filter((t) => t.description === "بيبسي");
  assert.equal(onlyPepsi.length, 1);
  assert.equal(onlyPepsi[0].id, "fam-71acff08");
});

test("categoryTxRows keeps plan installments and void out of the category screen and printed report", () => {
  const keep = row({ id: "keep", amount: 50 });
  const voided = row({ id: "voided", status: "void", amount: 50 });
  const dueRow = row({ id: "due", source: "installment-due", amount: 269.33 });
  const otherCat = row({ id: "other", category: "مواصلات", amount: 15 });
  const rows = categoryTxRows([keep, voided, dueRow, otherCat], "مشتريات محل هاني", "ديسمبر", 2026);
  assert.deepEqual(rows.map((t) => t.id), ["keep"]);
});

test("category summary card totals and counts use the same filter (شاشة الفئات)", () => {
  const txs = [
    row({ id: "a", amount: 45, status: "void", description: "بيبسي" }),
    row({ id: "b", amount: 45, status: "pending", description: "بيبسي", source: "family-app" }),
    row({ id: "c", amount: 85, status: "pending", description: "مارلبورو" }),
    row({ id: "d", amount: 1000, status: "paid", category: "مواصلات" }),
  ];
  const monthRows = visibleMonthTx(txs, "ديسمبر", 2026);
  const totals = monthRows.filter((t) => t.type === "expense").reduce((acc, t) => { acc[t.category] = (acc[t.category] || 0) + t.amount; return acc; }, {});
  const counts = monthRows.filter((t) => t.type === "expense").reduce((acc, t) => { acc[t.category] = (acc[t.category] || 0) + 1; return acc; }, {});
  assert.equal(totals["مشتريات محل هاني"], 130);
  assert.equal(counts["مشتريات محل هاني"], 2);
  assert.equal(totals["مواصلات"], 1000);
});
