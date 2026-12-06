// اتجاه الحركة على الحساب: الدخل داخل والمصروف خارج، مش subType === "deposit".
// بيحمي صفوف «سداد سلفة» (type income و subType advance-settle) من إنها تتخصم من الرصيد.
// التشغيل: node tests/balances/inflow-sign.test.js
const path = require("path");
const load = require("../projection/load-projection.js");
const E = load(path.join(__dirname, "../../index.src.html"));
const computeBalancesAsOf = E.computeBalancesAsOf;
if (typeof computeBalancesAsOf !== "function") throw new Error("computeBalancesAsOf not exported");

let failed = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };
const money = (n) => Math.round(n * 100) / 100;

const accountsData = {
  aaib_savings: { initialBalance: 1000, initialDate: "2026-11-01" },
  cash: { initialBalance: 500, initialDate: "2026-11-01" },
  cib_savings: { initialBalance: 2000, initialDate: "2026-11-01" },
  fawry: { initialBalance: 0, initialDate: "2026-11-01" },
  etisalat: { initialBalance: 0.11, initialDate: "2026-11-01" },
};
const base = (id, o) => Object.assign({
  id, date: "2026-11-05", month: "نوفمبر", year: 2026, monthIndex: 10,
  status: "paid", kind: "financial", affectsCash: true, type: "expense", subType: "withdrawal", amount: 0,
}, o);
let v = 0;
const data = (txs) => ({ __txVersion: ++v, accountsData, transactions: txs });

// 1) صف سداد سلفة لازم يزود الرصيد مش ينقصه
const settle = data([base("s1", { type: "income", subType: "advance-settle", category: "سداد سلفة", beneficiaryName: "إسماعيل زكريا", amount: 200, method: "aaib_savings", source: "advance-settle" })]);
const b1 = computeBalancesAsOf(settle, "2026-12-06");
ok(money(b1.aaib_savings) === 1200, "سداد سلفة 200 على AAIB: 1000 → 1200 (كانت بتبقى 800)");

// 2) دخل عادي (subType deposit) زي ما هو
const dep = data([base("d1", { type: "income", subType: "deposit", category: "تحويلات واردة", amount: 300, method: "cib_savings" })]);
ok(money(computeBalancesAsOf(dep, "2026-12-06").cib_savings) === 2300, "دخل إيداع 300 على CIB: 2000 → 2300");

// 3) مصروف عادي بيتخصم زي ما هو
const wd = data([base("w1", { amount: 400, method: "cash" })]);
ok(money(computeBalancesAsOf(wd, "2026-12-06").cash) === 100, "مصروف 400 كاش: 500 → 100");

// 4) صف نوعه مش income/expense بيرجع للـsubType زي الأول
const odd = data([base("o1", { type: "adjustment", subType: "deposit", amount: 50, method: "cash" })]);
ok(money(computeBalancesAsOf(odd, "2026-12-06").cash) === 550, "صف مش income/expense بيفضل يتبع subType (إيداع +50)");

// 5) الخلطة: مصروف + دخل + سداد سلفة
const mix = data([
  base("m1", { amount: 400, method: "cash" }),
  base("m2", { type: "income", subType: "deposit", amount: 300, method: "cib_savings" }),
  base("m3", { type: "income", subType: "advance-settle", category: "سداد سلفة", amount: 200, method: "aaib_savings", source: "advance-settle" }),
  base("m4", { amount: 1500, method: "cib_savings" }),
]);
const b5 = computeBalancesAsOf(mix, "2026-12-06");
ok(money(b5.cash) === 100 && money(b5.cib_savings) === 800 && money(b5.aaib_savings) === 1200, "الخلطة: كاش 100، CIB 800، AAIB 1200");

// 6) صف غير مدفوع ما بيتحسبش
const pend = data([base("p1", { status: "pending", amount: 999, method: "cash" })]);
ok(money(computeBalancesAsOf(pend, "2026-12-06").cash) === 500, "الصف المعلّق ما بيلمسش الرصيد");

if (failed) { console.log("\n" + failed + " FAILED"); process.exit(1); } else console.log("\nall passed");
