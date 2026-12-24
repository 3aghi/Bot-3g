// Regression تست موتور انفجار؛ پایداری بین invocationها، هاش تعهد، شرط/برداشت/لغو و جداسازی کیف پول.
import assert from 'node:assert/strict';
import { rmSync,existsSync } from 'node:fs';
import { openDb } from './mock-sdk.mjs';
import { get,run } from '../tgcloud/lib/wallet/sql.js';
const F=await import('../tgcloud/lib/mini/fun_engine.js');
const path='/tmp/saghi-fun-engine.db';for(const s of ['', '-wal','-shm'])if(existsSync(path+s))rmSync(path+s);
openDb(path);
const mini=(await import('../tgcloud/endpoints/mini.js')).default;
const OWNER=7535343420, USER=20261128;
const ctx=id=>({initData:{user:{id,first_name:'Tester',username:'tester'}}});
const call=(id,m,p,b)=>mini({m,p,b},ctx(id));
const reject=(fn,re)=>assert.rejects(fn,e=>re.test(e.message));
await reject(()=>call(55,'GET','/api/mini/admin/fun'),/فقط مالک/);
await call(OWNER,'POST','/api/mini/admin/fun',{action:'event',max_bet:500});
const give=async n=>{await F.g3Ensure();await run('INSERT INTO g3_cents(user_id,bal,earned) VALUES(:u,:b,0) ON CONFLICT(user_id) DO UPDATE SET bal=:b',{u:USER,b:Math.round(n*100)});};
await give(1000);
let st=await call(USER,'GET','/api/mini/fun/state');
assert.equal(st.coins,1000);assert.equal(st.phase,'betting');assert.equal(st.enabled,true);
const firstRound=st.round, hash=st.hash;
st=await call(USER,'POST','/api/mini/fun/bet',{amount:'100',auto:'2'});
assert.equal(st.ok,true);assert.equal(st.state.coins,900);assert.equal(st.state.my.amount,100);
st=await call(USER,'GET','/api/mini/fun/state');
assert.equal(st.round,firstRound);assert.equal(st.hash,hash);assert.equal(st.my.amount,100);
await reject(()=>call(USER,'POST','/api/mini/fun/bet',{amount:1}),/قبلاً شرط/);
st=await call(USER,'POST','/api/mini/fun/next',{amount:50,auto:1.5});
assert.equal(st.state.next.amount,50);
st=await call(USER,'POST','/api/mini/fun/next',{cancel:true});
assert.equal(st.state.next,undefined);
await reject(()=>call(USER,'POST','/api/mini/fun/cashout',{}),/نمی‌شود برداشت/);
const adm=await call(OWNER,'GET','/api/mini/admin/fun');
assert.equal(adm.players,1);assert.equal(adm.circulation,900);
await call(OWNER,'POST','/api/mini/admin/fun',{action:'reset'});
st=await call(USER,'GET','/api/mini/fun/state');
assert.equal(st.coins,1000,'reset refunds the open bet and never zeroes 3G');assert.equal(st.bets.length,0);
assert.notEqual(st.hash,hash,'reset starts a fresh committed round');
assert.equal((await call(USER,'GET','/api/mini/wallet')).balances.stars,0);
for(let i=0;i<41;i++){try{await call(333333,'POST','/api/mini/fun/next',{amount:1});if(i===40)assert.fail('expected 41st game write to be rate limited');}catch(e){if(i===40)assert.match(e.message,/درخواست‌ها زیاد است/);else assert.match(e.message,/سکهٔ 3G کافی نیست/);}}
assert.equal(await get('SELECT n FROM mk_rate WHERE user_id=:u',{u:333333}),null);
assert.equal((await get('SELECT n FROM fun_rate WHERE user_id=:u',{u:333333})).n,41);
console.log('Fun engine: persistence, hash, betting, queue, access, reset, wallet isolation and game rate limit OK');


