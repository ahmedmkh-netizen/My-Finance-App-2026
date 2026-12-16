// اختبار: تعديل حدود الكروت الفرعية من الإعدادات (normalizeSubCardLimits + setSubCardLimitOn).
// التشغيل: node tests/subcard-limits/subcard-limit-set.test.js
const assert = require("assert"), fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const slice = (a, b) => {
  const i = src.indexOf(a), j = src.indexOf(b, i + a.length);
  if (i < 0 || j < 0) throw new Error("anchor missing: " + a);
  return src.slice(i, j);
};
const body = slice("      const normalizeSubCardLimits = (raw) => {", "      const computeSubCardUsage = (data, card) => {");
const { normalizeSubCardLimits, setSubCardLimitOn, parseSubCardLimit } = new Function(slice("      const toEnglishDigits =", "      const parseNumberInput =") + body + "; return { normalizeSubCardLimits, setSubCardLimitOn, parseSubCardLimit };")()

let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

t("تعديل حد كارت فرعي موجود بيحفظ القيمة", () => {
  const card = { id: 4, subCardLimits: { "1186": 19800 } };
  const out = setSubCardLimitOn(card, "1186", "25000");
  assert.strictEqual(out.subCardLimits["1186"], 25000);
});
t("إضافة حد لكارت فرعي ملوش حد قبل كده", () => {
  const out = setSubCardLimitOn({ id: 1, subCardLimits: { "2014": 10000 } }, "9360", "5,000");
  assert.strictEqual(out.subCardLimits["9360"], 5000);
  assert.strictEqual(out.subCardLimits["2014"], 10000, "باقي الحدود متتأثرش");
});
t("صفر أو فاضي = مسح الحد", () => {
  const card = { id: 4, subCardLimits: { "1186": 19800, "3557": 3000 } };
  assert.deepStrictEqual(setSubCardLimitOn(card, "1186", "0").subCardLimits, { "3557": 3000 });
  assert.deepStrictEqual(setSubCardLimitOn(card, "1186", "").subCardLimits, { "3557": 3000 });
});
t("نص غير رقمي بيتجاهل (ومش بيكسر الحد الحالي)", () => {
  const card = { id: 4, subCardLimits: { "1186": 19800 } };
  assert.deepStrictEqual(setSubCardLimitOn(card, "1186", "abc").subCardLimits, { "1186": 19800 });
  assert.deepStrictEqual(setSubCardLimitOn(card, "1186", "  ").subCardLimits, {});
});
t("رقم سالب مرفوض", () => {
  assert.deepStrictEqual(setSubCardLimitOn({ id: 4, subCardLimits: { "1186": 19800 } }, "1186", "-500").subCardLimits, { "1186": 19800 });
});
t("كسور بتتقرب لقرشين", () => {
  assert.strictEqual(setSubCardLimitOn({ id: 4 }, "1186", "19800.456").subCardLimits["1186"], 19800.46);
});
t("الكارت الأصلي مش بيتغيّر (immutability)", () => {
  const card = { id: 4, subCardLimits: { "1186": 19800 } };
  setSubCardLimitOn(card, "1186", "30000");
  assert.strictEqual(card.subCardLimits["1186"], 19800);
});
t("normalizeSubCardLimits بيشيل القيم الغلط ويحوّل المفاتيح لنص", () => {
  assert.deepStrictEqual(normalizeSubCardLimits({ 1186: "19800", 9360: 0, x: null, 2014: 5000 }), { "1186": 19800, "2014": 5000 });
  assert.deepStrictEqual(normalizeSubCardLimits(null), {});
});

t("الأرقام العربية والفارسية والفواصل العشرية", () => {
  assert.strictEqual(parseSubCardLimit("١٩٬٨٠٠٫٥٠"), 19800.5);
  assert.strictEqual(parseSubCardLimit("۱۹۸۰۰.۵"), 19800.5);
  assert.strictEqual(parseSubCardLimit("19800."), 19800);
});
t("اللصق المخلوط لا يتحوّل لرقم ولا يمسح الحد", () => {
  const card = { subCardLimits: { "1186": 19800 } };
  for (const str of ["1,2", "1abc99", "1..2", "0.001", "1e3", "99999999999999999"]) {
    assert.strictEqual(parseSubCardLimit(str), null);
    assert.strictEqual(setSubCardLimitOn(card, "1186", str), card);
  }
});
console.log(n + " tests passed");
