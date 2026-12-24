/* ───── v30: سرگرمی — هاب، انفجار (سکهٔ سرگرمی)، لابی بازی‌های ۲ نفره، تب مدیریت ───── */
let FUN_T=null,FUN_RAF=0,FUN_OFF=0,FUN_LAST=null;
const CUR_IC=c=>I(c==="ton"?"ton":"star",c==="ton"?"c-ton":"c-stars");
const REASON={kill:"نابودی حریف",timeout:"پایان زمان",both:"هر دو هم‌زمان نابود شدند",mate:"کیش‌ومات",resign:"تسلیم",time:"اتمام زمان",stalemate:"پات",agreed:"توافق مساوی",material:"مادهٔ ناکافی",fifty:"قانون ۵۰ حرکت",repeat:"تکرار سه‌باره",bots:"ربات‌ها هر دو را نابود کردند",survive:"زنده ماندن تا پایان",mutual:"نابودی هم‌زمان"};
function funEnsure(){if(S.fun!==null&&S.pvl!==null)return;if(S._lfunh)return;S._lfunh=1;
 Promise.all([api("/api/mini/fun/state").catch(()=>({enabled:false})),api("/api/mini/pvp/lobby").catch(()=>({games:{}}))]).then(r=>{S.fun=r[0];S.pvl=r[1];S._lfunh=0;render()})}
function pvOn(){return Object.values((S.pvl&&S.pvl.games)||{}).some(g=>g.enabled)}
function funTabOn(){funEnsure();return !!((S.fun&&S.fun.enabled)||pvOn()||wheelOn()||(S.me&&S.me.is_factory_owner))}
function funHomeCard(){funEnsure();if(!S.fun)return"";const on=(S.fun&&S.fun.enabled)||pvOn();if(!on)return"";
 return '<div class="funcard">'+I("gamepad","lg")+'<div><b>سرگرمی</b><small>دوئل بمب، نبرد تانک، شطرنج و انفجار</small></div><button class="btn sm" data-a="tab" data-v="fun">بازی کن</button></div>'}
function stopAllFun(){const m=pvMe();if(pvActive()&&m&&m.status==="queued"){try{api("/api/mini/pvp/"+S.game+"/cancel",{})}catch(e){}S.pv[S.game]=null}funStop();pvStop()}

/* ───── انفجار ───── */
function funStart(){funStop();funPoll();FUN_T=setInterval(funPoll,1000);FUN_RAF=requestAnimationFrame(funFrame)}
function funStop(){if(FUN_T){clearInterval(FUN_T);FUN_T=null}if(FUN_RAF){cancelAnimationFrame(FUN_RAF);FUN_RAF=0}}
async function funPoll(){if(!(S.tab==="fun"&&S.game==="crash")){funStop();return}try{const t0=Date.now();const r=await api("/api/mini/fun/state");FUN_OFF=r.now-(t0+Date.now())/2;const sig=JSON.stringify([r.phase,r.round,r.bets,r.coins,r.my,r.next,r.history&&r.history[0]]);if(r.note)toast(r.note,1);S.fun=r;if(sig!==FUN_LAST){FUN_LAST=sig;const a=document.activeElement;if(a&&a.id&&a.id.indexOf("fun_")===0){const ctl=document.getElementById("fnext");}render()}}catch(e){}}
function funMult(r){if(!r)return 1;if(r.phase==="crashed")return r.crash||r.mult||1;if(r.phase!=="flying")return 1;const t=(Date.now()+FUN_OFF-r.fly_start)/1000;return Math.floor(Math.exp(0.06*Math.max(0,t))*100)/100}
function funFrame(){FUN_RAF=requestAnimationFrame(funFrame);const r=S.fun;if(!(S.tab==="fun"&&S.game==="crash")||!r)return;const el=document.getElementById("fm");if(!el)return;
 let m=funMult(r);if(r.phase==="flying"&&r.crash&&m>=r.crash)m=r.crash;
 const box=el.parentNode,left=Math.max(0,(r.bet_end-(Date.now()+FUN_OFF))/1000);
 if(r.phase==="betting"){el.textContent=fa(Math.ceil(left));const bar=document.getElementById("fbar");if(bar)bar.style.width=Math.min(100,left*20)+"%"}else el.textContent="×"+m.toFixed(2);
 if(r.phase==="flying")box.dataset.lv=m>=10?"3":m>=2?"2":"1";
 /* مسیر موشک: منحنی از سکوی پرتاب تا موقعیت فعلی */
 const t=r.phase==="betting"?0:Math.log(Math.max(1,m))/0.06,p=1-Math.exp(-t/11),x=34+262*p,y=196-138*Math.pow(p,1.6),cx=(34+x)/2;
 const d="M34 196 Q"+cx+" 196 "+x+" "+y,tr=document.getElementById("ftr"),ar=document.getElementById("far"),rk=document.getElementById("frk");
 if(tr)tr.setAttribute("d",d);if(ar)ar.setAttribute("d",d+" L"+x+" 196Z");
 if(rk){if(r.phase==="crashed"){rk.setAttribute("transform","translate("+x+" "+y+")");return}const ang=r.phase==="betting"?-45:Math.atan2(y-196,Math.max(1,x-cx))*180/Math.PI;rk.setAttribute("transform","translate("+(r.phase==="betting"?x+6:x)+" "+(r.phase==="betting"?y-22:y)+") rotate("+ang+")")}
 const mb=document.getElementById("fbtn");if(mb&&r.my&&r.phase==="flying"&&r.my.cash==null){mb.textContent="برداشت  ×"+m.toFixed(2)+"  ("+n3(Math.floor(Math.round(r.my.amount*100)*Math.round(m*100)/100)/100)+" 3G)"}}
