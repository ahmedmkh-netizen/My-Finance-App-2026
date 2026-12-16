Tests for the Family inbox design (run on the Firestore emulator, never on live data).
- logic.test.js: runs the real import/overlay code extracted from index.src.html and family.html against a local copy of the data document (put it at /tmp/emu/main_copy.json; not committed, it is private data). Needs the emulator with open rules.
- rules.test.js: tests firestore.rules (stage 3 rules, not live).
Run: firebase emulators:exec --only firestore --project demo-test "node logic.test.js"

## التشغيل من غير إعداد
الملفين بيقروا الملفات من الريبو نفسه (`family.html` و`index.src.html` و`firestore.rules`)، ولو الإعداد مش موجود بيطبعوا `SKIP` ويخرجوا بكود 0 بدل ما يفشلوا:
- `logic.test.js`: محتاج نسخة خاصة من وثيقة البيانات (افتراضيًا `/tmp/emu/main_copy.json`، أو `EMU_DOC=/path`) + Firestore emulator على `127.0.0.1:8085`.
- `rules.test.js`: محتاج `npm i -D @firebase/rules-unit-testing` + emulator. مسار القواعد `firestore.rules` من الريبو أو `EMU_RULES=/path`.
