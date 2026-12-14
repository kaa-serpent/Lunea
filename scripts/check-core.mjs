// Dependency-free checks for the pure domain modules. Native APIs are not exercised.
import { stripTypeScriptTypes } from 'node:module';
import { mkdtemp,readFile,writeFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { createHash,createCipheriv,createDecipheriv,randomBytes } from 'node:crypto';
const root=new URL('../',import.meta.url), temp=await mkdtemp(join(tmpdir(),'lunea-check-'));
const modules={'contracts':'src/contracts/index.ts','validation':'src/storage/validation.ts','merge':'src/storage/merge.ts','codec':'src/backup/codec.ts','analysis':'src/features/insights/analysis.ts','monthly':'src/features/report/monthly.ts','report':'src/features/report/reportHtml.ts'};
try{
 for(const [name,path] of Object.entries(modules)){
  let code=stripTypeScriptTypes(await readFile(new URL(path,root),'utf8'),{mode:'transform'});
  code=code.replace(/from\s+(['"])([^'"]+)\1/g,(all,q,s)=>{
   const key=s.endsWith('contracts')?'contracts':s.endsWith('validation')?'validation':s.endsWith('monthly')?'monthly':s.endsWith('analysis')?'analysis':null;
   return key?`from './${key}.mjs'`:all;
  });
  await writeFile(join(temp,`${name}.mjs`),code);
 }
 const load=name=>import(pathToFileURL(join(temp,`${name}.mjs`)).href);
 const {isCivilDate,addDays,daysBetween,DEFAULT_SETTINGS}=await load('contracts');
 const {validateSnapshot}=await load('validation'); const {mergeImport}=await load('merge');
 const {analyzeCycles}=await load('analysis');const {reportHtml}=await load('report');const {createBackupCodec}=await load('codec');
 let count=0;async function check(name,fn){await fn();count++;console.log(`PASS ${name}`);}
 const entry=(date,flow='none')=>({id:date,date,flow,symptoms:{pain:0},notes:'<script>fictif</script>',customValues:{},createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'});
 const data={schemaVersion:1,entries:[entry('2026-02-01')],customFields:[],settings:{...DEFAULT_SETTINGS}};
 await check('Dates civiles, années bissextiles et changement horaire',()=>{for(const d of ['2025-02-29','1900-02-29','2026-04-31','2026-1-01'])assert.equal(isCivilDate(d),false);assert.equal(isCivilDate('2000-02-29'),true);assert.equal(addDays('2026-03-28',2),'2026-03-30');assert.equal(daysBetween('2026-03-28','2026-03-30'),2);});
 await check('Validation du schéma et des doublons',()=>{assert.equal(validateSnapshot(data).entries[0].symptoms.pain,0);assert.throws(()=>validateSnapshot({...data,entries:[entry('2026-02-30')]}));assert.throws(()=>validateSnapshot({...data,entries:[...data.entries,...data.entries]}));});
 await check('Réimport idempotent et conflits locaux conservés',()=>{const local={...data,revision:7};assert.equal(mergeImport(local,data).preview.duplicates,1);const result=mergeImport(local,{...data,entries:[{...data.entries[0],notes:'autre'},entry('2026-02-02')]});assert.equal(result.preview.added,1);assert.equal(result.preview.conflicts.length,1);assert.equal(result.merged.entries[0].notes,data.entries[0].notes);});
 await check('Restauration des paramètres sans verrouillage importé',()=>{const result=mergeImport({...data,entries:[],revision:0},{...data,settings:{...DEFAULT_SETTINGS,predictionsPaused:true,lockEnabled:true}});assert.equal(result.merged.settings.predictionsPaused,true);assert.equal(result.merged.settings.lockEnabled,false);});
 const cycles=Array.from({length:85},(_,i)=>entry(addDays('2025-01-01',i),i%28===0?'medium':'none'));
 await check('Repère dès le premier flux, sans prévision de phases',()=>{
   const initial=analyzeCycles(cycles.slice(0,1));
   assert.equal(initial.earlyEstimate.estimated,'2025-01-29');
   assert.equal(initial.prediction,null);
   assert.equal(analyzeCycles(cycles.slice(0,1),true).earlyEstimate,null);
 });
 await check('Trois cycles pour les projections, pause, historique incomplet',()=>{assert.equal(analyzeCycles(cycles.slice(0,57)).prediction,null);assert.equal(analyzeCycles(cycles).prediction.cyclesUsed,3);assert.equal(analyzeCycles(cycles,true).prediction,null);const changed=cycles.map(e=>({...e}));changed[10].flow=undefined;assert.equal(analyzeCycles(changed).prediction,null);});
 await check('Spotting séparé du flux',()=>{const e=entry('2026-02-01');e.spotting=true;assert.equal(analyzeCycles([e]).starts.length,0);assert.equal(analyzeCycles([e]).spottingDays,1);});
 await check('PDF filtre les notes et échappe le HTML',()=>{assert.ok(!reportHtml(data.entries,'2026-01-01','2026-12-31',true,true).includes('<script>'));assert.ok(!reportHtml(data.entries,'2026-01-01','2026-12-31',false,true).includes('fictif'));});
 // This adapter checks envelope control flow, NOT sodium or its cryptographic interoperability.
 const fake={randombytes_buf:n=>randomBytes(n),crypto_pwhash:(_n,p,s)=>createHash('sha256').update(p).update(s).digest(),
 crypto_aead_xchacha20poly1305_ietf_encrypt:(m,a,_s,n,k)=>{const c=createCipheriv('aes-256-gcm',k,n.subarray(0,12));c.setAAD(Buffer.from(a,'utf8'));return Buffer.concat([c.update(m),c.final(),c.getAuthTag()]);},
 crypto_aead_xchacha20poly1305_ietf_decrypt:(_s,b,a,n,k)=>{const c=createDecipheriv('aes-256-gcm',k,n.subarray(0,12));c.setAAD(Buffer.from(a,'utf8'));c.setAuthTag(b.subarray(-16));return Buffer.concat([c.update(b.subarray(0,-16)),c.final()]);},to_base64:b=>Buffer.from(b).toString('base64'),from_base64:s=>Buffer.from(s,'base64')};
 const codec=createBackupCodec(fake),phrase='une longue phrase café';
 await check('Enveloppe : aller-retour, Unicode et notes chiffrées (adaptateur de test)',async()=>{const encrypted=await codec.exportSnapshot(data,phrase);assert.ok(!encrypted.includes('fictif'));assert.deepEqual(await codec.decryptBackup(encrypted,phrase.normalize('NFD')),data);assert.notEqual(encrypted,await codec.exportSnapshot(data,phrase));});
 await check('Enveloppe : phrase erronée, altération, version et coût excessif',async()=>{const text=await codec.exportSnapshot(data,phrase);await assert.rejects(codec.decryptBackup(text,'mauvaise phrase'),{code:'authentication'});const obj=JSON.parse(text);const b=Buffer.from(obj.ciphertext,'base64');b[0]^=1;obj.ciphertext=b.toString('base64');await assert.rejects(codec.decryptBackup(JSON.stringify(obj),phrase),{code:'authentication'});obj.header.version=2;await assert.rejects(codec.decryptBackup(JSON.stringify(obj),phrase),{code:'version'});obj.header.version=1;obj.header.ops=100000;await assert.rejects(codec.decryptBackup(JSON.stringify(obj),phrase),{code:'format'});});
 console.log(`${count} checks passed. Native APIs and libsodium remain unverified.`);
}finally{await rm(temp,{recursive:true,force:true});}
