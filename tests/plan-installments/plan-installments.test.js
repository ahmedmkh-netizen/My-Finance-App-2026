// يختبر إن صفوف «قسط ضمن خطة التقسيط» (source="installment-due") مش مطالبات مستقلة:
// - isInstallmentDueTx بيميّزها صح
// - مش بتتحسب في عدّاد «بانتظار الاعتماد» ولا في عدّاد معلقات الفئة ولا إجمالي معلقاتها
// - مش بتتحسب في اعتماد الكل، وبتظهر بس تحت فلتر «📅 تقسيط»
// التشغيل: node tests/plan-installments/plan-installments.test.js
const fs = require("fs"), assert = require("assert");
const src = fs.readFileSync(__dirname + "/../../index.src.html", "utf8").replace(/\r\n/g, "\n");

let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("PASS " + m); };

/* ١) الدالة نفسها */
const a = src.indexOf('      const INSTALLMENT_DUE_SOURCE = "installment-due";');
const b = src.indexOf('      const PLAN_INSTALLMENT_HINT = "مش مطالبة إضافية — جوه مديونية الكارت";', a);
assert(a > 0 && b > a, "installment-due block not found");
const block = src.slice(a, src.indexOf("\n", b));
const L = new Function(block + "; return { isInstallmentDueTx, PLAN_INSTALLMENT_BADGE, PLAN_INSTALLMENT_HINT };")();

const row = { id: "inst-1", source: "installment-due", status: "pending", amount: 4379.17, installmentPlanId: "plan-aaib-main", installmentNo: 4 };
const normal = { id: "tx-1", status: "pending", amount: 120, category: "مصاريف" };
const purchase = { id: "tx-2", source: "installment-purchase", installmentPlanId: "plan-aaib-main", status: "paid", amount: 26274 };

ok(L.isInstallmentDueTx(row) === true, "installment-due row is recognised");
ok(L.isInstallmentDueTx(normal) === false, "normal pending row is not an installment-due row");
ok(L.isInstallmentDueTx(purchase) === false, "installment purchase row is not an installment-due row");
ok(L.isInstallmentDueTx(null) === false && L.isInstallmentDueTx(undefined) === false, "null/undefined are safe");
ok(L.PLAN_INSTALLMENT_BADGE.includes("قسط ضمن خطة التقسيط"), "badge says it is a plan installment");
ok(L.PLAN_INSTALLMENT_HINT.includes("جوه مديونية الكارت"), "hint says it is already inside the card debt");

/* ٢) الترابط في الشاشات: أي حد فين بيتفلتر */
const has = (needle, label) => ok(src.includes(needle), label);

has('else arr = arr.filter((t) => !isInstallmentDueTx(t));',
    "transactions log hides plan installments unless the تقسيط filter is on");
has('if (showInstallmentsOnly) arr = arr.filter((t) => !!t.installmentPlanId);',
    "the تقسيط filter still shows them");
has('const pendingCount = useMemo(() => items.filter((t) => t.status !== "paid" && !isInstallmentDueTx(t)).length, [items]);',
    "category card pending counter ignores plan installments");
has('onApproveAll(items.filter((t) => t.status !== "paid" && !isInstallmentDueTx(t)));',
    "approve-all does not sweep plan installments in");
has('{isInstallmentDueTx(t) && (\n                                <span className="lux-badge lux-badge--plan">{PLAN_INSTALLMENT_BADGE}</span>',
    "row shows the plan-installment badge");
has('{isInstallmentDueTx(t) && (\n                                <>\n                                  <span className="lux-card__meta-dot" />\n                                  <span className="lux-tx__plan-hint">{PLAN_INSTALLMENT_HINT}</span>',
    "row shows the hint line");

/* ٣) تفاصيل الفئة + كشف الفئة المطبوع: مش بيعدّوها في «معلق» */
const detail = src.slice(src.indexOf('const CategoryDetailModal = memo('), src.indexOf('const CategoriesView = memo('));
ok(detail.includes('categoryTxRows(transactions, category, selectedMonth, selectedYear)'), "category detail uses the shared category-row filter");
const helperSrc = src.slice(src.indexOf('const categoryTxRows ='), src.indexOf('const categoryTxRows =') + 700);
ok(helperSrc.includes('!isInstallmentDueTx(t)'), "the shared category-row filter excludes plan installments");
const report = src.slice(src.indexOf('const generateCategoryReport ='), src.indexOf('const generateCategoryReport =') + 1400);
ok(report.includes('categoryTxRows(data.transactions, category, selectedMonth, selectedYear)'), "printed category report uses the same filter");

console.log("\n" + n + " passed");
