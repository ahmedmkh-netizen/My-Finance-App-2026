// اختبار تجميع مديونية valU على بيانات تجريبية. التشغيل: node tests/valu/valu.test.js
const assert = require("assert");
const fs = require("fs");
const src = fs.readFileSync(require("path").join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const a = src.indexOf("const VALU_CATEGORY"), b = src.indexOf("const isCardPaymentTx");
if (a < 0 || b < 0) throw new Error("anchor not found");
const safeNumber = (v, d = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
const roundMoney = (v) => Math.round((safeNumber(v) + Number.EPSILON) * 100) / 100;
const computeValuDebt = new Function("safeNumber", "roundMoney", src.slice(a, b) + "; return computeValuDebt;")(safeNumber, roundMoney);
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const tx = (o) => ({ category: "أقساط valU", type: "expense", status: "pending", ...o });
const rows = [
  tx({ id: 1, date: "2026-12-01", amount: "6456", status: "paid" }),
  tx({ id: 2, date: "2027-01-01", amount: 834 }), tx({ id: 3, date: "2027-01-01", amount: 834 }),
  tx({ id: 4, date: "2027-01-01", amount: "1041" }), tx({ id: 5, date: "2027-01-01", amount: 25 }),
  tx({ id: 6, date: "2027-02-01", amount: 1041 }), tx({ id: 7, date: "2027-02-01", amount: 25 }),
  { id: 8, category: "أخرى", type: "expense", status: "pending", date: "2027-01-01", amount: 999 },
  tx({ id: 9, date: "2027-03-01", amount: 500, status: "rejected" }),
];
t("الباقي 3800 والمسدد 6456", () => { const r = computeValuDebt(rows, "2026-12-02"); assert.strictEqual(r.remaining, 3800); assert.strictEqual(r.paidTotal, 6456); assert.strictEqual(r.grand, 10256); });
t("التجميع حسب التاريخ والقسط القادم", () => { const r = computeValuDebt(rows, "2026-12-02"); assert.deepStrictEqual(r.dueGroups.map((g) => [g.date, g.total]), [["2027-01-01", 2734], ["2027-02-01", 1066]]); assert.strictEqual(r.next.total, 2734); });
t("اعتماد قيد بيخرجه من الباقي", () => { const r = computeValuDebt(rows.map((x) => x.id === 5 ? { ...x, status: "paid" } : x), "2026-12-02"); assert.strictEqual(r.remaining, 3775); });
t("قيم فاضية أو مدخلات غلط", () => { assert.strictEqual(computeValuDebt(null).remaining, 0); assert.strictEqual(computeValuDebt([tx({ amount: "" })]).remaining, 0); });
console.log(n + " tests passed");
