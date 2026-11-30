// JavaScript port of legacy-v32/pvp_bomb.py — deterministic, JSON-serializable game state for Serverless.
export const GW=13,GH=11,TICK=0.05,MOVE_CD=[0.20,0.165,0.135,0.11],DIR_TTL=2.5,FUSE=2.4,FLAME=0.30,SHIELD_SECS=7,SUDDEN=45;
export const DIRS={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
const ITEM_W=[['f',26],['b',26],['s',18],['h',16],['p',14]],MAXRNG=7,MAXB=4,MAXSPD=3;
const key=(x,y)=>x+','+y, hard=(x,y)=>x===0||x===GW-1||y===0||y===GH-1||(x%2===0&&y%2===0);
function rngOf(seed){let s=2166136261;for(const ch of String(seed??'')){s^=ch.charCodeAt(0);s=Math.imul(s,16777619);}return ()=>{s|=0;s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;};}
function pick(rng){let n=rng()*100;for(const [k,w] of ITEM_W){n-=w;if(n<=0)return k;}return'f';}
function mk(x,y){return {x,y,alive:true,rng:1,maxb:1,spd:0,shield:0,inv:0,pierce:0,dir:'',dir_ts:-9e9,last:-9e9,bomb:null,face:'right',seen:-9e9,steps:[],sseq:0};}
export class BombGame{
 constructor(t0,secs=150,seed='0'){
  const rng=rngOf(seed);this.t0=this.t=t0;this.deadline=t0+secs;
  this.tiles=Array.from({length:GH},(_,y)=>Array.from({length:GW},(_,x)=>hard(x,y)?1:0));
  this.hidden={};const safe=new Set(['1,1','2,1','1,2',key(GW-2,GH-2),key(GW-3,GH-2),key(GW-2,GH-3)]);
  for(let y=1;y<GH-1;y++)for(let x=1;x<GW-1;x++){const mx=GW-1-x,my=GH-1-y;if(hard(x,y)||safe.has(key(x,y))||y*GW+x>my*GW+mx)continue;if(rng()<.64){const item=rng()<.30?pick(rng):null;for(const [cx,cy] of [[x,y],[mx,my]]){this.tiles[cy][cx]=2;if(item)this.hidden[key(cx,cy)]=item;}}}
  this.items={};this.bombs=[];this.flames={};this.p=[mk(1,1),mk(GW-2,GH-2)];this.p[1].face='left';
  this.over=false;this.winner=null;this.reason='';this.seq=[0,0];this.fx=[];this.fid=0;
  this.sd_start=this.deadline-SUDDEN;this.sd_order=this._ring();this.sd_done=0;this.brains={};
 }
 _ring(){const cells=[];for(let y=1;y<GH-1;y++)for(let x=1;x<GW-1;x++){if(hard(x,y))continue;const mx=GW-1-x,my=GH-1-y;if(y*GW+x>my*GW+mx)continue;const layer=Math.min(x,y,GW-1-x,GH-1-y);cells.push([layer,(x+y)%7,x,y]);}cells.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]||a[3]-b[3]);return cells.map(c=>[c[2],c[3]]);}
 act(i,a={},now){this.stepTo(now);if(this.over)return;const p=this.p[i];if(!p)return;p.seen=Math.max(this.t,now);
  const seq=Number.parseInt(a.seq,10)||0;const st=a.st;if(Array.isArray(st))for(const e of st.slice(0,8)){const n=Number.parseInt(e?.[0],10),d=e?.[1];if(n>p.sseq&&DIRS[d]){p.sseq=n;if(p.steps.length<3)p.steps.push(d);}}
  if(seq>=this.seq[i]){p.dir=DIRS[a.dir]?a.dir:'';this.seq[i]=seq;}
  if(a.bomb&&p.alive){let bx=Number.parseInt(a.bx,10),by=Number.parseInt(a.by,10);if(!Number.isInteger(bx))bx=p.x;if(!Number.isInteger(by))by=p.y;if(Math.abs(bx-p.x)+Math.abs(by-p.y)>2||bx<=0||bx>=GW-1||by<=0||by>=GH-1||this.tiles[by][bx]!==0){bx=p.x;by=p.y;}this._place(i,bx,by);}
 }
 _place(i,x,y){const p=this.p[i],mine=this.bombs.filter(b=>b.o===i).length;if(mine>=p.maxb||this._bombAt(x,y)||this.tiles[y][x]!==0)return false;const pierce=p.pierce>0;if(pierce)p.pierce--;const out=[];this.p.forEach((q,j)=>{if(q.x===x&&q.y===y)out.push(j);});this.bombs.push({x,y,o:i,r:p.rng,at:this.t+FUSE,pi:pierce,out});return true;}
 _bombAt(x,y){return this.bombs.some(b=>b.x===x&&b.y===y);}
 _emit(kind,x,y){this.fid++;this.fx.push([this.fid,kind,x,y,Math.round(this.t*100)/100]);this.fx=this.fx.filter(f=>this.t-f[4]<2.5).slice(-30);}
 stepTo(now,cap=400){let n=0;while(!this.over&&this.t+TICK<=now&&n<cap){this.t=Math.round((this.t+TICK)*1000000)/1000000;n++;for(const [i,b] of Object.entries(this.brains||{}))b.tick?.(this,Number(i),this.t);this._tick(this.t);}if(!this.over&&now>=this.deadline){this.over=true;this.winner=-1;this.reason='timeout';}}
 _explode(t){const q=this.bombs.filter(b=>b.at<=t);let seen=0;const revealed=new Set();while(q.length&&seen<60){seen++;const b=q.pop(),ix=this.bombs.indexOf(b);if(ix<0)continue;this.bombs.splice(ix,1);this._emit('boom',b.x,b.y);const cells=[[b.x,b.y]];
  for(const [dx,dy] of Object.values(DIRS))for(let k=1;k<=b.r;k++){const x=b.x+dx*k,y=b.y+dy*k,tile=this.tiles[y][x];if(tile===1)break;cells.push([x,y]);if(tile===2){this.tiles[y][x]=0;const it=this.hidden[key(x,y)];if(it){this.items[key(x,y)]=it;revealed.add(key(x,y));delete this.hidden[key(x,y)];}this._emit('crate',x,y);if(!b.pi)break;continue;}const other=this.bombs.find(o=>o.x===x&&o.y===y);if(other){q.push(other);break;}}
  for(const [x,y] of cells){this.flames[key(x,y)]=t+FLAME;if(this.items[key(x,y)]&&!revealed.has(key(x,y)))delete this.items[key(x,y)];}
 }}
 _tick(t){this._explode(t);for(const [k,e] of Object.entries(this.flames))if(e<=t)delete this.flames[k];
  if(t>=this.sd_start){const want=Math.min(this.sd_order.length,Math.floor((t-this.sd_start)/.8)+1);while(this.sd_done<want){const [x,y]=this.sd_order[this.sd_done++];for(const [cx,cy] of [[x,y],[GW-1-x,GH-1-y]]){if(this.tiles[cy][cx]===1)continue;this.tiles[cy][cx]=1;delete this.hidden[key(cx,cy)];delete this.items[key(cx,cy)];this.bombs=this.bombs.filter(b=>b.x!==cx||b.y!==cy);delete this.flames[key(cx,cy)];this._emit('wall',cx,cy);for(const p of this.p)if(p.alive&&p.x===cx&&p.y===cy){p.alive=false;p.crushed=true;}}}}
  for(const p of this.p){if(!p.alive)continue;if(t-p.seen>DIR_TTL)p.dir='';const cd=MOVE_CD[p.spd];let d='';if(t-p.last>=cd)d=p.steps.length?p.steps.shift():p.dir;if(d){const [dx,dy]=DIRS[d];p.face=d;const nx=p.x+dx,ny=p.y+dy;let blocked=this.tiles[ny][nx]!==0;if(blocked)p.last=t-cd*.5;const bb=this.bombs.find(b=>b.x===nx&&b.y===ny);if(bb&&!bb.out.includes(this.p.indexOf(p)))blocked=true;if(!blocked){p.x=nx;p.y=ny;p.last=t;const k=key(nx,ny),it=this.items[k];if(it){delete this.items[k];this._emit('pick',nx,ny);if(it==='f')p.rng=Math.min(p.rng+1,MAXRNG);else if(it==='b')p.maxb=Math.min(p.maxb+1,MAXB);else if(it==='s')p.spd=Math.min(p.spd+1,MAXSPD);else if(it==='h')p.shield=t+SHIELD_SECS;else if(it==='p')p.pierce++;}}}
   const pi=this.p.indexOf(p);for(const b of this.bombs)if(b.out.includes(pi)&&(p.x!==b.x||p.y!==b.y))b.out=b.out.filter(x=>x!==pi);
  }
  const dead=[];this.p.forEach((p,i)=>{if(p.alive&&this.flames[key(p.x,p.y)]!==undefined){if(p.shield>t){p.shield=0;p.inv=t+FLAME+.2;this._emit('shield',p.x,p.y);}else if(p.inv>t){}else dead.push(i);}});for(const i of dead)this.p[i].alive=false;
  const alive=this.p.map((p,i)=>p.alive?i:-1).filter(i=>i>=0);if(alive.length<2){this.over=true;if(!alive.length){this.winner=-1;this.reason='both';}else{this.winner=alive[0];this.reason='kill';}}
 }
 toJSON(){return {t0:this.t0,t:this.t,deadline:this.deadline,tiles:this.tiles,hidden:this.hidden,items:this.items,bombs:this.bombs,flames:this.flames,p:this.p,over:this.over,winner:this.winner,reason:this.reason,seq:this.seq,fx:this.fx,fid:this.fid,sd_start:this.sd_start,sd_order:this.sd_order,sd_done:this.sd_done};}
 static fromJSON(s){const g=Object.create(BombGame.prototype);Object.assign(g,s);g.brains={};return g;}
 snapshot(you,now){const t=this.t,pl=this.p.map(p=>({x:p.x,y:p.y,alive:p.alive,face:p.face,dir:p.dir,rng:p.rng,maxb:p.maxb,spd:p.spd,cd:MOVE_CD[p.spd],nm:Math.round(Math.max(0,p.last+MOVE_CD[p.spd]-t)*100)/100,sq:[...p.steps],sh:Math.round(Math.max(0,p.shield-t)*10)/10,pi:p.pierce}));
 return {k:'bomb',t:Math.round(t*1000)/1000,rows:this.tiles.map(r=>r.join('')),items:Object.entries(this.items).map(([k,v])=>[...k.split(',').map(Number),v]),bombs:this.bombs.map(b=>[b.x,b.y,Math.round(Math.max(0,b.at-t)*100)/100,b.o,b.pi?1:0,b.r]),flames:Object.entries(this.flames).map(([k,e])=>[...k.split(',').map(Number),Math.round(Math.max(0,e-t)*100)/100]),players:pl,you,left:Math.max(0,Math.floor(this.deadline-now+.99)),over:this.over,winner:this.winner,reason:this.reason,ack:this.seq[you],fx:this.fx.slice(-12),sd:Math.max(0,Math.round((this.sd_start-t)*10)/10)};
 }
}
