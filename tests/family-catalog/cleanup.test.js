// يختبر تنضيف كتالوج المحل. التشغيل: node tests/family-catalog/cleanup.test.js
const fs = require("fs"), path = require("path"), vm = require("vm");
const html = fs.readFileSync(path.join(__dirname, "../../family.html"), "utf8");
const grab = (name) => {
  const m = new RegExp("^var " + name + " = ", "m").exec(html);
  if (!m) throw new Error("missing " + name);
  const end = html.indexOf("\n\n", m.index);
  return html.slice(m.index, end < 0 ? html.length : end);
};
const fn = (() => { const m = /^function cleanupCatalog\(\)\{/m.exec(html); const start = m.index; const end = html.indexOf("\n}\n", start) + 3; return html.slice(start, end); })();
const ctx = { console };
vm.createContext(ctx);
vm.runInContext("var selectedCategory='drinks'; var CATEGORIES={}, ITEM_PRICES={}, ITEM_LOGOS={};", ctx);
vm.runInContext(["CATALOG_LABEL_RENAME","CATALOG_MERGE_INTO","CATALOG_DROP_EMPTY","CATALOG_DROP_EMPTY_LABELS","CATALOG_ITEM_SPELLING","CATALOG_ITEM_MOVE"].map(grab).join("\n") + "\n" + fn, ctx);
vm.runInContext(`
CATEGORIES = {
  frozen:{label:'مجمدات',items:['جبنة موتزاريلا','جبنة موتزاريلا نص كيلو','جبنة موتزاريلا ربع كيلو']},
  cheeses:{label:'أجبان',items:['جبنة موزاريلا','جبنة رومي']},
  extra:{label:'أصناف إضافية',items:['LM','نكست','ميرندا','بسكويت 5','ويفر','مناديل','كيك 10','عصير جهينة','هوهوز','لبن نيدو','مولتو 5','عصير بيتي']},
  smokes:{label:'سجاير',items:['سجاير']},
  drinks:{label:'مشروبات وعصائر',items:['بيبسي']},
  sweets:{label:'حلويات وبسكويت',items:['شوكولاتة']},
  dairy:{label:'ألبان وبيض',items:['لبن']},
  basics:{label:'بقالة',items:['زيت']},
  desserts:{label:'حلويات مُعلبة',items:['ارز بلبن']},
  cat_1792778382443:{label:'كادبري',items:[]},
  cleaning:{label:'منظفات وعناية',items:[]}
};
ITEM_PRICES = {'جبنة موتزاريلا':60,'جبنة موزاريلا':60,'جبنة موتزاريلا نص كيلو':75,'بيبسي':45,'شوكولاتة':20,'ارز بلبن':25,'صنف ميت':10};
ITEM_LOGOS = {'بيبسي':'x','صنف ميت':'y'};
cleanupCatalog();
`, ctx);
let failed = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };
const C = ctx.CATEGORIES, P = ctx.ITEM_PRICES, L = ctx.ITEM_LOGOS;
ok(!C.frozen, "مجمدات اتشالت");
ok(C.cheeses.items.indexOf("جبنة موزاريلا") >= 0 && C.cheeses.items.indexOf("جبنة موزاريلا نص كيلو") >= 0, "أصناف المجمدات دخلت أجبان");
ok(C.cheeses.items.filter((i) => i === "جبنة موزاريلا").length === 1, "موزاريلا مكررة اتشالت");
ok(!C.extra, "أصناف إضافية اتشالت بعد التوزيع");
ok(C.smokes.items.indexOf("LM") >= 0 && C.smokes.items.indexOf("نكست") >= 0, "السجاير راحت سجاير");
ok(C.sweets.items.indexOf("شوكولاتة") >= 0, "الحلويات زي ما هي");
ok(C.desserts.label === "تحلية", "حلويات مُعلبة بقت تحلية");
ok(!C.cat_1792778382443 && !C.cleaning, "التصنيفين الفاضيين اتشالوا");
ok(P["صنف ميت"] === 10 && L["صنف ميت"] === "y", "السعر واللوجو اللي مالهمش صنف بيفضلوا محفوظين (مفيش مسح)");
ok(P["بيبسي"] === 45 && P["ارز بلبن"] === 25, "أسعار الأصناف الحقيقية ما اتلمستش");
ok(C.basics.items.indexOf("زيت") >= 0 && C.basics.items.indexOf("مناديل") >= 0 && C.drinks.items[0] === "بيبسي", "باقي التصنيفات ما اتلمستش (ومناديل دخلت بقالة)");
ok(P["جبنة موزاريلا نص كيلو"] === 75, "سعر الصنف بيتنقل مع توحيد الإملاء بدل ما يتمسح");
if (failed) { console.log("\n" + failed + " FAILED"); process.exit(1); } else console.log("\nall passed");
