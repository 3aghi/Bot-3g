/* ───── v30: زیرساخت بازی‌های لحظه‌ای (بمب / تانک / شطرنج) + آرنای بمب ─────
   اصل: مینی‌اپ از راه ورکر کلودفلر (هر درخواست = یک اتصال TCP جدید) با سرور حرف می‌زند، پس هر بازیکن فقط ~۳ درخواست در ثانیه می‌فرستد
   (ورودی + دریافت وضعیت در یک درخواست) و بقیه‌اش را مرورگر خودش پیش‌بینی و نرم نمایش می‌دهد. سرور تنها مرجع است. */
S.pv=S.pv||{duel:null,tank:null,chess:null};S.pvAck=S.pvAck||{};S.pvl=S.pvl||null;
const PV_GAMES=["duel","tank","chess"];
const PV_IN={dir:"",seq:0,bomb:null,taps:0,fire:false,unacked:[]};
let PV_T=null,PV_BUSY=false,PV_RAF=0,PV_OFF=0,PV_RTT=300,PV_LAST=0,PV_AGAIN=false,PV_KEY="",PV_SB=null,PV_ST=0,PV_FAIL=0;
const PV_META={duel:{t:"بمب گیم 3aghi",ic:"bomb",d:"آرنای ۲ نفره؛ بمب بگذار، از انفجار فرار کن و حریف را بترکان"},
 tank:{t:"تانک گیم 3aghi",ic:"tank",d:"۲ حریف + تانک‌های ربات؛ ۳ جان و یک پایگاه برای هرکس"},
 chess:{t:"شطرنج گیم 3aghi",ic:"rook",d:"شطرنج کامل با ساعت؛ برنده کل جایزه را می‌برد"}};
const OPP={up:"down",down:"up",left:"right",right:"left"};
function pvActive(){return S.tab==="fun"&&PV_GAMES.indexOf(S.game)>=0}
function pvMe(){const st=S.pv[S.game];return st&&st.me||null}
function pvStop(){clearTimeout(PV_T);PV_T=null;PV_BUSY=false;PV_AGAIN=false;if(PV_RAF){cancelAnimationFrame(PV_RAF);PV_RAF=0}PV_IN.dir="";PV_IN.fire=false;PV_IN.taps=0;PV_IN.bomb=null;PV_IN.unacked=[];PV_KEY=""}
function pvStart(){pvStop();PV_FAIL=0;pvTick();PV_RAF=requestAnimationFrame(pvFrame)}
function pvEnsure(){if(!pvActive())return;if(!PV_RAF)PV_RAF=requestAnimationFrame(pvFrame);if(!PV_T&&!PV_BUSY)pvTick()}
function pvDelay(){const m=pvMe();if(!m)return 1200;if(document.hidden)return m.status==="playing"?1500:2500;if(m.status==="playing"){if(S.game==="chess"){const s=m.snap;return s.turn===m.you?2500:1300}return 300}if(m.status==="queued")return 1500;return 0}
function pvKick(){if(!pvActive())return;if(PV_BUSY){PV_AGAIN=true;return}const w=Date.now()-PV_LAST;clearTimeout(PV_T);if(w<110)PV_T=setTimeout(pvTick,110-w);else pvTick()}
function pvPayload(g){const p={dir:PV_IN.dir,seq:PV_IN.seq,st:PV_IN.unacked.filter(u=>u.k==="s").map(u=>[u.seq,u.dir])};const n=Date.now();PV_IN.unacked.forEach(u=>{if(!u.sentAt)u.sentAt=n});PV_SB=null;
 if(g==="duel"&&PV_IN.bomb){p.bomb=1;p.bx=PV_IN.bomb.x;p.by=PV_IN.bomb.y;PV_SB={bomb:PV_IN.bomb};PV_IN.bomb=null}
 if(g==="tank"){p.fire=PV_IN.fire?1:0;if(PV_IN.taps){p.taps=PV_IN.taps;PV_SB={taps:PV_IN.taps};PV_IN.taps=0}}return p}
async function pvTick(){if(!pvActive()){pvStop();return}if(PV_BUSY)return;PV_BUSY=true;PV_LAST=Date.now();const g=S.game,m=pvMe();let sent=null;
 try{const t0=Date.now();let r;
  if(m&&m.status==="playing"&&g!=="chess"){const x=await api("/api/mini/pvp/"+g+"/act",pvPayload(g));r=x.state;sent=null}
  else r=await api("/api/mini/pvp/"+g+"/state");
  const t1=Date.now();PV_RTT=PV_RTT*.6+(t1-t0)*.4;PV_OFF=r.now-(t0+t1)/2;PV_FAIL=0;PV_SB=null;
  if(S.game===g)pvApply(g,r)}
 catch(e){PV_FAIL++;if(PV_SB){if(PV_SB.bomb&&!PV_IN.bomb)PV_IN.bomb=PV_SB.bomb;if(PV_SB.taps)PV_IN.taps+=PV_SB.taps;PV_SB=null}
  if(PV_FAIL===4)toast("ارتباط با سرور ضعیف است…",1)}
 PV_BUSY=false;if(!pvActive())return;let d=pvDelay();if(PV_AGAIN){PV_AGAIN=false;d=Math.min(d||80,80)}if(PV_FAIL)d=Math.max(d,700);if(d){clearTimeout(PV_T);PV_T=setTimeout(pvTick,d)}else PV_T=null}
