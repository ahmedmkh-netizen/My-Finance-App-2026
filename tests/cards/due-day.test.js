// اختبار: dueDay المعدّل من البيانات (ADIB 9982 = 26 حسب البنك) ما يرجعش لـ25 في ترحيل الكروت، والأجندة تقرأ dueDay.
// التشغيل: node tests/cards/due-day.test.js
const assert = require("assert"), fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const a = src.indexOf("      const migrateCards = ");
const m = src.slice(a + 10).search(/\n      const /);
if (a < 0 || m < 0) throw new Error("anchor not found");
const body = src.slice(a, a + 10 + m);
const gp = src.indexOf("const getCardCycleParams"), gpe = src.indexOf("\n};\n", gp) + 4;
const safeNumber = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const migrateCards = new Function("safeNumber", "PROVIDERS", "DEFAULT_CARDS", body + "; return migrateCards;")(safeNumber, { adib: { icon: "x" }, cib: { icon: "x" }, aaib: { icon: "x" } }, []);
const getCardCycleParams = new Function("safeNumber", src.slice(gp, gpe) + "; return getCardCycleParams;")(safeNumber);
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const adib = (o = {}) => ({ id: 4, name: "Tainum", bank: "ADIB Egypt", last4: "9982", statementDay: 30, dueDay: 25, dueDate: "25 من الشهر التالي", ...o });
t("dueDay=26 يفضل 26 بعد الترحيل والنص يتبعه", () => { const r = migrateCards([adib({ dueDay: 26 })])[0]; assert.strictEqual(r.dueDay, 26); assert.strictEqual(getCardCycleParams(r).dueDay, 26); assert.ok(r.dueDate.startsWith("26")); });
t("dueDay=25 زي ما هو (بدون تغيير)", () => { const r = migrateCards([adib()])[0]; assert.strictEqual(r.dueDay, 25); assert.ok(r.dueDate.startsWith("25")); });
t("كارت 1 (CIB) يفضل 05 من الشهر التالي", () => { const r = migrateCards([{ id: 1, name: "Titanium", bank: "CIB", last4: "1016", statementDay: 10, dueDay: 5, dueDate: "05 من الشهر التالي" }])[0]; assert.strictEqual(r.dueDate, "05 من الشهر التالي"); });
console.log(n + " tests passed");
