// Serverless AI matchmaking, brain persistence and both settlement directions.
import assert from 'node:assert/strict';
import {rmSync,existsSync} from 'node:fs';
import {openDb} from './mock-sdk.mjs';
import * as W from '../tgcloud/lib/wallet/core.js';
import {epoch,run} from '../tgcloud/lib/wallet/sql.js';
import * as P from '../tgcloud/lib/mini/pvp_engine.js';
import {makeBrain} from '../tgcloud/lib/mini/pvp_ai.js';
import {adminAiGet} from '../tgcloud/lib/mini/pvp_admin.js';
import {BombGame} from '../tgcloud/lib/mini/pvp_bomb.js';
import {TankGame} from '../tgcloud/lib/mini/pvp_tank.js';
const path='/tmp/saghi-pvp-ai.db';for(const x of ['','-wal','-shm'])if(existsSync(path+x))rmSync(path+x);openDb(path);
const OWNER=7535343420,A=51515151,B=61616161,C=71717171,D=81818181,E=91919191;
for(const game of ['duel','tank','chess']){await W.setSetting(game+'_enabled','1');await W.setSetting(game+'_price_stars','10');await W.setSetting(game+'_price_ton','0');await W.setSetting(game+'_tax','10');await W.setSetting(game+'_secs',game==='chess'?'600':'150');}
await W.setSetting('pvp_ai_bots',JSON.stringify([{id:1,name:'حریف هوشمند',skill:75,acc:85,games:['duel','tank','chess'],on:true}]));
await W.setSetting('pvp_ai_on','1');await W.setSetting('pvp_ai_wait_min','1');await W.setSetting('pvp_ai_wait_max','1');
await W.adminAdjust(A,'stars',100);await W.adminAdjust(B,'stars',100);await W.adminAdjust(C,'stars',100);await W.adminAdjust(E,'stars',100);await W.adminAdjust(OWNER,'stars',1000);
async function queueFor(uid,game){
 const q=await P.join(uid,'Player'+uid,game,'stars');assert.equal(q.status,'queued');
 const raw=await W.setting('pvp_q_'+uid,'{}'),meta=JSON.parse(raw);meta.botAt=epoch()-1;await W.setSetting('pvp_q_'+uid,JSON.stringify(meta));
 const state=await P.state(uid,game);assert.equal(state.me.status,'playing');assert.equal(state.me.names[1],'حریف هوشمند');
 const stored=JSON.parse(await W.setting('pvp_match_'+q.mid,'{}'));assert.equal(stored.ents[1].bot,true);assert.ok(stored.ents[1].used.length,'AI entry must be backed by owner wallet lots');assert.ok(stored.brains['1']);const admin=await adminAiGet();assert.equal(admin.bots.find(b=>b.id===1).busy,true);return {mid:q.mid,state:stored};
}
// Bomb and tank brains are ticked by their deterministic simulation clocks.
{
 const g=new BombGame(100,150,'ai-bomb');const brain=makeBrain('duel',75,85,'bomb-seed');g.brains={1:brain};g.stepTo(102,1000);
 assert.ok(g.p[1].seen>=101.9);const saved=brain.toJSON();const restored=makeBrain('duel',75,85,'bomb-seed',saved);assert.equal(restored.rng.state,saved.rng);
}
{
 const g=new TankGame(100,150,'ai-tank');const brain=makeBrain('tank',75,85,'tank-seed');g.brains={1:brain};g.stepTo(102,1000);
 assert.ok(g.p[1].seen>=101.9);const saved=brain.toJSON();const restored=makeBrain('tank',75,85,'tank-seed',saved);assert.equal(restored.rng.state,saved.rng);
}

