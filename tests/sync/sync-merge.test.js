// يختبر mergeCloudFields (الدمج الثلاثي) المستخرج من index.src.html. التشغيل: node tests/sync/sync-merge.test.js
const fs = require("fs"), path = require("path"), vm = require("vm");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const a = src.indexOf("// SYNC_MERGE_START"), b = src.indexOf("// SYNC_MERGE_END");
if (a < 0 || b < 0) throw new Error("sync merge block not found");
const ctx = {}; vm.createContext(ctx);
vm.runInContext(src.slice(a, b) + "\nthis.mergeCloudFields = mergeCloudFields;", ctx);
const merge = (base, local, remote) => JSON.parse(JSON.stringify(ctx.mergeCloudFields(base, local, remote)));
let failed = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };
const eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
const rec = (id, amount, extra = {}) => ({ id, title: id, amount, ...extra });

// 1) موبايل قديم ما لمسش المتكرر، والسحابة اتضاف فيها بند: الحفظ ما يمسحش البند الجديد
{
  const base = { recurringItems: [rec("r1", "700")], accountsData: { cash: { balance: 10 } } };
  const remote = { recurringItems: [rec("r1", "700"), rec("r2", "1000")], accountsData: { cash: { balance: 10 } } };
  const local = { recurringItems: [rec("r1", "700")], accountsData: { cash: { balance: 10 } }, someUiOnly: 1 };
  const m = merge(base, local, remote);
  ok(m.recurringItems.length === 2 && m.recurringItems[1].id === "r2", "stale phone does not delete a recurring item added on cloud");
}
// 2) الموبايل أضاف بند والسحابة أضافت بند تاني: الاتنين يفضلوا
{
  const base = { recurringItems: [rec("r1", "700")] };
  const m = merge(base, { recurringItems: [rec("r1", "700"), rec("rL", "5")] }, { recurringItems: [rec("r1", "700"), rec("rR", "6")] });
  ok(eq(m.recurringItems.map((x) => x.id).sort(), ["r1", "rL", "rR"]), "both-sides additions are kept");
}
// 3) تعديل نفس البند على الجهتين: السحابة تكسب (بدون updatedAt)
{
  const base = { recurringItems: [rec("r1", "700")] };
  const m = merge(base, { recurringItems: [rec("r1", "800")] }, { recurringItems: [rec("r1", "900")] });
  ok(m.recurringItems[0].amount === "900", "same item edited both sides: cloud wins");
}
// 4) الجهاز عدّل بند والسحابة ما لمستوش: تعديل الجهاز يفضل
{
  const base = { recurringItems: [rec("r1", "700")] };
  const m = merge(base, { recurringItems: [rec("r1", "800")] }, { recurringItems: [rec("r1", "700")] });
  ok(m.recurringItems[0].amount === "800", "local edit survives when cloud unchanged");
}
// 5) السحابة حذفت بند (مفيش تعديل محلي): ما يرجعش من الجهاز القديم
{
  const base = { recurringItems: [rec("r1", "700"), rec("r2", "500")] };
  const m = merge(base, { recurringItems: [rec("r1", "700"), rec("r2", "500")], x: 1 }, { recurringItems: [rec("r1", "700")] });
  ok(eq(m.recurringItems.map((x) => x.id), ["r1"]), "item deleted on cloud does not come back from stale phone");
  const m2 = merge(base, { recurringItems: [rec("r1", "700"), rec("r2", "500"), rec("r3", "1")] }, { recurringItems: [rec("r1", "700")] });
  ok(eq(m2.recurringItems.map((x) => x.id), ["r1", "r3"]), "cloud deletion + local addition: deletion honoured, addition kept");
}
// 6) أرشيف المحذوفات و auditLog append-only
{
  const base = { deletedTxArchive: [{ id: "a1" }], auditLog: [{ id: "x1" }] };
  const m = merge(base, { deletedTxArchive: [{ id: "a1" }, { id: "aL" }], auditLog: [{ id: "x1" }, { id: "xL" }] }, { deletedTxArchive: [{ id: "a1" }, { id: "aR" }], auditLog: [{ id: "xR" }, { id: "x1" }] });
  ok(eq(m.deletedTxArchive.map((x) => x.id).sort(), ["a1", "aL", "aR"]), "deletedTxArchive is a union");
  ok(eq(m.auditLog.map((x) => x.id).sort(), ["x1", "xL", "xR"]), "auditLog is a union");
}
// 7) tombstone المتكرر المحذوف يكسب
{
  const base = { materializedRecurring: { "r1-2026-12": true } };
  const m = merge(base, { materializedRecurring: { "r1-2026-12": true, "r1-2027-01": true } }, { materializedRecurring: { "r1-2026-12": "deleted" } });
  ok(m.materializedRecurring["r1-2026-12"] === "deleted" && m.materializedRecurring["r1-2027-01"] === true, "deleted recurring instance stays deleted, new key kept");
  const m2 = merge(base, { materializedRecurring: { "r1-2026-12": "deleted" } }, { materializedRecurring: { "r1-2026-12": true, "k": true } });
  ok(m2.materializedRecurring["r1-2026-12"] === "deleted", "local tombstone beats remote true");
}
// 8) accountsData: حقول مختلفة على الجهتين
{
  const base = { accountsData: { cash: { balance: 1 }, cib: { balance: 2 } } };
  const m = merge(base, { accountsData: { cash: { balance: 5 }, cib: { balance: 2 } } }, { accountsData: { cash: { balance: 1 }, cib: { balance: 9 } } });
  ok(m.accountsData.cash.balance === 5 && m.accountsData.cib.balance === 9, "per-key 3-way on accountsData");
}
// 9) حقول الحركات/الميزانيات/__ مش بتتلمس
{
  const m = merge({ transactions: [], __docVersion: 1 }, { transactions: [{ id: 1 }], __docVersion: 1, budgets: { a: 1 } }, { transactions: [], __docVersion: 2, budgets: { a: 2 } });
  ok(!("transactions" in m) && !("__docVersion" in m) && !("budgets" in m), "handled/meta keys are left to the existing merge");
}
// 10) مفيش base: ما نعملش حاجة
ok(eq(merge(null, { a: 1 }, { a: 2 }), {}), "no base: no field merge (existing behaviour)");
// 11) الجهاز ما غيّرش حاجة: ياخد السحابة كلها
{
  const base = { cardInstallments: [{ id: "p1", remaining: 4 }], loans: [{ id: "l1", paid: 1 }] };
  const remote = { cardInstallments: [{ id: "p1", remaining: 3 }], loans: [{ id: "l1", paid: 2 }] };
  const m = merge(base, JSON.parse(JSON.stringify(base)), remote);
  ok(eq(m, remote), "untouched phone adopts all cloud values (installments, loans)");
}
// 12) سيناريو موبايلين مفتوحين: A و B بدأوا من نفس النسخة، كل واحد بيحفظ بالتتابع
{
  let cloud = { recurringItems: [rec("r1", "700")], loans: [{ id: "l1", paid: 1 }] };
  const base = JSON.parse(JSON.stringify(cloud));
  const A = { ...JSON.parse(JSON.stringify(cloud)), recurringItems: [rec("r1", "700"), rec("rA", "1")] };
  const B = { ...JSON.parse(JSON.stringify(cloud)), loans: [{ id: "l1", paid: 2 }] };
  cloud = { ...cloud, ...A, ...merge(base, A, cloud) };           // A يحفظ
  cloud = { ...cloud, ...B, ...merge(base, B, cloud) };           // B (لسه base القديم) يحفظ
  ok(cloud.recurringItems.length === 2 && cloud.loans[0].paid === 2, "two phones saving in sequence from the same base: both edits survive");
}
// 13) تعديل الـ ops (زي كتابتنا) ما يتمسحش من موبايل قديم بيحفظ حاجة تانية
{
  const base = { recurringItems: [rec("r1", "700")], deletedTxArchive: [], accountsData: { cash: { balance: 0 } } };
  const remote = { recurringItems: [rec("r1", "700"), rec("r-new", "1000", { day: "5" })], deletedTxArchive: [{ id: "d1" }], accountsData: { cash: { balance: 0 } } };
  const local = { ...base, recurringItems: [rec("r1", "700")], extraNote: "phone edit", deletedTxArchive: [] };
  const m = merge(base, local, remote);
  ok(m.recurringItems.length === 2 && m.deletedTxArchive.length === 1, "regression: server-side (ops) writes survive a stale phone save");
}
if (failed) { console.log("\n" + failed + " FAILED"); process.exit(1); } else console.log("\nall passed");