function pvApply(g,r){const m=r.me||{status:"idle"};const was=S.pv[g]&&S.pv[g].me;S.pv[g]=r;
 if(m.status==="playing"&&m.snap&&m.snap.ack!=null)PV_IN.unacked=PV_IN.unacked.filter(u=>u.seq>m.snap.ack);
 const key=g+"|"+m.status+"|"+(m.mid||"")+"|"+(m.result||"");
 if(key!==PV_KEY){PV_KEY=key;if(m.status==="playing"&&(!was||was.status!=="playing")){PV_IN.dir="";PV_IN.unacked=[];PV_IN.seq=0;PAD.d="";PAD.held=false;clearTimeout(PAD.t);bzReset();tkReset();chReset()}render();if(m.status==="done"){try{tg&&tg.HapticFeedback&&tg.HapticFeedback.notificationOccurred(m.result==="win"?"success":"warning")}catch(e){}}}
 else pvHud()}
function pvHud(){const m=pvMe();if(!m||m.status!=="playing")return;if(S.game==="duel")bzHud(m);else if(S.game==="tank")tkHud(m);else chHud(m)}
function srvNow(){return Date.now()+PV_OFF}
function mmss(sec){sec=Math.max(0,Math.floor(sec));return fa(Math.floor(sec/60))+":"+String(sec%60).padStart(2,"0").replace(/\d/g,d=>fa(d))}
function pvFrame(){PV_RAF=requestAnimationFrame(pvFrame);if(!pvActive())return;const m=pvMe();if(!m||m.status!=="playing")return;
 if(S.game==="duel")bzFrame(m);else if(S.game==="tank")tkFrame(m);else chTick(m)}

/* ───── کنترل: پد گرد (می‌شود انگشت را روی آن کشید) + دکمهٔ عمل + کیبورد ───── */
const ARW='<svg class="ar" viewBox="0 0 24 24"><path d="M12 3.5l8.5 9.5h-5.5v7.500h-6V13H3.500z"/></svg>';
function padHTML(){return '<div class="pad" id="pad" data-d="">'+["u","l","r","d"].map(k=>'<i class="pb '+k+'">'+ARW+'</i>').join("")+'<b class="mid"></b></div>'}
function pvDirFromPad(e,pad){const b=pad.getBoundingClientRect(),cx=b.left+b.width/2,cy=b.top+b.height/2,dx=e.clientX-cx,dy=e.clientY-cy;
 if(Math.hypot(dx,dy)<b.width*.1)return"";return Math.abs(dx)>Math.abs(dy)?(dx>0?"right":"left"):(dy>0?"down":"up")}
function pvMapDir(d){const g=S.game;if(g==="tank"&&S.pv.tank&&S.pv.tank.me&&S.pv.tank.me.you===1&&d)return OPP[d];return d}
/* نگه‌داشتن = حرکت پیوسته؛ یک ضربهٔ کوتاه = دقیقاً یک خانه (قدم) */
function pvSetDir(d){d=pvMapDir(d);if(d===PV_IN.dir)return;PV_IN.dir=d;PV_IN.seq++;PV_IN.unacked.push({seq:PV_IN.seq,dir:d,k:"d",sentAt:0});pvKick()}
function pvStep(d){d=pvMapDir(d);if(!d)return;PV_IN.seq++;PV_IN.unacked.push({seq:PV_IN.seq,dir:d,k:"s",sentAt:0});pvKick();try{tg&&tg.HapticFeedback&&tg.HapticFeedback.selectionChanged()}catch(e){}}
const PAD={d:"",t:null,held:false};
function pvPress(d){if(d===PAD.d)return;const was=PAD.d;PAD.d=d;clearTimeout(PAD.t);padShow(d);
 if(!d){if(PAD.held){PAD.held=false;pvSetDir("")}return}
 if(was&&PAD.held){pvSetDir(d);return}
 pvStep(d);PAD.t=setTimeout(()=>{if(PAD.d===d){PAD.held=true;pvSetDir(d)}},170)}