function crashScene(ph){
 const rocket='<g id="frk" transform="translate(34 196) rotate(-45)"><g class="flame"><path d="M-17 -6 Q-40 0 -17 6Z" fill="#ff8a2a"/><path d="M-17 -3 Q-30 0 -17 3Z" fill="#ffe27a"/></g><path d="M-10 -7 L-20 -15 L-15 -3Z M-10 7 L-20 15 L-15 3Z" fill="#ff4d6d"/><path d="M-17 -7 H4 Q18 -6 23 0 Q18 6 4 7 H-17Z" fill="url(#fbody)"/><path d="M11 -5.6 Q19 -4 23 0 Q19 4 11 5.6Z" fill="#ff4d6d"/><circle cx="3" cy="0" r="4" fill="#63d8ff" stroke="#27306b" stroke-width="1.6"/></g>';
 const boom='<g id="frk" transform="translate(34 196)"><g class="boom"><circle r="30" fill="#ff8a2a" opacity=".35"/><path d="M0 -30 L7 -10 L27 -17 L14 0 L30 13 L9 11 L7 31 L-3 13 L-22 24 L-13 4 L-31 -6 L-10 -9 L-15 -28 L-2 -13Z" fill="#ffb02e"/><path d="M0 -15 L5 -4 L16 -3 L7 4 L10 15 L0 9 L-10 15 L-7 4 L-16 -3 L-5 -4Z" fill="#fff3b0"/></g></g>';
 return '<svg class="scene" viewBox="0 0 320 220" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="fline" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#7b5cff"/><stop offset="1" stop-color="#ffb02e"/></linearGradient><linearGradient id="ffill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f6bff" stop-opacity=".45"/><stop offset="1" stop-color="#8f6bff" stop-opacity="0"/></linearGradient><linearGradient id="fbody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#9fb0e8"/></linearGradient></defs><path class="grid" d="M34 12V196H310M34 150H310M34 104H310M34 58H310M103 12V196M172 12V196M241 12V196"/><path id="far" fill="url(#ffill)"/><path id="ftr" class="trail" fill="none" stroke="url(#fline)"/>'+(ph==="crashed"?boom:rocket)+'</svg>'}
