// Pulls computeProjection and the helpers it needs out of index.src.html so node can test it.
const fs = require("fs");
const loadEngine = require("../forecast/load-engine.js");
module.exports = function (srcPath) {
  const src = fs.readFileSync(srcPath, "utf8").replace(/\r\n/g, "\n");
  const def = (name) => {
    const m = new RegExp("^      (const|let) " + name + "\\b", "m").exec(src);
    if (!m) throw new Error("not found: " + name);
    const rest = src.slice(m.index + 1);
    const end = rest.slice(10).search(/^      (const |let |\/\*)/m);
    return src.slice(m.index, m.index + 1 + 10 + (end < 0 ? rest.length : end)).trimEnd();
  };
  const names = [
    "PAYMENT_METHODS_WITHOUT_ACCOUNT", "ACCOUNT_KEYS", "toPiasters", "fromPiasters",
    "isHanyRefund", "hasCashEffect", "isInflowTx",
    "getAccountInitialDate", "getAccountInitialBalance", "DEFAULT_ACCOUNTS",
    "_balanceCache", "_balanceCacheKey", "computeBalancesAsOf", "computeHanyPayable", "computeReceivables", "computeProjection",
  ];
  const body = names.map(def).join("\n");
  const engine = loadEngine(srcPath, body + "\nconst _projection = computeProjection; const _receivables = computeReceivables;");
  return engine;
};
