// پورت مغز حریف‌های هوش مصنوعی (legacy-v32/pvp_ai.py) برای بمب، تانک و شطرنج.
// مغز فقط از همان ورودی‌های بازیکن واقعی استفاده می‌کند (قدم، شلیک، بمب، حرکت شطرنج)؛ تقلب ندارد.
// حالت مغز (رندوم، زمان بعدی، ...) در state مسابقه ذخیره می‌شود چون Serverless بین درخواست‌ها حافظه ندارد.
import * as B from './pvp_bomb.js';
import * as T from './pvp_tank.js';
import * as C from './pvp_chess.js';

const lerp=(a,b,k)=>a+(b-a)*k;
const K=(x,y)=>x+','+y;
class Rng{
 constructor(seed){let s=2166136261;for(const ch of String(seed??'')){s^=ch.charCodeAt(0);s=Math.imul(s,16777619);}this.s=s||1;}
 random(){this.s|=0;this.s=(this.s+0x6D2B79F5)|0;let t=Math.imul(this.s^(this.s>>>15),1|this.s);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;}
 uniform(a,b){return a+(b-a)*this.random();}
 choice(a){return a[Math.floor(this.random()*a.length)];}
 sample(a,n){const c=[...a],o=[];while(c.length&&o.length<n)o.push(c.splice(Math.floor(this.random()*c.length),1)[0]);return o;}
}
class Base{
 constructor(skill,acc,seed){this.s=Math.max(0,Math.min(1,skill/100));this.a=Math.max(0,Math.min(1,acc/100));this.rng=new Rng(seed);this.next=0;}
 dump(){return {rng:this.rng.s,next:this.next};}
 load(d){if(!d)return this;if(d.rng)this.rng.s=d.rng;this.next=Number(d.next)||0;return this;}
}
const DIRK=Object.keys(B.DIRS);

