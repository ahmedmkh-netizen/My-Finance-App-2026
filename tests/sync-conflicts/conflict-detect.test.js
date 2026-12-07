// يختبر كشف تعارض الحفظ. التشغيل: node tests/sync-conflicts/conflict-detect.test.js
const fs = require("fs"), path = require("path"), vm = require("vm");
const html = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8");

const keysLine = /const SYNC_ROW_KEYS = \[[^\]]*\];/.exec(html);
if (!keysLine) throw new Error("missing SYNC_ROW_KEYS");
const start = html.indexOf("const detectSaveConflicts = (base, local, remote) => {");
if (start < 0) throw new Error("missing detectSaveConflicts");
// اقف على القوس اللي بيقفل الدالة
let i = html.indexOf("{", start), depth = 0, end = -1;
for (; i < html.length; i++) {
  if (html[i] === "{") depth++;
  else if (html[i] === "}") { depth--; if (depth === 0) { end = i + 1; break; } }
}
const fnSrc = html.slice(start, end) + ";";
const ctx = { console };
vm.createContext(ctx);
const cStart = html.indexOf("const canonJSON = (v) => {");
if (cStart < 0) throw new Error("missing canonJSON");
const sameDecl = "const sameRow = (x, y) => canonJSON(x) === canonJSON(y);";
const sEnd = html.indexOf(sameDecl, cStart);
if (sEnd < 0) throw new Error("missing sameRow");
const preSrc = html.slice(cStart, sEnd + sameDecl.length) + ";";
vm.runInContext(preSrc + "\n" + keysLine[0] + "\n" + fnSrc + "\nglobalThis.detectSaveConflicts = detectSaveConflicts;", ctx);

let failed = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };

// ترتيب مفاتيح فايرستور مختلف عن الترتيب المحلي
const reorder = (t) => {
  const order = Object.keys(t).sort();
  const out = {};
  order.forEach((k) => { out[k] = t[k]; });
  return out;
};
const row = (n) => ({ id: "tx-" + n, type: "expense", amount: n * 10, description: "حركة " + n, date: "2026-12-07", status: "pending", category: "بقالة" });

// ١) 675 صف متطابق، وكل قراءة من فايرستور بترجّع الحقول بترتيب مختلف
// (الأساس بترتيب، والسحابة بترتيب تاني، والمحلي بترتيب الكود) — نفس المحتوى بالظبط
{
  const base = { transactions: [] };
  const local = { transactions: [] };
  const remote = { transactions: [] };
  const revOrder = (t) => { const out = {}; Object.keys(t).reverse().forEach((k) => { out[k] = t[k]; }); return out; };
  for (let n = 1; n <= 675; n++) {
    const r = row(n);
    base.transactions.push(reorder(JSON.parse(JSON.stringify(r))));
    local.transactions.push(JSON.parse(JSON.stringify(r)));
    remote.transactions.push(revOrder(JSON.parse(JSON.stringify(r))));
  }
  const out = ctx.detectSaveConflicts(base, local, remote);
  ok(out.length === 0, "675 صف متطابق بترتيب مفاتيح مختلف ← صفر تعارض (طلع " + out.length + ")");
}

// ٢) صف واحد مختلف فعلاً في القيمة
{
  const base = { transactions: [row(1), row(2)] };
  const local = { transactions: [row(1), Object.assign(row(2), { amount: 999 })] };
  const remote = { transactions: [row(1), Object.assign(row(2), { amount: 555 })] };
  const out = ctx.detectSaveConflicts(base, local, remote);
  ok(out.length === 1 && out[0].id === "tx-2", "صف مختلف فعلاً ← تعارض واحد على tx-2 (طلع " + out.length + ")");
}

// ٣) حركة جديدة (مش في الأساس) مش تعارض
{
  const base = { transactions: [row(1)] };
  const local = { transactions: [row(1), row(9)] };
  const remote = { transactions: [row(1)] };
  const out = ctx.detectSaveConflicts(base, local, remote);
  ok(out.length === 0, "حركة جديدة مش في الأساس ← صفر تعارض (طلع " + out.length + ")");
}

// ٤) صف اتغير على جهاز واحد بس (السحابة زي الأساس) مش تعارض
{
  const base = { transactions: [row(3)] };
  const local = { transactions: [Object.assign(row(3), { amount: 42 })] };
  const remote = { transactions: [row(3)] };
  const out = ctx.detectSaveConflicts(base, local, remote);
  ok(out.length === 0, "تعديل ناحية واحدة ← صفر تعارض (طلع " + out.length + ")");
}

if (failed) { console.log("\n" + failed + " FAILED"); process.exit(1); } else console.log("\nall passed");
