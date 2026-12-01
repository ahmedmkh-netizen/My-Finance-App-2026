// اختبار توحيد أنواع القيد. التشغيل: node tests/normalize/normalize.test.js
const assert = require("assert"), fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const a = src.indexOf("const normalizeTxTypes"), b = src.indexOf("const migrateData");
if (a < 0 || b < 0) throw new Error("anchor not found");
const normalizeTxTypes = new Function(src.slice(a, b) + "; return normalizeTxTypes;")();
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
t("نص رقمي يتحول لرقم", () => { const r = normalizeTxTypes({ amount: "6456", year: "2026", monthIndex: "11", linkedCardId: "4" }); assert.deepStrictEqual(r, { amount: 6456, year: 2026, monthIndex: 11, linkedCardId: 4 }); });
t("الأرقام والقيم الفاضية بتفضل زي ما هي (نفس الكائن)", () => { const o = { amount: 5.5, year: 2026, linkedCardId: 4 }; assert.strictEqual(normalizeTxTypes(o), o); const e = { amount: "", linkedCardId: "" }; assert.strictEqual(normalizeTxTypes(e), e); });
t("معرّف غير رقمي ما بيتغيرش والمبلغ العشري بيتحفظ", () => { const r = normalizeTxTypes({ amount: "7180.97", linkedCardId: "abc-1" }); assert.strictEqual(r.amount, 7180.97); assert.strictEqual(r.linkedCardId, "abc-1"); });
t("مدخلات غلط", () => { assert.strictEqual(normalizeTxTypes(null), null); });
console.log(n + " tests passed");