function betFields(id){return '<div class="betbar"><input id="'+id+'amt" inputmode="decimal" dir="ltr" placeholder="مبلغ شرط (از 0.01)" value="'+esc(S.funAmt||"")+'"><input id="'+id+'auto" inputmode="decimal" dir="ltr" placeholder="برداشت خودکار ×" value="'+esc(S.funAuto||"")+'" style="width:130px"></div><div class="chips">'+[0.1,1,10,100].map(x=>'<button class="chip" data-a="funAmt" data-v="'+x+'">'+n3(x)+'</button>').join("")+'<button class="chip" data-a="funAmt" data-v="max">همه</button></div>'}
function vCrash(){const r=S.fun;if(!r){funStart();return hero("انفجار","در حال اتصال…",false,"burst")+skel(3)}
 if(!FUN_T)funStart();
 if(!r.enabled)return hero("سرگرمی","فعلاً خاموش است؛ به‌زودی دوباره باز می‌شود.",false,"burst")+'<div class="card">'+empty("burst","انفجار الان فعال نیست.")+'</div>';
 const ph=r.phase,my=r.my;
 let h='<div class="flex" style="justify-content:space-between;margin:6px 0"><b style="font-size:18px">'+I("burst")+' انفجار</b><span class="coins">'+I("coins")+n3(r.coins||0)+' 3G</span></div>';
 h+='<div class="crash '+ph+(ph==="crashed"?" bust":"")+'"><div class="stars"></div>'+crashScene(ph)+'<div class="mult" id="fm">×1.00</div><div class="sub2">'+(ph==="betting"?"ثانیه تا پرتاب · شرط‌بندی باز است":ph==="flying"?"موشک در حال پرواز":"ترکید! راند بعدی به‌زودی")+'</div>'+(ph==="betting"?'<div class="bar"><i id="fbar"></i></div>':'')+'</div>';
 h+='<div class="hist">'+(r.history||[]).map(x=>'<span class="'+(x>=10?"hi":x>=2?"mid":"")+'">×'+x.toFixed(2)+'</span>').join("")+'</div>';
 let ctl="";
 if(ph==="betting"){ctl=my?note("شرطت ثبت شد: "+n3(my.amount)+" 3G"+(my.auto?" · برداشت خودکار ×"+my.auto:"")+"؛ منتظر شروع پرواز…",0,"check-c"):
  '<div class="field"><label>مبلغ شرط — حداکثر '+n3(r.max_bet)+' سکهٔ 3G</label>'+betFields("fun_")+'</div><button class="btn full" data-a="funBet">'+I("burst")+'شرط می‌بندم</button>'}
 else if(ph==="flying"){ctl=my&&my.cash==null?'<button class="btn full" id="fbtn" data-a="funCash">برداشت</button>':note(my?(my.cash!=null?"برداشت کردی: ×"+my.cash:""):"این راند شرط نبستی؛ برای راند بعد همین حالا شرط بگذار.",0,"info")}
 else{const w=my&&my.cash!=null;ctl=my?note(w?"برنده شدی: ×"+my.cash+" (+"+n3(Math.floor(Math.round(my.amount*100)*Math.round(my.cash*100)/100)/100-my.amount)+" 3G)":"موشک ترکید و شرطت سوخت.",!w,w?"check-c":"warn"):note("راند تمام شد؛ شرط بعدی تا چند لحظه دیگر باز می‌شود.",0,"info")}
 h+=ctl;
 if(ph!=="betting"||my){h+='<div class="card" id="fnext" style="margin-top:12px"><div class="row" style="padding-top:0"><b>'+I("clock")+' شرط راند بعد</b>'+(r.next?pillF("ثبت شد","on"):"")+'</div>'+
  (r.next?'<div class="row"><span>مبلغ</span><b>'+n3(r.next.amount)+' 3G'+(r.next.auto?' · ×'+r.next.auto:'')+'</b></div><button class="btn sm ghost" data-a="funNextX">لغو شرط راند بعد</button>':
  '<small class="muted" style="display:block;margin-bottom:8px">همین حالا شرط راند بعد را تنظیم کن؛ با شروع راند بعدی خودکار ثبت می‌شود.</small>'+betFields("fun_n")+'<button class="btn full" style="margin-top:10px" data-a="funNext">'+I("check-c")+'ثبت برای راند بعد</button>')+'</div>'}
 h+='<div class="card bets" style="margin-top:12px"><div class="row" style="padding-top:0"><b>شرط‌بندهای این راند</b><small class="muted">'+fa(r.bettors||0)+' نفر</small></div>'+((r.bets||[]).length?r.bets.map(b=>'<div class="row '+(b.me?"me":"")+'"><span>'+(b.me?"تو":esc(b.name))+'</span><span>'+n3(b.amount)+' 3G</span><b class="'+(b.status==="won"?"win":b.status==="lost"?"lose":"")+'">'+(b.status==="won"?"×"+b.cash+"  +"+n3(b.profit):b.status==="lost"?n3(b.profit):"…")+'</b></div>').join(""):'<small class="muted">هنوز کسی شرط نبسته.</small>')+'</div>';
 return h}
