// اختبار: دمج المعاملات عند الحفظ (mergeTransactionsForSave) — الحفظ الآمن بدون قفل التطبيق.
// التشغيل: node tests/sync/transaction-merge.test.js
const assert = require("assert"), fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const a = src.indexOf("      const mergeTransactionsForSave = (");
const end = src.indexOf("\n      };\n", a);
if (a < 0 || end < 0) throw new Error("mergeTransactionsForSave not found");
const body = src.slice(a, end + "\n      };".length);
// ترتيب بسيط للاختبار (الترتيب الحقيقي في compareTransactions وله اختباراته)
const sortTransactions = (txs) => [...txs].sort((x, y) => String(x.id).localeCompare(String(y.id)));
const merge = new Function("sortTransactions", body + "; return mergeTransactionsForSave;")(sortTransactions);

let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const row = (id, amount, updatedAt, extra = {}) => ({ id, amount, status: "paid", updatedAt, ...extra });

/* ١) تعديل خارجي أثناء تعديل محلي — كل واحد في قيد مختلف */
t("تعديل خارجي + تعديل محلي على قيدين مختلفين: الاتنين بيتحفظوا", () => {
  const remote = [row("A", 600, "2026-12-15T10:00:00Z"), row("B", 100, "2026-12-01T10:00:00Z")];
  const local = [row("A", 450, "2026-12-08T10:00:00Z"), row("B", 250, "2026-12-15T11:00:00Z")];
  const out = merge(remote, local, [], []);
  const byId = Object.fromEntries(out.transactions.map((x) => [x.id, x.amount]));
  assert.strictEqual(byId.A, 600, "التعديل الخارجي (الأحدث) لازم يكسب");
  assert.strictEqual(byId.B, 250, "التعديل المحلي الجديد لازم يتحفظ");
});

/* ٢) نفس القيد اتعدل في الجهتين — الأحدث updatedAt يكسب في الاتجاهين */
t("نفس القيد: الأحدث updatedAt يكسب (محلي أحدث)", () => {
  const out = merge([row("A", 600, "2026-12-15T10:00:00Z")], [row("A", 700, "2026-12-15T12:00:00Z")], [], []);
  assert.strictEqual(out.transactions.length, 1);
  assert.strictEqual(out.transactions[0].amount, 700);
});
t("نفس القيد: الأحدث updatedAt يكسب (سحابة أحدث)", () => {
  const out = merge([row("A", 600, "2026-12-15T13:00:00Z")], [row("A", 700, "2026-12-15T12:00:00Z")], [], []);
  assert.strictEqual(out.transactions[0].amount, 600);
});

/* ٣) إضافة في نفس اللحظة من الجهتين — مفيش حد بيضيع */
t("إضافة متزامنة: قيد محلي جديد + قيد سحابي جديد = الاتنين موجودين", () => {
  const out = merge([row("A", 10, "2026-12-15T10:00:00Z"), row("R", 20, "2026-12-15T10:00:00Z")],
                    [row("A", 10, "2026-12-15T10:00:00Z"), row("L", 30, "2026-12-15T10:00:00Z")], [], []);
  assert.deepStrictEqual(out.transactions.map((x) => x.id).sort(), ["A", "L", "R"]);
});

/* ٤) حذف من أي جهة — القيد ميرجعش حتى لو النسخة التانية لسه فيها */
t("حذف سحابي: القيد مش بيرجع من النسخة المحلية", () => {
  const out = merge([row("A", 10, "2026-12-15T10:00:00Z")], [row("A", 10, "2026-12-15T10:00:00Z"), row("B", 5, "2026-12-15T10:00:00Z")], ["B"], []);
  assert.deepStrictEqual(out.transactions.map((x) => x.id), ["A"]);
  assert.ok(out.deletedTxIds.includes("B"));
});
t("حذف محلي: القيد بيتشال من المدمج ويثبت في deletedTxIds", () => {
  const out = merge([row("A", 10, "2026-12-15T10:00:00Z"), row("B", 5, "2026-12-15T10:00:00Z")],
                    [row("A", 10, "2026-12-15T10:00:00Z")], [], ["B"]);
  assert.deepStrictEqual(out.transactions.map((x) => x.id), ["A"]);
  assert.ok(out.deletedTxIds.includes("B"));
});
t("قيد معلّم deleted:true (من تطبيق العيلة) بيتعامل كمحذوف", () => {
  const out = merge([row("A", 10, "2026-12-15T10:00:00Z", { deleted: true })], [row("A", 10, "2026-12-15T10:00:00Z")], [], []);
  assert.strictEqual(out.transactions.length, 0);
  assert.ok(out.deletedTxIds.includes("A"));
});

/* ٥) الكتابة الخارجية مش بتتكتب فوقها: القيود السحابية اللي مش عندنا بتفضل */
t("قيد موجود على السحابة بس (كتابة خارجية) بيتحفظ زي ما هو", () => {
  const out = merge([row("X", 99, "2026-12-15T09:00:00Z")], [row("A", 10, "2026-12-15T10:00:00Z")], [], []);
  const byId = Object.fromEntries(out.transactions.map((x) => [x.id, x.amount]));
  assert.strictEqual(byId.X, 99);
  assert.strictEqual(byId.A, 10);
});

/* ٦) deletedTxIds من غير سقف 500 — القص بقى على حجم المستند وقت الحفظ، مش على عدد */
t("deletedTxIds بيحتفظ بكل الأيديهات", () => {
  const ids = Array.from({ length: 600 }, (_, i) => "D" + i);
  const out = merge([], [], ids, []);
  assert.strictEqual(out.deletedTxIds.length, 600);
  const more = Array.from({ length: 2000 }, (_, i) => "E" + i);
  assert.strictEqual(merge([], [], more, []).deletedTxIds.length, 2000);
});

console.log(n + " tests passed");
