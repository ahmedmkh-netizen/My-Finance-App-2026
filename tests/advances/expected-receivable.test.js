// يختبر "دخل متوقع" في سلف الغير: computeAdvances من index.src.html. التشغيل: node tests/advances/expected-receivable.test.js
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const def = (name) => {
  const m = new RegExp("^      const " + name + "\\b", "m").exec(src);
  if (!m) throw new Error("missing " + name);
  const rest = src.slice(m.index + 1 + 10);
  const end = rest.search(/^      (const |let |\/\*)/m);
  return src.slice(m.index, m.index + 11 + (end < 0 ? rest.length : end));
};
const names = ["ADVANCE_CATEGORY", "ADVANCE_SETTLE_CATEGORY", "FOR_OTHERS_CATEGORY", "ADVANCE_UNNAMED",
  "isAdvanceCategory", "isAdvanceSettleCategory", "isAdvanceSettleTx", "isForOthersPurchaseTx", "isAdvanceTx",
  "isExpectedReceivableTx", "isAdvanceGroupTx", "advanceName", "safeNumber", "roundMoney", "isCarryoverMarker"];
const body = "const normalizeCategory = (c) => c;\n" + names.map(def).join("\n");
const computeAdvances = new Function(body + "\n" + def("computeAdvances") + "\nreturn computeAdvances;")();

let failed = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };
const BEN = ["حمادة عبد الرحمن", "مصطفى عبد الرحمن", "محمود عبد الرحمن"];
const adv = (i, n) => ({ id: "adv" + i, type: "expense", category: "سلف شخصية للغير", beneficiaryName: n, amount: 3500, date: "2026-12-04", status: "pending", method: "cash" });
const exp = (i, n, status = "pending") => ({ id: "exp" + i, type: "income", category: "تحويلات واردة", beneficiaryName: n, amount: 3500, date: "2026-12-04", status, method: "cash", expectedReceivable: true });
const total = (gs) => Math.round(gs.reduce((s, g) => s + g.balance, 0) * 100) / 100;

// 1) قبل: 3 صفوف سلف = 10,500
let gs = computeAdvances({ transactions: BEN.map((n, i) => adv(i, n)) });
ok(total(gs) === 10500, "بدون دخل متوقع: 10,500");
// 2) الدخل المتوقع يظهر، من غير خصمه قبل الاعتماد.
gs = computeAdvances({ transactions: [...BEN.map((n, i) => adv(i, n)), ...BEN.map((n, i) => exp(i, n))] });
ok(total(gs) === 10500 && gs.every((g) => g.balance === 3500 && g.expectedTotal === 3500), "دخل متوقع مطابق: الرصيد 3,500 لكل مستفيد والإجمالي 10,500");
ok(gs.every((g) => g.rows.filter((r) => r.isExpected).length === 1), "صف الدخل المتوقع ظاهر في مجموعة المستفيد");
// 3) جزء من المبلغ
gs = computeAdvances({ transactions: [adv(0, BEN[0]), { ...exp(0, BEN[0]), amount: 1000 }] });
ok(gs[0].balance === 3500 && gs[0].expectedTotal === 1000, "دخل متوقع جزئي 1,000 لا يغيّر الرصيد 3,500");
// 4) الاعتماد: نفس الصف يبقى سداد — ما بيتحسبش مرتين
gs = computeAdvances({ transactions: [adv(0, BEN[0]), exp(0, BEN[0], "paid")] });
ok(gs[0].balance === 0 && gs[0].expectedTotal === 0 && gs[0].totalSettlements === 3500, "بعد الاعتماد: سداد 3,500 والرصيد 0 (مفيش حساب مزدوج)");
// 5) من غير الفلاج: صف دخل عادي ما يخصمش
gs = computeAdvances({ transactions: [adv(0, BEN[0]), { ...exp(0, BEN[0]), expectedReceivable: undefined }] });
ok(gs[0].balance === 3500, "دخل من غير expectedReceivable: الكارت ما بيتغيّرش");
// 6) مستفيد مختلف: التأثير على مجموعته بس
gs = computeAdvances({ transactions: [adv(0, BEN[0]), adv(1, BEN[1]), exp(0, BEN[0])] });
const g0 = gs.find((g) => g.name === BEN[0]), g1 = gs.find((g) => g.name === BEN[1]);
ok(g0.balance === 3500 && g1.balance === 3500 && g0.expectedTotal === 3500 && g1.expectedTotal === 0, "الدخل المتوقع ظاهر للمستفيد الصحيح فقط");
// 7) صف سداد سلفة عادي لسه بيشتغل
gs = computeAdvances({ transactions: [adv(0, BEN[0]), { id: "s1", type: "income", category: "سداد سلفة", beneficiaryName: BEN[0], amount: 1500, date: "2026-12-05", status: "paid", method: "cash" }] });
ok(gs[0].balance === 2000 && gs[0].expectedTotal === 0, "سداد سلفة عادي 1,500: الرصيد 2,000");
if (failed) { console.log("\n" + failed + " FAILED"); process.exit(1); } else console.log("\nall passed");
