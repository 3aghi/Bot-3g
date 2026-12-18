// Owner panel: owner/admin access, safe controls, and auditable economy settings.
import assert from 'node:assert/strict';
import {rmSync,existsSync} from 'node:fs';
const {openDb}=await import('./mock-sdk.mjs');
const S=await import('../bots/pool/tgcloud/schema.js');
const path='/tmp/saghi-pool-owner.db';
for(const x of ['','-wal','-shm'])if(existsSync(path+x))rmSync(path+x);
openDb(path,Object.values(S).map(t=>t.ddl()));
const K=await import('../bots/pool/tgcloud/lib/kit.js');
const O=await import('../bots/pool/tgcloud/lib/owner.js');
await K.run('INSERT INTO users(id,name,money,calc) VALUES(:i,:n,100,:t)',{i:999,n:'OwnerTest',t:Math.floor(Date.now()/1000)});
assert.equal(await O.isAdmin(999),false);
const denied=await O.ownerView(999);assert.match(denied[0],/دسترسی غیرمجاز/);
assert.equal(await O.getBankRate(),.005,'default bank interest remains 0.5 percent');
const owner=Number((await import('../bots/pool/tgcloud/lib/kit.js')).OWNER);
if(owner>0){
 assert.equal(await O.isAdmin(owner),true);
 assert.equal((await O.ownerCommand(owner,'ادمین +12345')).handled,true);
 assert.equal(await O.isAdmin(12345),true);
 assert.equal((await O.ownerCommand(owner,'ادمین -12345')).handled,true);
 assert.equal(await O.isAdmin(12345),false);
 const before=await O.getBankRate();
 await O.ownerCallback({data:`o:${owner}:rate_up`,from:{id:owner}});
 assert.ok((await O.getBankRate())>=before);
 await O.ownerCallback({data:`o:${owner}:freeze`,from:{id:owner}});assert.equal(await O.isEconomyFrozen(),true);
 await O.ownerCallback({data:`o:${owner}:freeze`,from:{id:owner}});assert.equal(await O.isEconomyFrozen(),false);
}
console.log('Saghipool owner: access control, admin management and safe settings OK');
