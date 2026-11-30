/* ───── v30: نبرد تانک ───── */
const TW=15,TH=15,TDIR={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]},TANG={right:0,down:1.5708,left:3.1416,up:-1.5708};
const TCOL=[["#3ee0ff","#0b86a8","#bff6ff"],["#ff5fb0","#a62468","#ffd0ea"],["#9aa7a0","#4b5650","#e5ece8"]];
const TBASE=[[7,14],[7,0]];
let TK=null;
function tkReset(){TK={disp:{},parts:[],fxSeen:-1,last:0,muz:0,shake:0,spr:null,key:""}}
tkReset();
function tkSnap(){const m=pvMe();return m&&m.snap}
function tkAge(s){return Math.max(0,Math.min(1.5,(srvNow()-s.t*1000)/1000))}
function tkSolid(s,x,y){const h=.4;for(const tx of [Math.floor(x-h+1e-6),Math.floor(x+h-1e-6)])for(const ty of [Math.floor(y-h+1e-6),Math.floor(y+h-1e-6)]){
  if(tx<0||ty<0||tx>=TW||ty>=TH||s.rows[ty][tx]!=="0")return true;for(let b=0;b<2;b++)if(s.base[b]>0&&TBASE[b][0]===tx&&TBASE[b][1]===ty)return true}return false}
/* آینهٔ دقیق منطق حرکت «خانه‌به‌خانه»ی سرور: هر قدم = رسیدن به مرکز خانهٔ بعدی؛ نگه‌داشتن = زنجیرهٔ قدم‌ها */
function tkGoal(s,x,y,d){const v=TDIR[d];let gx,gy;
 if(v[0]){const c=Math.floor(x)+.5;gx=v[0]>0?(c>x+.05?c:c+1):(c<x-.05?c:c-1);gy=Math.floor(y)+.5}
 else{const c=Math.floor(y)+.5;gy=v[1]>0?(c>y+.05?c:c+1):(c<y-.05?c:c-1);gx=Math.floor(x)+.5}
 return tkSolid(s,gx,gy)?null:[gx,gy,d]}
function tkSim(s,t,age,mine){let x=t.x,y=t.y,face=t.d,goal=t.gl?t.gl.slice():null,steps=(t.sq||[]).slice(),held=t.hd||"",tc=0;if(!t.al)return[x,y,face];
 let ev=[];if(mine)ev=PV_IN.unacked.map(u=>({t:Math.max(0,((u.sentAt||Date.now())+PV_RTT/2+PV_OFF-s.t*1000)/1000),d:u.dir,k:u.k})).sort((a,b)=>a.t-b.t);let ei=0;
 for(;tc<age;tc+=.05){while(ei<ev.length&&ev[ei].t<=tc){if(ev[ei].k==="s"){if(steps.length<3)steps.push(ev[ei].d)}else held=ev[ei].d;ei++}
  if(!goal){const d=steps.length?steps.shift():held;if(d){face=d;goal=tkGoal(s,x,y,d)}}
  if(goal){const v=TDIR[goal[2]];let rem;if(v[0]){if(Math.abs(y-goal[1])>1e-3){if(tkSolid(s,x,goal[1])){goal=null;continue}y=goal[1]}rem=Math.abs(goal[0]-x)}else{if(Math.abs(x-goal[0])>1e-3){if(tkSolid(s,goal[0],y)){goal=null;continue}x=goal[0]}rem=Math.abs(goal[1]-y)}
   const st=Math.min(2.9*.05,rem),nx=x+v[0]*st,ny=y+v[1]*st;if(tkSolid(s,nx,ny)){goal=null;continue}x=nx;y=ny;if(rem-st<1e-6){if(v[0])x=goal[0];else y=goal[1];goal=null}}}
 return[x,y,face]}
