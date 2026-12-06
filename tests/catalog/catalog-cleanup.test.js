// يختبر تنضيف الكتالوج. التشغيل: node tests/catalog/catalog-cleanup.test.js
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
const has = (l) => CATALOG.filter((c) => c.label === l).length === 1;
ok(has("مصاريف دراسية") && normalizeCategory("التعليم والدروس والأنشطة") === "مصاريف دراسية", "مصاريف دراسية + الاسم القديم alias");
ok(has("مصاريف مناسبات") && normalizeCategory("الترفيه والمناسبات الاجتماعية") === "مصاريف مناسبات", "مصاريف مناسبات + الاسم القديم alias");
ok(has("مشتريات بالتقسيط") && CATALOG.find((c) => c.label === "مشتريات بالتقسيط").group === "التزامات", "مشتريات بالتقسيط في التزامات");
ok(has("مشتريات أونلاين") && has("مصاريف شخصية"), "مشتريات أونلاين ومصاريف شخصية موجودين (محتاجينهم لكتابة الداتا)"),
ok(normalizeCategory("المرافق والخدمات – العبور") === "كهرباء / نت / مياه (العبور)" && !CATALOG.some((c) => c.label === "المرافق والخدمات – العبور"), "العبور اتدمج");
ok(!CATALOG.some((c) => c.label === "مصروف نقدي" || c.label === "المصروفات النقدية الشهرية"), "الاتنين المكررين اتشالوا");
ok(new Set(CATALOG.map((c) => c.label)).size === CATALOG.length && new Set(CATALOG.map((c) => c.id)).size === CATALOG.length, "مفيش تكرار في الأسماء ولا الـid");
ok(["مصاريف دراسية", "مصاريف مناسبات", "مشتريات بالتقسيط"].every((l) => normalizeCategory(l) === l), "الأسماء الجديدة ثابتة");
if (failed) { console.log("\n" + failed + " FAILED"); process.exit(1); } else console.log("\nall passed");
