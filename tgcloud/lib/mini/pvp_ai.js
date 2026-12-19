// Serverless-persistent PVP opponents. Decisions are deterministic between requests:
// every brain serializes its PRNG and timers into the match record.
import {DIRS as BDIRS,FUSE as BFUSE} from './pvp_bomb.js';
import {DIRS as TDIRS,DKEYS as TKEYS,BASE as TBASE,W as TW,H as TH} from './pvp_tank.js';
import {sq as chessSq} from './pvp_chess.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,k)=>a+(b-a)*k;
function makeRng(seed,state){
 let s=Number(state)||0;if(!s){s=2166136261;for(const c of String(seed??'')){s^=c.charCodeAt(0);s=Math.imul(s,16777619);}}s=(s>>>0)||1;
 return {get state(){return s;},next(){s^=s<<13;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;},uniform(a,b){return a+(b-a)*this.next();},pick(a){return a[Math.floor(this.next()*a.length)];}};
}
class BaseBrain{
 constructor(skill,acc,seed,saved={}){this.skill=clamp(Number(skill)||0,0,100)/100;this.acc=clamp(Number(acc)||0,0,100)/100;this.rng=makeRng(seed,saved.rng);this.next=Number(saved.next)||0;this.readyAt=saved.readyAt==null?null:Number(saved.readyAt);this.lastTile=saved.lastTile||null;this.lastMove=Number(saved.lastMove)||0;}
 toJSON(){return {rng:this.rng.state,next:this.next,readyAt:this.readyAt,lastTile:this.lastTile,lastMove:this.lastMove};}
 delay(){return lerp(.36,.13,this.skill)*this.rng.uniform(.8,1.3);}
}
function key(x,y){return x+','+y;}
function bombBlast(g,b){
 const cells=new Set([key(b.x,b.y)]);
 for(const [dx,dy] of Object.values(BDIRS))for(let n=1;n<=b.r;n++){
  const x=b.x+dx*n,y=b.y+dy*n,tile=g.tiles[y]?.[x];if(tile===undefined||tile===1)break;
  cells.add(key(x,y));if(tile===2&&!b.pi)break;
 }
 return cells;
}
class BombBrain extends BaseBrain{
 danger(g,x,y,t){
  if(g.flames[key(x,y)]>t)return true;
  for(const b of g.bombs)if(b.at<=t+BFUSE+.1&&bombBlast(g,b).has(key(x,y)))return true;
  return false;
 }
 safe(g,x,y,t){return g.tiles[y]?.[x]===0&&!g.bombs.some(b=>b.x===x&&b.y===y)&&!this.danger(g,x,y,t+BFUSE*.8);}
 tick(g,i,t){
  const p=g.p[i],opp=g.p[1-i];p.seen=t;
  if(!p.alive||t<this.next)return;
  this.next=t+this.delay();
  const here=[p.x,p.y],opts=Object.entries(BDIRS).map(([d,[dx,dy]])=>({d,x:p.x+dx,y:p.y+dy}));
  const safe=opts.filter(o=>this.safe(g,o.x,o.y,t));
  if(this.danger(g,p.x,p.y,t)){
   if(safe.length&&!p.steps.length)p.steps.push((safe.sort((a,b)=>Number(this.danger(g,a.x,a.y,t))-Number(this.danger(g,b.x,b.y,t)))[0]||this.rng.pick(safe)).d);
   return;
  }
  const aligned=opp.alive&&(opp.x===p.x||opp.y===p.y)&&Math.abs(opp.x-p.x)+Math.abs(opp.y-p.y)<=p.rng;
  const near=opp.alive&&Math.abs(opp.x-p.x)+Math.abs(opp.y-p.y)<=2;
  const mine=g.bombs.filter(b=>b.o===i).length;
  if(!p.steps.length&&mine<p.maxb&&!g._bombAt(p.x,p.y)&&(aligned||near)&&this.rng.next()<lerp(.25,.9,this.skill)){
   const escape=safe.find(o=>Math.abs(o.x-p.x)+Math.abs(o.y-p.y)===1);
   if(escape){g._place(i,p.x,p.y);if(!p.steps.length)p.steps.push(escape.d);return;}
  }
  if(p.steps.length)return;
  const scored=opts.filter(o=>this.safe(g,o.x,o.y,t)).map(o=>{
   const item=g.items[key(o.x,o.y)],crate=Object.values(BDIRS).some(([dx,dy])=>g.tiles[o.y+dy]?.[o.x+dx]===2);
   const dist=opp.alive?Math.abs(opp.x-o.x)+Math.abs(opp.y-o.y):20;
   return {d:o.d,score:(item?12:0)+(crate?3:0)+(opp.alive?Math.max(0,8-dist)*.35:0)+this.rng.uniform(0,lerp(3,.5,this.skill))};
  }).sort((a,b)=>b.score-a.score);
  if(scored.length&&this.rng.next()<(1-this.acc)*.12) p.steps.push(this.rng.pick(scored).d);
  else if(scored.length)p.steps.push(scored[0].d);
 }
}
class TankBrain extends BaseBrain{
 tile(p){return [Math.floor(p.x),Math.floor(p.y)];}
 free(g,x,y){return x>=0&&x<TW&&y>=0&&y<TH&&g.tiles[y][x]===0&&!TBASE.some(([bx,by],k)=>g.base[k]>0&&bx===x&&by===y)&&!g.p.some(p=>p.alive&&Math.floor(p.x)===x&&Math.floor(p.y)===y)&&!g.bots.some(b=>Math.floor(b.x)===x&&Math.floor(b.y)===y);}
 line(g,a,b){if(a[0]!==b[0]&&a[1]!==b[1])return false;const dx=Math.sign(b[0]-a[0]),dy=Math.sign(b[1]-a[1]);for(let x=a[0]+dx,y=a[1]+dy;x!==b[0]||y!==b[1];x+=dx,y+=dy)if(g.tiles[y]?.[x]===1)return false;return true;}
 dir(a,b){return a[0]===b[0]?(b[1]>a[1]?'down':'up'):(b[0]>a[0]?'right':'left');}
 push(p,d){p.face=d;if(p.goal===null&&!p.steps.length)p.steps.push(d);}
 tick(g,i,t){
  const p=g.p[i];p.seen=t;
  if(g.out[i]!==null||!p.alive||t<this.next)return;
  this.next=t+lerp(.30,.11,this.skill)*this.rng.uniform(.8,1.3);
  const me=this.tile(p),enemy=g.p[1-i],targets=[];
  if(enemy.alive&&g.out[1-i]===null)targets.push(this.tile(enemy));
  if(g.base[1-i]>0)targets.push(TBASE[1-i]);
  for(const bot of g.bots){const b=this.tile(bot);if(Math.abs(b[0]-TBASE[i][0])+Math.abs(b[1]-TBASE[i][1])<=5)targets.push(b);}
  let best=null;
  for(const target of targets){const dist=Math.abs(target[0]-me[0])+Math.abs(target[1]-me[1]);if(!dist||dist>9||!this.line(g,me,target))continue;const d=this.dir(me,target),score=10-dist*.25;if(!best||score>best.score)best={d,score};}
  if(best&&p.goal===null){
   if(p.face!==best.d){p.face=best.d;return;}
   if(this.rng.next()<lerp(.5,.95,this.acc))p.want=t+.1;
   return;
  }
  if(p.steps.length||p.goal!==null)return;
  const options=Object.entries(TDIRS).map(([d,[dx,dy]])=>({d,x:me[0]+dx,y:me[1]+dy})).filter(o=>this.free(g,o.x,o.y));
  if(!options.length){
   const d=TKEYS.find(k=>{const [dx,dy]=TDIRS[k];return g.tiles[me[1]+dy]?.[me[0]+dx]===2;});
   if(d){p.face=d;p.want=t+.1;}return;
  }
  const target=enemy.alive?this.tile(enemy):TBASE[1-i];
  options.sort((a,b)=>(Math.abs(a.x-target[0])+Math.abs(a.y-target[1]))-(Math.abs(b.x-target[0])+Math.abs(b.y-target[1])));
  const pick=this.rng.next()<(1-this.skill)*.3?this.rng.pick(options):options[0];
  this.push(p,pick.d);
 }
}
const VAL={p:100,n:320,b:335,r:500,q:950,k:0};
function evalPos(pos){
 let n=0;for(let i=0;i<64;i++){const p=pos.b[i];if(p!=='.')n+=(p===p.toUpperCase()?1:-1)*VAL[p.toLowerCase()];}
 return n;
}
class ChessBrain extends BaseBrain{
 choose(g,i){
  const pos=g.pos,moves=g.legal();if(!moves.length)return null;
  const sign=i===0?1:-1;
  const scored=moves.map(m=>{
   const captured=pos.b[m[1]],piece=pos.b[m[0]],u=pos.apply(m);
   let score=sign*evalPos(pos);
   if(captured!=='.')score+=VAL[captured.toLowerCase()]*.7;
   if(m[2])score+=VAL[m[2]]*.8;
   if(pos.inCheck())score+=pos.legal().length===0?100000:30;
   pos.undo(u);
   score+=this.rng.uniform(-8,8)*(1-this.skill);
   return {m,score};
  }).sort((a,b)=>b.score-a.score);
  const k=Math.max(1,Math.min(scored.length,1+Math.floor((1-this.acc)*Math.min(5,scored.length-1))));
  return this.rng.next()<(1-this.acc)*.35?this.rng.pick(scored.slice(0,k)).m:scored[0].m;
 }
 tick(g,i,now){
  if(g.over)return;
  if(g.draw_by!==null&&g.draw_by!==i){
   const evalNow=evalPos(g.pos)*(i===0?1:-1);
   if(Math.abs(evalNow)<80&&this.rng.next()<.3&&g.moves.length>30){try{g.act(i,{draw:'accept'},now);}catch{}}
   else g.draw_by=null;
   return;
  }
  if(g.side()!==i){this.readyAt=null;return;}
  if(this.readyAt===null){const left=g.clock[i]-(now-g.turn_t),base=lerp(3.5,1.2,this.skill)*this.rng.uniform(.6,1.5);this.readyAt=now+Math.max(.6,Math.min(base,left*.1));}
  if(now<this.readyAt)return;
  const m=this.choose(g,i);this.readyAt=null;if(!m)return;
  const move=chessSq(m[0])+chessSq(m[1])+(m[2]||'');
  try{g.act(i,{move},now);}catch{}
 }
}
export function makeBrain(game,skill,acc,seed,saved){
 const C=game==='duel'?BombBrain:game==='tank'?TankBrain:ChessBrain;
 return new C(skill,acc,seed,saved||{});
}
