import assert from 'node:assert/strict';
import { rmSync,existsSync } from 'node:fs';
import { openDb } from './mock-sdk.mjs';
import * as W from '../tgcloud/lib/wallet/core.js';
import { get } from '../tgcloud/lib/wallet/sql.js';
import * as AI from '../tgcloud/lib/mini/pvp_ai.js';
import { BombGame } from '../tgcloud/lib/mini/pvp_bomb.js';
import { TankGame } from '../tgcloud/lib/mini/pvp_tank.js';
import { ChessGame } from '../tgcloud/lib/mini/pvp_chess.js';
const path='/tmp/saghi-pvp-ai.db';for(const s of ['', '-wal','-shm'])if(existsSync(path+s))rmSync(path+s);openDb(path);

// ── مغزها: بازی بات‌علیه‌بات باید بدون خطا پیش برود و واقعاً کاری بکند
const bomb=new BombGame(0,150,'seed1');bomb.brains={0:AI.make('duel',80,80,'a'),1:AI.make('duel',60,70,'b')};
for(let t=1;t<=160&&!bomb.over;t++)bomb.stepTo(t,400);
assert.ok(bomb.over,'bomb ends');assert.ok(bomb.fid>5,'bomb brains placed bombs: '+bomb.fid);
const tank=new TankGame(0,150,'seed2');tank.brains={0:AI.make('tank',80,80,'a'),1:AI.make('tank',60,70,'b')};
let shots=0;for(let t=1;t<=160&&!tank.over;t++){tank.stepTo(t,400);shots=Math.max(shots,tank._bid);}
assert.ok(tank.over,'tank ends');assert.ok(shots>3,'tank brains fired: '+shots);
const chess=new ChessGame(0,600,'s');chess.brains={0:AI.make('chess',20,100,'a'),1:AI.make('chess',20,100,'b')};
for(let t=1;t<=400&&chess.moves.length<24&&!chess.over;t+=2){AI.tickChess(chess,t);chess.stepTo(t);}
assert.ok(chess.moves.length>=10,'chess brains moved: '+chess.moves.length);
// حالت مغز قابل ذخیره و بازیابی است
const st={ents:[{bot:true,skill:50,acc:50},{}],seed:'z'};const e1=AI.attach('duel',new BombGame(0,150,'q'),st);e1.stepTo(3,400);AI.detach(e1,st);
assert.ok(st.brains[0].rng&&st.brains[0].next>0);
const e2=AI.attach('duel',BombGame.fromJSON(JSON.parse(JSON.stringify(e1.toJSON()))),st);assert.equal(e2.brains[0].rng.s,st.brains[0].rng);

// ── یکپارچه: صف → وصل‌شدن به حریف هوشمند → تسویه
const mini=(await import('../tgcloud/endpoints/mini.js')).default,OWNER=7535343420,A=11111111;
const ctx=id=>({initData:{user:{id,first_name:'Player'+id}}}),call=(id,m,p,b)=>mini({m,p,b},ctx(id));
await W.adminAdjust(A,'stars',500);
await call(OWNER,'POST','/api/mini/admin/pvp',{game:'duel',action:'toggle',on:true});
await call(OWNER,'POST','/api/mini/admin/pvp',{game:'duel',action:'set',price_stars:10,price_ton:0,tax:5,secs:150});
await call(OWNER,'POST','/api/mini/admin/pvp/ai',{action:'save',name:'سارا',skill:70,acc:80,games:['duel']});
let ai=await call(OWNER,'POST','/api/mini/admin/pvp/ai',{action:'settings',on:true,wait_min:1,wait_max:2});assert.equal(ai.on,true);
let r=await call(A,'POST','/api/mini/pvp/duel/join',{cur:'stars'});assert.equal(r.status,'queued');
let s=await call(A,'GET','/api/mini/pvp/duel/state');assert.equal(s.me.status,'queued','هنوز زود است');
// زمان وصل‌شدن را رسانده فرض می‌کنیم
const q=JSON.parse(await W.setting('pvp_q_'+A));q.bot_at=1;await W.setSetting('pvp_q_'+A,JSON.stringify(q));
s=await call(A,'GET','/api/mini/pvp/duel/state');assert.equal(s.me.status,'playing');assert.ok(s.me.names.includes('سارا'));
ai=await call(OWNER,'GET','/api/mini/admin/pvp/ai');assert.equal(ai.bots[0].busy,true);
// دومین بازیکن هم‌زمان همان حریف را نمی‌گیرد (تنها حریف مشغول است)
await W.adminAdjust(22222222,'stars',100);await call(22222222,'POST','/api/mini/pvp/duel/join',{cur:'stars'});
const q2=JSON.parse(await W.setting('pvp_q_22222222'));q2.bot_at=1;await W.setSetting('pvp_q_22222222',JSON.stringify(q2));
s=await call(22222222,'GET','/api/mini/pvp/duel/state');assert.equal(s.me.status,'queued','حریف مشغول است');
// بازیکن دوم لغو می‌کند و پولش برمی‌گردد
await call(22222222,'POST','/api/mini/pvp/duel/cancel',{});assert.equal((await W.balances(22222222)).stars,100);
// تسلیم ⇒ حریف هوشمند برد؛ ورودی کاربر برای مالک (pnl) می‌ماند، مالیات ندارد
await call(A,'POST','/api/mini/pvp/duel/act',{resign:true});
assert.equal((await W.balances(A)).stars,490);assert.equal((await W.balances(OWNER)).stars,0);
ai=await call(OWNER,'GET','/api/mini/admin/pvp/ai');assert.equal(ai.pnl_raw.stars,10);assert.equal(ai.bots[0].busy,false);
// کاربر در برابر حریف هوشمند ببرد: جایزه = ورودی دو نفر منهای مالیات، pnl منفی
r=await call(A,'POST','/api/mini/pvp/duel/join',{cur:'stars'});
const q3=JSON.parse(await W.setting('pvp_q_'+A));q3.bot_at=1;await W.setSetting('pvp_q_'+A,JSON.stringify(q3));
s=await call(A,'GET','/api/mini/pvp/duel/state');assert.equal(s.me.status,'playing');const mid=s.me.mid,you=s.me.you;
const key='pvp_match_'+mid,ms=JSON.parse(await W.setting(key));ms.engine.p[1-you].alive=false;ms.engine.t-=2;await W.setSetting(key,JSON.stringify(ms));
s=await call(A,'GET','/api/mini/pvp/duel/state');assert.equal(s.me.status,'done');assert.equal(s.me.result,'win');
assert.equal((await W.balances(A)).stars,490-10+19);assert.equal((await W.balances(OWNER)).stars,1);
ai=await call(OWNER,'GET','/api/mini/admin/pvp/ai');assert.equal(ai.pnl_raw.stars,10-9);
// خاموش‌کردن AI
ai=await call(OWNER,'POST','/api/mini/admin/pvp/ai',{action:'settings',on:false,wait_min:1,wait_max:2});assert.equal(ai.on,false);
console.log('PVP AI brains, queue matching, settlement vs bot OK');