// ═══════════ بمب ═══════════
class BombBrain extends Base{
 _blast(g,x,y,r,pierce){const cells=new Set([K(x,y)]);for(const [dx,dy] of Object.values(B.DIRS))for(let k=1;k<=r;k++){const cx=x+dx*k,cy=y+dy*k;if(!(cx>=0&&cx<B.GW&&cy>=0&&cy<B.GH)||g.tiles[cy][cx]===1)break;cells.add(K(cx,cy));if(g.tiles[cy][cx]===2&&!pierce)break;}return cells;}
 _danger(g,t,extra){
  const bombs=g.bombs.map(b=>({x:b.x,y:b.y,r:b.r,pi:b.pi,at:b.at}));if(extra)bombs.push({...extra});
  const cov=bombs.map(b=>this._blast(g,b.x,b.y,b.r,b.pi));
  for(let n=0;n<4;n++){let ch=false;bombs.forEach((b,i)=>bombs.forEach((o,j)=>{if(i!==j&&cov[i].has(K(o.x,o.y))&&o.at>b.at+1e-6){o.at=b.at;ch=true;}}));if(!ch)break;}
  const d=new Map(),add=(c,iv)=>{if(!d.has(c))d.set(c,[]);d.get(c).push(iv);};
  bombs.forEach((b,i)=>{for(const c of cov[i])add(c,[b.at-0.1,b.at+B.FLAME+0.05]);});
  for(const [c,e] of Object.entries(g.flames))add(c,[t-1,e+0.05]);
  return d;
 }
 _bad(d,c,T0){return (d.get(c)||[]).some(([a,b])=>a<=T0&&T0<=b);}
 _bfs(g,i,t,danger,maxsteps=14){
  const p=g.p[i],cd=B.MOVE_CD[p.spd]*1.1+0.02,w0=Math.max(0,p.last+B.MOVE_CD[p.spd]-t),start=K(p.x,p.y);
  const block=new Set(g.bombs.map(b=>K(b.x,b.y)));block.delete(start);
  const dist=new Map([[start,0]]),first=new Map([[start,null]]),q=[start];
  for(let h=0;h<q.length;h++){const c=q[h],n=dist.get(c);if(n>=maxsteps)continue;const [cx,cy]=c.split(',').map(Number);
   for(const [k,[dx,dy]] of Object.entries(B.DIRS)){const nx=cx+dx,ny=cy+dy,nk=K(nx,ny);if(dist.has(nk)||g.tiles[ny]?.[nx]!==0||block.has(nk))continue;if(this._bad(danger,nk,t+w0+n*cd+0.03))continue;dist.set(nk,n+1);first.set(nk,first.get(c)||k);q.push(nk);}}
  return {dist,first};
 }
 _stableSafe(danger,c,t){return !(danger.get(c)||[]).some(([_a,b])=>b>t);}
 _flee(g,i,t,danger){const {dist,first}=this._bfs(g,i,t,danger);let best=null;for(const [c,n] of dist)if(this._stableSafe(danger,c,t)&&(best===null||n<dist.get(best)))best=c;const p=g.p[i];return [best&&best!==K(p.x,p.y)?first.get(best):'',best!==null];}
 _ring(c){return Object.values(B.DIRS).map(([dx,dy])=>[c[0]+dx,c[1]+dy]);}
 _step(p,d){if(!p.steps.length)p.steps.push(d);}
 tick(g,i,t){
  const p=g.p[i];p.seen=t;if(!p.alive||t<this.next)return;
  const s=this.s,a=this.a,rng=this.rng;this.next=t+lerp(0.36,0.13,s)*rng.uniform(0.8,1.3);
  if(rng.random()<(1-s)*0.05){this.next+=rng.uniform(0.3,0.9);return;}
  const me=[p.x,p.y],mk=K(p.x,p.y),opp=g.p[1-i],danger=this._danger(g,t);
  const iv=(danger.get(mk)||[]).filter(([_a0,b0])=>b0>t);
  const hereBad=iv.length>0&&(Math.min(...iv.map(x=>x[0]))-t)<=lerp(1.0,2.6,s);
  if(hereBad){if(rng.random()<(1-a)*0.10)return;const [d,ok]=this._flee(g,i,t,danger);if(d)this._step(p,d);else if(!ok)this._step(p,rng.choice(DIRK));return;}
  const mine=g.bombs.filter(b=>b.o===i).length;
  if(mine<p.maxb&&!g._bombAt(me[0],me[1])&&!(mk in g.flames)){
   const cells=this._blast(g,me[0],me[1],p.rng,p.pierce>0);
   const hitsOpp=opp.alive&&cells.has(K(opp.x,opp.y)),nearOpp=opp.alive&&Math.abs(opp.x-me[0])+Math.abs(opp.y-me[1])<=2;
   const crate=this._ring(me).some(([x,y])=>g.tiles[y]?.[x]===2);
   const want=(hitsOpp&&rng.random()<lerp(0.5,0.95,s))||(nearOpp&&rng.random()<lerp(0.3,0.8,s))||(crate&&rng.random()<lerp(0.55,0.9,s));
   if(want){const hypo={x:me[0],y:me[1],r:p.rng,pi:p.pierce>0,at:t+B.FUSE},d2=this._danger(g,t,hypo),[_d,ok]=this._flee(g,i,t,d2);if(ok||rng.random()<(1-a)*0.12){g._place(i,me[0],me[1]);return;}}
  }
  const {dist,first}=this._bfs(g,i,t,danger);let goal=null,best=-1e9;
  for(const [c,n] of dist){if(c===mk)continue;const [cx,cy]=c.split(',').map(Number);let sc=0;const it=g.items[c];
   if(it&&s>0.25)sc=12-n*1.4;
   if(this._ring([cx,cy]).some(([x,y])=>g.tiles[y]?.[x]===2))sc=Math.max(sc,6-n*0.7);
   if(opp.alive){const dd=Math.abs(opp.x-cx)+Math.abs(opp.y-cy);sc=Math.max(sc,lerp(1.0,5.0,s)-dd*0.25-n*0.2+(((opp.x===cx||opp.y===cy)&&dd<=p.rng)?2:0));}
   sc+=rng.random()*lerp(3.0,0.6,s);
   if(sc>best&&this._stableSafe(danger,c,t)){best=sc;goal=c;}}
  if(goal&&first.get(goal))this._step(p,first.get(goal));
 }
}