Object.assign(ACT,{
 funAmt:(v)=>{const r=S.fun||{};const x=v==="max"?Math.min(r.coins||0,r.max_bet||0):Number(v);S.funAmt=String(x);document.querySelectorAll('[id$="amt"][id^="fun_"]').forEach(i=>i.value=S.funAmt)},
 funBet:(v,b)=>run(b,async()=>{const amt=fv("fun_amt").trim(),auto=fv("fun_auto").trim();S.funAmt=amt;S.funAuto=auto;const r=await api("/api/mini/fun/bet",{amount:amt,auto:auto||null});S.fun=r.state;FUN_LAST=null;render()}),
 funNext:(v,b)=>run(b,async()=>{const amt=fv("fun_namt").trim(),auto=fv("fun_nauto").trim();S.funAmt=amt;S.funAuto=auto;const r=await api("/api/mini/fun/next",{amount:amt,auto:auto||null});S.fun=r.state;FUN_LAST=null;toast("برای راند بعد ثبت شد");render()}),
 funNextX:(v,b)=>run(b,async()=>{const r=await api("/api/mini/fun/next",{cancel:true});S.fun=r.state;FUN_LAST=null;render()}),
 funCash:(v,b)=>run(b,async()=>{const r=await api("/api/mini/fun/cashout",{});S.fun=r.state;FUN_LAST=null;toast("برداشت شد: ×"+r.mult);render()}),
 funAdm:(v,b)=>run(b,async()=>{const body={action:v};if(v==="event"){body.max_bet=fv("fa_max");body.difficulty=fv("fa_diff")}if(v==="toggle")body.on=!(S.funadm&&S.funadm.enabled);S.funadm=await api("/api/mini/admin/fun",body);S.fun=null;S._lfunh=0;toast("انجام شد");render()}),
 funReset:(v,b)=>ask("راند و تاریخچه پاک شود؟ شرط‌های باز برمی‌گردد و سکهٔ کاربران دست نمی‌خورد.",()=>run(b,async()=>{S.funadm=await api("/api/mini/admin/fun",{action:"reset"});S.fun=null;toast("پاک شد");render()}))});

/* ───── هاب ───── */
function vFunHub(){funEnsure();if(S.game==="wheel")return vWheel();if(S.game==="chal")return vChal();const gt=gateBlocked();if(gt)return vGate(gt);if(S.game==="crash")return vCrash();if(PV_GAMES.indexOf(S.game)>=0)return vPvp(S.game);
 const L=(S.pvl&&S.pvl.games)||{},sy=(S.pvl&&S.pvl.sys)||{};let h=hero("سرگرمی","بازی کن و برنده شو",false,"gamepad"),c="";
 PV_GAMES.forEach(g=>{const G=L[g];if(!G||!G.enabled)return;const m=PV_META[g];const pr=Object.keys(G.prices||{}).map(k=>fa(G.prices[k])+" "+CUR_IC(k)).join(" یا ");
  const info=(sy.queue_on?'ورودی: '+(pr||"—")+(G.waiting?' · '+fa(G.waiting)+' نفر در انتظار':''):'')+(sy.queue_on&&sy.link_on?' · ':'')+(sy.link_on?'بازی با لینک (شرط دلخواه)':'');
  c+='<button class="card gcard" data-a="game" data-v="'+g+'">'+coverHTML(g,m.t)+'<div class="gbody"><b>'+m.t+'</b><small class="muted" style="display:block">'+m.d+'</small><small class="entry">'+info+'</small></div></button>'});
 if(S.fun&&S.fun.enabled)c+='<button class="card gcard" data-a="game" data-v="crash">'+coverHTML("crash","انفجار")+'<div class="gbody"><b>انفجار</b><small class="muted" style="display:block">موشک را قبل از ترکیدن برداشت کن · با سکهٔ 3G</small></div></button>';
 if(wheelOn()){LOAD.wheel();c='<button class="wbanbox btn0" data-a="game" data-v="wheel" aria-label="چرخ شانس">'+(S.wheel?wheelBannerSvg(S.wheel.prizes):"")+'</button>'+c}
 if(!c)c='<div class="card">'+empty("gamepad","فعلاً بازی فعالی نیست؛ به‌زودی.")+'</div>';
 return h+vBillboards()+c+'<div class="card soon">'+g3Coin()+'<div><b>به‌زودی بازی‌های بیشتر</b><small class="muted" style="display:block">بازی‌هایی که با سکهٔ 3G بازی می‌شوند در راه‌اند.</small></div></div><div class="brandline">'+I("brand")+'<span>3aghi Games</span></div>'}

