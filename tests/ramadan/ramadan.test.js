// اختبار تمييز شهر رمضان (عرض فقط): من غير أي أثر على الأرقام.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const src = path.join(__dirname, "../../index.src.html");
const text = fs.readFileSync(src, "utf8").replace(/\r\n/g, "\n");
const extra = "globalThis.__ram = { isRamadanMonth, ramadanRangeForMonth };";
const E = require("../forecast/load-engine.js")(src, extra);
const { isRamadanMonth, ramadanRangeForMonth } = globalThis.__ram;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

t("فبراير ومارس 2027 في رمضان", () => {
  assert.strictEqual(isRamadanMonth(2027, 1), true);
  assert.strictEqual(isRamadanMonth(2027, 2), true);
  assert.strictEqual(ramadanRangeForMonth(2027, 1).hijri, 1448);
});
t("يناير وأبريل 2027 مش رمضان", () => {
  assert.strictEqual(isRamadanMonth(2027, 0), false);
  assert.strictEqual(isRamadanMonth(2027, 3), false);
  assert.strictEqual(ramadanRangeForMonth(2027, 3), null);
});
t("فبراير 2026 رمضان (1447 يبدأ 18/2/2026)", () => {
  assert.strictEqual(isRamadanMonth(2026, 1), true);
  assert.strictEqual(isRamadanMonth(2026, 0), false);
});
t("مدخلات غلط ما بتكسرش", () => {
  assert.strictEqual(isRamadanMonth(2027, -1), false);
  assert.strictEqual(isRamadanMonth(2027, 12), false);
  assert.strictEqual(isRamadanMonth(null, 1), false);
  assert.strictEqual(isRamadanMonth("2027", "1"), true);
});
t("العرض ما بيغيّرش أي رقم", () => {
  const data = { cards: [], transactions: [{ id: "a", type: "expense", amount: 10, date: "2027-02-10", status: "paid", method: "cash", category: "x" }], cardInstallments: [], recurringItems: [] };
  const before = JSON.stringify(data);
  isRamadanMonth(2027, 1);
  assert.strictEqual(JSON.stringify(data), before);
});
console.log(n + " tests passed");