function tkPred(s,t,age,mine){if(!t.al)return[t.x,t.y,t.d];if(t.ty!=="bot")return tkSim(s,t,age,mine);
 let x=t.x,y=t.y;if(!t.mv)return[x,y,t.d];const v=TDIR[t.d],st=1/60;for(let tc=0;tc<age;tc+=st){const nx=x+v[0]*1.7*st,ny=y+v[1]*1.7*st;if(tkSolid(s,nx,ny))break;x=nx;y=ny}return[x,y,t.d]}
function vTankPlay(st,m){const me=m.you,s=m.snap;
 return '<div class="pvhead"><span class="pchip" style="--pc:'+TCOL[me][0]+'">'+I("user")+'تو</span><b id="pvt" class="pvt">'+mmss(s.left)+'</b><span class="pchip" style="--pc:'+TCOL[1-me][0]+'">'+I("user")+esc(m.names[1-me])+'</span></div>'+
 '<div class="tkhud" id="tkh"></div><div class="arena"><canvas id="pvcv"></canvas><div class="pvwarn" id="pvw" hidden></div></div>'+
 '<div class="ctl">'+padHTML()+'<div class="stats" id="bzst"></div><button class="actbtn fire" data-act="fire" aria-label="شلیک">'+I("target")+'<small>شلیک</small></button></div>'+
 '<div class="potline">'+I("trophy")+'جایزه: '+potHTML(m.pot)+'</div>'}
function tkHearts(n,max,c){let h="";for(let i=0;i<max;i++)h+='<span style="color:'+(i<n?c:"rgba(255,255,255,.2)")+'">'+I("heart")+'</span>';return h}
function tkHud(m){const s=m.snap,me=m.you,el=document.getElementById("tkh");
 if(el){const mk=i=>{const t=s.tanks[i];return '<div class="tkp"><span class="pc" style="color:'+TCOL[i][0]+'">'+tkHearts(Math.max(0,t.lv),3,TCOL[i][0])+'</span><span class="bs">'+I("shield")+fa(Math.max(0,s.base[i]))+'</span></div>'};
  const h=mk(me)+'<span class="botc">'+I("tank")+fa(s.bots_left)+' ربات</span>'+mk(1-me);if(el.dataset.h!==h){el.dataset.h=h;el.innerHTML=h}}
 const w=document.getElementById("pvw");if(w){if(s.over)w.hidden=true;else if(s.survive>0){w.hidden=false;w.className="pvwarn hot";w.textContent=s.out[me]?"حذف شدی؛ ربات‌ها تو را زدند":"حریف را ربات‌ها زدند؛ "+fa(Math.ceil(s.survive-tkAge(s)))+" ثانیه زنده بمان"}else w.hidden=true}}
function tkMuzzle(){if(TK)TK.muz=Date.now()}
function tkTile(cs,dpr,kind){return bzMk(cs,cs,dpr,x=>{
 if(kind==="floor"){x.fillStyle="#0d1830";x.fillRect(0,0,cs,cs);x.strokeStyle="rgba(100,160,255,.06)";x.strokeRect(.5,.5,cs-1,cs-1)}
 else if(kind==="steel"){let g=x.createLinearGradient(0,0,cs,cs);g.addColorStop(0,"#8896b8");g.addColorStop(1,"#3b4668");rr(x,0,0,cs,cs,cs*.1);x.fillStyle=g;x.fill();
  x.strokeStyle="rgba(255,255,255,.25)";x.lineWidth=1;x.beginPath();for(let k=.2;k<1;k+=.3){x.moveTo(cs*k,cs*.1);x.lineTo(cs*k-cs*.2,cs*.9)}x.stroke();x.fillStyle="rgba(10,18,40,.6)";for(const [a,b] of [[.14,.14],[.86,.14],[.14,.86],[.86,.86]]){x.beginPath();x.arc(cs*a,cs*b,cs*.05,0,7);x.fill()}}
 else{let g=x.createLinearGradient(0,0,cs,cs);g.addColorStop(0,"#ffcf70");g.addColorStop(1,"#d9631f");rr(x,cs*.03,cs*.03,cs*.94,cs*.94,cs*.12);x.fillStyle=g;x.fill();
  x.strokeStyle="rgba(120,45,5,.55)";x.lineWidth=Math.max(1,cs*.05);x.beginPath();x.moveTo(cs*.5,cs*.08);x.lineTo(cs*.92,cs*.5);x.lineTo(cs*.5,cs*.92);x.lineTo(cs*.08,cs*.5);x.closePath();x.stroke();
  x.fillStyle="rgba(255,255,255,.3)";x.beginPath();x.moveTo(cs*.5,cs*.14);x.lineTo(cs*.8,cs*.45);x.lineTo(cs*.5,cs*.45);x.closePath();x.fill()}})}
