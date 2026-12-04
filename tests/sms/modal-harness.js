// يبني صفحة اختبار بتشغل SmsParserModal الحقيقي (من index.src.html) في كروم بدل الاعتماد على المحاكاة:
//   node tests/sms/modal-harness.js > /tmp/modal.html   ثم افتحها بـ  #A  أو  #B  (سيناريو)
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const def = (name) => {
  const m = new RegExp("^      const " + name + "\\b", "m").exec(src);
  if (!m) throw new Error("missing " + name);
  const rest = src.slice(m.index + 11);
  const end = rest.search(/^      (const |let |\/\*)/m);
  return src.slice(m.index, m.index + 11 + (end < 0 ? rest.length : end));
};
const a = src.indexOf("// SMS_IMPORT_START"), b = src.indexOf("// SMS_IMPORT_END");
const ca = src.indexOf("/* ═══════════════ SMS PARSER MODAL ═══════════════ */"), cb = src.indexOf("/* ═══════════════ PENDING CLOSE MODAL ═══════════════ */");
const style = (src.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || "";
const stubs = `
const { useState, useMemo, useEffect, memo } = React;
const getLocalISODate = () => "2026-12-05";
const ACCOUNT_KEYS = ["cib_savings","aaib_savings","cash","fawry","etisalat"];
const normalizeCategory = (c) => c; const getSafeId = (() => { let i = 0; return () => "new-" + (++i); })(); const sortTransactions = (x) => x; const isMonthClosed = () => false;
const fmt = (n) => Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const CATEGORY_GROUPS = { income: { "العهد والتحويلات": ["تحويلات واردة"] }, expense: { "زكاة": ["الزكاة والتبرعات"], "معيشة": ["مصروفات المعيشة اليومية"] } };
const PAYMENT_METHODS = [{id:"aaib_savings",label:"AAIB توفير • 2106"},{id:"cib_savings",label:"CIB توفير • 1809"},{id:"cash",label:"الكاش"},{id:"cib_card",label:"CIB Titanium • 1016"},{id:"adib_card",label:"ADIB Tainum • 9982"}];
const getCardMethod = (c) => c && c.method;
const computeBalancesAsOf = (d) => d.__balances;
const Modal = ({ children, title }) => <div className="modal-card" style={{background:"#fff",padding:12,borderRadius:16}}><h3 style={{fontWeight:800}}>{title}</h3>{children}</div>;
const PickerSelect = ({ children, ...p }) => <select {...p}>{children}</select>;
const SafeDateInput = ({ value, onChange, className }) => <input className={className} type="date" value={value} onChange={(e) => onChange(e.target.value)} />;
const Sparkles = () => <span>✨</span>, CheckCircle2 = () => <span>✔</span>, AlertTriangle = () => <span>⚠</span>, Save = () => <span>💾</span>;
`;
const driver = `
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const setVal = (el, v) => { const proto = el.tagName === "SELECT" ? HTMLSelectElement.prototype : el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v); el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })); };
const clickText = (t) => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.includes(t)); if (!b) throw new Error("no button " + t); b.click(); };
const S1 = "Transfer reference #12d6f021 of EGP 200.00 has been debited from your account 1001-01 through IPN on 04/12/2026 at 21:55, your available balance is 6008.23.";
const S2 = "Transfer reference #7c97e852 of EGP 200.00 has been debited from your account 1001-01 through IPN on 04/12/2026 at 21:57, your available balance is 5807.73.";
const S3 = "Transfer reference #a91b22c3 of EGP 350.00 has been debited from your account 1002-05 through IPN on 04/12/2026 at 22:10, your available balance is 100.00.";
const S4 = "Transfer reference #b00c0001 of EGP 120.00 has been debited from your account 1001-01 through IPN on 04/12/2026 at 22:20, your available balance is 5500.00.";
const calls = [], notes = [];
const scenario = location.hash.slice(1) || "A";
const data = { transactions: scenario === "B" ? [{ id: "old1", description: "تحويل زكاة إلى صفاء - IPN #12d6f021 (21:55)", amount: "200", date: "2026-12-04", method: "aaib_savings", type: "expense", status: "paid" }] : [], cards: [], smsAccountAliases: {}, __balances: { aaib_savings: scenario === "B" ? 5807.73 : 6208.73, cib_savings: 100 } };
const dispatch = (a) => calls.push(a);
const addNotification = (n) => notes.push(n.title);
ReactDOM.createRoot(document.getElementById("root")).render(<SmsParserModal isOpen={true} onClose={() => calls.push({ type: "CLOSE" })} dispatch={dispatch} addNotification={addNotification} saveHistory={() => calls.push({ type: "HISTORY" })} data={data} />);
(async () => {
  try {
    await sleep(300);
    const ta = document.querySelector("textarea");
    setVal(ta, scenario === "A" ? S1 + "\\n\\n" + S2 : S1 + "\\n\\n" + S3 + "\\n\\n" + S4);
    await sleep(100); clickText("حلّل"); await sleep(300);
    const selects = () => [...document.querySelectorAll("select")];
    const text = () => document.getElementById("root").innerText;
    const out = { scenario, afterAnalyze: text().replace(/\\s+/g, " ") };
    if (scenario === "A") {
      selects().forEach((s, i) => { if (i % 2 === 0) setVal(s, "الزكاة والتبرعات"); });
      await sleep(100);
      const texts = [...document.querySelectorAll("input[type=text]")];
      out.feeValues = texts.map((t) => t.value);
      const rec = texts.filter((t) => t.placeholder === "اسم المستلم"); setVal(rec[0], "صفاء"); setVal(rec[1], "أم أحمد عامر");
      await sleep(100);
      out.beforeSave = text().replace(/\\s+/g, " ");
      document.body.setAttribute("data-ready", "1");
      clickText("حفظ كمعلّق"); await sleep(200);
      out.calls = calls; out.notes = notes;
    } else {
      selects().forEach((s, i) => { if (s.querySelector("option[value='الزكاة والتبرعات']")) setVal(s, "الزكاة والتبرعات"); });
      await sleep(100);
      out.unknownAccountHasPicker = /مش معروف/.test(text());
      out.saveBtn = [...document.querySelectorAll("button")].map((b) => b.textContent).filter((t) => /حفظ/.test(t));
      out.beforeSave = text().replace(/\\s+/g, " ");
    }
    document.getElementById("out").textContent = JSON.stringify(out);
  } catch (e) { document.getElementById("out").textContent = "ERR " + e.message; }
})();
`;
const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=390">
<script src="https://unpkg.com/react@18/umd/react.development.js"></script><script src="https://unpkg.com/react-dom@18/umd/react-dom.development.js"></script><script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
<script src="https://cdn.tailwindcss.com"></script><style>${style}</style></head><body style="max-width:390px;margin:0;padding:8px"><div id="root"></div><pre id="out" style="display:none"></pre>
<script type="text/babel" data-type="module">${stubs}
${["safeNumber", "roundMoney", "parseISODate", "toEnglishDigits", "parseNumberInput", "CARD_LAST4_MAP", "parseBankSms", "ALL_MONTHS", "KIND", "ADVANCE_CATEGORY"].map(def).join("\n")}
${src.slice(a, b)}
${src.slice(ca, cb)}
${driver}
</script></body></html>`;
process.stdout.write(html);
