// يختبر توحيد تصنيفات بولاق: صفط + المرافق والخدمات – بولاق → كهرباء / نت / مياه (بولاق). التشغيل: node tests/catalog/category-alias.test.js
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const def = (name) => {
  const m = new RegExp("^      const " + name + "\\b", "m").exec(src);
  if (!m) throw new Error("missing " + name);
  const rest = src.slice(m.index + 1 + 10);
  const end = rest.search(/^      (const |let |\/\*)/m);
  return src.slice(m.index, m.index + 11 + (end < 0 ? rest.length : end));
};
const body = [def("HANY_TAB_CATEGORY"), def("HANY_SETTLE_CATEGORY"), def("CATALOG"), def("CATEGORY_ALIAS_MAP"), def("normalizeCategory")].join("\n");
const { normalizeCategory, CATALOG } = new Function(body + "\nreturn { normalizeCategory, CATALOG };")();
let failed = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };
const NEW = "كهرباء / نت / مياه (بولاق)";
ok(normalizeCategory("كهرباء / نت / مياه (صفط)") === NEW, "التصنيف القديم (صفط) بيتحول لبولاق");
ok(normalizeCategory("المرافق والخدمات – بولاق") === NEW, "تصنيف المرافق والخدمات – بولاق بيتحول لنفس التصنيف");
ok(normalizeCategory(NEW) === NEW, "الاسم الجديد بيفضل زي ما هو");
ok(CATALOG.filter((c) => c.label === NEW).length === 1, "التصنيف الجديد موجود مرة واحدة في الكتالوج");
ok(CATALOG.every((c) => c.label !== "المرافق والخدمات – بولاق"), "التصنيف الفاضي القديم اتشال من الكتالوج");
ok(CATALOG.every((c) => c.label !== "كهرباء / نت / مياه (صفط)"), "اسم صفط مش موجود في الكتالوج");
ok(normalizeCategory("المرافق والخدمات – العبور") === "كهرباء / نت / مياه (العبور)", "العبور القديم بقى alias للعبور الأساسي (اتدمج في PR التنضيف)");
if (failed) { console.log("\n" + failed + " FAILED"); process.exit(1); } else console.log("\nall passed");