function tkSprites(cs,dpr){return{cs,dpr,floor:tkTile(cs,dpr,"floor"),steel:tkTile(cs,dpr,"steel"),crystal:tkTile(cs,dpr,"crystal"),tank:{},base:{},bg:null,bgKey:""}}
function tkDrawTank(x,col,cs,armored,phase){const r=cs*.45;
 x.fillStyle="rgba(0,0,0,.38)";rr(x,-r*.92,-r*.74,r*1.9,r*1.72,r*.3);x.fill();
 for(const sd of[-1,1]){const y0=sd*r*.66-r*.27;x.fillStyle="#141a2c";rr(x,-r*1.02,y0,r*2.04,r*.54,r*.22);x.fill();
  x.strokeStyle="rgba(190,205,235,.38)";x.lineWidth=Math.max(1,r*.06);x.beginPath();for(let k=0;k<9;k++){const px=-r*.95+((k*r*.24+phase*r*.06)%(r*1.9));x.moveTo(px,y0+r*.05);x.lineTo(px,y0+r*.49)}x.stroke();
  x.fillStyle="#3a4568";for(let k=0;k<4;k++){x.beginPath();x.arc(-r*.68+k*r*.45,sd*r*.66,r*.16,0,7);x.fill()}x.fillStyle="rgba(255,255,255,.2)";rr(x,-r*1.0,y0,r*2,r*.08,r*.04);x.fill()}
 let g=x.createLinearGradient(0,-r*.62,0,r*.62);g.addColorStop(0,col[2]);g.addColorStop(.3,col[0]);g.addColorStop(1,col[1]);x.fillStyle=g;
 x.beginPath();x.moveTo(-r*.88,-r*.5);x.lineTo(r*.6,-r*.5);x.lineTo(r*.94,-r*.26);x.lineTo(r*.94,r*.26);x.lineTo(r*.6,r*.5);x.lineTo(-r*.88,r*.5);x.closePath();x.fill();x.strokeStyle="rgba(0,0,0,.55)";x.lineWidth=1.3;x.stroke();
 x.strokeStyle="rgba(0,0,0,.25)";x.lineWidth=1;x.beginPath();x.moveTo(-r*.34,-r*.5);x.lineTo(-r*.34,r*.5);x.moveTo(r*.52,-r*.5);x.lineTo(r*.52,r*.5);x.stroke();
 x.fillStyle="rgba(0,0,0,.34)";for(let k=0;k<3;k++)x.fillRect(-r*.82,-r*.26+k*r*.2,r*.3,r*.09);
 x.fillStyle="rgba(255,255,255,.3)";rr(x,-r*.8,-r*.46,r*1.5,r*.1,r*.05);x.fill();
 if(armored){x.strokeStyle="#ffd54a";x.lineWidth=2;x.beginPath();x.moveTo(-r*.8,-r*.42);x.lineTo(r*.58,-r*.42);x.lineTo(r*.84,-r*.22);x.lineTo(r*.84,r*.22);x.lineTo(r*.58,r*.42);x.lineTo(-r*.8,r*.42);x.closePath();x.stroke()}
 let bg=x.createLinearGradient(0,-r*.12,0,r*.12);bg.addColorStop(0,"#cfd6e6");bg.addColorStop(.5,"#6d7690");bg.addColorStop(1,"#2d344d");x.fillStyle=bg;rr(x,r*.2,-r*.1,r*1.12,r*.2,r*.05);x.fill();x.fillStyle="#222a40";rr(x,r*1.2,-r*.16,r*.22,r*.32,r*.05);x.fill();x.fillStyle="rgba(255,255,255,.55)";x.fillRect(r*1.4,-r*.07,r*.04,r*.14);
 let tg=x.createRadialGradient(-r*.2,-r*.18,r*.05,-r*.05,0,r*.5);tg.addColorStop(0,col[2]);tg.addColorStop(.5,col[0]);tg.addColorStop(1,col[1]);x.fillStyle=tg;x.beginPath();x.moveTo(-r*.5,-r*.2);x.lineTo(-r*.3,-r*.42);x.lineTo(r*.22,-r*.42);x.lineTo(r*.4,-r*.2);x.lineTo(r*.4,r*.2);x.lineTo(r*.22,r*.42);x.lineTo(-r*.3,r*.42);x.lineTo(-r*.5,r*.2);x.closePath();x.fill();x.strokeStyle="rgba(0,0,0,.5)";x.lineWidth=1.2;x.stroke();
 x.fillStyle="rgba(10,15,40,.55)";x.beginPath();x.arc(-r*.12,0,r*.14,0,7);x.fill();x.fillStyle=col[2];x.beginPath();x.arc(-r*.12,0,r*.07,0,7);x.fill()}
