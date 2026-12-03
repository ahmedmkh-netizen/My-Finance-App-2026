const fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const def = (name) => {
  const m = new RegExp("^      const " + name + "\\b", "m").exec(src);
  if (!m) throw new Error("missing " + name);
  const rest = src.slice(m.index + 1 + 10);
  const end = rest.search(/^      (const |let |\/\*)/m);
  return src.slice(m.index, m.index + 11 + (end < 0 ? rest.length : end));
};
const parse = new Function(["getLocalISODate", "CARD_LAST4_MAP"].map((n) => (n === "getLocalISODate" ? "" : "")).join("") +
  "const getLocalISODate=()=>'2026-12-03';" + def("CARD_LAST4_MAP") + "\n" + def("parseBankSms") + "\nreturn parseBankSms;")();
let r = parse("You have received a transfer reference #fe5ace21 with EGP 800 from ismail zakaria through IPN on 03/12/2026 at 16:02. For inquiries, call 19555.");
assert(r.ok && r.type === "income" && r.amount === 800 && r.date === "2026-12-03" && r.ref === "fe5ace21" && r.time === "16:02");
r = parse("Your account ending with ********8238 is debited with amount EGP 9,930.07DR On 02 DEC 2026 with transfer to  another account.  For more information, please contact 19666.");
assert(r.ok && r.type === "expense" && r.amount === 9930.07 && r.date === "2026-12-02" && r.method === "cib_savings");
r = parse("Your debit card **2106 was debited by EGP 1,125.00 at MAIN BRANCH            EGCAIRO        EG. Available balance is EGP 4,175.00.");
assert(r.ok && r.amount === 1125 && r.method === "aaib_savings" && r.availableBalance === 4175);
r = parse("Your Covered Card *9982 was credited by EGP1.00 from Amazon Verify, EGYPT on 23/11/26 at 15:59");
assert(r.ok && r.type === "income" && r.amount === 1 && r.date === "2026-11-23" && r.linkedCardId === 4);
r = parse("Your Covered Card *9982 was charged for EGP6456.00 at valU shop, EGYPT on 01/12/26 at 13:26. Your available card limit is EGP31947.06");
assert(r.ok && r.amount === 6456 && r.type === "expense" && r.linkedCardId === 4);
r = parse("Your credit card ending with#9352 was charged for EGP 14.04 at Uber on 26/11/26  at 23:28. Card available limit is EGP  4860.05.");
assert(r.ok && r.amount === 14.04 && r.linkedCardId === 1);
r = parse("The transaction on your credit card#9352  from Uber  with EGP 48.97 on 26/11/26  at 23:21 has been refunded. Please try again.");
assert(r.ok && r.type === "income" && r.amount === 48.97);
assert(!parse("Use OTP 123456 to confirm").ok);
console.log("sms parser ok");
