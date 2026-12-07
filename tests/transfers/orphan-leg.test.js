// تحويل داخلي = له طرف داخل. غير كده بيتصنّف حسب تصنيفه. التشغيل: node tests/transfers/orphan-leg.test.js
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const def = (name) => {
  const m = new RegExp("^      const " + name + "\\b", "m").exec(src);
  if (!m) throw new Error("missing " + name);
  const rest = src.slice(m.index + 1 + 10);
  const end = rest.search(/^      (const |let |\/\*)/m);
  return src.slice(m.index, m.index + 11 + (end < 0 ? rest.length : end));
};
const names = ["FLOW", "_transferIndexCache", "getInternalTransferIds", "classifyFlow"];
const body = "const HANY_TAB_METHOD='hany_tab';const CREDIT_CARD_METHOD_IDS=['cib_card','aaib_card','adib_card','cib_swype'];const PAYMENT_METHODS_WITHOUT_ACCOUNT=new Set(['hany_tab']);const BANK_FEE_CATEGORIES=new Set(['رسوم تحويلات']);" +
  "const isCarryoverMarker=()=>false,isHanyRefund=()=>false,isHanySettleCategory=()=>false,isCardPaymentTx=()=>false,isInstallmentDueTx=(t)=>!!t&&t.source===\"installment-due\";\n" + names.map(def).join("\n") + "\nreturn { FLOW, classifyFlow };";
const { FLOW, classifyFlow } = new Function(body)();
let failed = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };
const mk = (o) => Object.assign({ status: "paid", amount: 100, method: "cib_savings" }, o);
const all = [
  mk({ id: "a1", type: "expense", linkedTransferId: "T1", transferDirection: "out", category: "تحويلات" }),
  mk({ id: "a2", type: "income", linkedTransferId: "T1", transferDirection: "in", category: "تحويلات واردة", method: "cash" }),
  mk({ id: "a3", type: "expense", linkedTransferId: "T1", transferDirection: "fee", category: "رسوم تحويلات", amount: 5 }),
  mk({ id: "b1", type: "expense", linkedTransferId: "T2", transferDirection: "out", category: "مصاريف مناسبات", source: "external-transfer", amount: 20000 }),
  mk({ id: "b2", type: "expense", linkedTransferId: "T2", transferDirection: "fee", category: "رسوم تحويلات", source: "external-transfer", amount: 20 }),
];
ok(classifyFlow(all[0], all) === FLOW.TRANSFER_OUT, "تحويل داخلي (خروج) فاضل تحويل");
ok(classifyFlow(all[1], all) === FLOW.TRANSFER_IN, "تحويل داخلي (دخول) فاضل تحويل");
ok(classifyFlow(all[2], all) === FLOW.TRANSFER_OUT, "رسوم تحويل داخلي فاضلة زي ما هي");
ok(classifyFlow(all[3], all) === FLOW.CASH_EXPENSE, "تحويل لشخص بدون طرف داخل بقى مصروف");
ok(classifyFlow(all[4], all) === FLOW.CASH_EXPENSE, "رسوم التحويل الخارجي بقت مصروف");
ok(classifyFlow({ type: "expense", status: "pending", source: "installment-due", category: "الالتزامات البنكية والتمويلية", linkedCardId: 2 }, all) === FLOW.VOID, "قسط الخطة المولّد مش مصروف ولا سداد كارت");
ok(classifyFlow(all[3]) === FLOW.TRANSFER_OUT, "بدون قايمة الحركات السلوك القديم");
if (failed) { console.log("\n" + failed + " FAILED"); process.exit(1); } else console.log("\nall passed");