// Deterministic round helpers exercise auto payout, manual cashout, loss and rollback.
async function seedFor(test){
 for(let i=0;i<200;i++){const seed='fun-regression-'+i,crash=await F.crashPoint(seed);if(test(crash))return {seed,crash};}
 throw new Error('could not find deterministic crash seed');
}
async function patchRound(seed,crash){
 const row=await get('SELECT data,version FROM fun_runtime WHERE id=1'),s=JSON.parse(row.data),r=s.round;
 r.seed=seed;r.crash=crash;
 r.hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(seed)))].map(x=>x.toString(16).padStart(2,'0')).join('');
 r.t_end=r.t_fly+(crash>1?Math.log(crash)/.06:0);r.t_next=r.t_end+3;
 await run('UPDATE fun_runtime SET data=:d,version=version+1 WHERE id=1 AND version=:v',{d:JSON.stringify(s),v:row.version});
 return r;
}
async function resetEvent(){
 await F.funAdminPost('reset');
 await F.funAdminPost('event',{max_bet:500});
 await give(1000);
}
const autoSeed=await seedFor(x=>x>2.2);await resetEvent();
let t0=Date.now()/1000+100;
st=await F.funState(USER,t0);await F.funBet(USER,{first_name:'Tester'},{amount:'100',auto:'2'},t0);
let rr=await patchRound(autoSeed.seed,autoSeed.crash);
st=await F.funState(USER,rr.t_end+.1);
assert.equal(st.phase,'crashed');assert.equal(st.my.cash,2);assert.equal(st.coins,1100);
assert.equal(st.bets.find(x=>x.me).status,'won');assert.equal(st.seed,autoSeed.seed);

// Manual cashout pays exactly once; a failed runtime save rolls the credit back and is safely retryable.
const manualSeed=await seedFor(x=>x>1.6);await resetEvent();
t0=Date.now()/1000+200;st=await F.funState(USER,t0);
await F.funBet(USER,{first_name:'Tester'},{amount:'100'},t0);
rr=await patchRound(manualSeed.seed,manualSeed.crash);
const cashAt=rr.t_fly+Math.log(1.5)/.06;
await run("CREATE TRIGGER fail_fun_save BEFORE UPDATE ON fun_runtime BEGIN SELECT RAISE(ABORT,'fun save failure'); END");
await reject(()=>F.funCashout(USER,cashAt),/fun save failure/);
st=await F.funState(USER,cashAt);assert.equal(st.coins,900);assert.equal(st.my.cash,null);
await run('DROP TRIGGER fail_fun_save');
const paid=await F.funCashout(USER,cashAt);assert.ok(paid.mult>=1.49&&paid.mult<=1.5);
assert.equal(paid.state.coins,900+Math.floor(100*paid.mult*100)/100);
assert.equal(paid.state.bets.find(x=>x.me).status,'won');
await reject(()=>F.funCashout(USER,cashAt),/شرط فعالی/);

// An auto-cashout above the committed crash loses only the stake.
const lossSeed=await seedFor(x=>x>1.1&&x<1.8);await resetEvent();
t0=Date.now()/1000+300;st=await F.funState(USER,t0);
await F.funBet(USER,{first_name:'Tester'},{amount:'100',auto:'2'},t0);
rr=await patchRound(lossSeed.seed,lossSeed.crash);
st=await F.funState(USER,rr.t_end+.1);
assert.equal(st.coins,900);assert.equal(st.bets.find(x=>x.me).status,'lost');assert.equal(st.crash,lossSeed.crash);

// Turning the game off settles pending stakes as refunds immediately.
await resetEvent();t0=Date.now()/1000+400;st=await F.funState(USER,t0);
await F.funBet(USER,{first_name:'Tester'},{amount:'100'},t0);
await F.funAdminPost('toggle',{on:false});
st=await F.funState(USER,t0+1);assert.equal(st.enabled,false);assert.equal(st.coins,1000);assert.equal(st.phase,'off');assert.equal(st.refund.amount,100,'the disabled game must show the exact refunded stake');
// سختی: ۵۰ یعنی شانس دو برابر شدن ۵۰٪؛ شرط با دقت ۰٫۰۱.
for(const [d,p2] of [[50,.5],[60,.4],[40,.6],[100,0]]){let n=0;for(let i=0;i<4000;i++)if(await F.crashPoint('d-'+i,d)>=2)n++;assert.ok(Math.abs(n/4000-p2)<.025,'difficulty '+d+' → '+n/4000);}
await F.funAdminPost('event',{max_bet:500,difficulty:70});assert.equal((await F.funAdminGet()).difficulty,70);
await reject(()=>F.funAdminPost('event',{difficulty:101}),/سختی/);
await F.funAdminPost('reset');await give(1);t0=Date.now()/1000+500;await F.funState(USER,t0);
let dec=await F.funBet(USER,{first_name:'Tester'},{amount:'0.01'},t0);assert.equal(dec.state.coins,0.99);assert.equal(dec.state.my.amount,0.01);
await reject(()=>F.funNext(USER,{},{amount:'0.001'},t0),/نامعتبر/);
await F.funAdminPost('reset');assert.equal((await F.funState(USER,t0)).coins,1,'refund keeps decimals');
console.log('Fun engine: deterministic crash, auto/manual payout, retry-safe rollback, loss and forced refund OK');