// ═══════════ تانک ═══════════
class TankBrain extends Base{
 constructor(skill,acc,seed){super(skill,acc,seed);this.last_tile=null;this.last_move=0;}
 dump(){return {...super.dump(),last_tile:this.last_tile,last_move:this.last_move};}
 load(d){super.load(d);if(d){this.last_tile=d.last_tile??null;this.last_move=Number(d.last_move)||0;}return this;}
 _tile(tk){return [Math.floor(tk.x),Math.floor(tk.y)];}
 _free(g,x,y){if(!(x>=0&&x<T.W&&y>=0&&y<T.H)||g.tiles[y][x]!==0)return false;return !T.BASE.some((b,k)=>b[0]===x&&b[1]===y&&g.base[k]>0);}
 _lineClear(g,a,b){if(a[0]!==b[0]&&a[1]!==b[1])return -1;const dx=Math.sign(b[0]-a[0]),dy=Math.sign(b[1]-a[1]);let x=a[0]+dx,y=a[1]+dy,n=0;while(x!==b[0]||y!==b[1]){const tl=g.tiles[y][x];if(tl===1)return -1;if(tl===2)n++;x+=dx;y+=dy;}return n;}
 _dirTo(a,b){if(a[0]===b[0])return b[1]>a[1]?'down':'up';return b[0]>a[0]?'right':'left';}
 _bfs(g,start,goals,avoid=[]){
  const gs=new Set([...goals].map(c=>K(...c))),av=new Set(avoid.map(c=>K(...c))),sk=K(...start),prev=new Map([[sk,null]]),q=[start];
  for(let h=0;h<q.length;h++){const c=q[h],ck=K(...c);
   if(gs.has(ck)&&ck!==sk){const path=[];let cur=ck;while(prev.get(cur)!==null){path.push(cur.split(',').map(Number));cur=prev.get(cur);}return path.reverse();}
   for(const [dx,dy] of Object.values(T.DIRS)){const n=[c[0]+dx,c[1]+dy],nk=K(...n);if(prev.has(nk)||!this._free(g,...n)||av.has(nk))continue;prev.set(nk,ck);q.push(n);}}
  return null;
 }
 _go(p,d){p.face=d;if(p.goal===null&&!p.steps.length)p.steps.push(d);}
 tick(g,i,t){
  const p=g.p[i];p.seen=t;if(g.out[i]!==null||!p.alive||t<this.next)return;
  const s=this.s,a=this.a,rng=this.rng;this.next=t+lerp(0.30,0.11,s)*rng.uniform(0.8,1.3);
  const me=this._tile(p);if(!this.last_tile||me[0]!==this.last_tile[0]||me[1]!==this.last_tile[1]){this.last_tile=me;this.last_move=t;}
  const enemy=g.p[1-i];
  if(rng.random()<lerp(0.35,0.97,s)){
   for(const bl of g.bullets){if(bl.o===i)continue;const [dx,dy]=T.DIRS[bl.d],rx=p.x-bl.x,ry=p.y-bl.y,along=rx*dx+ry*dy,across=Math.abs(rx*dy)+Math.abs(ry*dx);
    if(along>0&&along<4.2&&across<0.8){for(const d of rng.sample(T.DKEYS,4)){const [ddx,ddy]=T.DIRS[d];if((ddx*dx+ddy*dy)===0&&this._free(g,me[0]+ddx,me[1]+ddy)){this._go(p,d);return;}}}}
  }
  const targets=[];
  if(enemy.alive&&g.out[1-i]===null)targets.push(['p',this._tile(enemy),3]);
  T.BASE.forEach(([bx,by],k)=>{if(k!==i&&g.base[k]>0)targets.push(['b',[bx,by],4]);});
  for(const b of g.bots){const tb=this._tile(b),own=T.BASE[i];if(Math.abs(tb[0]-own[0])+Math.abs(tb[1]-own[1])<=5)targets.push(['t',tb,2]);}
  let best=null;
  for(const [_k,tt,w] of targets){const n=this._lineClear(g,me,tt);if(n===-1)continue;const dist=Math.abs(tt[0]-me[0])+Math.abs(tt[1]-me[1]);if(dist===0||dist>9)continue;const sc=w-n*1.2-dist*0.15;if(best===null||sc>best[0])best=[sc,tt,n];}
  if(best&&p.goal===null){const d=this._dirTo(me,best[1]);if(p.face!==d){p.face=d;return;}if(rng.random()<lerp(0.55,0.95,a))p.want=t+0.1;return;}
  const goalSet=[];
  for(const [kind,tt] of targets){if(kind==='t'&&s<0.5)continue;
   for(const [dx,dy] of Object.values(T.DIRS)){let x=tt[0]+dx,y=tt[1]+dy;for(let n=0;n<8;n++){if(!(x>=0&&x<T.W&&y>=0&&y<T.H)||g.tiles[y][x]===1)break;if(g.tiles[y][x]===0&&this._free(g,x,y)&&Math.abs(x-tt[0])+Math.abs(y-tt[1])>=2)goalSet.push([x,y]);x+=dx;y+=dy;}}}
  if(!goalSet.length)goalSet.push(T.BASE[1-i]);
  let path=this._bfs(g,me,goalSet);if(path===null)path=this._bfs(g,me,[[7,7]])||[];
  if(rng.random()<(1-a)*0.12||(t-this.last_move>2.6)){this._go(p,rng.choice(T.DKEYS));this.last_move=t;return;}
  if(path.length){this._go(p,this._dirTo(me,path[0]));}
  else{for(const d of T.DKEYS){const [dx,dy]=T.DIRS[d],x=me[0]+dx,y=me[1]+dy;if(x>=0&&x<T.W&&y>=0&&y<T.H&&g.tiles[y][x]===2){p.face=d;p.want=t+0.1;return;}}}
 }
}