/* ───── لابی و نتیجهٔ بازی‌های ۲ نفره ───── */
function vPvp(g){const st=S.pv[g],meta=PV_META[g];if(!st){pvStart();return pvTop(g)+skel(3)}
 pvEnsure();const m=st.me||{status:"idle"};
 if(!st.enabled&&m.status!=="playing"&&m.status!=="done")return pvTop(g)+'<div class="card">'+empty(meta.ic,"این بازی الان خاموش است.")+'</div>';
 if(m.status==="link")return vLinkWait(g,m);
 if(m.status==="queued")return pvTop(g)+'<div class="card" style="text-align:center;padding:26px"><div class="spin" style="margin:0 auto 12px"></div><b>در انتظار حریف…</b><small class="muted" style="display:block;margin:8px 0 14px">به‌محض اینکه نفر بعدی وارد شود وصل می‌شوی (حریف می‌تواند با گرام یا استارز آمده باشد). می‌توانی مینی‌اپ را پایین بیاوری و در تلگرام چت کنی؛ در صف می‌مانی (تا ۲ دقیقه بدون باز بودن مینی‌اپ).</small><button class="btn ghost" data-a="pvCancel">'+I("undo")+'لغو و بازگشت ورودی</button></div>';
 if(m.status==="playing")return ({duel:vBombPlay,tank:vTankPlay,chess:vChessPlay})[g](st,m);
 let h=pvTop(g);
 if(m.status==="done"&&S.pvAck[g]!==m.mid){const R=m.result;const pr=Object.keys(m.prize||{}).map(c=>'<b class="pc">'+CUR_IC(c)+fa(m.prize[c])+'</b>').join(" + ");const tx=Object.keys(m.tax||{}).filter(c=>Number(m.tax[c])>0).map(c=>fa(m.tax[c])+" "+CUR_IC(c)).join(" + ");
  const ttl=R==="win"?"بردی!":R==="draw"?"مساوی؛ ورودی برگشت":R==="burn"?"ورودی هر دو سوخت":"باختی";const ic=R==="win"?"trophy":R==="draw"?"swap":R==="burn"?"flame":"x-c";
  h+='<div class="card result '+R+'"><div class="ric">'+I(ic,"xl")+'</div><b style="font-size:20px">'+ttl+'</b>'+(R==="win"&&pr?'<div class="prize">'+pr+'</div>':'')+(R==="win"&&tx?'<small class="muted" style="display:block;margin-top:6px">مالیات: '+tx+'</small>':'')+(R==="burn"?'<small class="muted" style="display:block;margin-top:6px">ربات‌ها هر دو بازیکن را نابود کردند.</small>':'')+(m.reason?'<small class="muted" style="display:block;margin-top:6px">'+(REASON[m.reason]||"")+'</small>':'')+'<button class="btn sm" style="margin-top:12px" data-a="pvAgain" data-v="'+m.mid+'">'+I("refresh")+'بازی دوباره</button></div>'}
 const bal=st.bal||{},sy=st.sys||{},pr=sy.queue_on?(st.prices||{}):{};const btns=Object.keys(pr).map(c=>{const need=c==="ton"?Math.round(parseFloat(pr[c])*1e9):Number(pr[c]);const ok=(bal[c]||0)>=need;
  return '<button class="btn full" style="margin-bottom:8px" data-a="pvJoin" data-v="'+c+'"'+(ok?"":" disabled")+'>'+CUR_IC(c)+'ورود با '+fa(pr[c])+' '+CN[c]+(ok?"":" (موجودی کم است)")+'</button>'}).join("");
 const how={duel:"بمب بگذار، از شعله‌ها فرار کن و حریف را بترکان. آیتم‌ها را جمع کن: برد انفجار، بمب اضافه، سرعت، سپر و بمب نافذ. در ثانیه‌های آخر آرنا بسته می‌شود.",tank:"هر بازیکن یک تانک با ۳ جان و یک پایگاه دارد. حریف یا پایگاهش را نابود کن؛ مراقب تانک‌های ربات باش. اگر ربات‌ها هر دو بازیکن را نابود کنند ورودی هر دو می‌سوزد.",chess:"شطرنج استاندارد؛ هر بازیکن "+fa(Math.round(st.secs/60))+" دقیقه زمان دارد (+۳ ثانیه بعد هر حرکت). رنگ‌ها تصادفی است."}[g];
 h+='<div class="card"><small class="muted" style="display:block;margin-bottom:12px">'+how+'</small>'+(sy.queue_on?(btns||'<small class="muted">هیچ ارزی برای ورود تنظیم نشده.</small>'):'<small class="muted">حریف‌یابی خودکار فعلاً خاموش است؛ با «بازی با لینک» برای دوستت بازی بساز.</small>')+'<small class="muted" style="display:block;margin-top:6px">'+I("swap")+' بازیکنی که با گرام وارد می‌شود و بازیکنی که با استارز وارد می‌شود با هم بازی می‌کنند؛ برنده هر دو ارز را (منهای مالیات '+fa(st.tax)+'٪) می‌برد. مساوی = بازگشت ورودی'+(st.waiting?' · '+fa(st.waiting)+' نفر در انتظار':'')+'.</small></div>';
 return h+vLinkMake(st,g)}