function padShow(d){const p=document.getElementById("pad");if(p)p.dataset.d=d||""}
(function(){let padId=null;
 const KM={ArrowUp:"up",ArrowDown:"down",ArrowLeft:"left",ArrowRight:"right",w:"up",s:"down",a:"left",d:"right",W:"up",S:"down",A:"left",D:"right"};let keys=[];
 function inGame(){return pvActive()&&(S.game==="duel"||S.game==="tank")&&pvMe()&&pvMe().status==="playing"}
 document.addEventListener("pointerdown",e=>{if(!inGame())return;const pad=e.target.closest&&e.target.closest("#pad");if(pad){e.preventDefault();padId=e.pointerId;try{pad.setPointerCapture(e.pointerId)}catch(x){}pvPress(pvDirFromPad(e,pad));return}
  const b=e.target.closest&&e.target.closest("[data-act]");if(b){e.preventDefault();pvAction(b.dataset.act,true)}},{passive:false});
 document.addEventListener("pointermove",e=>{if(padId===null||e.pointerId!==padId)return;const pad=document.getElementById("pad");if(!pad)return;e.preventDefault();pvPress(pvDirFromPad(e,pad))},{passive:false});
 const up=e=>{if(padId!==null&&e.pointerId===padId){padId=null;pvPress("")}const b=e.target.closest&&e.target.closest("[data-act]");if(b)pvAction(b.dataset.act,false)};
 document.addEventListener("pointerup",up);document.addEventListener("pointercancel",up);
 document.addEventListener("keydown",e=>{if(!inGame())return;if(e.key===" "||e.key==="Enter"){e.preventDefault();if(!e.repeat)pvAction(S.game==="duel"?"bomb":"fire",true);return}const d=KM[e.key];if(d){e.preventDefault();if(e.repeat)return;keys=keys.filter(k=>k!==d);keys.push(d);pvPress(keys[keys.length-1])}});
 document.addEventListener("keyup",e=>{if(!inGame())return;if(e.key===" "||e.key==="Enter"){pvAction(S.game==="duel"?"bomb":"fire",false);return}const d=KM[e.key];if(d){keys=keys.filter(k=>k!==d);pvPress(keys[keys.length-1]||"")}});
 /* مینی‌اپ را می‌شود وسط بازی پایین آورد (چت با حریف)؛ بازی روی سرور ادامه دارد و با برگشتن همان‌جا هستی */
 document.addEventListener("visibilitychange",()=>{if(document.hidden){keys=[];padId=null;if(PAD.d||PV_IN.dir){PAD.d="";PAD.held=false;clearTimeout(PAD.t);padShow("");if(PV_IN.dir){PV_IN.dir="";PV_IN.seq++;PV_IN.unacked.push({seq:PV_IN.seq,dir:"",k:"d",sentAt:0})}}}
  else if(pvActive()){clearTimeout(PV_T);PV_T=null;pvKick()}})})();
function pvAction(a,down){if(a==="bomb"){if(down)bzBomb()}else if(a==="fire"){if(down){PV_IN.fire=true;PV_IN.taps++;tkMuzzle();pvKick()}else PV_IN.fire=false}}

