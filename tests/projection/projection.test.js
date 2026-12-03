const path = require("path");
const load = require("./load-projection.js");
const E = load(path.join(__dirname, "../../index.src.html"));
const assert = require("assert");
const d = (o) => ({ id: "x" + Math.random(), status: "paid", kind: "operational", ...o });
const data = {
  __txVersion: 1,
  accountsData: { cib_savings: { initialBalance: 1000, initialDate: "2026-01-01" }, cash: { initialBalance: 0, initialDate: "2026-01-01" } },
  cards: [{ id: 1, bank: "CIB", name: "T", last4: "1016", openingDebt: 500, openingDebtDate: "2026-01-01", providerKey: "cib" }],
  loans: [{ id: "L", name: "loan", totalAmount: 3000, prePaidAmount: 0, monthlyInstallment: 1000, type: "debt" }],
  recurringItems: [{ id: "r1", active: true, type: "income", title: "قسط تكييف (X)", amount: 50, day: 10, startMonth: "2099-02", endMonth: "2099-03" }],
  transactions: [
    d({ date: "2026-02-01", type: "income", subType: "deposit", method: "cib_savings", amount: 200 }),
    d({ date: "2099-01-05", type: "income", subType: "deposit", method: "cib_savings", amount: 300, status: "pending" }),
    d({ date: "2099-01-20", type: "expense", subType: "withdrawal", method: "cib_savings", amount: 100, status: "pending", description: "قرض شقة" }),
    d({ date: "2099-02-10", type: "income", subType: "deposit", method: "cash", amount: 50, status: "pending", description: "قسط تكييف" }),
    d({ date: "2099-03-10", type: "income", subType: "deposit", method: "cash", amount: 50, status: "pending", description: "قسط تكييف" }),
    d({ date: "2099-01-15", type: "expense", subType: "withdrawal", method: "cib_card", amount: 70, status: "pending" }),
  ],
};
const p = E.computeProjection(data, "2099-01-31");
assert.strictEqual(p.balances.cib_savings, 1000 + 200 + 300 - 100);
assert.strictEqual(p.cards[0].debt, 570);
assert.strictEqual(p.loanDebt, 2900);
assert.strictEqual(p.receivables[0].count, 2);
assert.strictEqual(p.receivablesTotal, 100);
assert.strictEqual(p.net, 1400 - 570 - 2900);
// projecting must not change real balances (cache isolation)
const real = E.computeProjection(data, "2026-03-01");
assert.strictEqual(real.balances.cib_savings, 1200);
console.log("projection ok");
const rc = E.computeReceivables(data, new Date(2099, 0, 31, 23, 59, 59));
assert.strictEqual(rc.length, 1);
assert.strictEqual(rc[0].count, 2);
assert.strictEqual(rc[0].monthly, 50);
assert.strictEqual(rc[0].last, "2099-03");
console.log("receivables ok");