function pvTop(g){const m=PV_META[g];return '<div class="flex" style="justify-content:space-between;margin:6px 0 10px"><b style="font-size:18px">'+I(m.ic)+' '+m.t+'</b><span class="brandtag">'+I("brand")+'3aghi</span></div>'}
Object.assign(ACT,{
 game:(v)=>{pvStop();S.game=v;if(PV_GAMES.indexOf(v)>=0)S.pv[v]=null;if(v==="crash")S.fun=null;PV_KEY="";render();window.scrollTo(0,0)},
 pvJoin:(v,b)=>run(b,async()=>{const r=await api("/api/mini/pvp/"+S.game+"/join",{cur:v});S.pvAck[S.game]=null;pvApply(S.game,r.state);pvEnsure();pvKick()}),
 pvCancel:(v,b)=>run(b,async()=>{const r=await api("/api/mini/pvp/"+S.game+"/cancel",{});toast("لغو شد؛ ورودی برگشت");pvApply(S.game,r.state)}),
 pvAgain:(v)=>{S.pvAck[S.game]=Number(v);render()},
 pvAdm:(v,b)=>run(b,async()=>{const [g,a]=v.split(":");const body={game:g,action:a};if(a==="set"){body.price_stars=fv("pa_"+g+"_ps");body.price_ton=fv("pa_"+g+"_pt");body.tax=fv("pa_"+g+"_tax");body.secs=fv("pa_"+g+"_secs")}if(a==="toggle")body.on=!(S.pvAdm&&S.pvAdm.games[g]&&S.pvAdm.games[g].enabled);const r=await api("/api/mini/admin/pvp",body);S.pvAdm=r;S.pvl=null;S._lfunh=0;toast("انجام شد");render()}),
 pvSys:(v,b)=>run(b,async()=>{const body={game:"sys",action:v};const A=S.pvAdm.sys;if(v==="set"){body.link_tax=fv("ps_tax");body.link_min_stars=fv("ps_ms");body.link_min_ton=fv("ps_mt")}if(v==="toggle_queue")body.on=!A.queue_on;if(v==="toggle_link")body.on=!A.link_on;const r=await api("/api/mini/admin/pvp",body);S.pvAdm=r;S.pvl=null;S._lfunh=0;toast("انجام شد");render()}),
 pvGate:(v,b)=>run(b,async()=>{const r=await api("/api/mini/admin/pvp",{game:"gate",channels:fv("pg_ch"),tag:fv("pg_tag")});S.pvAdm=r;S.pvl=null;S._lfunh=0;toast("ذخیره شد");render()})});

