// صحة البيانات: حداثة الحساب من آخر قيد فعلي، مش من initialDate، والمحافظ الثابتة مستثناة،
// والبنود اللي وزنها صفر بتظهر للعلم من غير ما تنقص النسبة. التشغيل: node tests/health/data-health.test.js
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
const ACCOUNT_KEYS = ["cib_savings","aaib_savings","cash","fawry","etisalat"];
const WALLET_ONLY_KEYS = ["fawry","etisalat"];
const ACCOUNT_SHORT_NAMES = { cib_savings:"CIB توفير", aaib_savings:"AAIB توفير", cash:"الكاش", fawry:"محفظة فوري", etisalat:"محفظة اتصالات" };
const safeNumber = (v, f = 0) => { const n = Number(v); return isFinite(n) ? n : f; };
const parseISODate = (iso) => { const m = /^(\\d{4})-(\\d{2})-(\\d{2})/.exec(String(iso || "")); if (!m) return null; const d = new Date(+m[1], +m[2]-1, +m[3]); return isNaN(d.getTime()) ? null : d; };
const dayStart = (d) => { const x = new Date(d); x.setHours(0,0,0,0); return x; };
const endOfToday = () => { const x = new Date(); x.setHours(23,59,59,999); return x; };
const isCarryoverMarker = (t) => !!t && (t.hanyEffect === "carryover-marker" || t.subCategory === "رصيد مرحل" || String(t.description || "").includes("رصيد مرحل"));
const computeCardLiveFigures = () => ({ liveDebt: 0 });
`;
const body = stubs + def("findOrphanTransfers") + "\n" + def("checkDataIntegrity") + "\nreturn { checkDataIntegrity, findOrphanTransfers };";
const { checkDataIntegrity } = new Function(body)();

let failed = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };
const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return fmt(d); };
const daysAhead = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return fmt(d); };
const tx = (o) => Object.assign({ status: "paid", type: "expense", amount: 100, affectsCash: true }, o);
const accounts = (o = {}) => ({
  cib_savings: { initialBalance: 1000, initialDate: daysAgo(44), lastUpdated: daysAgo(44), lastReconciledAt: daysAgo(5), ...(o.cib_savings || {}) },
  aaib_savings: { initialBalance: 500, initialDate: daysAgo(44), lastUpdated: daysAgo(44), ...(o.aaib_savings || {}) },
  cash: { initialBalance: 0, initialDate: null, lastUpdated: null, ...(o.cash || {}) },
  fawry: { initialBalance: 0, initialDate: null, lastUpdated: null, ...(o.fawry || {}) },
  etisalat: { initialBalance: 0.11, initialDate: daysAgo(44), lastUpdated: daysAgo(44), ...(o.etisalat || {}) },
});
const liveBalances = { cib_savings: 83898.5, aaib_savings: 14850, cash: 400, fawry: 0, etisalat: 0.11 };
const run = (transactions, data, balances) => checkDataIntegrity(data, transactions, [], [], balances || liveBalances);

// 1) حسابات بتتحرك النهاردة رغم initialDate قديم: مفيش بند ومفيش خصم
{
  const txs = [
    tx({ id: "t1", method: "cib_savings", date: daysAgo(0), amount: 1500, type: "income" }),
    tx({ id: "t2", method: "aaib_savings", date: daysAgo(2) }),
    tx({ id: "t3", method: "cash", date: daysAgo(0) }),
    tx({ id: "t4", method: "fawry", date: daysAgo(11) }),
  ];
  const r = run(txs, { accountsData: accounts() });
  ok(r.score === 100, "حركة النهاردة = 100%");
  ok(!r.issues.some((i) => /حساب/.test(i.title)), "مفيش بند حسابات");
}

// 2) مفيش أي قيود: الحسابات الجافة بتتعلّم، والمحافظ الثابتة مستثناة، والنسبة تفضل 100
{
  const r = run([], { accountsData: accounts() });
  const stale = r.issues.find((i) => /حساب/.test(i.title));
  ok(!!stale, "بند الحسابات بيظهر لما مفيش قيود");
  ok(stale && stale.weight === 0, "وزن البند صفر");
  ok(stale && /CIB/.test(stale.description) && !/فوري/.test(stale.description) && !/اتصالات/.test(stale.description), "فوري واتصالات مش ضمن البند");
  ok(r.score === 100, "البند العلمي مش بينقص النسبة");
}

// 3) محفظة رصيدها أكبر من جنيه وبلا حركة 45 يوم: بتتحسب
{
  const txs = [tx({ id: "w1", method: "fawry", date: daysAgo(45) })];
  const r = run(txs, { accountsData: accounts() }, { ...liveBalances, fawry: 500 });
  const stale = r.issues.find((i) => /حساب/.test(i.title));
  ok(stale && /فوري/.test(stale.description), "محفظة فيها رصيد وبلا حركة بتتحسب");
}

// 4) القيود المستقبلية مش نشاط
{
  const txs = [tx({ id: "f1", method: "cib_savings", date: daysAhead(10) })];
  const r = run(txs, { accountsData: accounts() });
  const stale = r.issues.find((i) => /حساب/.test(i.title));
  ok(stale && /CIB/.test(stale.description), "قيد بتاريخ مستقبلي مش بيتحسب آخر حركة");
}

// 5) التحويل اليتيم لسه danger بـ25
{
  const txs = [tx({ id: "o1", method: "aaib_savings", date: daysAgo(1), linkedTransferId: "T1", transferDirection: "fee", amount: 20 })];
  const r = run(txs, { accountsData: accounts() });
  ok(r.issues.some((i) => i.severity === "danger" && /يتيم/.test(i.title)), "اليتيم danger");
  ok(r.score === 75, "اليتيم بينقص 25");
}

// 6) آخر مطابقة بنك بتظهر منفصلة
{
  const r = run([], { accountsData: accounts() });
  const cib = r.reconciliations.find((x) => x.key === "cib_savings");
  const eti = r.reconciliations.find((x) => x.key === "etisalat");
  ok(cib && cib.lastReconciledAt === daysAgo(5) && cib.days === 5, "آخر مطابقة CIB = 5 أيام");
  ok(eti && eti.lastReconciledAt === null && eti.days === null, "اتصالات: لم تُسجّل");
  ok(r.reconciliations.length === 5, "كل الحسابات الخمسة في القايمة");
}

if (failed) { console.log("\n" + failed + " FAILED"); process.exit(1); } else console.log("\nall passed");
