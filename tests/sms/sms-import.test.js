// يختبر استيراد رسائل البنك (الأنماط، التكرار بالمرجع، الحساب المجهول، فرق الرصيد، الرسوم، بناء الصفوف) على الرسائل الحقيقية اللي شفناها.
// التشغيل: node tests/sms/sms-import.test.js
const fs = require("fs"), path = require("path"), assert = require("assert"), vm = require("vm");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const def = (name) => {
  const m = new RegExp("^      const " + name + "\\b", "m").exec(src);
  if (!m) throw new Error("missing " + name);
  const rest = src.slice(m.index + 11);
  const end = rest.search(/^      (const |let |\/\*)/m);
  return src.slice(m.index, m.index + 11 + (end < 0 ? rest.length : end));
};
const a = src.indexOf("// SMS_IMPORT_START"), b = src.indexOf("// SMS_IMPORT_END");
const code = ["const getLocalISODate=()=>'2026-12-05';", 'const ACCOUNT_KEYS=["cib_savings","aaib_savings","cash","fawry","etisalat"];',
  ...["safeNumber", "roundMoney", "parseISODate", "toEnglishDigits", "parseNumberInput", "CARD_LAST4_MAP", "parseBankSms"].map(def), src.slice(a, b),
  "return {parseBankSms,smsSplitMessages,smsFindDuplicate,smsFindPossibleDuplicate,smsBalanceCheck,smsSuggestFee,smsComputeChecks,smsBuildRows};"].join("\n");
const L = new Function(code)();
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("PASS " + m); };

