// Persistent, server-authoritative opponents for bomb, tank and chess.
// Brains use only normal game actions; no hidden damage, speed or map advantages.
import * as B from './pvp_bomb.js';
import * as T from './pvp_tank.js';
import { sq as chessSq } from './pvp_chess.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,k)=>a+(b-a)*k;
const key=(x,y)=>x+','+y;
const parseKey=k=>String(k).split(',').map(Number);

function makeRng(seed,state){
 let s=Number(state)||0;
 if(!s){s=2166136261;for(const c of String(seed??'')){s^=c.charCodeAt(0);s=Math.imul(s,16777619);}}
 s=(s>>>0)||1;
 return {
  get state(){return s;},
  next(){s^=s<<13;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;},
  uniform(a,b){return a+(b-a)*this.next();},
  pick(a){return a[Math.floor(this.next()*a.length)];},
  shuffle(a){const out=[...a];for(let i=out.length-1;i>0;i--){const j=Math.floor(this.next()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;}
 };
}
class BaseBrain{
 constructor(skill,acc,seed,saved={}){
  this.skill=clamp(Number(skill)||0,0,100)/100;
  this.acc=clamp(Number(acc)||0,0,100)/100;
  this.rng=makeRng(seed,saved.rng);
  this.next=Number(saved.next)||0;
  this.readyAt=saved.readyAt==null?null:Number(saved.readyAt);
  this.lastTile=saved.lastTile||null;
  this.lastMove=Number(saved.lastMove)||0;
 }
 toJSON(){return {rng:this.rng.state,next:this.next,readyAt:this.readyAt,lastTile:this.lastTile,lastMove:this.lastMove};}
}

// ─────────────────────────── BOMB ───────────────────────────
class BombBrain extends BaseBrain{
 blast(g,x,y,r,pierce){
  const cells=new Set([key(x,y)]);
  for(const [dx,dy] of Object.values(B.DIRS))for(let n=1;n<=r;n++){
   const cx=x+dx*n,cy=y+dy*n,tile=g.tiles[cy]?.[cx];
   if(tile===undefined||tile===1)break;
   cells.add(key(cx,cy));
   if(tile===2&&!pierce)break;
  }
  return cells;
 }
 danger(g,t,extra=null){
  const bombs=g.bombs.map(b=>({x:b.x,y:b.y,r:b.r,pi:!!b.pi,at:b.at}));
  if(extra)bombs.push({...extra});
  const coverage=bombs.map(b=>this.blast(g,b.x,b.y,b.r,b.pi));
  // Chain reactions: a bomb caught by an earlier blast explodes with it.
  for(let pass=0;pass<4;pass++){
   let changed=false;
   for(let i=0;i<bombs.length;i++)for(let j=0;j<bombs.length;j++){
    if(i===j)continue;const a=bombs[i],o=bombs[j];
    if(coverage[i].has(key(o.x,o.y))&&o.at>a.at+1e-6){o.at=a.at;changed=true;}
   }
   if(!changed)break;
  }
  const out=new Map();
  const add=(cell,a,b)=>{if(!out.has(cell))out.set(cell,[]);out.get(cell).push([a,b]);};
  for(let i=0;i<bombs.length;i++)for(const c of coverage[i])add(c,bombs[i].at-.1,bombs[i].at+B.FLAME+.05);
  for(const [c,e] of Object.entries(g.flames||{}))add(c,t-1,e+.05);
  return out;
 }
 bad(danger,cell,at){return (danger.get(cell)||[]).some(([a,b])=>a<=at&&at<=b);}
 stableSafe(danger,cell,t){return !(danger.get(cell)||[]).some(([,b])=>b>t);}
 bfs(g,i,t,danger,maxSteps=14){
  const p=g.p[i],cd=B.MOVE_CD[p.spd]*1.1+.02,w0=Math.max(0,p.last+B.MOVE_CD[p.spd]-t);
  const start=key(p.x,p.y),blocked=new Set(g.bombs.map(b=>key(b.x,b.y)));blocked.delete(start);
  const dist=new Map([[start,0]]),first=new Map([[start,null]]),queue=[start];
  for(let at=0;at<queue.length;at++){
   const cur=queue[at],n=dist.get(cur);if(n>=maxSteps)continue;
   const [x,y]=parseKey(cur);
   for(const [d,[dx,dy]] of Object.entries(B.DIRS)){
    const nx=x+dx,ny=y+dy,cell=key(nx,ny);
    if(nx<0||nx>=B.GW||ny<0||ny>=B.GH||dist.has(cell)||g.tiles[ny][nx]!==0||blocked.has(cell))continue;
    if(this.bad(danger,cell,t+w0+n*cd+.03))continue;
    dist.set(cell,n+1);first.set(cell,first.get(cur)||d);queue.push(cell);
   }
  }
  return {dist,first,start};
 }
 flee(g,i,t,danger){
  const {dist,first,start}=this.bfs(g,i,t,danger);let best=null;
  for(const [cell,n] of dist)if(this.stableSafe(danger,cell,t)&&(best===null||n<dist.get(best)))best=cell;
  return {dir:best&&best!==start?first.get(best)||'':'',ok:best!==null};
 }
 ring(x,y){return Object.values(B.DIRS).map(([dx,dy])=>[x+dx,y+dy]);}
 step(p,d){if(d&&!p.steps.length)p.steps.push(d);}
 tick(g,i,t){
  const p=g.p[i],opp=g.p[1-i];p.seen=t;
  if(!p.alive||t<this.next)return;
  const s=this.skill,a=this.acc,rng=this.rng;
  this.next=t+lerp(.36,.13,s)*rng.uniform(.8,1.3);
  if(rng.next()<(1-s)*.05){this.next+=rng.uniform(.3,.9);return;}
  const me=key(p.x,p.y),danger=this.danger(g,t);
  const intervals=(danger.get(me)||[]).filter(([,end])=>end>t);
  const hereBad=intervals.length>0&&Math.min(...intervals.map(([start])=>start))-t<=lerp(1,2.6,s);
  if(hereBad){
   if(rng.next()<(1-a)*.10)return;
   const f=this.flee(g,i,t,danger);
   if(f.dir)this.step(p,f.dir);else if(!f.ok)this.step(p,rng.pick(Object.keys(B.DIRS)));
   return;
  }
  const mine=g.bombs.filter(b=>b.o===i).length;
  if(!p.steps.length&&mine<p.maxb&&!g._bombAt(p.x,p.y)&&!g.flames[me]){
   const cells=this.blast(g,p.x,p.y,p.rng,p.pierce>0);
   const hits=opp.alive&&cells.has(key(opp.x,opp.y));
   const near=opp.alive&&Math.abs(opp.x-p.x)+Math.abs(opp.y-p.y)<=2;
   const crate=this.ring(p.x,p.y).some(([x,y])=>g.tiles[y]?.[x]===2);
   const want=(hits&&rng.next()<lerp(.5,.95,s))||(near&&rng.next()<lerp(.3,.8,s))||(crate&&rng.next()<lerp(.55,.9,s));
   if(want){
    const hypothetical={x:p.x,y:p.y,r:p.rng,pi:p.pierce>0,at:t+B.FUSE};
    const escape=this.flee(g,i,t,this.danger(g,t,hypothetical));
    if(escape.ok||rng.next()<(1-a)*.12){g._place(i,p.x,p.y);return;}
   }
  }
  const {dist,first,start}=this.bfs(g,i,t,danger);let goal=null,best=-1e9;
  for(const [cell,n] of dist){
   if(cell===start)continue;
   const [x,y]=parseKey(cell);let score=0;
   if(g.items[cell]&&s>.25)score=12-n*1.4;
   if(this.ring(x,y).some(([cx,cy])=>g.tiles[cy]?.[cx]===2))score=Math.max(score,6-n*.7);
   if(opp.alive){
    const dd=Math.abs(opp.x-x)+Math.abs(opp.y-y);
    score=Math.max(score,lerp(1,5,s)-dd*.25-n*.2+((opp.x===x||opp.y===y)&&dd<=p.rng?2:0));
   }
   score+=rng.next()*lerp(3,.6,s);
   if(score>best&&this.stableSafe(danger,cell,t)){best=score;goal=cell;}
  }
  if(goal&&first.get(goal))this.step(p,first.get(goal));
 }
}

// ─────────────────────────── TANK ───────────────────────────
class TankBrain extends BaseBrain{
 tile(tk){return [Math.floor(tk.x),Math.floor(tk.y)];}
 free(g,x,y){
  if(x<0||x>=T.W||y<0||y>=T.H||g.tiles[y][x]!==0)return false;
  if(T.BASE.some(([bx,by],k)=>g.base[k]>0&&bx===x&&by===y))return false;
  if(g.p.some(p=>p.alive&&Math.floor(p.x)===x&&Math.floor(p.y)===y))return false;
  return !g.bots.some(b=>Math.floor(b.x)===x&&Math.floor(b.y)===y);
 }
 lineClear(g,a,b){
  if(a[0]!==b[0]&&a[1]!==b[1])return -1;
  const dx=Math.sign(b[0]-a[0]),dy=Math.sign(b[1]-a[1]);let x=a[0]+dx,y=a[1]+dy,n=0;
  while(x!==b[0]||y!==b[1]){
   const tile=g.tiles[y]?.[x];if(tile===undefined||tile===1)return -1;if(tile===2)n++;
   x+=dx;y+=dy;
  }
  return n;
 }
 dirTo(a,b){if(a[0]===b[0])return b[1]>a[1]?'down':'up';return b[0]>a[0]?'right':'left';}
 go(p,d){p.face=d;if(p.goal===null&&!p.steps.length)p.steps.push(d);}
 bfs(g,start,goals,avoid=new Set()){
  const startKey=key(...start),prev=new Map([[startKey,null]]),queue=[startKey];let found=null;
  for(let at=0;at<queue.length;at++){
   const cur=queue[at];if(goals.has(cur)&&cur!==startKey){found=cur;break;}
   const [x,y]=parseKey(cur);
   for(const [dx,dy] of Object.values(T.DIRS)){
    const nx=x+dx,ny=y+dy,nk=key(nx,ny);
    if(prev.has(nk)||avoid.has(nk)||!this.free(g,nx,ny))continue;
    prev.set(nk,cur);queue.push(nk);
   }
  }
  if(!found)return null;
  const path=[];for(let c=found;prev.get(c)!==null;c=prev.get(c))path.push(parseKey(c));
  return path.reverse();
 }
 tick(g,i,t){
  const p=g.p[i];p.seen=t;
  if(g.out[i]!==null||!p.alive||t<this.next)return;
  const s=this.skill,a=this.acc,rng=this.rng;
  this.next=t+lerp(.30,.11,s)*rng.uniform(.8,1.3);
  const me=this.tile(p);
  if(key(...me)!==this.lastTile){this.lastTile=key(...me);this.lastMove=t;}
  // Evade an incoming projectile before aiming or pathing.
  if(rng.next()<lerp(.35,.97,s)){
   for(const bl of g.bullets){
    if(bl.o===i)continue;
    const [dx,dy]=T.DIRS[bl.d],rx=p.x-bl.x,ry=p.y-bl.y,along=rx*dx+ry*dy,across=Math.abs(rx*dy)+Math.abs(ry*dx);
    if(along>0&&along<4.2&&across<.8){
     for(const d of rng.shuffle(T.DKEYS)){
      const [ddx,ddy]=T.DIRS[d];
      if(ddx*dx+ddy*dy===0&&this.free(g,me[0]+ddx,me[1]+ddy)){this.go(p,d);return;}
     }
    }
   }
  }
  const enemy=g.p[1-i],targets=[];
  if(enemy.alive&&g.out[1-i]===null)targets.push({kind:'p',tile:this.tile(enemy),weight:3});
  for(let k=0;k<2;k++)if(k!==i&&g.base[k]>0)targets.push({kind:'b',tile:T.BASE[k],weight:4});
  for(const bot of g.bots){const tile=this.tile(bot),own=T.BASE[i];if(Math.abs(tile[0]-own[0])+Math.abs(tile[1]-own[1])<=5)targets.push({kind:'t',tile,weight:2});}
  let best=null;
  for(const target of targets){
   const n=this.lineClear(g,me,target.tile);if(n<0)continue;
   const dist=Math.abs(target.tile[0]-me[0])+Math.abs(target.tile[1]-me[1]);if(!dist||dist>9)continue;
   const score=target.weight-n*1.2-dist*.15;if(!best||score>best.score)best={score,tile:target.tile};
  }
  if(best&&p.goal===null){
   const d=this.dirTo(me,best.tile);
   if(p.face!==d){p.face=d;return;}
   if(rng.next()<lerp(.55,.95,a))p.want=t+.1;
   return;
  }
  const goals=new Set();
  for(const target of targets){
   if(target.kind==='t'&&s<.5)continue;
   for(const [dx,dy] of Object.values(T.DIRS)){
    let x=target.tile[0]+dx,y=target.tile[1]+dy;
    for(let n=0;n<8;n++){
     if(x<0||x>=T.W||y<0||y>=T.H||g.tiles[y][x]===1)break;
     if(g.tiles[y][x]===0&&this.free(g,x,y)&&Math.abs(x-target.tile[0])+Math.abs(y-target.tile[1])>=2)goals.add(key(x,y));
     x+=dx;y+=dy;
    }
   }
  }
  if(!goals.size)goals.add(key(...T.BASE[1-i]));
  let path=this.bfs(g,me,goals);
  if(!path)path=this.bfs(g,me,new Set([key(7,7)]))||[];
  if(rng.next()<(1-a)*.12||t-this.lastMove>2.6){
   this.go(p,rng.pick(T.DKEYS));this.lastMove=t;return;
  }
  if(path.length){this.go(p,this.dirTo(me,path[0]));return;}
  // No route: shoot a blocking brick.
  for(const d of T.DKEYS){const [dx,dy]=T.DIRS[d],x=me[0]+dx,y=me[1]+dy;if(x>=0&&x<T.W&&y>=0&&y<T.H&&g.tiles[y][x]===2){p.face=d;p.want=t+.1;return;}}
 }
}

// ─────────────────────────── CHESS ───────────────────────────
const VAL={p:100,n:320,b:335,r:500,q:950,k:0},PST_C=[0,0,5,10,10,5,0,0];
function pst(pc,sq){
 const r=Math.floor(sq/8),f=sq%8,base=PST_C[f]+PST_C[r];
 if(pc==='p'||pc==='P'){const adv=pc==='P'?6-r:r-1;return adv*8+(r>=2&&r<=5?PST_C[f]:0);}
 if('nNbB'.includes(pc))return base*2;
 if('qQ'.includes(pc))return Math.trunc(base/2);
 if('kK'.includes(pc))return -Math.trunc(base/2);
 return Math.trunc(base/3);
}
function evaluate(pos){
 let score=0;
 for(let sq=0;sq<64;sq++){const pc=pos.b[sq];if(pc!=='.'){const v=VAL[pc.toLowerCase()]+pst(pc,sq);score+=pc===pc.toUpperCase()?v:-v;}}
 return score;
}
class ChessBrain extends BaseBrain{
 order(pos,moves){
  return [...moves].sort((a,b)=>{
   const score=m=>{
    const target=pos.b[m[1]],piece=pos.b[m[0]];
    const capture=target==='.'?0:VAL[target.toLowerCase()]*10-VAL[piece.toLowerCase()];
    return capture+(m[2]?5000+VAL[m[2]]:0);
   };
   return score(b)-score(a);
  });
 }
 search(pos,depth,alpha,beta,deadline){
  if(depth===0||Date.now()>deadline||this.nodes++>this.nodeCap){const e=evaluate(pos);return pos.turn==='w'?e:-e;}
  const moves=pos.legal();if(!moves.length)return pos.inCheck()?-99000-depth:0;
  let best=-1e9;
  for(const m of this.order(pos,moves)){
   const undo=pos.apply(m),value=-this.search(pos,depth-1,-beta,-alpha,deadline);pos.undo(undo);
   if(value>best)best=value;if(best>alpha)alpha=best;if(alpha>=beta)break;
  }
  return best;
 }
 choose(g,i){
  const pos=g.pos,moves=g.legal();if(!moves.length)return null;
  const s=this.skill,a=this.acc,rng=this.rng,maxDepth=s<.25?1:s<.6?2:3;
  const start=Date.now(),budget=lerp(80,240,s),deadline=start+budget;
  this.nodes=0;this.nodeCap=Math.round(700+s*5300);
  const scored=[];
  for(const m of this.order(pos,moves)){
   const undo=pos.apply(m),value=-this.search(pos,maxDepth-1,-1e9,1e9,deadline);pos.undo(undo);
   scored.push({move:m,score:value+rng.uniform(-8,8)*(1-s)});
   if(Date.now()>deadline||this.nodes>this.nodeCap)break;
  }
  if(!scored.length)return moves[0];
  scored.sort((x,y)=>y.score-x.score);
  if(rng.next()<(1-a)*.5&&scored.length>1){const k=Math.min(scored.length,2+Math.floor((1-a)*4));return rng.pick(scored.slice(0,k)).move;}
  return scored[0].move;
 }
 tick(g,i,now){
  if(g.over)return;
  if(g.draw_by!==null&&g.draw_by!==i){
   const ev=evaluate(g.pos)*(i===0?1:-1);
   if(Math.abs(ev)<80&&this.rng.next()<.3&&g.moves.length>30){try{g.act(i,{draw:'accept'},now);}catch{}}
   else g.draw_by=null;
   return;
  }
  if(g.side()!==i){this.readyAt=null;return;}
  if(this.readyAt===null){
   let base=lerp(3.5,1.2,this.skill)*this.rng.uniform(.6,1.5);
   if(g.moves.length<6)base*=.5;
   const left=g.clock[i]-(now-g.turn_t);
   this.readyAt=now+Math.max(.6,Math.min(base,left*.1));
  }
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