// ═══════════ شطرنج ═══════════
const VAL={p:100,n:320,b:335,r:500,q:950,k:0},PST_C=[0,0,5,10,10,5,0,0];
function pst(pc,s){const r=Math.floor(s/8),f=s%8,base=PST_C[f]+PST_C[r];
 if(pc==='p'||pc==='P'){const adv=pc==='P'?(6-r):(r-1);return adv*8+((r>=2&&r<=5)?PST_C[f]:0);}
 if('nNbB'.includes(pc))return base*2;if(pc==='q'||pc==='Q')return Math.floor(base/2);if(pc==='k'||pc==='K')return -Math.floor(base/2);return Math.floor(base/3);}
export function evaluate(pos){let sc=0;pos.b.forEach((pc,s)=>{if(pc==='.')return;const v=VAL[pc.toLowerCase()]+pst(pc,s);sc+=pc===pc.toUpperCase()?v:-v;});return sc;}
const nowS=()=>Date.now()/1000;
class ChessBrain extends Base{
 constructor(skill,acc,seed){super(skill,acc,seed);this.ready_at=null;}
 dump(){return {...super.dump(),ready_at:this.ready_at};}
 load(d){super.load(d);if(d)this.ready_at=d.ready_at??null;return this;}
 _order(pos,moves){const key=m=>{const tgt=pos.b[m[1]];return tgt!=='.'?-(VAL[tgt.toLowerCase()]*10-VAL[pos.b[m[0]].toLowerCase()]):(m[2]?-500:0);};return [...moves].sort((x,y)=>key(x)-key(y));}
 _search(pos,depth,alpha,beta,deadline){
  if(depth===0||nowS()>deadline){const e=evaluate(pos);return pos.turn==='w'?e:-e;}
  const moves=pos.legal();if(!moves.length)return pos.inCheck()?-99000-depth:0;
  let best=-1e9;
  for(const m of this._order(pos,moves)){const u=pos.apply(m),v=-this._search(pos,depth-1,-beta,-alpha,deadline);pos.undo(u);if(v>best)best=v;if(best>alpha)alpha=best;if(alpha>=beta)break;}
  return best;
 }
 choose(g){
  const pos=g.pos,moves=g.legal();if(!moves.length)return null;
  const s=this.s,a=this.a,rng=this.rng,maxd=s<0.25?1:s<0.6?2:3,budget=lerp(0.08,0.30,s),scored=[],t0=nowS();
  for(const m of this._order(pos,moves)){const dl=t0+budget*2,u=pos.apply(m),v=-this._search(pos,maxd-1,-1e9,1e9,dl);pos.undo(u);scored.push([v+rng.uniform(-8,8)*(1-s),m]);if(nowS()-t0>budget*2.5)break;}
  scored.sort((x,y)=>y[0]-x[0]);let pick=scored[0][1];
  if(rng.random()<(1-a)*0.5&&scored.length>1){const k=Math.min(scored.length,2+Math.floor((1-a)*4));pick=rng.choice(scored.slice(0,k))[1];}
  return pick;
 }
 tick(g,i,now){
  if(g.over)return;
  if(g.draw_by!==null&&g.draw_by!==undefined&&g.draw_by!==i){const ev=evaluate(g.pos)*(i===0?1:-1);if(Math.abs(ev)<80&&this.rng.random()<0.3&&g.moves.length>30){try{g.act(i,{draw:'accept'},now);}catch{}}else g.draw_by=null;return;}
  if(g.side()!==i){this.ready_at=null;return;}
  if(this.ready_at===null||this.ready_at===undefined){const left=g.clock[i]-(now-g.turn_t);let base=lerp(3.5,1.2,this.s)*this.rng.uniform(0.6,1.5);if(g.moves.length<6)base*=0.5;this.ready_at=now+Math.max(0.6,Math.min(base,left*0.1));}
  if(now<this.ready_at)return;
  const m=this.choose(g);this.ready_at=null;if(!m)return;
  try{g.act(i,{move:C.sq(m[0])+C.sq(m[1])+(m[2]||'')},now);}catch{}
 }
}
const BRAINS={duel:BombBrain,tank:TankBrain,chess:ChessBrain};
export function make(game,skill,acc,seed){return new BRAINS[game](skill,acc,seed);}

/** مغزها را از روی state ذخیره‌شدهٔ مسابقه به موتور وصل می‌کند. */
export function attach(game,eng,state){
 eng.brains={};
 (state.ents||[]).forEach((e,i)=>{if(!e.bot)return;const b=make(game,e.skill,e.acc,(state.seed||'x')+':'+i);b.load(state.brains?.[i]);eng.brains[i]=b;});
 return eng;
}
/** حالت مغزها را برای درخواست بعدی در state می‌نویسد. */
export function detach(eng,state){
 if(!eng.brains||!Object.keys(eng.brains).length)return;
 state.brains={};for(const [i,b] of Object.entries(eng.brains))state.brains[i]=b.dump();
}
/** شطرنج: مغز بیرون از stepTo حرکت می‌کند (مثل sweep در پایتون). */
export function tickChess(eng,now){
 if(!eng.brains||eng.over)return;
 for(const [i,b] of Object.entries(eng.brains)){if(typeof eng.side==='function'&&eng.pos)b.tick(eng,Number(i),now);}
}
