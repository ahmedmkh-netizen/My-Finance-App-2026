// يختبر buildDueAlerts: تنبيه الاستحقاق للبطاقات والقروض وvalU ومحل هاني (بدون شبكة وبدون داتا حقيقية).
// التشغيل: node tests/due-alerts/due-alerts.test.js
const fs = require("fs"), assert = require("assert");
const src = fs.readFileSync(__dirname + "/../../index.src.html", "utf8").replace(/\r\n/g, "\n");
const a = src.indexOf("      const DUE_SOON_DAYS = 5;");
const b = src.indexOf("      /* ═══════════════ DUE BANNER", a);
assert(a > 0 && b > a, "buildDueAlerts block not found");
const block = src.slice(a, b);

const ctx = `
const parseISODate = (iso) => { const m = /^(\\d{4})-(\\d{2})-(\\d{2})/.exec(String(iso || "")); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null; };
const getLocalISODate = (d) => { const x = d || new Date(); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
const dayStart = (d) => { const x = new Date(d.getTime()); x.setHours(0, 0, 0, 0); return x; };
const safeNumber = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
const HANY_TAB_METHOD = "hany_tab";
let CARD_PRED = () => null;
const computeCardPaymentPrediction = (data, card) => CARD_PRED(card);
`;
const L = new Function(ctx + block + "; return { buildDueAlerts, DUE_SOON_DAYS };")();
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("PASS " + m); };
const TODAY = "2026-12-13";
const card = { id: 1, bank: "CIB", name: "Titanium", last4: "1016" };
const loan = { id: "loan-aaib-mortgage", name: "قرض شقة العبور", dueDay: 3, monthlyInstallment: 5098.01, isReceivable: false, paused: false };

// 1) بطاقة مستحقة النهاردة
L.CARD_PRED = undefined;
global.CARD_PRED = undefined;
const setPred = (fn) => { /* CARD_PRED lives inside the closure */ };
const withPred = (fn) => { const L2 = new Function(ctx + block + "; return { buildDueAlerts, DUE_SOON_DAYS };")(); return L2; };

// helper: build a fresh instance with a given card prediction
const build = (predFn) => new Function(ctx.replace("let CARD_PRED = () => null;", "const CARD_PRED = " + predFn.toString() + ";") + block + "; return buildDueAlerts;")().bind(null);

const run = (predFn, data, today, soon) => build(predFn)(data, today || TODAY, soon);

// بطاقة مستحقة اليوم
let out = run(() => ({ totalMandatory: 6496.23, nextDueDateISO: "2026-12-13" }), { cards: [card] });
ok(out.length === 1 && out[0].kind === "card" && out[0].daysLeft === 0 && Math.abs(out[0].amount - 6496.23) < 0.01, "card due today is listed with daysLeft 0");

// بطاقة متأخرة 4 أيام
out = run(() => ({ totalMandatory: 12847.99, nextDueDateISO: "2026-12-09" }), { cards: [card] });
ok(out.length === 1 && out[0].daysLeft === -4, "overdue card shows negative daysLeft");

// تحذير مبكر: بعد 3 أيام يظهر، بعد 9 أيام لا
out = run(() => ({ totalMandatory: 9913.37, nextDueDateISO: "2026-12-16" }), { cards: [card] });
ok(out.length === 1 && out[0].daysLeft === 3, "card due in 3 days is listed (early warning)");
out = run(() => ({ totalMandatory: 9913.37, nextDueDateISO: "2026-12-22" }), { cards: [card] });
ok(out.length === 0, "card due in 9 days is not listed");

// بطاقة مسددة (مبلغ صفر) مش بتظهر
out = run(() => ({ totalMandatory: 0, nextDueDateISO: "2026-12-13" }), { cards: [card] });
ok(out.length === 0, "settled card (mandatory 0) is not listed");

// 2) قرض: يوم 3 — النهاردة 13/12 فالقادم 3/1 (21 يوم) مش بيظهر
out = run(() => null, { loans: [loan] });
ok(out.length === 0, "loan due next month (21 days away) is not listed");
// النهاردة 30/12 → القرض 3/1 بعد 4 أيام → يظهر
out = run(() => null, { loans: [loan] }, "2026-12-30");
ok(out.length === 1 && out[0].kind === "loan" && out[0].daysLeft === 4 && out[0].dueISO === "2027-01-03", "loan due in 4 days is listed with its due date");
// النهاردة 5/1 → القرض كان 3/1 → متأخر يومين، والمبلغ من الصف المعلق لو موجود
out = run(() => null, { loans: [loan], transactions: [{ linkedLoanId: loan.id, status: "pending", date: "2027-01-03", amount: 5098.01 }] }, "2027-01-05");
ok(out.length === 1 && out[0].daysLeft === -2 && Math.abs(out[0].amount - 5098.01) < 0.01, "overdue loan uses the pending installment row amount");
// قرض متوقف أو ليه مستحقات مش بيظهر
out = run(() => null, { loans: [{ ...loan, paused: true }] }, "2027-01-02");
ok(out.length === 0, "paused loan is ignored");
out = run(() => null, { loans: [{ ...loan, isReceivable: true }] }, "2027-01-02");
ok(out.length === 0, "receivable loan is ignored");

// 3) valU: أقرب تاريخ معلق
out = run(() => null, { transactions: [
  { status: "pending", date: "2027-01-01", category: "أقساط valU", amount: 1041 },
  { status: "pending", date: "2027-01-01", category: "أقساط valU", amount: 25 },
  { status: "pending", date: "2027-02-01", category: "أقساط valU", amount: 1041 },
] }, "2026-12-28");
ok(out.length === 1 && out[0].kind === "valu" && out[0].daysLeft === 4 && Math.abs(out[0].amount - 1066) < 0.01, "valU sums the rows on the nearest date only");

// 4) محل هاني: مستحق حالًا
out = run(() => null, { transactions: [
  { status: "pending", method: "hany_tab", amount: 85 }, { status: "pending", method: "hany_tab", amount: 10 },
  { status: "paid", method: "hany_tab", amount: 45 },
] });
ok(out.length === 1 && out[0].kind === "hany" && out[0].daysLeft === 0 && Math.abs(out[0].amount - 95) < 0.01, "hany ledger sums unpaid purchases and is due today");

// 5) الترتيب: الأكثر تأخرًا الأول
out = run((c) => ({ totalMandatory: 100, nextDueDateISO: c.id === 1 ? "2026-12-14" : "2026-12-10" }), { cards: [card, { ...card, id: 2 }] });
ok(out.length === 2 && out[0].daysLeft === -3 && out[1].daysLeft === 1, "items are sorted by daysLeft (most late first)");

// 6) مفيش أي حاجة → مصفوفة فاضية
out = run(() => null, {});
ok(out.length === 0, "no commitments means no alert");
console.log("\nall " + n + " passed");