function tkTank(x,cx,cy,d,col,cs,t,mv,sh,armored){const sp=TK.spr,ph=mv?Math.floor(t/70)%4:0,k=col[0]+(armored?1:0)+ph;let c=sp.tank[k];
 if(!c){const S=Math.ceil(cs*1.5);c=sp.tank[k]=bzMk(S,S,sp.dpr,q=>{q.translate(S/2,S/2);tkDrawTank(q,col,cs,armored,ph)});c.S=S}
 x.save();x.translate(cx,cy);x.rotate(TANG[d]||0);x.drawImage(c,-c.S/2,-c.S/2,c.S,c.S);x.restore();
 if(sh>0){x.strokeStyle="rgba(130,210,255,"+(.55+.3*Math.sin(t/110))+")";x.fillStyle="rgba(130,210,255,.15)";x.lineWidth=2;x.beginPath();x.arc(cx,cy,cs*.52,0,7);x.fill();x.stroke()}}
function tkBase(x,bx,by,cs,hp,i,t){const cx=(bx+.5)*cs,cy=(by+.5)*cs,r=cs*.42,c=TCOL[i];
 if(hp<=0){x.fillStyle="rgba(255,255,255,.15)";x.beginPath();x.arc(cx,cy,r*.6,0,7);x.fill();return}
 const sp=TK.spr;let b=sp.base[i];
 if(!b){const S=Math.ceil(cs*2.2);b=sp.base[i]=bzMk(S,S,sp.dpr,q=>{q.translate(S/2,S/2);let g=q.createRadialGradient(0,0,r*.5,0,0,r*1.7);g.addColorStop(0,c[0]+"66");g.addColorStop(1,c[0]+"00");q.fillStyle=g;q.fillRect(-S/2,-S/2,S,S);
  q.fillStyle="#0b1430";q.strokeStyle=c[0];q.lineWidth=Math.max(2,cs*.07);q.beginPath();for(let k=0;k<6;k++){const a=k*1.0472-1.5708;q.lineTo(Math.cos(a)*r,Math.sin(a)*r)}q.closePath();q.fill();q.stroke();
  q.fillStyle=c[2];q.font="900 "+Math.floor(cs*.5)+"px system-ui";q.textAlign="center";q.textBaseline="middle";q.fillText("3",0,cs*.02)});b.S=S}
 x.globalAlpha=.85+.15*Math.sin(t/300);x.drawImage(b,cx-b.S/2,cy-b.S/2,b.S,b.S);x.globalAlpha=1;
 for(let k=0;k<3;k++){x.fillStyle=k<hp?c[0]:"rgba(255,255,255,.2)";x.fillRect(cx-cs*.3+k*cs*.22,cy+r*1.05,cs*.18,cs*.07)}}
