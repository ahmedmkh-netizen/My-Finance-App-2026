// يختبر computeSubCardUsage: حد كل كارت فرعي، المستخدم من بداية الدورة، والباقي.
// التشغيل: node tests/subcard-limits/subcard-limits.test.js
const fs = require("fs"), assert = require("assert");
const src = fs.readFileSync(__dirname + "/../../index.src.html", "utf8").replace(/\r\n/g, "\n");
const a = src.indexOf("      const getSubCardLimits");
const b = src.indexOf("      /* ═══════════════ CARD PAYMENT PREDICTION", a);
assert(a > 0 && b > a, "sub-card block not found");
const block = src.slice(a, b);

const ctx = `
const HANY_TAB_METHOD = "hany_tab";
const safeNumber = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
const roundMoney = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;
const parseISODate = (iso) => { const m = /^(\\d{4})-(\\d{2})-(\\d{2})/.exec(String(iso || "")); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null; };
const dayStart = (d) => { const x = new Date(d.getTime()); x.setHours(0, 0, 0, 0); return x; };
const sameCardId = (x, y) => x !== undefined && x !== null && x !== "" && String(x) === String(y);
const isCarryoverMarker = (t) => !!t && t.source === "carryover";
const isInstallmentDueTx = (t) => !!t && t.source === "installment-due";
const isHanyPurchaseTx = (t) => !!t && t.hanyEffect === "purchase";
const isHanySettleTx = (t) => !!t && t.hanyEffect === "settle";
const isCardPaymentTx = (t, cardId) => !!t && t.source === "card-payment-plan";
let CYCLE_START = "2026-12-10";
const buildCardStatementEngine = () => ({ openCycle: { cycleStartISO: CYCLE_START } });
`;
const L = new Function(ctx + block + "; return { computeSubCardUsage };")();
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("PASS " + m); };

const card = { id: 1, bank: "CIB", last4: "1016", subCardLast4: ["2014", "9360"], subCardLimits: { 2014: 10000 } };
const tx = (o) => ({ status: "paid", type: "expense", method: "cib_card", linkedCardId: 1, ...o });

// 1) المستخدم من بداية الدورة + الباقي
let out = L.computeSubCardUsage({ transactions: [
  tx({ id: "a", cardLast4: "2014", amount: 310, date: "2026-12-13" }),
  tx({ id: "b", cardLast4: "2014", amount: 480, date: "2026-12-13" }),
  tx({ id: "c", cardLast4: "2014", amount: 500, date: "2026-12-13" }),
  tx({ id: "old", cardLast4: "2014", amount: 500, date: "2026-12-08" }), // قبل الدورة
] }, card);
const s2014 = out.find((x) => x.last4 === "2014");
ok(s2014.used === 1290, "used = 1,290 (charges since cycle start only)");
ok(s2014.remaining === 8710, "remaining = 8,710 with a 10,000 limit");
ok(s2014.count === 3, "counts 3 rows in the current cycle");

// 2) المرتجع بيقلل المستخدم
out = L.computeSubCardUsage({ transactions: [
  tx({ id: "a", cardLast4: "2014", amount: 500, date: "2026-12-13" }),
  tx({ id: "r", cardLast4: "2014", amount: 100, date: "2026-12-13", type: "income" }),
] }, card);
ok(out.find((x) => x.last4 === "2014").used === 400, "refund reduces the used amount");

// 3) كل كارت فرعي لوحده
out = L.computeSubCardUsage({ transactions: [
  tx({ id: "a", cardLast4: "2014", amount: 500, date: "2026-12-13" }),
  tx({ id: "b", cardLast4: "9360", amount: 900, date: "2026-12-13" }),
] }, card);
ok(out.find((x) => x.last4 === "2014").used === 500 && out.find((x) => x.last4 === "9360").used === 900, "each sub-card is tracked separately");

// 4) من غير حد: الباقي مش معروف
out = L.computeSubCardUsage({ transactions: [tx({ id: "b", cardLast4: "9360", amount: 900, date: "2026-12-13" })] }, card);
ok(out.find((x) => x.last4 === "9360").limit === 0 && out.find((x) => x.last4 === "9360").remaining === null, "no limit means remaining is unknown");

// 5) الصفوف المستبعدة
out = L.computeSubCardUsage({ transactions: [
  tx({ id: "p", cardLast4: "2014", amount: 500, date: "2026-12-13", status: "pending" }),
  tx({ id: "h", cardLast4: "2014", amount: 85, date: "2026-12-13", method: "hany_tab", hanyEffect: "purchase" }),
  tx({ id: "i", cardLast4: "2014", amount: 4379.17, date: "2026-12-13", source: "installment-due" }),
  tx({ id: "c", cardLast4: "2014", amount: 600, date: "2026-12-13", source: "card-payment-plan" }),
  tx({ id: "o", cardLast4: "2014", amount: 700, date: "2026-12-13", linkedCardId: 4 }),
  tx({ id: "ok", cardLast4: "2014", amount: 200, date: "2026-12-13" }),
] }, card);
ok(out.find((x) => x.last4 === "2014").used === 200, "pending / hany / installment / payments / other cards are excluded");

// 6) كارت من غير كروت فرعية
ok(L.computeSubCardUsage({ transactions: [] }, { id: 9, subCardLast4: [] }).length === 0, "no sub-cards means no rows");

console.log("\n" + n + " passed");