/* ───── آرنای بمب ───── */
const BW=13,BH=11,BDIR={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
const BCOL=[["#3ee0ff","#0a8fb5"],["#ff5fb0","#b5266e"]];
let BZ=null;
function bzReset(){BZ={disp:[null,null],parts:[],fxSeen:-1,pend:[],spr:null,shake:0,last:0,face:["right","left"],walk:[0,0],ring:0,dead:[false,false]}}
bzReset();
function bzSnap(){const m=pvMe();return m&&m.snap}
function bzAge(s){return Math.max(0,Math.min(1.6,(srvNow()-s.t*1000)/1000))}
function bzFree(s,x,y){if(x<0||y<0||x>=BW||y>=BH)return false;if(s.rows[y][x]!=="0")return false;for(const b of s.bombs)if(b[0]===x&&b[1]===y)return false;return true}
function bzPredict(s,i,age){const p=s.players[i];if(!p.alive)return[p.x,p.y];let x=p.x,y=p.y,dir=p.dir,next=p.nm,tc=0,sq=(p.sq||[]).slice();const dt=.02;
 let ev=[];if(i===s.you){ev=PV_IN.unacked.map(u=>({t:Math.max(0,((u.sentAt||Date.now())+PV_RTT/2+PV_OFF-s.t*1000)/1000),d:u.dir,k:u.k})).sort((a,b)=>a.t-b.t)}
 let ei=0;for(;tc<age;tc+=dt){while(ei<ev.length&&ev[ei].t<=tc){if(ev[ei].k==="s"){if(sq.length<3)sq.push(ev[ei].d)}else dir=ev[ei].d;ei++}
  if(tc>=next){const d0=sq.length?sq.shift():dir;if(d0){const d=BDIR[d0],nx=x+d[0],ny=y+d[1];if(bzFree(s,nx,ny)){x=nx;y=ny;next=tc+p.cd}else next=tc+p.cd*.5}}}
 return[x,y]}
function bzBomb(){const s=bzSnap();if(!s||s.over||!s.players[s.you].alive)return;const t=bzPredict(s,s.you,bzAge(s));
 const mine=s.bombs.filter(b=>b[3]===s.you).length+BZ.pend.length;if(mine>=s.players[s.you].maxb)return;
 for(const b of s.bombs)if(b[0]===t[0]&&b[1]===t[1])return;for(const b of BZ.pend)if(b.x===t[0]&&b.y===t[1])return;
 PV_IN.seq++;PV_IN.bomb={x:t[0],y:t[1]};BZ.pend.push({x:t[0],y:t[1],at:Date.now()});pvKick();try{tg&&tg.HapticFeedback&&tg.HapticFeedback.impactOccurred("light")}catch(e){}}
function bzFlames(s,b,tms){/* پیش‌بینی شعلهٔ بمبی که وقتش رسیده (تا رسیدن وضعیت بعدی سرور) */const out=[[b[0],b[1]]];
 for(const k in BDIR){const d=BDIR[k];for(let r=1;r<=b[5];r++){const x=b[0]+d[0]*r,y=b[1]+d[1]*r;if(x<0||y<0||x>=BW||y>=BH)break;const t=s.rows[y][x];if(t==="1")break;out.push([x,y]);if(t==="2"){if(!b[4])break;continue}if(s.bombs.some(o=>o!==b&&o[0]===x&&o[1]===y))break}}return out}
function vBombPlay(st,m){const me=m.you,opp=m.names[1-me];
 return '<div class="pvhead"><span class="pchip" style="--pc:'+BCOL[me][0]+'">'+I("user")+'تو</span><b id="pvt" class="pvt">'+mmss(m.snap.left)+'</b><span class="pchip" style="--pc:'+BCOL[1-me][0]+'">'+I("user")+esc(opp)+'</span></div>'+
 '<div class="arena"><canvas id="pvcv"></canvas><div class="pvwarn" id="pvw" hidden></div></div>'+
 '<div class="ctl">'+padHTML()+'<div class="stats" id="bzst"></div><button class="actbtn bomb" data-act="bomb" aria-label="بمب">'+I("bomb")+'<small>بمب</small></button></div>'+
 '<div class="potline">'+I("trophy")+'جایزه: '+potHTML(m.pot)+'</div>'}
function potHTML(pot){return Object.keys(pot||{}).map(c=>'<b class="pc">'+I(c==="ton"?"ton":"star",(c==="ton"?"c-ton":"c-stars"))+fa(pot[c])+'</b>').join(" + ")}
function bzHud(m){const s=m.snap;const t=document.getElementById("pvt");if(t){const left=Math.max(0,s.left-Math.floor((Date.now()-(PV_T0||Date.now()))/1000)*0);t.textContent=mmss(Math.max(0,(PV_LEFT_END()-Date.now())/1000))}
 const w=document.getElementById("pvw");if(w){const sd=Math.max(0,s.sd-bzAge(s));if(s.over)w.hidden=true;else if(sd<=0){w.hidden=false;w.textContent="آرنا در حال بسته شدن!";w.className="pvwarn hot"}else if(sd<=12){w.hidden=false;w.textContent="بسته شدن آرنا تا "+fa(Math.ceil(sd))+" ثانیه";w.className="pvwarn"}else w.hidden=true}
 const p=s.players[s.you],st=document.getElementById("bzst");if(st)st.innerHTML='<span>'+I("flame")+fa(p.rng)+'</span><span>'+I("bomb")+fa(p.maxb)+'</span><span>'+I("bolt")+fa(p.spd+1)+'</span>'+(p.sh>0?'<span class="on">'+I("shield")+'</span>':'')+(p.pi>0?'<span class="on">'+I("target")+fa(p.pi)+'</span>':'')}
let PV_T0=0;function PV_LEFT_END(){const m=pvMe();if(!m||!m.snap)return Date.now();if(m._endAt==null||m._endFor!==m.snap.t){m._endAt=Date.now()+m.snap.left*1000;m._endFor=m.snap.t}return m._endAt}

/* ───── رندر بمب ───── */
function bzMk(w,h,dpr,fn){const c=document.createElement("canvas");c.width=Math.ceil(w*dpr);c.height=Math.ceil(h*dpr);const x=c.getContext("2d");x.scale(dpr,dpr);fn(x);return c}
function rr(x,X,Y,w,h,r){x.beginPath();x.moveTo(X+r,Y);x.arcTo(X+w,Y,X+w,Y+h,r);x.arcTo(X+w,Y+h,X,Y+h,r);x.arcTo(X,Y+h,X,Y,r);x.arcTo(X,Y,X+w,Y,r);x.closePath()}
function bzSprites(cs,dpr){const sp={cs,dpr};
 sp.fa=bzMk(cs,cs,dpr,x=>{x.fillStyle="#0f1a36";x.fillRect(0,0,cs,cs);x.strokeStyle="rgba(110,150,255,.07)";x.lineWidth=1;x.strokeRect(.5,.5,cs-1,cs-1);x.fillStyle="rgba(120,170,255,.05)";x.fillRect(cs*.45,cs*.45,cs*.1,cs*.1)});
 sp.fb=bzMk(cs,cs,dpr,x=>{x.fillStyle="#121f40";x.fillRect(0,0,cs,cs);x.strokeStyle="rgba(110,150,255,.07)";x.lineWidth=1;x.strokeRect(.5,.5,cs-1,cs-1)});
 sp.wall=bzMk(cs,cs,dpr,x=>{let g=x.createLinearGradient(0,0,cs,cs);g.addColorStop(0,"#7d8db8");g.addColorStop(1,"#38456c");rr(x,0,0,cs,cs,cs*.14);x.fillStyle=g;x.fill();
  x.fillStyle="rgba(255,255,255,.22)";rr(x,cs*.06,cs*.06,cs*.88,cs*.14,cs*.07);x.fill();x.strokeStyle="rgba(70,225,255,.55)";x.lineWidth=Math.max(1,cs*.05);rr(x,cs*.24,cs*.24,cs*.52,cs*.52,cs*.1);x.stroke();
  x.fillStyle="rgba(10,18,40,.35)";rr(x,cs*.3,cs*.3,cs*.4,cs*.4,cs*.07);x.fill();x.fillStyle="rgba(70,225,255,.9)";x.beginPath();x.arc(cs*.5,cs*.5,cs*.06,0,7);x.fill()});
 sp.crate=bzMk(cs,cs,dpr,x=>{let g=x.createLinearGradient(0,0,0,cs);g.addColorStop(0,"#ffc766");g.addColorStop(1,"#e0702a");rr(x,cs*.04,cs*.04,cs*.92,cs*.92,cs*.16);x.fillStyle=g;x.fill();
  x.strokeStyle="rgba(120,50,10,.55)";x.lineWidth=Math.max(1.2,cs*.06);rr(x,cs*.16,cs*.16,cs*.68,cs*.68,cs*.1);x.stroke();x.beginPath();x.moveTo(cs*.2,cs*.2);x.lineTo(cs*.8,cs*.8);x.moveTo(cs*.8,cs*.2);x.lineTo(cs*.2,cs*.8);x.stroke();
  x.fillStyle="rgba(255,255,255,.35)";rr(x,cs*.1,cs*.08,cs*.8,cs*.1,cs*.05);x.fill();x.fillStyle="rgba(255,246,225,.92)";x.font="900 "+Math.floor(cs*.42)+"px system-ui,sans-serif";x.textAlign="center";x.textBaseline="middle";x.fillText("3",cs*.5,cs*.54)});
 return sp}
function bzItem(x,cx,cy,r,k,t){const bob=Math.sin(t/260+cx)*r*.12;cy+=bob;const col={f:"#ff8a3d",b:"#4b5578",s:"#2fd9a0",h:"#4ea1ff",p:"#b06bff"}[k];
 {let g=x.createRadialGradient(cx,cy,r*.6,cx,cy,r*1.6);g.addColorStop(0,col+"77");g.addColorStop(1,col+"00");x.fillStyle=g;x.fillRect(cx-r*1.6,cy-r*1.6,r*3.2,r*3.2)}x.fillStyle=col;x.beginPath();x.arc(cx,cy,r,0,7);x.fill();x.fillStyle="rgba(255,255,255,.25)";x.beginPath();x.arc(cx-r*.25,cy-r*.3,r*.5,0,7);x.fill();
 x.fillStyle="#fff";x.strokeStyle="#fff";x.lineWidth=Math.max(1.4,r*.16);x.lineCap="round";x.lineJoin="round";
 if(k==="f"){x.beginPath();x.moveTo(cx,cy-r*.62);x.quadraticCurveTo(cx+r*.7,cy,cx+r*.15,cy+r*.58);x.quadraticCurveTo(cx-r*.7,cy+r*.5,cx-r*.35,cy-r*.05);x.quadraticCurveTo(cx-r*.15,cy+r*.15,cx,cy-r*.62);x.fill()}
 else if(k==="b"){x.beginPath();x.arc(cx-r*.06,cy+r*.12,r*.42,0,7);x.fill();x.beginPath();x.moveTo(cx+r*.2,cy-r*.15);x.lineTo(cx+r*.5,cy-r*.45);x.stroke()}
 else if(k==="s"){x.beginPath();x.moveTo(cx+r*.12,cy-r*.65);x.lineTo(cx-r*.4,cy+r*.1);x.lineTo(cx,cy+r*.1);x.lineTo(cx-r*.12,cy+r*.65);x.lineTo(cx+r*.42,cy-r*.12);x.lineTo(cx,cy-r*.12);x.closePath();x.fill()}
 else if(k==="h"){x.beginPath();x.moveTo(cx,cy-r*.62);x.lineTo(cx+r*.52,cy-r*.32);x.lineTo(cx+r*.42,cy+r*.25);x.lineTo(cx,cy+r*.66);x.lineTo(cx-r*.42,cy+r*.25);x.lineTo(cx-r*.52,cy-r*.32);x.closePath();x.fill()}
 else{x.beginPath();x.moveTo(cx-r*.55,cy);x.lineTo(cx+r*.45,cy);x.moveTo(cx+r*.12,cy-r*.35);x.lineTo(cx+r*.5,cy);x.lineTo(cx+r*.12,cy+r*.35);x.stroke();x.beginPath();x.arc(cx-r*.5,cy,r*.1,0,7);x.fill()}}
function bzRobot(x,cx,cy,r,i,face,walk,t,sh,inv){const c=BCOL[i];const bob=walk?Math.abs(Math.sin(t/90))*r*.12:Math.sin(t/420)*r*.03;cy-=bob;const sw=walk?Math.sin(t/85):0;
 x.fillStyle="rgba(0,0,0,.35)";x.beginPath();x.ellipse(cx,cy+r*1.12+bob,r*.78,r*.24,0,0,7);x.fill();
 const d=BDIR[face]||[0,1],back=face==="up",side=d[0]!==0;
 /* پاها */
 for(const sd of[-1,1]){const ly=cy+r*.62+sd*sw*r*.17;x.fillStyle="#2b3150";rr(x,cx+sd*r*.34-r*.2,ly,r*.4,r*.44,r*.14);x.fill();x.fillStyle="#f4f6ff";rr(x,cx+sd*r*.34-r*.24,ly+r*.3,r*.48,r*.2,r*.1);x.fill()}
 /* دست‌ها (پشت بدن در حالت کنار) */
 const armY=cy+r*.28,ar=r*.2;
 if(!side){for(const sd of[-1,1]){const ay=armY-sd*sw*r*.14;x.fillStyle=c[1];rr(x,cx+sd*r*.78-ar,ay-ar*.4,ar*2,r*.5,ar);x.fill();x.fillStyle="#ffd9b8";x.beginPath();x.arc(cx+sd*r*.78,ay+r*.2,ar*.9,0,7);x.fill()}}
 /* تنه */
 let g=x.createLinearGradient(cx,cy-r*.1,cx,cy+r*.78);g.addColorStop(0,c[0]);g.addColorStop(1,c[1]);x.fillStyle=g;rr(x,cx-r*.62,cy-r*.12,r*1.24,r*.86,r*.3);x.fill();x.strokeStyle="rgba(10,15,40,.55)";x.lineWidth=Math.max(1,r*.07);x.stroke();
 x.fillStyle="rgba(255,255,255,.28)";rr(x,cx-r*.46,cy-r*.04,r*.9,r*.16,r*.08);x.fill();x.fillStyle="#1d2447";x.fillRect(cx-r*.62,cy+r*.5,r*1.24,r*.11);x.fillStyle="#ffd54a";x.fillRect(cx-r*.1,cy+r*.49,r*.2,r*.13);
 if(!back){x.fillStyle="rgba(255,255,255,.9)";x.font="900 "+Math.floor(r*.42)+"px system-ui,sans-serif";x.textAlign="center";x.textBaseline="middle";if(!side)x.fillText("3",cx,cy+r*.28)}
 if(side){const sd=d[0];x.fillStyle=c[1];rr(x,cx+sd*r*.08-ar,armY-ar*.4,ar*2,r*.5,ar);x.fill();x.fillStyle="#ffd9b8";x.beginPath();x.arc(cx+sd*r*.08,armY+r*.2-sw*r*.05,ar*.9,0,7);x.fill()}
 /* سر */
 const hx=cx+d[0]*r*.07,hy=cy-r*.66,hr=r*.68;x.fillStyle="#ffd9b8";x.beginPath();x.arc(hx,hy,hr,0,7);x.fill();x.strokeStyle="rgba(10,15,40,.55)";x.lineWidth=Math.max(1,r*.07);x.stroke();
 x.fillStyle=i?"#2a1d17":"#4a2b1a";x.beginPath();if(back){x.arc(hx,hy,hr,0,7)}else{x.arc(hx,hy,hr,Math.PI*1.04,Math.PI*1.96);x.quadraticCurveTo(hx+hr*.5,hy-hr*.32,hx-hr*.1+d[0]*hr*.25,hy-hr*.4);x.quadraticCurveTo(hx-hr*.7,hy-hr*.25,hx-hr*.97,hy-hr*.1)}x.fill();
 x.fillStyle=c[0];x.beginPath();x.moveTo(hx-hr*.98,hy-hr*.22);x.quadraticCurveTo(hx,hy-hr*.52,hx+hr*.98,hy-hr*.22);x.lineTo(hx+hr*.93,hy-hr*.02);x.quadraticCurveTo(hx,hy-hr*.3,hx-hr*.93,hy-hr*.02);x.closePath();x.fill();
 if(!back){const ex=side?[d[0]*hr*.42,d[0]*hr*.05]:[-hr*.34,hr*.34];x.fillStyle="#141a33";for(const e of ex){x.beginPath();x.ellipse(hx+e,hy+hr*.22,hr*.1,hr*.15,0,0,7);x.fill()}
  x.fillStyle="rgba(255,120,120,.4)";if(!side){x.beginPath();x.arc(hx-hr*.56,hy+hr*.5,hr*.13,0,7);x.arc(hx+hr*.56,hy+hr*.5,hr*.13,0,7);x.fill()}
  x.strokeStyle="#7a3b2e";x.lineWidth=Math.max(1,r*.06);x.lineCap="round";x.beginPath();x.arc(hx+d[0]*hr*.2,hy+hr*.42,hr*.2,.2,2.9);x.stroke()}
 if(sh>0||inv){x.strokeStyle="rgba(120,200,255,"+(.5+.3*Math.sin(t/120))+")";x.lineWidth=2.2;x.fillStyle="rgba(120,200,255,.14)";x.beginPath();x.arc(cx,cy+r*.1,r*1.45,0,7);x.fill();x.stroke()}}
function bzSpawn(cx,cy,n,cols,sp,life,size){for(let k=0;k<n;k++){const a=Math.random()*6.283,v=(.3+Math.random())*sp;BZ.parts.push({x:cx,y:cy,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:life*(.6+Math.random()*.6),m:life,c:cols[k%cols.length],s:size*(.6+Math.random()*.8)})}}
function bzFx(s,cs){const fx=s.fx||[];if(BZ.fxSeen<0){BZ.fxSeen=fx.length?fx[fx.length-1][0]:0;return}
 for(const f of fx){if(f[0]<=BZ.fxSeen)continue;BZ.fxSeen=f[0];const cx=(f[2]+.5)*cs,cy=(f[3]+.5)*cs;
  if(f[1]==="boom"){bzSpawn(cx,cy,18,["#fff3b0","#ffb347","#ff6a2a"],cs*5,.5,cs*.16);BZ.shake=Math.max(BZ.shake,.25)}
  else if(f[1]==="crate")bzSpawn(cx,cy,10,["#ffc766","#e0702a","#8a3f12"],cs*3.2,.6,cs*.12);
  else if(f[1]==="pick")bzSpawn(cx,cy,12,["#fff","#9ff3ff","#ffd54a"],cs*2.5,.5,cs*.08);
  else if(f[1]==="shield")bzSpawn(cx,cy,14,["#9fd4ff","#fff"],cs*3,.5,cs*.09);
  else if(f[1]==="wall")bzSpawn(cx,cy,8,["#7d8db8","#fff"],cs*1.6,.5,cs*.1)}}
function bzFrame(m){const s=m.snap,cv=document.getElementById("pvcv");if(!cv||!s)return;
 const box=cv.parentElement.clientWidth||320,cs=Math.max(16,Math.floor(box/BW)),dpr=Math.min(window.devicePixelRatio||1,2.5);
 if(!BZ.spr||BZ.spr.cs!==cs||BZ.spr.dpr!==dpr){BZ.spr=bzSprites(cs,dpr)}
 const wpx=cs*BW,hpx=cs*BH;if(cv.width!==Math.ceil(wpx*dpr)){cv.width=Math.ceil(wpx*dpr);cv.height=Math.ceil(hpx*dpr);cv.style.width=wpx+"px";cv.style.height=hpx+"px"}
 const x=cv.getContext("2d"),now=Date.now(),dt=Math.min(.1,(now-(BZ.last||now))/1000);BZ.last=now;const age=bzAge(s);const sp=BZ.spr;
 x.setTransform(dpr,0,0,dpr,0,0);let sx=0,sy=0;if(BZ.shake>0){BZ.shake-=dt;sx=(Math.random()-.5)*cs*.14;sy=(Math.random()-.5)*cs*.14}x.save();x.translate(sx,sy);
 bzFx(s,cs);
 for(let j=0;j<BH;j++)for(let i=0;i<BW;i++){const c=s.rows[j][i];x.drawImage((i+j)%2?sp.fb:sp.fa,i*cs,j*cs,cs,cs);if(c==="1")x.drawImage(sp.wall,i*cs,j*cs,cs,cs);else if(c==="2")x.drawImage(sp.crate,i*cs,j*cs,cs,cs)}
 x.save();x.globalAlpha=.07;x.fillStyle="#9fd4ff";x.font="900 "+Math.floor(cs*1.5)+"px system-ui,sans-serif";x.textAlign="center";x.textBaseline="middle";x.fillText("3aghi",wpx/2,hpx/2);x.restore();
 for(const it of s.items)bzItem(x,(it[0]+.5)*cs,(it[1]+.5)*cs,cs*.34,it[2],now);
 const cells=new Set();
 for(const f of s.flames)cells.add(f[0]+","+f[1]);
 const bombsNow=[];for(const b of s.bombs){const rem=b[2]-age;if(rem<=0){for(const c of bzFlames(s,b,age))cells.add(c[0]+","+c[1])}else bombsNow.push([b,rem])}
 for(const p of BZ.pend.slice()){if(now-p.at>2400||s.bombs.some(b=>b[0]===p.x&&b[1]===p.y)){BZ.pend.splice(BZ.pend.indexOf(p),1);continue}bombsNow.push([[p.x,p.y,2.4-(now-p.at)/1000,s.you,0,2],2.4-(now-p.at)/1000])}
 for(const b of bombsNow){const bx=(b[0][0]+.5)*cs,by=(b[0][1]+.5)*cs,rem=b[1],fuse=Math.max(0,Math.min(1,rem/2.4)),pu=1+.09*Math.sin(now/(60+rem*50)),pierce=b[0][4];
  const col=pierce?["#c59bff","#6a2bd6"]:["#5b6aa0","#141a33"];x.fillStyle="rgba(0,0,0,.35)";x.beginPath();x.ellipse(bx,by+cs*.33,cs*.3,cs*.1,0,0,7);x.fill();
  let g=x.createRadialGradient(bx-cs*.1,by-cs*.12,cs*.03,bx,by,cs*.4*pu);g.addColorStop(0,col[0]);g.addColorStop(1,col[1]);x.fillStyle=g;x.beginPath();x.arc(bx,by,cs*.36*pu,0,7);x.fill();
  x.strokeStyle=rem<.8?"#ff5b5b":"#ffb347";x.lineWidth=Math.max(2,cs*.08);x.beginPath();x.arc(bx,by,cs*.43,-1.5708,-1.5708+6.283*fuse);x.stroke();
  x.fillStyle=(now/90|0)%2?"#ffe27a":"#ff7a45";x.beginPath();x.arc(bx+cs*.16,by-cs*.3,cs*.07,0,7);x.fill()}
 cells.forEach(k=>{const [fx,fy]=k.split(",").map(Number),px=(fx+.5)*cs,py=(fy+.5)*cs,fl=.85+.15*Math.sin(now/45+fx*3+fy);
  let g=x.createRadialGradient(px,py,cs*.05,px,py,cs*.62*fl);g.addColorStop(0,"#ffffff");g.addColorStop(.35,"#ffe27a");g.addColorStop(.7,"#ff7a2a");g.addColorStop(1,"rgba(255,60,20,0)");x.fillStyle=g;x.fillRect(px-cs*.7,py-cs*.7,cs*1.4,cs*1.4)});
 for(let i=0;i<2;i++){const p=s.players[i];const tgt=bzPredict(s,i,age);let d=BZ.disp[i];if(!d||Math.abs(d.x-tgt[0])+Math.abs(d.y-tgt[1])>3.2)d=BZ.disp[i]={x:tgt[0],y:tgt[1]};
  const dx=tgt[0]-d.x,dy=tgt[1]-d.y,dist=Math.hypot(dx,dy),spd=(1/p.cd)*1.35,stp=spd*dt;if(dist<=stp||dist<.001){d.x=tgt[0];d.y=tgt[1]}else{d.x+=dx/dist*stp;d.y+=dy/dist*stp}
  const moving=dist>.03;let face=p.face;if(i===s.you&&PV_IN.dir&&p.alive)face=PV_IN.dir;else if(moving&&Math.abs(dx)+Math.abs(dy)>.01)face=Math.abs(dx)>Math.abs(dy)?(dx>0?"right":"left"):(dy>0?"down":"up");BZ.face[i]=face;
  const cx=(d.x+.5)*cs,cy=(d.y+.5)*cs;
  if(!p.alive){if(!BZ.dead[i]){BZ.dead[i]=true;bzSpawn(cx,cy,26,[BCOL[i][0],"#fff","#ffd54a"],cs*5,.8,cs*.14);BZ.shake=.4}x.globalAlpha=.9;x.fillStyle="rgba(255,255,255,.9)";x.font="900 "+Math.floor(cs*.6)+"px system-ui";x.textAlign="center";x.textBaseline="middle";x.fillText("×",cx,cy);x.globalAlpha=1;continue}
  BZ.dead[i]=false;bzRobot(x,cx,cy,cs*.36,i,face,moving,now,p.sh-age,false);
  if(i===s.you){x.fillStyle="#ffd54a";x.beginPath();x.moveTo(cx,cy-cs*.8);x.lineTo(cx-cs*.12,cy-cs*.98);x.lineTo(cx+cs*.12,cy-cs*.98);x.closePath();x.fill()}}
 for(let k=BZ.parts.length-1;k>=0;k--){const q=BZ.parts[k];q.l-=dt;if(q.l<=0){BZ.parts.splice(k,1);continue}q.x+=q.vx*dt;q.y+=q.vy*dt;q.vx*=.93;q.vy*=.93;x.globalAlpha=Math.max(0,q.l/q.m);x.fillStyle=q.c;x.beginPath();x.arc(q.x,q.y,q.s,0,7);x.fill()}x.globalAlpha=1;
 const sd=s.sd-age;if(!s.over&&sd<=0){x.strokeStyle="rgba(255,80,90,"+(.45+.35*Math.sin(now/160))+")";x.lineWidth=cs*.14;x.strokeRect(cs*.07,cs*.07,wpx-cs*.14,hpx-cs*.14)}
 x.restore();
 const t=document.getElementById("pvt");if(t){const v=mmss(Math.max(0,(PV_LEFT_END()-now)/1000));if(t.textContent!==v)t.textContent=v}}
