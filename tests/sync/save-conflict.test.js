// اختبار كشف تعارض الحفظ (V94): الدمج بيكمل، لكن التعارض بيتسجل بدل ما يضيع.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const src = path.join(__dirname, "../../index.src.html");
const text = fs.readFileSync(src, "utf8").replace(/\r\n/g, "\n");
const i = text.indexOf("const SYNC_ROW_KEYS");
const j = text.indexOf("// SYNC_MERGE_END", i);
const extra = text.slice(i, j) + "\nglobalThis.__conf = detectSaveConflicts;";
const E = require("../forecast/load-engine.js")(src, extra);
const detect = globalThis.__conf;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

const row = (id, amount, updatedAt) => ({ id, amount, status: "paid", updatedAt });
const base = { transactions: [row("a", 100, "2026-12-07T10:00:00Z"), row("b", 50, "2026-12-07T10:00:00Z")] };

t("تعديل ناحية واحدة: مفيش تعارض", () => {
  const local = { transactions: [row("a", 150, "2026-12-07T11:00:00Z"), row("b", 50, "2026-12-07T10:00:00Z")] };
  assert.strictEqual(detect(base, local, base).length, 0);
  assert.strictEqual(detect(base, base, local).length, 0);
});
t("نفس الحركة اتعدلت على الجهازين بقيم مختلفة: تعارض واحد بالنسختين", () => {
  const local = { transactions: [row("a", 150, "2026-12-07T11:00:00Z"), row("b", 50, "2026-12-07T10:00:00Z")] };
  const remote = { transactions: [row("a", 175, "2026-12-07T11:30:00Z"), row("b", 50, "2026-12-07T10:00:00Z")] };
  const c = detect(base, local, remote);
  assert.strictEqual(c.length, 1);
  assert.strictEqual(c[0].id, "a");
  assert.strictEqual(c[0].local.amount, 150);
  assert.strictEqual(c[0].remote.amount, 175);
});
t("الاتنين عدلوا لنفس القيمة: مش تعارض", () => {
  const local = { transactions: [row("a", 150, "2026-12-07T11:00:00Z"), row("b", 50, "2026-12-07T10:00:00Z")] };
  const remote = { transactions: [row("a", 150, "2026-12-07T11:00:00Z"), row("b", 50, "2026-12-07T10:00:00Z")] };
  assert.strictEqual(detect(base, local, remote).length, 0);
});
t("حركة جديدة أو محذوفة من ناحية: مش تعارض", () => {
  const local = { transactions: [...base.transactions, row("c", 10, "2026-12-07T11:00:00Z")] };
  assert.strictEqual(detect(base, local, base).length, 0);
  const remoteGone = { transactions: [row("b", 50, "2026-12-07T10:00:00Z")] };
  const localEdited = { transactions: [row("a", 150, "2026-12-07T11:00:00Z"), row("b", 50, "2026-12-07T10:00:00Z")] };
  assert.strictEqual(detect(base, localEdited, remoteGone).length, 0);
});
t("من غير أساس (أول مزامنة): مفيش تعارض", () => {
  assert.strictEqual(detect(null, base, base).length, 0);
  assert.strictEqual(detect({}, base, { transactions: [row("a", 999, "2026-12-07T12:00:00Z")] }).length, 0);
});
console.log(n + " tests passed");
