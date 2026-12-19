// Serverless AI matchmaking, brain persistence and both settlement directions.
import assert from 'node:assert/strict';
import {rmSync,existsSync} from 'node:fs';
import {openDb} from './mock-sdk.mjs';
import * as W from '../tgcloud/lib/wallet/core.js';
import {epoch,run} from '../tgcloud/lib/wallet/sql.js';
import * as P from '../tgcloud/lib/mini/pvp_engine.js';
const path='/tmp/saghi-pvp-ai.db';for(const x of ['','-wal','-shm'])if(existsSync(path+x))rmSync(path+x);openDb(path);
const OWNER=7535343420,A=51515151,B=61616161;
for(const game of ['duel','tank','chess']){await W.setSetting(game+'_enabled','1');await W.setSetting(game+'_price_stars','10');await W.setSetting(game+'_price_ton','0');await W.setSetting(game+'_tax','10');await W.setSetting(game+'_secs',game==='chess'?'600':'150');}
await W.setSetting('pvp_ai_bots',JSON.stringify([{id:1,name:'حریف هوشمند',skill:75,acc:85,games:['duel','tank','chess'],on:true}]));
await W.setSetting('pvp_ai_on','1');await W.setSetting('pvp_ai_wait_min','1');await W.setSetting('pvp_ai_wait_max','1');
await W.adminAdjust(A,'stars',100);await W.adminAdjust(B,'stars',100);
async function queueFor(uid,game){
 const q=await P.join(uid,'Player'+uid,game,'stars');assert.equal(q.status,'queued');
 const raw=await W.setting('pvp_q_'+uid,'{}'),meta=JSON.parse(raw);meta.botAt=epoch()-1;await W.setSetting('pvp_q_'+uid,JSON.stringify(meta));
 const state=await P.state(uid,game);assert.equal(state.me.status,'playing');assert.equal(state.me.names[1],'حریف هوشمند');
 const stored=JSON.parse(await W.setting('pvp_match_'+q.mid,'{}'));assert.equal(stored.ents[1].bot,true);assert.ok(stored.brains['1']);return {mid:q.mid,state:stored};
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
assert.equal((await W.balances(A)).stars,90);assert.equal(Number(await W.setting('pvp_ai_pnl_stars','0')),10,'AI PnL must not double count when finalization retries');

// Human win pays the combined pot once, applies the configured tax and records AI loss.
const second=await queueFor(B,'tank');
saved=JSON.parse(await W.setting('pvp_match_'+second.mid,'{}'));
saved.engine.over=true;saved.engine.winner=0;saved.engine.reason='test_human_win';await W.setSetting('pvp_match_'+second.mid,JSON.stringify(saved));
live=await P.state(B,'tank');assert.equal(live.me.status,'done');assert.equal(live.me.result,'win');
assert.equal((await W.balances(B)).stars,108);assert.equal((await W.balances(OWNER)).stars,2);
assert.equal(Number(await W.setting('pvp_ai_pnl_stars','0')),2);
console.log('PVP AI: queue matchmaking, chess turn, persistent brain state, human/bot settlement and PnL OK');
