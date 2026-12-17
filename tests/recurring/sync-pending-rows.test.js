// تعديل بند متكرر يوصل للقيود المعلقة اللي في مداه بس، والمقفول والمدفوع ما يتلمسوش.
// التشغيل: node tests/recurring/sync-pending-rows.test.js
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const def = (name) => {
  const m = new RegExp("^\\s*const " + name + "\\b", "m").exec(src);
  if (!m) throw new Error("missing " + name);
  const indent = (m[0].match(/^\s*/) || [""])[0];
  const rest = src.slice(m.index + 1);
  const end = new RegExp("^" + indent + "(const |let |\\/\\*)", "m").exec(rest);
  return src.slice(m.index, m.index + 1 + (end ? end.index : rest.length));
};
const stubs = `
const MONTHS = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
const getMonthIndex = (m) => MONTHS.indexOf(String(m || "").trim());
const safeNumber = (v, f = 0) => { const n = Number(v); return isFinite(n) ? n : f; };
const roundMoney = (v) => Math.round(Number(v || 0) * 100) / 100;
const normalizeCategory = (c) => c;
const getLocalISODate = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const makeMonthKey = (y, m) => y + "-" + m;
const isMonthClosed = (data, y, m) => Array.isArray(data && data.closedMonths) && data.closedMonths.includes(makeMonthKey(y, m));
`;
const body = stubs + ["recMonthNumber", "recRangeNumber", "syncRecurringPendingRows"].map(def).join("\n") +
  "\nreturn { syncRecurringPendingRows, recRangeNumber };";
const M = new Function(body)();
let failed = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };
const ID = "r-rent";
const item = (o = {}) => Object.assign({ id: ID, title: "إيجار المحل", amount: 600, day: 8, category: "إيجار المحل", method: "cash", type: "income", startMonth: "2027-02", endMonth: "2027-12" }, o);
const row = (month, year, amount, status, day = 8) => ({
  id: "rec-" + ID + "-" + year + "-" + month, sourceRecurringId: ID, description: "إيجار المحل",
  category: "إيجار المحل", method: "cash", type: "income", status, amount,
  date: year + "-" + String(new Date(year, 0, 1).getMonth() + 1).padStart(2, "0") + "-" + String(day).padStart(2, "0"),
  month, year, monthIndex: 0,
});
const mk = (month, year, amount, status, day) => {
  const idx = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"].indexOf(month);
  const r = row(month, year, amount, status, day);
  r.date = year + "-" + String(idx + 1).padStart(2, "0") + "-" + String(day || 8).padStart(2, "0");
  r.monthIndex = idx;
  return r;
};

// 1) تعديل المبلغ: المعلق في المدى بس، والمدفوع وخارج المدى ما يتلمسوش
{
  const txs = [
    mk("يناير", 2027, 600, "paid"),        // مدفوع
    mk("فبراير", 2027, 450, "pending"),
    mk("مارس", 2027, 450, "pending"),
    mk("ديسمبر", 2027, 450, "pending"),
    mk("يناير", 2028, 450, "pending"),     // خارج المدى
    { id: "other", sourceRecurringId: "r-other", amount: 450, status: "pending", month: "فبراير", year: 2027, date: "2027-02-08" },
  ];
  const out = M.syncRecurringPendingRows(item(), { transactions: txs });
  ok(out.count === 3, "3 قيود معلقة اتحدّثت (فبراير، مارس، ديسمبر)");
  ok(out.transactions.find((t) => t.month === "يناير" && t.year === 2027).amount === 600, "المدفوع ما اتلمسش");
  ok(out.transactions.find((t) => t.year === 2028).amount === 450, "خارج المدى ما اتلمسش");
  ok(out.transactions.filter((t) => t.sourceRecurringId === "r-other")[0].amount === 450, "بند تاني ما اتلمسش");
  ok(out.transactions.filter((t) => t.sourceRecurringId === ID && t.status === "pending" && t.year === 2027).every((t) => t.amount === 600), "كل المعلق في المدى بقى 600");
  ok(out.changed === true, "changed = true");
}

// 2) تعديل اليوم: التاريخ يتغيّر في نفس الشهر
{
  const txs = [mk("مارس", 2027, 600, "pending", 8)];
  const out = M.syncRecurringPendingRows(item({ day: 15 }), { transactions: txs });
  ok(out.count === 1 && out.transactions[0].date === "2027-03-15", "اليوم اتغيّر لـ15 في نفس الشهر");
}

// 3) شهر مقفول: يتخطى
{
  const txs = [mk("فبراير", 2027, 450, "pending")];
  const out = M.syncRecurringPendingRows(item(), { transactions: txs, closedMonths: ["2027-فبراير"] });
  ok(out.count === 0 && out.transactions[0].amount === 450, "الشهر المقفول ما اتلمسش");
}

// 4) مفيش تغيير: changed = false
{
  const txs = [mk("فبراير", 2027, 600, "pending")];
  const out = M.syncRecurringPendingRows(item(), { transactions: txs });
  ok(out.changed === false && out.count === 0, "لو القيم زي ما هي مفيش تغيير");
}

// 5) بداية المدى: قبل startMonth ما يتلمسش
{
  const txs = [mk("يناير", 2027, 450, "pending"), mk("فبراير", 2027, 450, "pending")];
  const out = M.syncRecurringPendingRows(item({ startMonth: "2027-02" }), { transactions: txs });
  ok(out.transactions.find((t) => t.month === "يناير").amount === 450, "قبل بداية البند ما اتلمسش");
  ok(out.transactions.find((t) => t.month === "فبراير").amount === 600, "جوه المدى اتحدّث");
}

// 6) يوم 31 في شهر 30 يوم: يتقص لآخر يوم في الشهر
{
  const txs = [mk("فبراير", 2027, 600, "pending", 8)];
  const out = M.syncRecurringPendingRows(item({ day: 31 }), { transactions: txs });
  ok(out.transactions[0].date === "2027-02-28", "31 فبراير بيتقص لـ28");
}

// 7) القيم الفاضية ما تكسرش
ok(M.syncRecurringPendingRows(null, {}).count === 0, "بند فاضي ما بيكسرش");
ok(M.recRangeNumber("2027-02") === 2027 * 12 + 1, "تحويل الشهر لرقم صح");

if (failed) { console.log("\n" + failed + " FAILED"); process.exit(1); } else console.log("\nall passed");
