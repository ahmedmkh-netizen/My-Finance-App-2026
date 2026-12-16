const fs=require('fs');const path=require('path');const net=require('net');
let rut=null;try{rut=require('@firebase/rules-unit-testing');}catch(e){}
if(!rut){console.log('SKIP family-inbox/rules: محتاج @firebase/rules-unit-testing (npm i -D @firebase/rules-unit-testing) + Firestore emulator.');process.exit(0);}
const {initializeTestEnvironment,assertSucceeds,assertFails}=rut;
const emulatorUp=()=>new Promise((res)=>{const sock=net.connect(8085,'127.0.0.1');const done=(v)=>{try{sock.destroy();}catch(e){}res(v);};sock.on('connect',()=>done(true));sock.on('error',()=>done(false));sock.setTimeout(1500,()=>done(false));});
(async()=>{
 if(!(await emulatorUp())){console.log('SKIP family-inbox/rules: محتاج Firestore emulator على 127.0.0.1:8085.');return;}
 const env=await initializeTestEnvironment({projectId:'demo-rules',firestore:{host:'127.0.0.1',port:8085,rules:fs.readFileSync(process.env.EMU_RULES||path.join(__dirname,'../../firestore.rules'),'utf8')}});
 await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();await d.doc('finance_2026/user_ahmed_data').set({transactions:[]});await d.doc('finance_2026/family_view').set({transactions:[]});await d.doc('finance_2026/catalog_data').set({prices:{}});await d.doc('finance_2026/family_inbox/ops/old').set({type:'add',ts:1,by:'ans',applied:true});});
 const mk=(email,prov)=>env.authenticatedContext('u-'+email,{email,email_verified:true,firebase:{sign_in_provider:prov||'password'}}).firestore();
 const anon=env.authenticatedContext('anon',{firebase:{sign_in_provider:'anonymous'}}).firestore();
 const fam=mk('family@finance-app-2026.app'),ahmed=mk('ahmedmkh@gmail.com','google.com'),bak=mk('backup@finance-app-2026.app'),fakeAhmed=mk('ahmedmkh@gmail.com','password'),other=mk('someone@gmail.com','google.com');
 const un=env.unauthenticatedContext().firestore();
 let ok=0,bad=0;const t=async(n,p)=>{try{await p;ok++;console.log('PASS',n)}catch(e){bad++;console.log('FAIL',n,e.message.slice(0,80))}};
 const main='finance_2026/user_ahmed_data',view='finance_2026/family_view',cat='finance_2026/catalog_data';
 await t('anonymous cannot read main',assertFails(anon.doc(main).get()));
 await t('anonymous cannot write main',assertFails(anon.doc(main).set({transactions:[1]})));
 await t('not signed in cannot read anything',assertFails(un.doc(view).get()));
 await t('other Google account cannot read main',assertFails(other.doc(main).get()));
 await t('same email but password sign-in (not Google) cannot read main',assertFails(fakeAhmed.doc(main).get()));
 await t('Ahmed (Google) reads and writes main',Promise.all([assertSucceeds(ahmed.doc(main).get()),assertSucceeds(ahmed.doc(main).set({transactions:[2]}))]));
 await t('family cannot read main',assertFails(fam.doc(main).get()));
 await t('family cannot write main',assertFails(fam.doc(main).set({transactions:[9]})));
 await t('family reads view',assertSucceeds(fam.doc(view).get()));
 await t('family cannot write view',assertFails(fam.doc(view).set({transactions:[9]})));
 await t('Ahmed writes view',assertSucceeds(ahmed.doc(view).set({transactions:[1]})));
 await t('family reads and writes catalog',Promise.all([assertSucceeds(fam.doc(cat).get()),assertSucceeds(fam.doc(cat).set({prices:{a:1}},{merge:true}))]));
 await t('anonymous cannot read/write catalog',Promise.all([assertFails(anon.doc(cat).get()),assertFails(anon.doc(cat).set({prices:{}}))]));
 await t('family creates a valid op',assertSucceeds(fam.doc('finance_2026/family_inbox/ops/add-1').set({type:'add',ts:1,by:'ans',applied:false,tx:{id:'x'}})));
 await t('family cannot create an op already marked applied',assertFails(fam.doc('finance_2026/family_inbox/ops/add-2').set({type:'add',ts:1,by:'ans',applied:true})));
 await t('family cannot create an op with an unknown type',assertFails(fam.doc('finance_2026/family_inbox/ops/add-3').set({type:'wipe',ts:1,by:'ans',applied:false})));
 await t('family identical re-send allowed (no-op)',assertSucceeds(fam.doc('finance_2026/family_inbox/ops/add-1').set({type:'add',ts:1,by:'ans',applied:false,tx:{id:'x'}})));
 await t('family cannot change an existing op',assertFails(fam.doc('finance_2026/family_inbox/ops/add-1').set({type:'add',ts:1,by:'ans',applied:false,tx:{id:'CHANGED'}})));
 await t('family cannot delete ops',assertFails(fam.doc('finance_2026/family_inbox/ops/add-1').delete()));
 await t('family cannot mark ops applied',assertFails(fam.doc('finance_2026/family_inbox/ops/add-1').update({applied:true})));
 await t('Ahmed marks ops applied and deletes old ones',Promise.all([assertSucceeds(ahmed.doc('finance_2026/family_inbox/ops/add-1').update({applied:true})),assertSucceeds(ahmed.doc('finance_2026/family_inbox/ops/old').delete())]));
 await t('anonymous cannot read or create ops',Promise.all([assertFails(anon.doc('finance_2026/family_inbox/ops/add-1').get()),assertFails(anon.doc('finance_2026/family_inbox/ops/z').set({type:'add',ts:1,by:'a',applied:false}))]));
 await t('backup account reads main and catalog, cannot write',Promise.all([assertSucceeds(bak.doc(main).get()),assertSucceeds(bak.doc(cat).get()),assertFails(bak.doc(main).set({a:1})),assertFails(bak.doc(view).get())]));
 await t('unknown paths are closed',Promise.all([assertFails(ahmed.doc('random/x').get()),assertFails(fam.doc('random/x').set({a:1}))]));
 console.log('RULES PASSED',ok,'FAILED',bad);await env.cleanup();process.exit(bad?1:0);
})().catch(e=>{console.error('CRASH',e);process.exit(1)});
