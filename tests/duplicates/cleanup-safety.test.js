// أمان «تنظيف التكرارات»: الأرشيف من غير سقف 500، والقص بيحصل بس عند حد حجم المستند،
// وبصمة الصف اللي بتتقارن بالسحابة قبل الحذف. التشغيل: node tests/duplicates/cleanup-safety.test.js
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../../index.src.html"), "utf8").replace(/\r\n/g, "\n");
const def = (name) => {
  const m = new RegExp("^\\s*const " + name + "\\b", "m").exec(src);
  if (!m) throw new Error("missing " + name);
  const indent = (m[0].match(/^\s*/) || [""])[0];
  const rest = src.slice(m.index + 1);
  const end = new RegExp("^" + indent + "(const |let |\\/\\*)", "m").exec(rest);
  return src.slice(m.index, m.index + 1 + (end ? end.index : rest.length));
};
const names = ["safeNumber", "canonJSON", "DOC_SOFT_LIMIT_BYTES", "jsonBytesOf", "fitArchiveToDoc", "duplicateRowFingerprint"];
const body = names.map(def).join("\n") + "\nreturn { safeNumber, canonJSON, DOC_SOFT_LIMIT_BYTES, jsonBytesOf, fitArchiveToDoc, duplicateRowFingerprint };";
const M = new Function(body)();
let failed = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };
const row = (i, extra = {}) => ({ id: "id" + i, date: "2026-12-01", amount: 10 + i, method: "cash", status: "paid", description: "مصروف يومي " + i, category: "معيشة", type: "expense", subType: "withdrawal", deletedAt: "2026-12-02T10:00:00Z", deletedBy: "self", reason: "duplicate_cleanup", ...extra });
const base = { transactions: [], deletedTxIds: [] };

// 1) مفيش سقف 500 صف
const many = Array.from({ length: 700 }, (_, i) => row(i));
const keptAll = M.fitArchiveToDoc(base, many);
ok(keptAll.length === 700, "700 صف محفوظ كامل، مفيش سقف 500");

// 2) القص بيحصل عند حد الحجم، ومن الأقدم
const huge = Array.from({ length: 4000 }, (_, i) => row(i, { description: "مصروف يومي " + i + " " + "x".repeat(400) }));
const keptHuge = M.fitArchiveToDoc(base, huge);
ok(keptHuge.length < huge.length, "أرشيف ضخم بيتقلّم");
ok(keptHuge[keptHuge.length - 1].id === "id3999", "الأحدث بيفضل");
ok(keptHuge[0].id !== "id0", "الأقدم هو اللي بيتشال");
const totalBytes = M.jsonBytesOf({ ...base, deletedTxArchive: keptHuge });
ok(totalBytes <= M.DOC_SOFT_LIMIT_BYTES, "الحجم بعد القص تحت حد الأمان (" + totalBytes + " <= " + M.DOC_SOFT_LIMIT_BYTES + ")");

// 3) أرشيف فاضي
ok(JSON.stringify(M.fitArchiveToDoc(base, [])) === "[]", "أرشيف فاضي يرجع فاضي");
ok(JSON.stringify(M.fitArchiveToDoc(base, undefined)) === "[]", "أرشيف مش موجود يرجع فاضي");

// 4) مستند كبير أصلاً: مساحة قليلة للأرشيف
const fat = { transactions: Array.from({ length: 700 }, (_, i) => row(i, { id: "t" + i, description: "y".repeat(900) })), deletedTxIds: [] };
const keptFat = M.fitArchiveToDoc(fat, Array.from({ length: 400 }, (_, i) => row(i, { description: "z".repeat(900) })));
ok(keptFat.length > 0 && keptFat.length < 400, "مساحة الأرشيف بتصغر لما المستند يكبر");
ok(M.jsonBytesOf({ ...fat, deletedTxArchive: keptFat }) <= M.DOC_SOFT_LIMIT_BYTES, "المستند الكبير بيفضل تحت الحد");

// 4ب) لو المستند نفسه عدّى الميزانية، الأرشيف بيتشال كله بدل ما الحفظ يفشل
const over = { transactions: Array.from({ length: 1200 }, (_, i) => row(i, { id: "t" + i, description: "y".repeat(900) })), deletedTxIds: [] };
ok(M.fitArchiveToDoc(over, Array.from({ length: 10 }, (_, i) => row(i))).length === 0, "مستند فوق الميزانية = أرشيف فاضي");

// 5) بصمة الحالة
const a = row(1), b = row(1);
ok(M.duplicateRowFingerprint(a) === M.duplicateRowFingerprint(b), "نفس الصف = نفس البصمة");
ok(M.duplicateRowFingerprint(a) !== M.duplicateRowFingerprint({ ...a, amount: 999 }), "تغيير المبلغ يغيّر البصمة");
ok(M.duplicateRowFingerprint(a) !== M.duplicateRowFingerprint({ ...a, status: "pending" }), "تغيير الحالة يغيّر البصمة");
ok(M.duplicateRowFingerprint(a) !== M.duplicateRowFingerprint({ ...a, smsRef: "x" }), "تغيير مرجع البنك يغيّر البصمة");
ok(M.duplicateRowFingerprint(a) === M.duplicateRowFingerprint({ ...a, deletedAt: "2027-01-01T00:00:00Z", id: "other" }), "الحقول اللي مش بتأثر (id/تاريخ الحذف) مش بتغيّر البصمة");

// 6) حراسة على الكود نفسه
const slice500 = src.match(/^.*slice\(-500\).*$/gm) || [];
ok(slice500.length === 1 && /tomb\.slice\(-500\)/.test(slice500[0]), "مفيش سقف 500 في مسارات دفتر التطبيق (الفاضل بس عرض العيلة)");
ok(src.includes("writeData.deletedTxArchive = fitArchiveToDoc(writeData, writeData.deletedTxArchive);"), "القص بيتطبق في مكان الحفظ نفسه");
ok(src.includes("duplicateRowFingerprint(remoteRow) === duplicateRowFingerprint(t)"), "الحذف بيتأكد من السحابة بنفس البصمة");
ok(src.includes("const handleDuplicateCleanup = useCallback(async (review) =>"), "دالة الحذف بقت async عشان تقرا السحابة");

if (failed) { console.log("\n" + failed + " FAILED"); process.exit(1); } else console.log("\nall passed");