function tkBg(s,cs,px){const sp=TK.spr,key=s.rows.join("");if(sp.bg&&sp.bgKey===key)return sp.bg;
 sp.bgKey=key;sp.bg=bzMk(px,px,sp.dpr,x=>{for(let j=0;j<TH;j++)for(let i=0;i<TW;i++){x.drawImage(sp.floor,i*cs,j*cs,cs,cs);const c=s.rows[j][i];if(c==="1")x.drawImage(sp.steel,i*cs,j*cs,cs,cs);else if(c==="2")x.drawImage(sp.crystal,i*cs,j*cs,cs,cs)}
  x.globalAlpha=.07;x.fillStyle="#9fd4ff";x.font="900 "+Math.floor(cs*1.7)+"px system-ui";x.textAlign="center";x.textBaseline="middle";x.fillText("3aghi",px/2,px/2);x.globalAlpha=1});return sp.bg}
function tkFx(s,cs){const fx=s.fx||[];if(TK.fxSeen<0){TK.fxSeen=fx.length?fx[fx.length-1][0]:0;return}
 for(const f of fx){if(f[0]<=TK.fxSeen)continue;TK.fxSeen=f[0];const cx=f[2]*cs,cy=f[3]*cs;
  if(f[1]==="tank"){bzSpawnTo(TK,cx,cy,26,["#fff3b0","#ffb347","#ff6a2a"],cs*5,.7,cs*.15);TK.shake=.3}
  else if(f[1]==="brick")bzSpawnTo(TK,cx,cy,10,["#ffcf70","#d9631f"],cs*3,.5,cs*.1);
  else if(f[1]==="base"){bzSpawnTo(TK,cx,cy,16,["#fff","#ffd54a"],cs*4,.5,cs*.1);TK.shake=.25}
  else if(f[1]==="spark")bzSpawnTo(TK,cx,cy,6,["#fff","#9ff3ff"],cs*2.5,.3,cs*.06);
  else if(f[1]==="spawn")bzSpawnTo(TK,cx,cy,10,["#9aa7a0","#fff"],cs*2,.5,cs*.07)}}
