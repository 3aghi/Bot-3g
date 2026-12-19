// Persistent PVP manager for Mini App — Serverless-safe port of factory_pvp.py.
// Every queue, invitation, match state and settlement is stored in SQLite; no in-memory match registry.
import * as W from '../wallet/core.js';
import { all,get,run,ret,epoch,randomChars,sleep } from '../wallet/sql.js';
import { BombGame } from './pvp_bomb.js';
import { TankGame } from './pvp_tank.js';
import { ChessGame } from './pvp_chess.js';
import { makeBrain } from './pvp_ai.js';

export const GAMES={
 duel:{title:'دوئل بمب',Engine:BombGame,secs:150,lo:60,hi:600},
 tank:{title:'نبرد تانک',Engine:TankGame,secs:150,lo:60,hi:600},
 chess:{title:'شطرنج',Engine:ChessGame,secs:600,lo:60,hi:3600}
};
const QUEUE_STALE=120,LINK_TTL=3600;
const clean=s=>String(s||'').replace(/[\u{1F000}-\u{1FFFF}\u2600-\u27FF]/gu,'').replace(/\s+/g,' ').trim().slice(0,14)||'کاربر';
const j=x=>JSON.stringify(x),parse=(x,d=null)=>{try{return x?JSON.parse(x):d;}catch{return d;}};
const tok=()=>randomChars('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789',9);
const fmt=(cur,v)=>W.fmt(cur,v,false);
async function locked(fn){
 const token=randomChars('0123456789abcdef',32);let ok=false;
 for(let i=0;i<100;i++){const n=epoch(),r=await ret("INSERT INTO fun_locks(key,token,until) VALUES('pvp',:t,:u) ON CONFLICT(key) DO UPDATE SET token=:t,until=:u WHERE fun_locks.until<:n RETURNING key",{t:token,u:n+20,n});if(r.length){ok=true;break;}await sleep(40);}
 if(!ok)throw new Error('بخش بازی‌ها مشغول است؛ دوباره تلاش کن.');
 try{return await fn();}finally{await run("DELETE FROM fun_locks WHERE key='pvp' AND token=:t",{t:token});}
}
async function ensure(){
 const defs={duel_enabled:'0',duel_price_stars:'10',duel_price_ton:'0',duel_tax:'2',duel_secs:'150',tank_enabled:'0',tank_price_stars:'10',tank_price_ton:'0',tank_tax:'2',tank_secs:'150',chess_enabled:'0',chess_price_stars:'10',chess_price_ton:'0',chess_tax:'2',chess_secs:'600',pvp_queue_on:'1',pvp_link_on:'1',pvp_link_tax:'3',pvp_link_min_stars:'10',pvp_link_min_ton:'0.1',pvp_ai_on:'0',pvp_ai_bots:'[]',pvp_ai_wait_min:'5',pvp_ai_wait_max:'14',pvp_ai_pnl_stars:'0',pvp_ai_pnl_ton:'0'};
 for(const [k,v] of Object.entries(defs))await W.setSetting(k,await W.setting(k,v));
}
async function cfg(game){
 const s=GAMES[game];if(!s)throw new Error('بازی نامعتبر است.');
 const prices={};for(const cur of W.CURS){const v=Number(W.toUnits(cur,await W.setting(game+'_price_'+cur,'0'))||0);if(v>0)prices[cur]=v;}
 return {enabled:await W.setting(game+'_enabled','0')==='1',prices,tax:Math.max(0,Math.min(30,Number(await W.setting(game+'_tax','2'))||2)),secs:Math.max(s.lo,Math.min(s.hi,Math.trunc(Number(await W.setting(game+'_secs',String(s.secs)))||s.secs)))};
}
async function sys(){
 const mins={};for(const cur of W.CURS)mins[cur]=Math.max(1,Number(W.toUnits(cur,await W.setting('pvp_link_min_'+cur,cur==='stars'?'10':'0.1')))||1);
 return {queue_on:await W.setting('pvp_queue_on','1')==='1',link_on:await W.setting('pvp_link_on','1')==='1',link_tax:Math.max(0,Math.min(30,Number(await W.setting('pvp_link_tax','3'))||3)),link_min:mins};
}
export async function rateLimit(uid){const n=epoch(),[r]=await ret('INSERT INTO fun_rate(user_id,window_start,n) VALUES(:u,:n,1) ON CONFLICT(user_id) DO UPDATE SET n=CASE WHEN fun_rate.window_start<:cut THEN 1 ELSE fun_rate.n+1 END,window_start=CASE WHEN fun_rate.window_start<:cut THEN :n ELSE fun_rate.window_start END RETURNING n',{u:uid,n,cut:n-10});if(Number(r?.n||0)>40)throw new Error('درخواست‌ها زیاد است؛ کمی صبر کن.');}
async function rowFor(uid){return await get("SELECT * FROM pvp_matches WHERE status IN ('queued','active') AND (p1=:u OR p2=:u) ORDER BY id DESC LIMIT 1",{u:uid});}
async function queueMeta(uid){return parse((await W.setting('pvp_q_'+uid,'')),{});}
async function saveQueue(uid,obj){await W.setSetting('pvp_q_'+uid,j(obj));}
async function delQueue(uid){await run('DELETE FROM mk_settings WHERE key=:k',{k:'pvp_q_'+uid});}
async function matchState(mid){return parse(await W.setting('pvp_match_'+mid,''),null);}
async function saveMatch(mid,s){await W.setSetting('pvp_match_'+mid,j(s));}
async function delMatch(mid){await run('DELETE FROM mk_settings WHERE key=:k',{k:'pvp_match_'+mid});}
async function delDone(uid){await run('DELETE FROM mk_settings WHERE key=:k',{k:'pvp_done_'+uid});}
async function newEngine(game,now,secs,seed){const E=GAMES[game].Engine;return new E(now,secs,seed);}
function engineFrom(game,s){const E=GAMES[game].Engine;return E.fromJSON(s);}
async function openRow(game,status='queued'){return await all('SELECT * FROM pvp_matches WHERE game=:g AND status=:s ORDER BY created_at,id LIMIT 30',{g:game,s:status});}
async function aiBots(){
 let rows=[];try{rows=JSON.parse(await W.setting('pvp_ai_bots','[]')||'[]');}catch{}
 return (Array.isArray(rows)?rows:[]).flatMap(b=>{
  const id=Number(b?.id),skill=Number(b?.skill),acc=Number(b?.acc),games=Array.isArray(b?.games)?b.games.filter(g=>GAMES[g]):[];
  if(!Number.isSafeInteger(id)||id<1||!Number.isFinite(skill)||!Number.isFinite(acc)||!games.length)return [];
  return [{id,name:clean(b.name),skill:Math.max(0,Math.min(100,Math.trunc(skill))),acc:Math.max(0,Math.min(100,Math.trunc(acc))),games,on:b.on!==false}];
 });
}
function attachBrains(eng,state){
 eng.brains={};
 for(let i=0;i<state.ents.length;i++){const e=state.ents[i];if(e.bot)eng.brains[i]=makeBrain(state.game,e.skill,e.acc,state.seed||String(state.mid||'1'),state.brains?.[i]);}
}
function saveBrainStates(eng,state){state.brains={};for(const [i,b] of Object.entries(eng.brains||{}))state.brains[i]=b.toJSON();}
function advanceEngine(eng,state,now,cap=10000){
 if(!Object.keys(eng.brains||{}).length)attachBrains(eng,state);
 if(state.game==='chess')for(const [i,b] of Object.entries(eng.brains||{}))b.tick?.(eng,Number(i),now);
 eng.stepTo(now,cap);saveBrainStates(eng,state);
}
async function aiMatch(now){
 if(await W.setting('pvp_ai_on','0')!=='1')return;
 const bots=(await aiBots()).filter(b=>b.on);if(!bots.length)return;
 const active=await all("SELECT p2 FROM pvp_matches WHERE status='active' AND p2<0");
 const busy=new Set(active.map(x=>Math.abs(Number(x.p2))));
 for(const game of Object.keys(GAMES)){
  const c=await cfg(game);if(!c.enabled)continue;
  for(const row of await openRow(game)){
   if(row.link)continue;
   const q=await queueMeta(row.p1),botAt=Number(q?.botAt||0);
   if(!q||!botAt||now<botAt||now-Number(q.seen||row.created_at)>QUEUE_STALE)continue;
   const bot=bots.find(x=>!busy.has(x.id)&&x.games.includes(game));if(!bot)continue;
   const ownerUid=Number(W.OWNER_ID||0);if(!ownerUid||Number(row.p1)===ownerUid)continue;
   const botUid=-bot.id,claimed=await ret("UPDATE pvp_matches SET status='active',p2=:b,cur2=cur1,stake2=stake1,used2='[]' WHERE id=:id AND status='queued' AND p2 IS NULL RETURNING *",{b:botUid,id:row.id});
   if(!claimed.length)continue;
   const ownerUsed=await W.spend(ownerUid,row.cur1,Number(row.stake1),'ورودی حریف هوشمند','pvp_ai');
   if(!ownerUsed){await run("UPDATE pvp_matches SET status='queued',p2=NULL,cur2=NULL,stake2=0,used2='[]' WHERE id=:id AND status='active' AND p2=:b",{id:row.id,b:botUid});continue;}
   let recorded;
   try{recorded=await ret("UPDATE pvp_matches SET used2=:used WHERE id=:id AND status='active' AND p2=:b RETURNING id",{used:j(ownerUsed),id:row.id,b:botUid});}
   catch(e){await W.pvpRefund(row.id,ownerUid,row.cur1,ownerUsed);await W.pvpRefund(row.id,Number(row.p1),row.cur1,parse(row.used1,[]));await run("UPDATE pvp_matches SET status='cancelled_ai_funding_error' WHERE id=:id AND status='active' AND p2=:b",{id:row.id,b:botUid});await delQueue(Number(row.p1));throw e;}
   if(!recorded.length){await W.pvpRefund(row.id,ownerUid,row.cur1,ownerUsed);continue;}
   const ent={uid:Number(row.p1),name:clean(q.name),cur:row.cur1,stake:Number(row.stake1),used:parse(row.used1,[])};
   const ai={uid:botUid,walletUid:ownerUid,name:bot.name,cur:row.cur1,stake:Number(row.stake1),used:ownerUsed,bot:true,bid:bot.id,skill:bot.skill,acc:bot.acc};
   const seed=tok(),eng=await newEngine(game,now,c.secs,seed),state={mid:Number(row.id),game,ents:[ent,ai],taxPct:c.tax,taxKey:'q',seed,brains:{},engine:eng.toJSON()};
   attachBrains(eng,state);saveBrainStates(eng,state);state.engine=eng.toJSON();
   await saveMatch(row.id,state);await delQueue(ent.uid);busy.add(bot.id);
  }
 }
}
async function refundRow(row,why){
 for(const [rawUid,cur,used] of [[row.p1,row.cur1,row.used1],[row.p2,row.cur2,row.used2]]){
  if(!rawUid||!cur||!used)continue;
  const uid=Number(rawUid)<0?Number(W.OWNER_ID||0):Number(rawUid);
  if(uid)await W.pvpRefund(row.id,uid,cur,parse(used,[]));
  if(Number(rawUid)>0)await delQueue(Number(rawUid));
 }
 await delMatch(row.id);await run('UPDATE pvp_matches SET status=:s,ended_at=:n,reason=:r WHERE id=:id',{s:'cancelled_'+why,n:epoch(),r:why,id:row.id});
}
async function sweep(){
 const now=epoch();
 for(const r of await openRow('duel')){const q=await queueMeta(r.p1);if(r.link){if(now-r.created_at>LINK_TTL||!(await sys()).link_on||!(await cfg(r.game)).enabled)await refundRow(r,'expired');}else if(!q||now-Number(q.seen||r.created_at)>QUEUE_STALE||!(await sys()).queue_on||!(await cfg(r.game)).enabled)await refundRow(r,'stale');}
 for(const g of ['tank','chess'])for(const r of await openRow(g)){const q=await queueMeta(r.p1);if(r.link){if(now-r.created_at>LINK_TTL||!(await sys()).link_on||!(await cfg(g)).enabled)await refundRow(r,'expired');}else if(r.status==='queued'&&(!q||now-Number(q.seen||r.created_at)>QUEUE_STALE||!(await sys()).queue_on||!(await cfg(g)).enabled))await refundRow(r,'stale');}
 await aiMatch(now);
 for(const r of await all("SELECT * FROM pvp_matches WHERE status='active' ORDER BY id LIMIT 200")){
  const state=await matchState(r.id);if(!state){await refundRow(r,'missing_state');continue;}
  const eng=engineFrom(r.game,state.engine);advanceEngine(eng,state,now,10000);state.engine=eng.toJSON();await saveMatch(r.id,state);
  if(eng.over)await finish(r,state,eng,now);
 }
}
function outcomeFor(w,i,outcome){return w===i?'win':outcome==='burn'?'burn':w===-1?'draw':'lose';}
async function finish(row,state,eng,now){
 const w=eng.winner,ents=state.ents,game=row.game,mid=row.id,pot={},tax={};let outcome='draw';
 for(const e of ents)pot[e.cur]=(pot[e.cur]||0)+e.stake;
 const bot=ents.find(e=>e.bot),human=ents.find(e=>!e.bot);
 if(bot){
  const aiWallet=Number(bot.walletUid||W.OWNER_ID||0),used=[...(human.used||[]),...(bot.used||[])];
  if(w===0||w===1){
   outcome='win';
   const aiWon=!!ents[w].bot;
   for(const cur of Object.keys(pot)){
    const r=await W.pvpSettle(aiWon?aiWallet:human.uid,aiWon?human.uid:aiWallet,cur,pot[cur],used,game,mid,state.taxPct,state.taxKey);tax[cur]=r.tax;
    await W.pvpAiPnlOnce(mid,cur,aiWon?human.stake:-Math.max(0,bot.stake-(tax[cur]||0)));
   }
  }else if(w===2){outcome='burn';await W.pvpAiPnlOnce(mid,human.cur,-bot.stake);}
  else{await W.pvpRefund(mid,human.uid,human.cur,human.used||[]);await W.pvpRefund(mid,aiWallet,bot.cur,bot.used||[]);}
 }else if(w===0||w===1){
  outcome='win';const winner=ents[w],loser=ents[1-w];
  for(const cur of Object.keys(pot)){const used=ents.filter(e=>e.cur===cur).flatMap(e=>e.used||[]);const r=await W.pvpSettle(winner.uid,loser.uid,cur,pot[cur],used,game,mid,state.taxPct,state.taxKey);tax[cur]=r.tax;}
 }else if(w===2){outcome='burn';}
 else{for(const e of ents)await W.pvpRefund(mid,e.uid,e.cur,e.used||[]);}

 const snaps=[eng.snapshot(0,now),eng.snapshot(1,now)];
 const winnerUid=(w===0||w===1)?ents[w].uid:null;
 const done={mid,game,outcome,winner:w,reason:String(eng.reason||outcome),names:state.ents.map(e=>e.name),uids:state.ents.map(e=>e.uid),pot,tax,cur:state.ents.map(e=>e.cur),snap:snaps,t:now};
 // Persist each human's result before closing the match row; a failed write leaves an active row for retry.
 for(const e of ents)if(!e.bot)await W.setSetting('pvp_done_'+e.uid,j(done));
 await run('UPDATE pvp_matches SET status=:s,winner=:w,tax_stars=:ts,tax_ton=:tt,reason=:r,ended_at=:n WHERE id=:id',{s:outcome==='burn'?'burned':'done',w:winnerUid,ts:tax.stars||0,tt:tax.ton||0,r:String(eng.reason||outcome),n:now,id:mid});
 for(const e of ents)if(!e.bot)await delQueue(e.uid);
 await delMatch(mid);
 return done;
}
async function lobby(game){
 const c=await cfg(game),s=await sys(),[q]=await all("SELECT COUNT(*) AS n FROM pvp_matches WHERE game=:g AND status='queued' AND link IS NULL",{g:game});
 return {game,title:GAMES[game].title,enabled:c.enabled,engine_ready:true,prices:Object.fromEntries(Object.entries(c.prices).map(([k,v])=>[k,fmt(k,v)])),tax:c.tax,secs:c.secs,waiting:Number(q?.n||0),sys:{queue_on:s.queue_on,link_on:s.link_on,link_tax:s.link_tax,link_min:Object.fromEntries(Object.entries(s.link_min).map(([k,v])=>[k,fmt(k,v)]))}};
}
export async function pvpLobby(uid){return locked(async()=>{await ensure();await sweep();const games={};for(const g of Object.keys(GAMES))games[g]=await lobby(g);const active=await rowFor(uid);return {games,busy:active?active.game:null,sys:await sys(),now:Date.now()};});}
export async function join(uid,name,game,cur){
 return locked(async()=>{await ensure();await sweep();if(!GAMES[game])throw new Error('بازی نامعتبر است.');const c=await cfg(game),s=await sys();if(!c.enabled)throw new Error('این بازی فعلاً فعال نیست.');if(!s.queue_on)throw new Error('حریف‌یابی خودکار فعلاً خاموش است؛ از بازی با لینک استفاده کن.');
 if(await rowFor(uid))throw new Error('همین الان در یک بازی یا صف هستی.');const stake=c.prices[cur];if(!stake)throw new Error('این ارز برای این بازی فعال نیست.');
 const used=await W.spend(uid,cur,stake,'ورودی '+GAMES[game].title,'pvp');if(!used)throw new Error('موجودی کافی نیست.');await delDone(uid);
 const candidates=await all("SELECT * FROM pvp_matches WHERE game=:g AND status='queued' AND link IS NULL AND p1<>:u ORDER BY created_at,id LIMIT 20",{g:game,u:uid});let opp=null;
 for(const r of candidates){const q=await queueMeta(r.p1);if(q&&epoch()-Number(q.seen||r.created_at)<=QUEUE_STALE){opp=r;break;}await refundRow(r,'stale');}
 if(!opp){const [r]=await ret("INSERT INTO pvp_matches(game,status,p1,cur1,stake1,used1,created_at) VALUES(:g,'queued',:u,:c,:s,:used,:n) RETURNING id",{g:game,u:uid,c:cur,s:stake,used:j(used),n:epoch()});const waitMin=Math.max(1,Number(await W.setting('pvp_ai_wait_min','5'))||5),waitMax=Math.max(waitMin,Number(await W.setting('pvp_ai_wait_max','14'))||14),queuedAt=epoch();await saveQueue(uid,{name:clean(name),seen:queuedAt,t0:queuedAt,botAt:queuedAt+Math.floor(waitMin+Math.random()*(waitMax-waitMin+1))});return {status:'queued',mid:r.id};}
 await delDone(Number(opp.p1));const oq=await queueMeta(opp.p1);let ent1={uid:Number(opp.p1),name:clean(oq?.name),cur:opp.cur1,stake:Number(opp.stake1),used:parse(opp.used1,[])},ent2={uid,name:clean(name),cur,stake,used};
 await run("UPDATE pvp_matches SET status='active',p2=:u,cur2=:c,stake2=:s,used2=:used WHERE id=:id",{u:uid,c:cur,s:stake,used:j(used),id:opp.id});
 const now=epoch(),seed=tok();if(game==='chess'&&Math.random()<.5)[ent1,ent2]=[ent2,ent1];const eng=await newEngine(game,now,c.secs,seed),state={mid:Number(opp.id),game,ents:[ent1,ent2],taxPct:c.tax,taxKey:'q',seed,brains:{},engine:eng.toJSON()};
 await saveMatch(opp.id,state);await delQueue(opp.p1);await delQueue(uid);return {status:'playing',mid:opp.id};
 });
}
export async function createLink(uid,name,game,cur,amount){
 return locked(async()=>{await ensure();await sweep();if(!GAMES[game])throw new Error('بازی نامعتبر است.');const c=await cfg(game),s=await sys();if(!s.link_on)throw new Error('بازی با لینک فعلاً خاموش است.');if(!c.enabled)throw new Error('این بازی فعلاً فعال نیست.');if(!W.CURS.includes(cur))throw new Error('ارز نامعتبر است.');if(await rowFor(uid))throw new Error('همین الان در یک بازی یا صف هستی.');
 const stake=Number(W.toUnits(cur,String(amount).replace(',','.'))||0),lo=s.link_min[cur],hi=Number(W.toUnits(cur,cur==='stars'?'100000':'1000'));
 if(stake<lo)throw new Error('حداقل ورودی این بازی '+fmt(cur,lo)+' است.');if(stake>hi)throw new Error('مبلغ بیش از حد بزرگ است.');
 const used=await W.spend(uid,cur,stake,'ورودی '+GAMES[game].title+' (بازی با لینک)','pvp');if(!used)throw new Error('موجودی کافی نیست.');await delDone(uid);
 const code=tok(),now=epoch(),[r]=await ret("INSERT INTO pvp_matches(game,status,p1,cur1,stake1,used1,created_at,link,taxpct) VALUES(:g,'queued',:u,:c,:s,:used,:n,:l,:tax) RETURNING id",{g:game,u:uid,c:cur,s:stake,used:j(used),n:now,l:code,tax:s.link_tax});
 await saveQueue(uid,{name:clean(name),seen:now,t0:now,link:code});return {ok:true,code,mid:r.id};
 });
}
export async function linkInfo(code){
 return locked(async()=>{await ensure();await sweep();const r=await get("SELECT * FROM pvp_matches WHERE link=:c AND status='queued'",{c:String(code)});if(!r)return null;const q=await queueMeta(r.p1),pct=Number(r.taxpct??(await sys()).link_tax),pot=Number(r.stake1)*2,tax=Math.floor(pot*pct/100);
 return {code:String(code),game:r.game,title:GAMES[r.game]?.title||r.game,cur:r.cur1,stake:fmt(r.cur1,r.stake1),creator:clean(q?.name),tax:pct,prize:fmt(r.cur1,pot-tax),expires:Math.max(0,Math.floor(r.created_at+LINK_TTL-epoch()))};
 });
}
export async function joinLink(uid,name,code){
 return locked(async()=>{await ensure();await sweep();const r=await get("SELECT * FROM pvp_matches WHERE link=:c AND status='queued'",{c:String(code)});if(!r)throw new Error('این بازی دیگر وجود ندارد (لغو شده، شروع شده یا منقضی شده).');if(Number(r.p1)===uid)throw new Error('این بازی را خودت ساخته‌ای؛ لینک را برای دوستت بفرست.');if(await rowFor(uid))throw new Error('همین الان در یک بازی یا صف هستی.');const c=await cfg(r.game),s=await sys();if(!c.enabled||!s.link_on)throw new Error('این بازی الان فعال نیست.');
 const used=await W.spend(uid,r.cur1,Number(r.stake1),'ورودی '+GAMES[r.game].title+' (بازی با لینک)','pvp');if(!used)throw new Error('موجودی کافی نیست.');await delDone(uid);await delDone(Number(r.p1));
 const q=await queueMeta(r.p1),ent1={uid:Number(r.p1),name:clean(q?.name),cur:r.cur1,stake:Number(r.stake1),used:parse(r.used1,[])},ent2={uid,name:clean(name),cur:r.cur1,stake:Number(r.stake1),used};
 await run("UPDATE pvp_matches SET status='active',p2=:u,cur2=:c,stake2=:s,used2=:used WHERE id=:id",{u:uid,c:r.cur1,s:r.stake1,used:j(used),id:r.id});
 const now=epoch(),seed=tok(),eng=await newEngine(r.game,now,c.secs,seed),state={mid:Number(r.id),game:r.game,ents:[ent1,ent2],taxPct:Number(r.taxpct??s.link_tax),taxKey:'link',seed,brains:{},engine:eng.toJSON()};
 await saveMatch(r.id,state);await delQueue(r.p1);return {ok:true,game:r.game,mid:r.id};
 });
}
export async function cancel(uid){
 return locked(async()=>{await ensure();await sweep();const r=await rowFor(uid);if(!r)return {ok:false};if(r.status!=='queued')throw new Error('بازی شروع شده است؛ از داخل بازی تسلیم شو یا ادامه بده.');await refundRow(r,'user');await delDone(uid);return {ok:true};});
}
export async function act(uid,payload){
 return locked(async()=>{await ensure();const r=await rowFor(uid);if(!r||r.status!=='active')throw new Error('بازی فعالی پیدا نشد.');const state=await matchState(r.id);if(!state)throw new Error('وضعیت بازی بازیابی نشد؛ برای جلوگیری از گم‌شدن ورودی‌ها بازی لغو و ورودی‌ها برگردانده می‌شود.');const eng=engineFrom(r.game,state.engine),i=state.ents.findIndex(e=>e.uid===uid);attachBrains(eng,state);if(i<0)throw new Error('بازیکن این مسابقه نیست.');const now=epoch();if(payload?.resign){eng.over=true;eng.winner=1-i;eng.reason='resign';}else eng.act(i,payload||{},now);advanceEngine(eng,state,now,10000);state.engine=eng.toJSON();await saveMatch(r.id,state);if(eng.over){const done=await finish(r,state,eng,now);return {ok:true,done:true,state:doneState(done,uid,await W.balances(uid))};}return {ok:true};});
}
export async function state(uid,game){
 return locked(async()=>{await ensure();await sweep();if(!GAMES[game])throw new Error('بازی نامعتبر است.');const base=await lobby(game),now=epoch(),out={...base,now:now*1000};let r=await rowFor(uid);
 if(r&&r.status==='queued'){
  const q=await queueMeta(uid);if(r.link){out.me={status:'link',game:r.game,code:r.link,cur:r.cur1,stake:fmt(r.cur1,r.stake1),left:Math.max(0,Math.floor(r.created_at+LINK_TTL-now)),tax:Number(r.taxpct||0)};}
  else{await saveQueue(uid,{...q,seen:now});out.me={status:'queued',game:r.game,cur:r.cur1,waited:Math.max(0,Math.floor(now-r.created_at))};}
  out.bal=await W.balances(uid);return out;
 }
 if(r&&r.status==='active'){
  const state=await matchState(r.id);if(!state){await refundRow(r,'missing_state');out.me={status:'idle'};out.bal=await W.balances(uid);return out;}
  const eng=engineFrom(r.game,state.engine),i=state.ents.findIndex(e=>e.uid===uid);advanceEngine(eng,state,now,10000);state.engine=eng.toJSON();await saveMatch(r.id,state);if(eng.over){const done=await finish(r,state,eng,now);return {...out,...doneState(done,uid,await W.balances(uid))};}const pot={};for(const e of state.ents)pot[e.cur]=(pot[e.cur]||0)+e.stake;
  out.me={status:'playing',game:r.game,names:state.ents.map(e=>e.name),you:i,mid:r.id,cur:state.ents.map(e=>e.cur),pot:Object.fromEntries(Object.entries(pot).map(([k,v])=>[k,fmt(k,v)])),snap:eng.snapshot(i,now)};
  out.bal=await W.balances(uid);return out;
 }
 const d=parse(await W.setting('pvp_done_'+uid,''),null);if(d&&now-d.t<900)return {...out,...doneState(d,uid,await W.balances(uid))};
 out.me={status:'idle'};out.bal=await W.balances(uid);return out;
 });
}
function doneState(d,uid,bal){const i=d.uids.indexOf(uid),w=d.winner,res=outcomeFor(w,i,d.outcome);return {me:{status:'done',mid:d.mid,game:d.game,names:d.names,you:i,result:res,reason:d.reason,snap:d.snap[i],pot:Object.fromEntries(Object.entries(d.pot).map(([k,v])=>[k,fmt(k,v)])),tax:Object.fromEntries(Object.entries(d.tax).map(([k,v])=>[k,fmt(k,v)])),prize:res==='win'?Object.fromEntries(Object.entries(d.pot).map(([k,v])=>[k,fmt(k,v-(d.tax[k]||0))])):{},mycur:d.cur[i]},bal};}