const S1 = "Transfer reference #12d6f021 of EGP 200.00 has been debited from your account 1001-01 through IPN on 04/12/2026 at 21:55, your available balance is 6008.23.";
const S2 = "Transfer reference #7c97e852 of EGP 200.00 has been debited from your account 1001-01 through IPN on 04/12/2026 at 21:57, your available balance is 5807.73.";
// 1) IPN الصادر الاتنين
let r = L.parseBankSms(S1);
ok(r.ok && r.type === "expense" && r.amount === 200 && r.ref === "12d6f021" && r.date === "2026-12-04" && r.time === "21:55" && r.availableBalance === 6008.23 && r.method === "aaib_savings" && r.accountRef === "1001-01", "outgoing IPN #12d6f021 parsed (amount, ref, date, time, balance, AAIB 2106 via 1001-01)");
r = L.parseBankSms(S2);
ok(r.ok && r.ref === "7c97e852" && r.time === "21:57" && r.availableBalance === 5807.73, "outgoing IPN #7c97e852 parsed");
// 2) باقي الأنماط الحقيقية (CIB 8238 = دفع SWYPE، ADIB، CIB كارت، AAIB، IPN وارد، مرتجع، OTP)
r = L.parseBankSms("Your account ending with ********8238 is debited with amount EGP 59.75DR On 04 DEC 2026 with transfer to  another account.  For more information, please contact 19666.");
ok(r.ok && r.method === "cib_savings" && r.amount === 59.75 && r.date === "2026-12-04", "CIB account 8238 debit (the SWYPE card payment SMS)");
r = L.parseBankSms("Your Covered Card *9982 was charged for EGP6456.00 at valU shop, EGYPT on 01/12/26 at 13:26. Your available card limit is EGP31947.06");
ok(r.ok && r.linkedCardId === 4 && r.amount === 6456, "ADIB charge");
r = L.parseBankSms("Your Covered Card *9982 was credited by EGP1.00 from Amazon Verify, EGYPT on 23/11/26 at 15:59");
ok(r.ok && r.type === "income" && r.linkedCardId === 4, "ADIB credit");
r = L.parseBankSms("Your credit card ending with#9352 was charged for EGP 14.04 at Uber on 26/11/26  at 23:28. Card available limit is EGP  4860.05.");
ok(r.ok && r.linkedCardId === 1, "CIB credit card purchase");
r = L.parseBankSms("Your debit card **2106 was debited by EGP 1,125.00 at MAIN BRANCH            EGCAIRO        EG. Available balance is EGP 4,175.00.");
ok(r.ok && r.method === "aaib_savings" && r.availableBalance === 4175, "AAIB debit card withdrawal with balance");
r = L.parseBankSms("You have received a transfer reference #fe5ace21 with EGP 800 from ismail zakaria through IPN on 03/12/2026 at 16:02. For inquiries, call 19555.");
ok(r.ok && r.type === "income" && r.ref === "fe5ace21" && !r.method, "incoming IPN (account not in the SMS)");
ok(!L.parseBankSms("Use OTP 123456 to confirm").ok, "OTP rejected");
// 3) تقسيم الرسائل
ok(L.smsSplitMessages(S1 + "\n\n" + S2).length === 2, "split two messages separated by a blank line");
ok(L.smsSplitMessages(S1 + "\n" + S2).length === 2, "split two messages on consecutive lines");
ok(L.smsSplitMessages(S1.slice(0, 60) + "\n" + S1.slice(60)).length === 1, "one message wrapped over two lines stays one");
// 4) التكرار بالمرجع
const mine = [{ id: "t1", description: "تحويل زكاة إلى صفاء - IPN #12d6f021 (21:55)", amount: "200", date: "2026-12-04", method: "aaib_savings", type: "expense", status: "paid" }];
let dup = L.smsFindDuplicate(L.parseBankSms(S1), mine, S1);
ok(dup && dup.byRef && dup.id === "t1", "duplicate by IPN reference found in a description");
ok(!L.smsFindDuplicate(L.parseBankSms(S2), mine, S2), "different reference is not a duplicate even with the same amount, date, account");
ok(L.smsFindDuplicate(L.parseBankSms(S1.replace("200.00", "250.00")), mine, "x"), "same reference with a different amount is still a duplicate");
ok(L.smsFindDuplicate(L.parseBankSms(S1), [{ id: "t2", smsRef: "12d6f021", amount: "1", description: "" }], S1), "duplicate by smsRef field");
const card = "Your credit card ending with#9352 was charged for EGP 14.04 at Uber on 26/11/26  at 23:28. Card available limit is EGP  4860.05.";
ok(L.smsFindDuplicate(L.parseBankSms(card), [{ id: "c", amount: "14.04", date: "2026-11-26", cardLast4: "9352", description: "x" }], "y"), "legacy same amount/date/card duplicate still detected");
// 5) الحساب المجهول
r = L.parseBankSms(S1.replace("1001-01", "1002-05"));
ok(r.ok && !r.method && r.accountRef === "1002-05" && r.notes.some((x) => /مش معروف/.test(x)), "unknown account number: no method and a warning");
// 6) الرصيد والرسوم
const mk = (msg, extra = {}) => ({ parsed: L.parseBankSms(msg), include: true, method: "aaib_savings", amount: String(L.parseBankSms(msg).amount), fee: "", ...extra });
let items = [mk(S1), mk(S2)];
let chk = L.smsComputeChecks(items, () => 6208.73);
ok(chk[0].suggestedFee === 0.5 && !chk[0].match, "first IPN: suggested fee 0.50 from balance gap (6208.73 - 200 - 6008.23)");
items = [mk(S1, { fee: "0.5" }), mk(S2, { fee: "0.5" })];
chk = L.smsComputeChecks(items, () => 6208.73);
ok(chk[0].match && chk[1].match && chk[1].prev === 6008.23, "with fee 0.50 both messages match the bank balance and chain from the first");
chk = L.smsComputeChecks([mk(S2, { fee: "0.5" }), mk(S1, { fee: "0.5" })], () => 6208.73);
ok(chk[0].match && chk[1].match, "chain is chronological even if the messages are pasted in reverse order");
chk = L.smsComputeChecks([mk(S1, { fee: "0.5" })], () => 6396.46);
ok(!chk[0].match && chk[0].diff === 187.73 && chk[0].suggestedFee === null, "balance mismatch: diff 187.73 and no fee guessed");
chk = L.smsComputeChecks([mk(S1, { method: "" })], () => 1);
ok(chk[0] === null, "no check without a known account");
chk = L.smsComputeChecks([mk(S1, { include: false })], () => 1);
ok(chk[0] === null, "skipped (duplicate) message gets no check");
ok(L.smsSuggestFee(6208.73, 200, 6008.23) === 0.5 && L.smsSuggestFee(6208.73, 200, 6000) === null && L.smsSuggestFee(6208.73, 200, 6009) === null, "fee suggestion only between 0 and 5");
// 7) بناء الصفوف
let seq = 0; const ctx = (approve) => ({ approve, months: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"], getId: () => "id" + ++seq, nowIso: "2026-12-04T22:00:00.000Z", kind: { OPERATIONAL: "operational", FINANCIAL: "financial" } });
const it1 = { ...mk(S1), category: "الزكاة والتبرعات", recipient: "صفاء", fee: "0.5", date: "2026-12-04" };
let rows = L.smsBuildRows(it1, ctx(false));
ok(rows.length === 2 && rows.every((x) => x.status === "pending" && x.method === "aaib_savings" && x.date === "2026-12-04" && x.month === "ديسمبر"), "default save = pending, main + fee row, same account/date");
ok(rows[0].amount === 200 && rows[0].category === "الزكاة والتبرعات" && rows[0].description === "تحويل إلى صفاء - IPN #12d6f021" && rows[0].smsRef === "12d6f021" && rows[0].type === "expense" && rows[0].recipientName === "صفاء", "main row fields");
ok(rows[1].amount === 0.5 && rows[1].category === "رسوم تحويلات" && rows[1].kind === "financial" && rows[1].feeForTxId === rows[0].id, "fee row linked to the main row");
ok(L.smsBuildRows(it1, ctx(true)).every((x) => x.status === "paid"), "approve box ticked = paid");
ok(L.smsBuildRows({ ...it1, fee: "" }, ctx(false)).length === 1, "no fee row when fee is empty");
ok(L.smsFindDuplicate(L.parseBankSms(S1), rows, S1), "rows we build are detected as duplicates of the same SMS later");
// 8) التكرار المحتمل (حركة مسجلة يدويًا بنفس المبلغ) — بنسيبها للمستخدم، مش بنحفظها تلقائي
const manual = [{ id: "m1", description: "تحويل إلى ميس نورهان - Instapay", amount: "120", date: "2026-12-12", method: "aaib_savings", type: "expense", status: "paid" }];
const ipn = L.parseBankSms("Transfer reference #d050bfbc of EGP 120.00 has been debited from your account 1001-01 through IPN on 12/12/2026 at 17:57, your available balance is 5158.50.");
let poss = L.smsFindPossibleDuplicate(ipn, manual, "aaib_savings");
ok(poss && poss.id === "m1" && poss.amount === 120, "manual row with the same amount, account and day is flagged as a possible duplicate");
ok(!L.smsFindPossibleDuplicate(ipn, manual, "cib_savings"), "same amount on a different account is not flagged");
ok(!L.smsFindPossibleDuplicate(L.parseBankSms("Transfer reference #d050bfbc of EGP 121.00 has been debited from your account 1001-01 through IPN on 12/12/2026 at 17:57, your available balance is 5157.50."), manual, "aaib_savings"), "different amount is not flagged");
ok(!L.smsFindPossibleDuplicate(ipn, [{ ...manual[0], date: "2026-12-08" }], "aaib_savings"), "more than a day apart is not flagged");
ok(!L.smsFindPossibleDuplicate(ipn, [{ ...manual[0], smsRef: "d050bfbc" }], "aaib_savings"), "rows imported from an SMS are left to the reference check");
ok(!L.smsFindPossibleDuplicate(ipn, [{ ...manual[0], source: "void" }], "aaib_savings"), "void rows are ignored");
ok(L.smsFindPossibleDuplicate(L.parseBankSms(card), [{ id: "c2", amount: "14.04", date: "2026-11-26", cardLast4: "9352", method: "cib_card" }], "cib_card"), "same amount, card and day is flagged on a card too");
ok(!L.smsFindDuplicate(ipn, manual, ipn.rawText), "the confirmed-duplicate check still ignores it (no reference match)");
console.log("\nall " + n + " passed");