function bzSpawnTo(o,cx,cy,n,cols,sp,life,size){for(let k=0;k<n;k++){const a=Math.random()*6.283,v=(.3+Math.random())*sp;o.parts.push({x:cx,y:cy,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:life*(.6+Math.random()*.6),m:life,c:cols[k%cols.length],s:size*(.6+Math.random()*.8)})}}
function tkFrame(m){const s=m.snap,cv=document.getElementById("pvcv");if(!cv||!s)return;const me=m.you;
 const box=cv.parentElement.clientWidth||320,cs=Math.max(14,Math.floor(box/TW)),dpr=Math.min(window.devicePixelRatio||1,2.5);
 if(!TK.spr||TK.spr.cs!==cs||TK.spr.dpr!==dpr)TK.spr=tkSprites(cs,dpr);const sp=TK.spr,px=cs*TW;
 if(cv.width!==Math.ceil(px*dpr)){cv.width=Math.ceil(px*dpr);cv.height=Math.ceil(px*dpr);cv.style.width=px+"px";cv.style.height=px+"px"}
 const x=cv.getContext("2d"),now=Date.now(),dt=Math.min(.1,(now-(TK.last||now))/1000);TK.last=now;const age=tkAge(s);
 x.setTransform(dpr,0,0,dpr,0,0);let sx=0,sy=0;if(TK.shake>0){TK.shake-=dt;sx=(Math.random()-.5)*cs*.12;sy=(Math.random()-.5)*cs*.12}
 x.save();x.translate(sx,sy);if(me===1){x.translate(px,px);x.rotate(Math.PI)}
 tkFx(s,cs);
 x.drawImage(tkBg(s,cs,px),0,0,px,px);
 for(let b=0;b<2;b++)tkBase(x,TBASE[b][0],TBASE[b][1],cs,s.base[b],b,now);
 s.tanks.forEach((t,k)=>{if(!t.al)return;
  const mine=t.ty===me,tg=tkPred(s,t,age,mine);let d=TK.disp[k];if(!d||Math.hypot(d.x-tg[0],d.y-tg[1])>2.2)d=TK.disp[k]={x:tg[0],y:tg[1]};
  const dx=tg[0]-d.x,dy=tg[1]-d.y,dist=Math.hypot(dx,dy),stp=(t.ty==="bot"?1.7:2.9)*1.6*dt;if(dist<=stp)d.x=tg[0],d.y=tg[1];else{d.x+=dx/dist*stp;d.y+=dy/dist*stp}
  const face=tg[2]||t.d;const col=t.ty==="bot"?(t.ar?["#ff8a5c","#a8381a","#ffd1bf"]:TCOL[2]):TCOL[t.ty];
  tkTank(x,d.x*cs,d.y*cs,face,col,cs,now,dist>.02,t.sh-age,t.ar);
  if(mine){x.fillStyle="#ffd54a";x.beginPath();const ux=d.x*cs,uy=d.y*cs-cs*.62;x.moveTo(ux,uy);x.lineTo(ux-cs*.1,uy-cs*.16);x.lineTo(ux+cs*.1,uy-cs*.16);x.closePath();x.fill()}});
 for(const b of s.bul){const v=TDIR[b[2]];const bx=b[0]+v[0]*8.5*age,by=b[1]+v[1]*8.5*age;const tx=Math.floor(bx),ty=Math.floor(by);if(tx<0||ty<0||tx>=TW||ty>=TH||s.rows[ty][tx]==="1"||s.rows[ty][tx]==="2")continue;
  const col=b[3]==="bot"?"#ffb38a":TCOL[b[3]][0];x.save();x.translate(bx*cs,by*cs);x.rotate(Math.atan2(v[1],v[0]));
  let tg=x.createLinearGradient(-cs*.62,0,0,0);tg.addColorStop(0,col+"00");tg.addColorStop(1,col+"bb");x.fillStyle=tg;x.beginPath();x.moveTo(-cs*.62,0);x.lineTo(-cs*.06,-cs*.085);x.lineTo(-cs*.06,cs*.085);x.closePath();x.fill();
  let gl=x.createRadialGradient(0,0,cs*.02,0,0,cs*.3);gl.addColorStop(0,col+"99");gl.addColorStop(1,col+"00");x.fillStyle=gl;x.fillRect(-cs*.3,-cs*.3,cs*.6,cs*.6);
  let sb=x.createLinearGradient(0,-cs*.06,0,cs*.06);sb.addColorStop(0,"#ffffff");sb.addColorStop(.5,"#b9c3d9");sb.addColorStop(1,"#6b7691");x.fillStyle=sb;rr(x,-cs*.17,-cs*.06,cs*.26,cs*.12,cs*.05);x.fill();
  x.fillStyle=col;x.beginPath();x.moveTo(cs*.07,-cs*.06);x.quadraticCurveTo(cs*.24,0,cs*.07,cs*.06);x.closePath();x.fill();x.fillStyle="#ffd54a";x.fillRect(-cs*.1,-cs*.062,cs*.035,cs*.124);x.restore()}
 for(let k=TK.parts.length-1;k>=0;k--){const q=TK.parts[k];q.l-=dt;if(q.l<=0){TK.parts.splice(k,1);continue}q.x+=q.vx*dt;q.y+=q.vy*dt;q.vx*=.93;q.vy*=.93;x.globalAlpha=Math.max(0,q.l/q.m);x.fillStyle=q.c;x.beginPath();x.arc(q.x,q.y,q.s,0,7);x.fill()}x.globalAlpha=1;
 x.restore();
 const t=document.getElementById("pvt");if(t){const v=mmss(Math.max(0,(PV_LEFT_END()-now)/1000));if(t.textContent!==v)t.textContent=v}if(now-(TK.hudT||0)>250){TK.hudT=now;tkHud(m)}}
