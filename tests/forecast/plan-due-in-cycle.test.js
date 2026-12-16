// isPlanDueInCycle: خطة بتستحق في الدورة لو تاريخ خصمها جوه نافذة الدورة، بعد تخطي الأقساط المقدمة.
// الدالة كانت مستخدمة في محاكاة الكروت من غير تعريف. التشغيل: node tests/forecast/plan-due-in-cycle.test.js
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const def = (name) => {
  const m = new RegExp("^      const " + name + "\\b", "m").exec(src);
  if (!m) throw new Error("missing " + name);
  const rest = src.slice(m.index + 1 + 10);
  const end = rest.search(/^      (const |let |\/\*)/m);
  return src.slice(m.index, m.index + 11 + (end < 0 ? rest.length : end));
};
const stubs = `
const MONTHS = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
const getMonthIndex = (m) => MONTHS.indexOf(String(m || "").trim());
const safeNumber = (v, f = 0) => { const n = Number(v); return isFinite(n) ? n : f; };
const getCardCycleParams = (card) => ({ statementDay: safeNumber(card && card.statementDay, 10), dueDay: safeNumber(card && card.dueDay, 5) });
`;
const body = stubs + def("getPlanChargeDates") + "\n" + def("isPlanDueInCycle") + "\nreturn { getPlanChargeDates, isPlanDueInCycle };";
const { getPlanChargeDates, isPlanDueInCycle } = new Function(body)();
let failed = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };
const card = { statementDay: 10, dueDay: 5 };
const plan = (o = {}) => Object.assign({ id: "p1", startMonth: "ديسمبر", startYear: 2026, months: 3, chargeDay: 12, monthlyAmount: 500, advanceCount: 0 }, o);

ok(getPlanChargeDates(plan(), card).map((d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`).join(",") === "2026-12-12,2027-01-12,2027-02-12", "تواريخ الخصم الثلاثة صح");
ok(isPlanDueInCycle(plan(), card, new Date(2026, 11, 10), new Date(2027, 0, 10)) === true, "قسط 12 ديسمبر جوه دورة 10/12 إلى 10/1");
ok(isPlanDueInCycle(plan(), card, new Date(2027, 0, 10), new Date(2027, 1, 10)) === true, "قسط 12 يناير جوه الدورة اللي بعدها");
ok(isPlanDueInCycle(plan(), card, new Date(2027, 2, 1), new Date(2027, 3, 1)) === false, "مفيش قسط بعد آخر شهر");
ok(isPlanDueInCycle(plan({ advanceCount: 1 }), card, new Date(2026, 11, 10), new Date(2027, 0, 10)) === false, "القسط المقدم بيتخطى");
ok(isPlanDueInCycle(plan({ advanceCount: 1 }), card, new Date(2027, 0, 10), new Date(2027, 1, 10)) === true, "بعد تخطي المقدم، القسط التالي بيتحسب");
ok(isPlanDueInCycle(plan({ status: "cancelled" }), card, new Date(2026, 11, 10), new Date(2027, 0, 10)) === false, "خطة ملغية مش بتتحسب");
ok(isPlanDueInCycle(plan({ completed: true }), card, new Date(2026, 11, 10), new Date(2027, 0, 10)) === false, "خطة مكتملة مش بتتحسب");
ok(isPlanDueInCycle(plan(), card, new Date(2027, 1, 10), new Date(2027, 1, 10)) === false, "نافذة فاضية");
ok(isPlanDueInCycle(null, card, new Date(2026, 11, 10), new Date(2027, 0, 10)) === false, "خطة ناقصة");
ok(isPlanDueInCycle(plan(), null, new Date(2026, 11, 10), new Date(2027, 0, 10)) === false, "كارت ناقص");
ok(isPlanDueInCycle(plan({ months: 0 }), card, new Date(2026, 11, 10), new Date(2027, 0, 10)) === false, "خطة بلا شهور");
ok((src.match(/const isPlanDueInCycle\b/g) || []).length === 1, "isPlanDueInCycle معرّفة مرة واحدة بالظبط");
ok(src.includes("isPlanDueInCycle(p, card, cy.prevS, cy.S)"), "محاكاة الكروت بتمرر الكارت ونافذة الدورة");
ok(!/isPlanDueInCycle\(p, cy\.key, cy\.D\)/.test(src), "الاستدعاء القديم اللي كان بيرمي ReferenceError اتشال");
if (failed) { console.log("\n" + failed + " FAILED"); process.exit(1); } else console.log("\nall passed");