/* ───── مدیریت: تب «سرگرمی» ───── */
function vFunAdmin(){LOAD.funadm();const f=S.funadm;let h='<div class="card" style="margin-top:14px"><div class="row" style="padding-top:0"><b>'+I("burst")+' انفجار (با سکهٔ 3G)</b>'+(f?pillF(f.enabled?"روشن":"خاموش",f.enabled?"on":"off"):"")+'</div>';
 if(!f)return h+skel(2)+'</div>';
 h+='<small class="muted" style="display:block;margin-bottom:10px">بازی با سکهٔ 3G کاربران است (همان سکهٔ مأموریت‌ها).</small>'+
 '<div class="row"><span>دارندگان 3G</span><b>'+fa(f.players)+'</b></div><div class="row"><span>مجموع 3G کاربران</span><b>'+fa(f.circulation)+'</b></div>'+
 '<div class="field"><label>سقف شرط (3G)</label><input id="fa_max" inputmode="numeric" value="'+esc(f.max_bet)+'"></div>'+
 '<div class="field"><label>درصد سختی (۱ تا ۱۰۰)</label><input id="fa_diff" inputmode="numeric" value="'+esc(f.difficulty)+'"></div>'+
 '<small class="muted" style="display:block;margin-bottom:10px">یعنی کسی که می‌خواهد سکه‌اش دو برابر شود، چند درصد احتمال باخت دارد. ۵۰ = شانس برابر (سکه به‌طور میانگین نه زیاد می‌شود نه کم). بالای ۵۰ سکه‌ها کم می‌شوند؛ زیر ۵۰ سکهٔ تازه زیاد تولید می‌شود. از راند بعد اعمال می‌شود.</small>'+
 '<button class="btn full" data-a="funAdm" data-v="event">ذخیره و روشن کردن</button><div class="flex" style="margin-top:8px"><button class="btn sm ghost" data-a="funAdm" data-v="toggle">'+(f.enabled?"خاموش کردن":"روشن کردن")+'</button><button class="btn sm ghost" data-a="funReset">'+I("undo")+'پاک کردن راندها</button></div></div>';return h}
let _padm=0;
function vPvpAdmin(){const A=S.pvAdm;if(!A){if(!_padm){_padm=1;api("/api/mini/admin/pvp").then(r=>{S.pvAdm=r;_padm=0;render()}).catch(()=>{_padm=0})}return '<div class="card" style="margin-top:14px">'+skel(3)+'</div>'}
 return vPvpSys(A)+PV_GAMES.map(g=>{const f=A.games[g];if(!f)return"";const m=PV_META[g];const tx=["stars","ton"].filter(c=>Number(f.tax_total[c])>0).map(c=>fa(f.tax_total[c])+" "+CUR_IC(c)).join(" + ")||"۰";const P="pa_"+g+"_";
 return '<div class="card" style="margin-top:14px"><div class="row" style="padding-top:0"><b>'+I(m.ic)+' '+m.t+'</b>'+pillF(f.enabled?"روشن":"خاموش",f.enabled?"on":"off")+'</div>'+
 '<small class="muted" style="display:block;margin-bottom:8px">ورودی هر بازی را با هر دو ارز تنظیم کن (۰ = آن ارز غیرفعال). بازیکن گرام و بازیکن استارز با هم حریف می‌شوند و برنده هر دو ارز را منهای مالیات می‌برد؛ مالیات به حساب تو می‌رود.</small>'+
 '<div class="row"><span>بازی‌های انجام‌شده</span><b>'+fa(f.matches)+'</b></div><div class="row"><span>در صف / در حال بازی</span><b>'+fa(f.waiting)+' / '+fa(f.playing)+'</b></div>'+(g==="tank"?'<div class="row"><span>سوخته (ربات‌ها بردند)</span><b>'+fa(f.burned)+'</b></div>':'')+'<div class="row"><span>مجموع مالیات دریافتی</span><b>'+tx+'</b></div>'+
 '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:10px 0"><input id="'+P+'ps" inputmode="numeric" placeholder="ورودی استارز" value="'+esc(f.price_stars)+'"><input id="'+P+'pt" inputmode="decimal" placeholder="ورودی گرام (۰=غیرفعال)" value="'+esc(f.price_ton)+'"><input id="'+P+'tax" inputmode="decimal" placeholder="مالیات ٪" value="'+esc(f.tax)+'"><input id="'+P+'secs" inputmode="numeric" placeholder="'+esc(f.secs_label)+'" value="'+esc(f.secs)+'"></div>'+
 '<div class="flex"><button class="btn sm" data-a="pvAdm" data-v="'+g+':set">ذخیره</button><button class="btn sm ghost" data-a="pvAdm" data-v="'+g+':toggle">'+(f.enabled?"خاموش کردن":"روشن کردن")+'</button></div></div>'}).join("")}
