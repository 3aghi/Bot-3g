import assert from 'node:assert/strict';
import { rmSync,existsSync } from 'node:fs';
import { openDb } from './mock-sdk.mjs';
import * as W from '../tgcloud/lib/wallet/core.js';
import { get } from '../tgcloud/lib/wallet/sql.js';
const path='/tmp/saghi-pvp-manager.db';for(const s of ['', '-wal','-shm'])if(existsSync(path+s))rmSync(path+s);openDb(path);
const mini=(await import('../tgcloud/endpoints/mini.js')).default,OWNER=7535343420,A=11111111,B=22222222;
const ctx=id=>({initData:{user:{id,first_name:'Player'+id}}}),call=(id,m,p,b)=>mini({m,p,b},ctx(id));
await W.adminAdjust(A,'stars',500);await W.adminAdjust(B,'stars',500);
await call(OWNER,'POST','/api/mini/admin/pvp',{game:'chess',action:'toggle',on:true});
await call(OWNER,'POST','/api/mini/admin/pvp',{game:'chess',action:'set',price_stars:10,price_ton:0,tax:5,secs:600});
let a=await call(A,'POST','/api/mini/pvp/chess/join',{cur:'stars'});assert.equal(a.status,'queued');assert.equal(a.state.me.status,'queued');let lobby=await call(A,'GET','/api/mini/pvp/lobby');assert.equal(lobby.busy,'chess');assert.equal(lobby.gate.ok,true);
let s=await call(A,'GET','/api/mini/pvp/chess/state');assert.equal(s.me.status,'queued');
let b=await call(B,'POST','/api/mini/pvp/chess/join',{cur:'stars'});assert.equal(b.status,'playing');assert.equal(b.state.me.status,'playing');assert.equal(b.state.me.snap.k,'chess');lobby=await call(A,'GET','/api/mini/pvp/lobby');assert.equal(lobby.busy,'chess');
s=await call(A,'GET','/api/mini/pvp/chess/state');assert.equal(s.me.status,'playing');assert.equal(s.me.snap.k,'chess');assert.equal(s.me.names.length,2);
const act=await call(A,'POST','/api/mini/pvp/chess/act',{resign:true});assert.equal(act.state.me.status,'done');
const da=await call(A,'GET','/api/mini/pvp/chess/state'),db=await call(B,'GET','/api/mini/pvp/chess/state');
assert.equal(da.me.status,'done');assert.equal(da.me.result,'lose');assert.equal(db.me.result,'win');
assert.equal((await W.balances(A)).stars,490);assert.equal((await W.balances(B)).stars,509);assert.equal((await W.balances(OWNER)).stars,1);
assert.equal((await get("SELECT status FROM pvp_matches WHERE id=:id",{id:a.mid})).status,'done');
const q=await call(A,'POST','/api/mini/pvp/chess/join',{cur:'stars'});assert.equal(q.status,'queued');
const cancelled=await call(A,'POST','/api/mini/pvp/chess/cancel',{});assert.equal(cancelled.state.me.status,'idle');lobby=await call(A,'GET','/api/mini/pvp/lobby');assert.equal(lobby.busy,null);
assert.equal((await W.balances(A)).stars,490);
const link=await call(A,'POST','/api/mini/pvp/chess/link',{cur:'stars',amount:'10'});assert.ok(link.code);assert.equal(link.state.me.status,'link');
const info=await call(B,'GET','/api/mini/pvp/link/'+link.code);assert.equal(info.creator,'Player'+A);assert.equal(info.stake,'10');
const joinedLink=await call(B,'POST','/api/mini/pvp/link/'+link.code+'/join',{});assert.equal(joinedLink.state.me.status,'playing');
await call(A,'POST','/api/mini/pvp/chess/act',{resign:true});
const linked=await call(B,'GET','/api/mini/pvp/chess/state');assert.equal(linked.me.result,'win');
assert.equal((await get('SELECT COUNT(*) AS n FROM mk_rate WHERE user_id IN (:a,:b)',{a:A,b:B})).n,0);
assert.ok((await get('SELECT n FROM fun_rate WHERE user_id=:u',{u:A})).n>=5);

for (const game of ['duel','tank']) {
  await call(OWNER,'POST','/api/mini/admin/pvp',{game,action:'toggle',on:true});
  await call(OWNER,'POST','/api/mini/admin/pvp',{game,action:'set',price_stars:10,price_ton:0,tax:2,secs:150});
  const qa=await call(A,'POST','/api/mini/pvp/'+game+'/join',{cur:'stars'});
  assert.equal(qa.state.me.status,'queued');
  const qb=await call(B,'POST','/api/mini/pvp/'+game+'/join',{cur:'stars'});
  assert.equal(qb.state.me.status,'playing');
  assert.equal(qb.state.me.snap.k,game==='duel'?'bomb':'tank');
  const action=await call(A,'POST','/api/mini/pvp/'+game+'/act',game==='duel'?{dir:'right',seq:1,bomb:1,bx:1,by:1}:{dir:'up',seq:1,fire:1,taps:1});
  assert.equal(action.state.me.status,'playing');
  assert.equal(action.state.me.snap.k,game==='duel'?'bomb':'tank');
  const resigned=await call(A,'POST','/api/mini/pvp/'+game+'/act',{resign:true});
  assert.equal(resigned.state.me.status,'done');assert.equal(resigned.state.me.result,'lose');
}

console.log('PVP manager: chess, bomb and tank join/action/state response contracts, settlement, refunds, invitations and game rate limit OK');
