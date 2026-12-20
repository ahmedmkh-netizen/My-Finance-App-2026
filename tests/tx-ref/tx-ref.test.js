// اختبارات مرجع الحركة (TX-XXXXXXXXXXXX) — بيانات تجريبية بس، مفيش أي بيانات حقيقية.
// التشغيل: node tests/tx-ref/tx-ref.test.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8");
const start = src.indexOf("/* ═══════════════ V94 — مرجع الحركة");
const end = src.indexOf("/* ═══════════════ DATA REDUCER");
if (start < 0 || end < 0 || end < start) throw new Error("tx-ref block not found in index.src.html");
const block = src.slice(start, end);
const api = new Function(block + "\nreturn { txRef, txRefId, TX_REF_PREFIX };" )();
const { txRef } = api;

let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const tx = (o) => ({ id: o.id, date: "2026-12-01", amount: 10, type: "expense", status: "paid", ...o });

t("المرجع مشتق من معرّف الحركة وصيغته ثابتة", () => {
  const r = txRef(tx({ id: "6cc7249f-0e92-4610-b450-26ebeba9d65c" }));
  assert.match(r, /^TX-[0-9A-HJKMNP-TV-Z]{12}$/);
});

t("نفس المعرّف = نفس المرجع دايمًا (ثابت عبر الأجهزة والتعديلات)", () => {
  const a = txRef(tx({ id: "abc-123", amount: 10, date: "2026-12-01" }));
  const b = txRef(tx({ id: "abc-123", amount: 999, date: "2027-03-04", status: "pending", category: "أي حاجة" }));
  assert.strictEqual(a, b);
});

t("المرجع ما بيتغيرش لو الحركة اتعدّلت أو اتحذفت ورجعت", () => {
  const id = "rec-r-65523672-ff2b-40fc-b09e-4441af62e0f7-2027-ديسمبر";
  assert.strictEqual(txRef({ id }), txRef({ id, amount: 1, status: "void" }));
});

t("معرّفات مختلفة = مراجع مختلفة (1000 معرّف، مفيش تصادم)", () => {
  const ids = new Set();
  for (let i = 0; i < 1000; i++) ids.add(txRef({ id: `id-${i}-${(i * 7919).toString(36)}` }));
  assert.strictEqual(ids.size, 1000);
});

t("بيشتغل مع كل صيغ المعرّفات الموجودة (uuid و rec-r و inst-plan)", () => {
  const ids = [
    "6cc7249f-0e92-4610-b450-26ebeba9d65c",
    "rec-r-1fee9933-09bd-412f-9cd3-0a0f25723e8b-2027-ديسمبر",
    "inst-plan-aaib-main-2027-01",
    "fix-buy-plan-adib-merged-1793863797137",
  ];
  const refs = ids.map((id) => txRef({ id }));
  assert.ok(refs.every((r) => /^TX-[0-9A-HJKMNP-TV-Z]{12}$/.test(r)));
  assert.strictEqual(new Set(refs).size, ids.length);
});

t("مش بيلمس البيانات ولا بيضيف حقول", () => {
  const row = tx({ id: "x1", amount: 42 });
  const snapshot = JSON.stringify(row);
  txRef(row);
  assert.strictEqual(JSON.stringify(row), snapshot);
  assert.strictEqual(row.ref, undefined);
});

t("حركة من غير معرّف = مرجع فاضي (مفيش تخمين)", () => {
  assert.strictEqual(txRef({}), "");
  assert.strictEqual(txRef(null), "");
});

t("مستقل عن المبلغ والتاريخ والتصنيف (مفيش خلط مع مرجع البنك)", () => {
  const base = txRef({ id: "same-id" });
  assert.strictEqual(base, txRef({ id: "same-id", smsRawText: "IPN 678201683938", amount: 49710 }));
});

console.log(`\n${n} tests passed`);