function vPvpSys(A){const y=A.sys,gt=A.gate||{};const er=Object.keys(gt.errors||{});
 return '<div class="card" style="margin-top:14px"><div class="row" style="padding-top:0"><b>'+I("swap")+' حریف‌یابی عمومی و بازی با لینک</b></div>'+
 '<small class="muted" style="display:block;margin-bottom:8px">«حریف‌یابی عمومی» همان دکمهٔ ورود با قیمت هر بازی است. «بازی با لینک»: کاربر خودش ارز و مبلغ را تعیین می‌کند و لینک می‌دهد. وقتی بازیکن کم است حریف‌یابی را خاموش و فقط لینک را روشن بگذار. مالیات و حداقل مبلغ لینک جدا از مالیات بازی‌هاست.</small>'+
 '<div class="row"><span>حریف‌یابی عمومی</span>'+pillF(y.queue_on?"روشن":"خاموش",y.queue_on?"on":"off")+'<button class="btn sm ghost" data-a="pvSys" data-v="toggle_queue">'+(y.queue_on?"خاموش":"روشن")+'</button></div>'+
 '<div class="row"><span>بازی با لینک</span>'+pillF(y.link_on?"روشن":"خاموش",y.link_on?"on":"off")+'<button class="btn sm ghost" data-a="pvSys" data-v="toggle_link">'+(y.link_on?"خاموش":"روشن")+'</button></div>'+
 '<div class="row"><span>لینک‌های باز الان</span><b>'+fa(y.links_open)+'</b></div>'+
 '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin:10px 0"><input id="ps_tax" inputmode="decimal" placeholder="مالیات لینک ٪" value="'+esc(y.link_tax)+'"><input id="ps_ms" inputmode="numeric" placeholder="حداقل استارز" value="'+esc(y.link_min_stars)+'"><input id="ps_mt" inputmode="decimal" placeholder="حداقل گرام" value="'+esc(y.link_min_ton)+'"></div><button class="btn sm" data-a="pvSys" data-v="set">ذخیره</button></div>'+
 '<div class="card" style="margin-top:14px"><div class="row" style="padding-top:0"><b>'+I("shield-check")+' جوین اجباری و تگ</b>'+pillF((gt.channels||gt.tag)?"فعال":"بدون شرط",(gt.channels||gt.tag)?"on":"off")+'</div>'+
 '<small class="muted" style="display:block;margin-bottom:8px">کاربر برای ورود به کل بخش سرگرمی باید عضو کانال‌ها باشد و/یا تگ را در نام یا نام‌خانوادگی اکانتش بگذارد. هر کانال در یک خط: <b dir="ltr">@channel</b> (ربات کارخانه باید ادمین کانال باشد). هر کدام را خالی بگذاری آن شرط اعمال نمی‌شود. مالک شرط ندارد.</small>'+
 '<textarea id="pg_ch" rows="3" dir="ltr" placeholder="@channel1&#10;@channel2" style="width:100%;margin-bottom:6px">'+esc(gt.channels||"")+'</textarea><input id="pg_tag" dir="ltr" placeholder="@mr3gi (تگ لازم در نام)" value="'+esc(gt.tag||"")+'">'+
 (er.length?note("ربات نتوانست عضویت این کانال‌ها را بررسی کند (باید ادمین باشد)؛ فعلاً برای آن‌ها شرط اعمال نمی‌شود: "+er.map(esc).join("، "),1):"")+'<button class="btn sm" style="margin-top:8px" data-a="pvGate">ذخیره</button></div>'}
function vAdminFun(){return hero("سرگرمی","روشن/خاموش، قیمت ورودی (گرام و استارز) و مالیات هر بازی",false,"gamepad")+vWheelAdmin()+vPvpAdmin()+vPvpAi()+vFunAdmin()}
load();pvBoot();