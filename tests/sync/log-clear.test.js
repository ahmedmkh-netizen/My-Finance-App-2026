const fs=require('node:fs');const path=require('node:path');const {test}=require('node:test');const assert=require('node:assert/strict');
const src=fs.readFileSync(path.join(__dirname,'../../index.src.html'),'utf8');const cut=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+a.length));
const {mergeCloudFields:merge,mergeTransactionsForSave:mergeTx}=new Function(`const sortTransactions=(xs)=>xs; ${cut('// SYNC_MERGE_START','// SYNC_MERGE_END')}\nreturn {mergeCloudFields,mergeTransactionsForSave};`)();
const old={id:'old',ts:'1000'},young={id:'new',ts:3000};
const removed={id:'archive-old',deletedAt:'2026-12-01T12:00:00Z'},after={id:'archive-new',deletedAt:'2026-12-07T12:00:00Z'},cutoff=Date.parse('2026-12-05T00:00:00Z');
test('cleared audit entries stay gone when another device appends an entry',()=>{
 const res=merge({auditLog:[old]},{auditLog:[],auditLogClearedAt:2000},{auditLog:[old,young]});
 assert.equal(res.auditLogClearedAt,2000);assert.deepEqual(res.auditLog,[young]);
 assert.deepEqual(merge(null,{auditLog:[old]},{auditLog:[young],auditLogClearedAt:2000}).auditLog,[young]);
});
test('archive clearing removes old copies without losing new archive entries or transaction tombstones',()=>{
 const res=merge({deletedTxArchive:[removed]},{deletedTxArchive:[],deletedTxArchiveClearedAt:cutoff},{deletedTxArchive:[removed,after]});assert.deepEqual(res.deletedTxArchive,[after]);
 const clear=MockClearArchive({deletedTxIds:[removed.id],deletedTxArchive:[removed],transactions:[{id:'active'}],auditLog:[old]},cutoff);
 assert.deepEqual(clear.deletedTxIds,[removed.id]);assert.deepEqual(clear.transactions,[{id:'active'}]);assert.deepEqual(clear.auditLog,[old]);
 assert.deepEqual(mergeTx([], [removed], clear.deletedTxIds, []).transactions,[]);
});
const clearExpression=cut('const clearArchive =','const clearLegacyOnly =').match(/payload: (\{ \.\.\.data[^\n]+\}) \}\);/)[1];
const MockClearArchive=new Function('data','at',`const Date={now:()=>at};return ${clearExpression};`);
