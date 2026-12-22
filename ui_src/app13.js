/* ───── پروفایل شناور + چرخش روزانه ───── */
const WCOL=["#5b8cff","#8b5cf6","#e0436b","#f0a21b","#2dd4a0","#7a8499","#4aa3df","#c05cff","#394462","#ff7a45"];
const WSTATUS={ready:["آماده","good"],expired:["منقضی شد","off"],used:["استفاده شد","off"],pending:["در انتظار ارسال","warn"],delivered:["تحویل شد","good"]};
function wheelOn(){return !!(S.me&&S.me.features&&S.me.features.wheel)}
LOAD.wheel=()=>ensure("wheel","/api/mini/wheel");
function updProf(){const b=document.getElementById("profBtn");if(!b||!S.me)return;const me=S.me,w=me.wallet||{ton:0,stars:0};
let ph="";try{ph=tg&&tg.initDataUnsafe&&tg.initDataUnsafe.user&&tg.initDataUnsafe.user.photo_url||""}catch(e){}
const ch=esc(String(me.first_name||"؟").trim().slice(0,1)||"؟");
b.hidden=false;b.innerHTML='<span class="pav"'+(ph?' style="background-image:url('+esc(ph)+')"':"")+'>'+(ph?"":ch)+'</span>'+(USDM()?'<span class="pbal"><b>'+usdF(Number(w.stars||0)/100)+'</b>'+(Number(w.ton)>0?'<b>'+I("ton","c-ton")+tonF(w.ton)+'</b>':'')+'</span>':'<span class="pbal"><b>'+I("ton","c-ton")+tonF(w.ton)+'</b><b>'+I("star","c-stars")+starF(w.stars)+'</b></span>')}
function profileSheet(){const me=S.me;if(!me)return;
const draw=()=>{const wl=S.wheel||{items:[],star_progress:0};const w=me.wallet||{history:[]};
let h='<div class="pfhead"><span class="pav big"></span><div><b>'+esc(me.first_name||"کاربر")+'</b><small class="muted" style="display:block">'+(me.username?"@"+esc(me.username)+" · ":"")+'<span dir="ltr">'+esc(me.id)+'</span></small></div></div>'+balBoxes()+
'<div class="actions" style="margin:12px 0"><button class="act" data-a="pfGo" data-v="dep">'+I("down")+'شارژ</button>'+(USDM()?((S.me&&S.me.wallet&&Number(S.me.wallet.ton)>0)?'<button class="act" data-a="pfGo" data-v="wd">'+I("up")+'برداشت TON</button>':''):'<button class="act" data-a="pfGo" data-v="xfer">'+I("swap")+'انتقال</button><button class="act" data-a="pfGo" data-v="wd">'+I("up")+'برداشت</button>')+'</div>';
h+=sec("جایزه‌های من","gift")+'<div class="card">'+((wl.items||[]).map(it=>{const st=WSTATUS[it.status]||[it.status,"off"];const left=it.kind==="coupon"&&it.status==="ready"?Math.max(0,it.exp-Math.floor(Date.now()/1000)):0;
return '<div class="row"><span>'+esc(it.label)+(it.code?'<br><b dir="ltr" style="font-size:12px">'+esc(it.code)+'</b>'+(left?'<small class="muted"> · '+fa(Math.max(1,Math.ceil(left/3600)))+' ساعت اعتبار</small>':""):"")+'</span><span style="display:flex;gap:6px;align-items:center">'+(it.code&&it.status==="ready"?'<button class="btn sm ghost" data-a="copyv" data-v="'+esc(it.code)+'">'+I("copy")+'</button>':"")+(it.kind==="self1d"&&it.status==="ready"?'<button class="btn sm" data-a="wheelUse" data-v="'+it.id+'">فعال‌سازی</button>':pillF(st[0],st[1]))+'</span></div>'}).join("")||empty("gift","هنوز جایزه‌ای نگرفته‌ای."))+
(wl.star_progress>0?'<small class="muted" style="display:block;margin-top:8px">بخش کسریِ استارز (از چرخش): '+wl.star_progress.toFixed(8).replace(/0+$/,"").replace(/\.$/,"")+' — در موجودی استارزت هم دیده می‌شود.</small>':"")+'</div>';
h+='<button class="btn ghost full" style="margin:12px 0 0" data-a="langOpen">🌐 زبان · Language · Язык: '+(LANGS.find(x=>x[0]===lang())||LANGS[0])[1]+'</button>';
h+=sec("دعوت دوستان","users")+'<div class="card"><div class="row"><span>زیرمجموعه‌ها</span><b>'+fa(me.ref_count)+'</b></div><div class="flex" style="margin-top:8px"><button class="btn sm" data-a="copyRef">'+I("copy")+'کپی لینک</button><button class="btn sm ghost" data-a="shareRef">'+I("share")+'اشتراک</button></div></div>';
h+=sec("تراکنش‌ها","list")+'<div class="card">'+((w.history||[]).map(txRow).join("")||empty("receipt","هنوز تراکنشی نداری."))+'</div><button class="btn ghost full" style="margin-top:10px" data-a="pfGo" data-v="all">همهٔ تراکنش‌ها و برداشت‌ها</button>';
sheet("پروفایل",h);
let ph="";try{ph=tg&&tg.initDataUnsafe&&tg.initDataUnsafe.user&&tg.initDataUnsafe.user.photo_url||""}catch(e){}
const pv=document.querySelector(".pav.big");if(pv){if(ph)pv.style.backgroundImage="url("+ph+")";else pv.textContent=String(me.first_name||"؟").trim().slice(0,1)||"؟"}};
draw();api("/api/mini/wheel").then(r=>{S.wheel=r;if(document.querySelector(".pfhead"))draw()}).catch(()=>{})}
function wLeft(){const w=S.wheel;if(!w||!w.next_at)return 0;return Math.max(0,w.next_at-w.now-Math.floor((Date.now()-(S._wt||Date.now()))/1000))}
function hms(s){const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return fa(h)+" ساعت و "+fa(m)+" دقیقه"}
function wheelDisc(P){return '<div class="wheelbox"><div class="wptr"></div>'+wheelSvg(P,"w",S._wrot||0)+'</div>'}
function vWheel(){LOAD.wheel();const w=S.wheel;let h="";
if(!w)return h+skel(3);
if(!w.enabled)return h+'<div class="card">'+empty("gift","چرخش روزانه فعلاً خاموش است.")+'</div>';
const c=w.cond,left=wLeft();let ok=true,rows="";
const row=(done,txt,btn)=>{if(!done)ok=false;return '<div class="row"><span>'+I(done?"check-c":"x-c")+" "+txt+'</span>'+(done?"":(btn||""))+'</div>'};
if(c.share.need)rows+=row(c.share.ok,"بنر را "+fa(c.share.n)+" بار بفرست ("+fa(c.share.have)+" از "+fa(c.share.n)+")",'<button class="btn sm" data-a="wheelShare">ارسال بنر</button>');
if(c.invites.need>0)rows+=row(c.invites.ok,"دعوت "+fa(c.invites.need)+" نفر با لینکت ("+fa(c.invites.have)+" از "+fa(c.invites.need)+")",'<button class="btn sm ghost" data-a="wheelShare">ارسال بنر</button>');
if(c.channel.need)rows+=row(c.channel.ok,c.channel.unknown?"عضویت در کانال (بررسی ممکن نیست؛ به مالک خبر بده)":"عضویت در کانال",'<span style="display:flex;gap:6px"><button class="btn sm ghost" data-a="openLink" data-v="'+esc(c.channel.url)+'">باز کردن</button><button class="btn sm" data-a="wheelRefresh">بررسی</button></span>');
const todo=[];if(c.share.need&&!c.share.ok)todo.push(fa(c.share.n-c.share.have)+" ارسال بنر");if(c.invites.need>0&&!c.invites.ok)todo.push(fa(c.invites.need-c.invites.have)+" دعوت");if(c.channel.need&&!c.channel.ok)todo.push("عضویت در کانال");
const free=w.bonus>0;if(free)ok=true;
h+=wheelDisc(w.prizes)+'<div class="card" style="margin-top:14px">'+(free?'<div class="row"><span>'+I("refresh")+' چرخش دوباره‌ات آماده است (بدون شرط)</span></div>':(left>0?'<div class="row"><span>'+I("clock")+' چرخش بعدی: '+hms(left)+' دیگر</span></div>':"")+rows)+
'<button class="btn full" id="wSpin" style="margin-top:10px" data-a="wheelSpin"'+((free||(ok&&left<=0))?"":" disabled")+'>'+I("gift")+(free?"چرخش دوباره":"بچرخان")+'</button>'+
(free?"":'<div class="row" style="margin-top:8px"><span>'+(todo.length?I("list")+" کارهای مانده: <b>"+todo.join(" + ")+"</b>":I("check-c")+" همهٔ شرط‌ها انجام شده")+'</span><button class="btn sm ghost" data-a="wheelRefresh">'+I("refresh")+' به‌روزرسانی</button></div>')+
(c.share.need&&!free?'<small class="muted" style="display:block;margin-top:8px">هر بار که بنر را بفرستی (به هر چند گفتگو) یک ارسال حساب می‌شود؛ تلگرام تعداد گفتگوها را نمی‌گوید. اگر بعد از ارسال شمارش عوض نشد، «به‌روزرسانی» را بزن.</small>':"")+'</div>';
h+=sec("جایزه‌های چرخش","trophy")+'<div class="pgrid">'+w.prizes.map(p=>'<div class="pcell"><span class="pem">'+WEMO[p.id]+'</span><b>'+esc(p.label)+'</b></div>').join("")+'</div><small class="muted" style="display:block;margin-top:8px">جایزه‌هایی که می‌بری در پروفایلت (بالا-چپ) ذخیره می‌شود. استارز چرخش تا ۸ رقم اعشار به موجودی استارزت اضافه می‌شود؛ کد تخفیف ۰٫۵ تون فقط موقع ساخت ربات با پرداخت تون کم می‌شود.</small>';
return h}
function wheelAnim(prize){const w=S.wheel,i=w.prizes.findIndex(p=>p.id===prize.id),n=w.prizes.length,seg=360/n;const el=document.getElementById("wDisc");if(!el)return;
const base=Math.ceil((S._wrot||0)/360)*360;S._wrot=base+360*6+(360-(i*seg+seg/2));el.style.transition="transform 4.2s cubic-bezier(.12,.7,.15,1)";el.style.transform="rotate("+S._wrot+"deg)"}
function vWheelAdmin(){if(!S.wadm){if(!S._lwadm){S._lwadm=1;api("/api/mini/admin/wheel").then(r=>{S.wadm=r;S._lwadm=0;render()}).catch(()=>{S._lwadm=0})}return '<div class="card" style="margin-top:14px">'+skel(3)+'</div>'}
const a=S.wadm;
return '<div class="card" style="margin-top:14px"><div class="row" style="padding-top:0"><b>'+I("gift")+' چرخش روزانه</b>'+pillF(a.on?"روشن":"خاموش",a.on?"on":"off")+'</div>'+
'<small class="muted" style="display:block;margin-bottom:8px">شرط‌ها (هرکدام جداگانه روشن/خاموش): ارسال بنر (تعداد دلخواه؛ تلگرام تعداد گیرندگان را نمی‌دهد و هر ارسال یک بار شمرده می‌شود)، زیرمجموعه‌گیری با لینک، عضویت در کانال (ربات کارخانه باید ادمین کانال باشد).</small>'+
'<div class="row"><span>شرط ارسال بنر</span><select id="wa_sh"><option value="1"'+(a.share?" selected":"")+'>لازم</option><option value="0"'+(a.share?"":" selected")+'>نه</option></select></div>'+
'<div class="row"><span>تعداد ارسال بنر</span><input id="wa_sn" inputmode="numeric" value="'+esc(a.share_n)+'" style="width:80px"></div>'+
'<div class="row"><span>شرط زیرمجموعه‌گیری (ورود با لینک)</span><select id="wa_ref"><option value="1"'+(a.ref?" selected":"")+'>لازم</option><option value="0"'+(a.ref?"":" selected")+'>نه</option></select></div>'+
'<div class="row"><span>تعداد دعوت لازم</span><input id="wa_inv" inputmode="numeric" value="'+esc(a.invites)+'" style="width:80px"></div>'+
'<div class="row"><span>کانال اجباری</span><input id="wa_ch" dir="ltr" placeholder="@channel" value="'+esc(a.channel||"")+'" style="width:160px"></div>'+
'<div class="row"><span>چرخش‌های انجام‌شده</span><b>'+fa(a.spins)+'</b></div>'+
(a.pending.length?'<div style="margin-top:8px"><b>گیفت تدی در انتظار ارسال</b>'+a.pending.map(p=>'<div class="row"><span dir="ltr">'+esc(p.user_id)+'</span><button class="btn sm" data-a="wheelDeliver" data-v="'+p.id+'">تحویل شد</button></div>').join("")+'</div>':"")+
'<div class="flex" style="margin-top:10px"><button class="btn sm" data-a="wheelAdm" data-v="set">ذخیره</button><button class="btn sm ghost" data-a="wheelAdm" data-v="toggle">'+(a.on?"خاموش کردن":"روشن کردن")+'</button></div></div>'}
Object.assign(ACT,{
profile:()=>profileSheet(),
pfGo:(v,b)=>{closeSheet();if(v==="all"){ACT.tab("home");return}if(v==="dep"||v==="xfer"||v==="wd")ACT[v]()},
wheelRefresh:(v,b)=>run(b,async()=>{S.wheel=await api("/api/mini/wheel");S._wt=Date.now();render();const c=S.wheel.cond,t=[];if(c.share.need&&!c.share.ok)t.push(fa(c.share.n-c.share.have)+" ارسال بنر");if(c.invites.need>0&&!c.invites.ok)t.push(fa(c.invites.need-c.invites.have)+" دعوت");if(c.channel.need&&!c.channel.ok)t.push("عضویت در کانال");toast(t.length?"مانده: "+t.join(" + "):"همهٔ شرط‌ها انجام شده")}),
wheelShare:(v,b)=>run(b,async()=>{const mark=async()=>{const r=await api("/api/mini/wheel/shared",{});if(S.wheel&&r&&r.need!=null){const sh=S.wheel.cond.share;sh.have=r.have;sh.done=sh.ok=r.left<=0}toast(r&&r.left>0?"ارسال شمرده شد؛ "+fa(r.left)+" ارسال دیگر مانده":"شرط ارسال کامل شد");try{S.wheel=await api("/api/mini/wheel");S._wt=Date.now()}catch(e){}render()};
if(S._shBusy&&Date.now()-S._shBusy<20000)return toast("پنجرهٔ ارسال باز است؛ همان را کامل کن");
let r=null;try{r=await api("/api/mini/wheel/share",{})}catch(e){}
if(r&&r.why)toast("بنر ساخته نشد: "+r.why);
const link=(r&&r.link)||S.me.ref_link,cap="🎡 چرخ شانس ساقی: هر ۲۴ ساعت یک بار بچرخان و جایزه ببر";
const fallback=async()=>{share(link,cap);setTimeout(()=>ask("لینک را فرستادی؟ (برای شمارش)",()=>mark().catch(()=>{})),4000)};
if(r&&r.prepared_id&&tg&&tg.shareMessage){
let done=false,t=null;const fin=ok=>{if(done)return;done=true;clearTimeout(t);S._shBusy=0;if(ok)mark().catch(()=>{});else toast("ارسال انجام نشد")};
try{S._shBusy=Date.now();tg.shareMessage(r.prepared_id,ok=>fin(!!ok));
t=setTimeout(()=>{if(done)return;done=true;S._shBusy=0;ask("بنر را فرستادی؟ (تلگرام تأیید ارسال را نداد)",()=>mark().catch(()=>{}))},25000)}
catch(e){S._shBusy=0;await fallback()}}
else await fallback()}),
wheelSpin:(v,b)=>run(b,async()=>{const r=await api("/api/mini/wheel/spin",{});wheelAnim(r.prize);await new Promise(x=>setTimeout(x,4400));
sheet("نتیجهٔ چرخش",'<div style="text-align:center;padding:10px 0"><div style="font-size:64px">'+r.prize.emoji+'</div><h3>'+esc(r.prize.label)+'</h3><p class="muted">'+esc(r.note||"")+'</p>'+(r.code?'<div class="row"><b dir="ltr">'+esc(r.code)+'</b><button class="btn sm" data-a="copyv" data-v="'+esc(r.code)+'">'+I("copy")+'کپی</button></div>':"")+'<button class="btn full" style="margin-top:12px" data-a="bg">باشه</button></div>');
S.wheel=await api("/api/mini/wheel");S._wt=Date.now();await reloadMe();render()}),
wheelUse:(v,b)=>ask("یک روز سلف پرو مکس همین الان فعال شود؟",()=>run(b,async()=>{await api("/api/mini/wheel/use",{id:Number(v)});toast("فعال شد");S.wheel=await api("/api/mini/wheel");profileSheet()})),
wheelAdm:(v,b)=>run(b,async()=>{const body={action:v};if(v==="set"){body.invites=Number(fv("wa_inv"));body.channel=fv("wa_ch");body.share=fv("wa_sh")==="1";body.share_n=Number(fv("wa_sn"));body.ref=fv("wa_ref")==="1"}if(v==="toggle")body.on=!(S.wadm&&S.wadm.on);S.wadm=await api("/api/mini/admin/wheel",body);S.wheel=null;await reloadMe();toast("انجام شد");render()}),
wheelDeliver:(v,b)=>run(b,async()=>{S.wadm=await api("/api/mini/admin/wheel",{action:"deliver",id:Number(v)});render()})
});