// Tactical smoke tests: a bomb AI leaves an imminent blast cell; a tank AI sidesteps an incoming shell.
{
 const g=new BombGame(100,150,'ai-bomb-escape'),p=g.p[1],x=Math.floor(p.x),y=Math.floor(p.y);
 p.steps=[];p.last=99;g.bombs.push({x,y,o:0,r:2,pi:false,at:101});
 const brain=makeBrain('duel',100,100,'bomb-escape');brain.rng.next=()=>0;brain.tick(g,1,100);
 assert.ok(p.steps.length>0,'bomb AI must choose an escape step from an imminent blast');
}
{
 const g=new TankGame(100,150,'ai-tank-dodge'),p=g.p[1];p.x=5.5;p.y=5.5;p.steps=[];p.goal=null;p.last=99;
 g.tiles[5][5]=0;g.tiles[4][5]=0;g.tiles[6][5]=0;g.bullets.push({x:2.5,y:5.5,d:'right',o:0});
 const brain=makeBrain('tank',100,100,'tank-dodge');brain.rng.next=()=>0;brain.tick(g,1,100);
 assert.ok(['up','down'].includes(p.steps[0]),'tank AI must dodge perpendicular to an incoming bullet');
}
// Chess AI gets its own turn after a human move, and its timer/RNG survive isolate reloads.
const first=await queueFor(A,'chess');
await P.act(A,{move:'e2e4'});
let saved=JSON.parse(await W.setting('pvp_match_'+first.mid,'{}'));
assert.ok(saved.brains['1'].readyAt>0);
saved.brains['1'].readyAt=epoch()-1;await W.setSetting('pvp_match_'+first.mid,JSON.stringify(saved));
let live=await P.state(A,'chess');assert.equal(live.me.status,'playing');
saved=JSON.parse(await W.setting('pvp_match_'+first.mid,'{}'));
assert.equal(saved.engine.pos.turn,'w','AI answered the human move');assert.equal(saved.engine.moves.length,2);
saved.engine.over=true;saved.engine.winner=1;saved.engine.reason='test_bot_win';await W.setSetting('pvp_match_'+first.mid,JSON.stringify(saved));
await run("CREATE TRIGGER fail_ai_finalize BEFORE UPDATE OF status ON pvp_matches WHEN NEW.status='done' BEGIN SELECT RAISE(ABORT,'temporary finalize failure'); END");
await assert.rejects(()=>P.act(A,{resign:true}),/temporary finalize failure/);
assert.equal(Number(await W.setting('pvp_ai_pnl_stars','0')),10);
await run('DROP TRIGGER fail_ai_finalize');
live=await P.state(A,'chess');assert.equal(live.me.status,'done');assert.equal(live.me.result,'lose');
assert.equal((await W.balances(A)).stars,90);assert.equal((await W.balances(OWNER)).stars,1010);assert.equal(Number(await W.setting('pvp_ai_pnl_stars','0')),10,'AI PnL must not double count when finalization retries');
assert.equal((await adminAiGet()).bots.find(b=>b.id===1).busy,false,'finished AI opponent must no longer appear busy');

// Human win pays the combined pot once, applies the configured tax and records AI loss.
const second=await queueFor(B,'tank');
saved=JSON.parse(await W.setting('pvp_match_'+second.mid,'{}'));
saved.engine.over=true;saved.engine.winner=0;saved.engine.reason='test_human_win';await W.setSetting('pvp_match_'+second.mid,JSON.stringify(saved));
live=await P.state(B,'tank');assert.equal(live.me.status,'done');assert.equal(live.me.result,'win');
assert.equal((await W.balances(B)).stars,108);assert.equal((await W.balances(OWNER)).stars,1002);
assert.equal(Number(await W.setting('pvp_ai_pnl_stars','0')),2);

// Tank environmental-bot victory burns the entry and records AI PnL once, even if row close retries.
const third=await queueFor(C,'tank');
saved=JSON.parse(await W.setting('pvp_match_'+third.mid,'{}'));
saved.engine.over=true;saved.engine.winner=2;saved.engine.reason='bots';await W.setSetting('pvp_match_'+third.mid,JSON.stringify(saved));
await run("CREATE TRIGGER fail_ai_burn BEFORE UPDATE OF status ON pvp_matches WHEN NEW.status='burned' BEGIN SELECT RAISE(ABORT,'temporary burn finalize failure'); END");
await assert.rejects(()=>P.state(C,'tank'),/temporary burn finalize failure/);
assert.equal(Number(await W.setting('pvp_ai_pnl_stars','0')),-8);
await run('DROP TRIGGER fail_ai_burn');
live=await P.state(C,'tank');assert.equal(live.me.status,'done');assert.equal(live.me.result,'burn');
assert.equal((await W.balances(C)).stars,90);assert.equal((await W.balances(OWNER)).stars,992);assert.equal(Number(await W.setting('pvp_ai_pnl_stars','0')),-8);

// Without enough owner TON, no virtual opponent is created and the user's queued stake remains refundable.
await W.setSetting('duel_price_ton','0.1');await W.adminAdjust(D,'ton',W.NANO);
const q=await P.join(D,'No GRAM owner','duel','ton');const meta=JSON.parse(await W.setting('pvp_q_'+D,'{}'));meta.botAt=epoch()-1;await W.setSetting('pvp_q_'+D,JSON.stringify(meta));
const queued=await P.state(D,'duel');assert.equal(queued.me.status,'queued');assert.equal((await W.balances(OWNER)).ton,0);
await P.cancel(D);assert.equal((await W.balances(D)).ton,W.NANO);

// If durable match state is missing, recovery refunds both human and real owner-funded AI lots.
const fourth=await queueFor(E,'duel');assert.equal((await W.balances(OWNER)).stars,982);
await run('DELETE FROM mk_settings WHERE key=:k',{k:'pvp_match_'+fourth.mid});
await assert.rejects(()=>P.act(E,{dir:'left'}),/ورودی‌ها بازگردانده شد/);
assert.equal((await W.balances(E)).stars,100);assert.equal((await W.balances(OWNER)).stars,992);
console.log('PVP AI: queue matchmaking, owner-funded stakes, persistent brains, retry-safe settlement and PnL OK');
