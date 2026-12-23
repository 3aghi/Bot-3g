/* ───── چک‌ها (تب درآمد): فعال‌سازی، ساخت، لغو ───── */
LOAD.checks=()=>ensure("checks","/api/mini/checks");
const ckCond=c=>[c.channels.length?"عضویت "+fa(c.channels.length)+" کانال":"",c.cap?"کپچا":"",c.phone?"تأیید شماره":"",c.dev?"یک‌بار برای هر دستگاه":"",c.ipc?"کپچای IP":""].filter(Boolean).join(" · ")||"بدون شرط";
function ckPrize(c){return (c.act?'فعال‌سازی '+money(c.cur,c.act):"")+(c.act&&c.ref?" + ":"")+(c.ref?'دعوت '+money(c.cur,c.ref):"")}
function vChecks(){LOAD.checks();const k=S.checks;
let h=sec("چک‌ها (جایزهٔ فعال‌سازی و دعوت)","gift",'<a data-a="ckNew">ساخت چک</a>');
if(!k)return h+'<div class="card">'+skel(2)+'</div>';
const list=k.active||[],mine=(k.mine||[]).filter(x=>x.status==="active");
h+='<div class="card">'+(list.length?list.map(c=>'<button class="row" style="width:100%;text-align:right" data-a="ckView" data-v="'+c.id+'"><span>'+I("gift")+" #"+fa(c.id)+(c.free?" · رسمی":"")+'<br><small class="muted">'+ckPrize(c)+" · "+fa(c.left)+' باقی</small></span>'+(c.claimed?pillF("گرفتی","good"):"")+'</button>').join(""):empty("gift","فعلاً چک فعالی نیست."))+'</div>';
if(mine.length)h+='<div class="card" style="margin-top:10px"><b>چک‌های فعال من</b>'+mine.map(c=>'<button class="row" style="width:100%;text-align:right" data-a="ckView" data-v="'+c.id+'"><span>#'+fa(c.id)+" · "+fa(c.used)+"/"+fa(c.n)+'</span><small class="muted">'+ckPrize(c)+'</small></button>').join("")+'</div>';
return h}
function ckFind(id){const k=S.checks||{};return (k.active||[]).concat(k.mine||[]).find(x=>String(x.id)===String(id))}
function ckSheet(id){const c=ckFind(id);if(!c)return;const k=S.checks||{};
sheet("چک"+(c.title?" — "+esc(c.title):""),
'<div class="row"><span>جایزهٔ فعال‌سازی</span><b>'+(c.act?money(c.cur,c.act):"—")+'</b></div><div class="row"><span>جایزهٔ دعوت</span><b>'+(c.ref?money(c.cur,c.ref):"—")+'</b></div><div class="row"><span>ظرفیت</span><b>'+fa(c.used)+" از "+fa(c.n)+'</b></div><div class="row"><span>شرط‌ها</span><b style="font-size:12px">'+ckCond(c)+'</b></div>'+
(c.channels.length?c.channels.map(x=>'<div class="row"><span>'+I("link")+esc(x.title||"کانال")+'</span>'+(x.url?'<a data-a="gateOpen" data-v="'+esc(x.url)+'">باز کردن</a>':"")+'</div>').join(""):"")+
'<div class="flex" style="margin-top:12px">'+(!c.mine&&c.status==="active"&&c.left>0&&!c.claimed?'<button class="btn" data-a="ckClaim" data-v="'+c.id+'">'+I("gift")+'فعال‌سازی</button>':"")+((c.mine||c.claimed)&&c.status==="active"?'<button class="btn ghost" data-a="ckShare" data-v="'+c.id+'">'+I("share")+'لینک دعوت من</button>':"")+(c.mine&&c.status==="active"?'<button class="btn ghost" data-a="ckCancel" data-v="'+c.id+'">لغو و برگشت</button>':"")+'</div>'+
'<small class="muted" style="display:block;margin-top:8px">'+(c.claimed||c.mine?'هر کس با «لینک دعوت من» این چک را فعال کند، جایزهٔ دعوت به تو می‌رسد (لینک مخصوص همین چک است).':'بعد از فعال‌کردن این چک، لینک دعوت مخصوص همین چک را می‌گیری.')+'</small>')}
function ckNeedSheet(r){const c=r.check;let h=r.error?'<div class="note warn">'+I("warn")+'<div>'+esc(r.error)+'</div></div>':"";
const gk=(ok,t)=>'<span class="gk '+(ok?"ok":"no")+'">'+I(ok?"check-c":"x-c")+t+'</span>';
r.items.forEach(n=>{
if(n.k==="join")n.channels.forEach(x=>{h+='<div class="row">'+gk(x.joined,'عضو '+esc(x.title||"کانال"))+(x.joined?'':'<button class="btn sm" data-a="gateOpen" data-v="'+esc(x.url||"")+'">باز کردن</button>')+'</div>'});
else if(n.k==="phone")h+='<div class="row">'+gk(n.ok,"تأیید شماره")+(n.ok?"":'<button class="btn sm" data-a="ckPhone" data-v="'+c.id+'">ارسال شماره</button>')+'</div>';
else if(n.k==="ip")h+='<div class="row">'+gk(n.ok,"تأیید IP (یک شبکه = یک حساب)")+'</div>';
else if(n.k==="dev")h+='<div class="row">'+gk(n.ok,"تأیید دستگاه")+'</div>';
else if(n.k==="captcha"){h+='<div class="row">'+gk(n.ok,"سؤال ریاضی")+'</div>';if(n.q)h+='<div style="margin:10px 0 6px;font-weight:700;text-align:center" dir="ltr">'+esc(n.q)+'</div><div class="flex" style="gap:8px;justify-content:center">'+n.opts.map(o=>'<button class="btn sm" data-a="ckAns" data-v="'+c.id+":"+o+'">'+o+'</button>').join("")+'</div>';else if(!n.ok)h+='<small class="muted">بعد از انجام شرط‌های بالا سؤال می‌آید.</small>'}});
h+='<button class="btn full" style="margin-top:12px" data-a="ckClaim" data-v="'+c.id+'">'+I("refresh")+'بررسی دوباره</button>';
sheet("شرط‌های چک","<div>"+h+"</div>","هر شرطی که انجام شود ✅ می‌خورد")}
async function ckNet(){const u=S.checks&&S.checks.ip_url;if(!u)return;const t=await api("/api/mini/checks/ticket",{});let r;try{r=await fetch(u,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({ticket:t.ticket})})}catch(e){throw Error("اتصال به سرور تأیید شبکه برقرار نشد؛ فیلترشکن را روشن کن و دوباره امتحان کن.")}if(!r.ok)throw Error("ثبت شبکه ناموفق بود (کد "+r.status+"); مینی‌اپ را ببند و دوباره باز کن.")}
function bubble(t){const o=$(".bubble");if(o)o.remove();const d=document.createElement("div");d.className="bubble";d.innerHTML='<b>'+I("info")+' پول واقعی</b><div>'+t+'</div>';d.onclick=()=>d.remove();document.body.appendChild(d);setTimeout(()=>{try{d.remove()}catch(e){}},12000)}
async function ckDo(id,a){const c=ckFind(id);if(!c||c.ipc||c.dev){if(!c||c.ipc)await ckNet();await api("/api/mini/checks/verify",{id:Number(id),dev:devId()})}
const r=await api("/api/mini/checks/claim",{id:Number(id),a:a==null?undefined:a});
if(r.ok){closeSheet();S.checks=null;await reloadMe();toast("جایزه به کیف پولت اضافه شد: "+moneyT(r.cur,r.got));render();bubble(r.cur==="usd"?"این موجودی دلاری برای خرید محصولات دلاری است؛ قابل برداشت نیست.":"این مبلغ واقعی است؛ حتی اگر رایگان به دست آمده باشد ارزش واقعی دارد. برای برداشت به بخش «خانه ← برداشت» برو.");return}
ckNeedSheet(r)}
async function ckHash(){const m=/(?:^|[?&])ck=(\d+)/.exec(location.search||"");let id=m?Number(m[1]):0,explicit=!!id;
try{if(!S.checks)S.checks=await api("/api/mini/checks");if(!id){const p=await api("/api/mini/checks/pending");id=p&&p.id||0}if(!id)return;
await ckNet();await api("/api/mini/checks/verify",{id:id,dev:devId()});
sheet(I("check-c")+" تأیید شد","<div><p>تأیید IP و دستگاه برای این چک انجام شد.</p><p class=\"muted\">حالا به ربات برگرد و «بررسی دوباره» را بزن (حداکثر ۱۰ دقیقه بعد).</p><button class=\"btn full\" data-a=\"ckClose\">بستن مینی‌اپ و برگشت به ربات</button></div>")}catch(e){if(explicit)sheet(I("x-c")+" تأیید نشد","<div><p>"+esc(e.message)+"</p></div>")}}
function ckNewSheet(cur){cur=cur||(S._ckd&&S._ckd.cur)||"ton";const d=S._ckd||{},k=S.checks||{},b=k.balance||{};
const chk=(id,t,on)=>'<label class="row" style="cursor:pointer"><span>'+t+'</span><input id="'+id+'" type="checkbox" '+(on?"checked":"")+'></label>';
sheet(I("gift")+"ساخت چک",'<div class="chips" style="margin:8px 0">'+["ton","stars","usd"].map(c=>'<button class="chip '+(cur===c?"on":"")+'" data-a="ckcur" data-v="'+c+'">'+(c==="ton"?curI("ton")+"گرام":c==="stars"?curI("star")+"استارز":usdCoin()+" دلار")+'</button>').join("")+'</div>'+
'<small class="muted">موجودی آزاد: '+(cur==="ton"?money("ton",(b.ton||0)/1e9):cur==="usd"?money("usd",b.usd||0):money("stars",b.stars||0))+(k.is_owner?" · چک مالک رایگان است":" · مبلغ کل هنگام ساخت بلوکه می‌شود")+'</small>'+
'<div class="field"><label>تعداد نفرات</label><input id="f_n" type="number" inputmode="numeric" value="'+esc(d.n||"")+'" placeholder="100"></div>'+
'<div class="field"><label>جایزهٔ فعال‌سازی (هر نفر)</label><input id="f_act" type="number" inputmode="decimal" value="'+esc(d.act||"")+'" placeholder="'+(cur==="ton"?"0.01":cur==="usd"?"0.1":"1")+'"></div>'+
'<div class="field"><label>جایزهٔ دعوت (به دعوت‌کننده؛ خالی = بدون دعوت)</label><input id="f_ref" type="number" inputmode="decimal" value="'+esc(d.ref||"")+'" placeholder="'+(cur==="ton"?"0.03":cur==="usd"?"0.5":"3")+'"></div>'+
'<div class="field"><label>کانال‌ها (هر خط یکی، تا '+fa(k.max_ch||10)+'؛ ربات باید ادمین باشد)</label><textarea id="f_chs" rows="3" dir="ltr" placeholder="@channel">'+esc(d.chs||"")+'</textarea></div>'+
'<div class="field"><label>عنوان (اختیاری)</label><input id="f_ttl" maxlength="60" value="'+esc(d.ttl||"")+'"></div>'+
chk("f_cap","کپچا ریاضی",d.cap)+chk("f_phone","تأیید شماره",d.phone)+chk("f_dev","یک‌بار برای هر دستگاه",d.dev)+chk("f_ipc","کپچای IP (یک شبکه = یک حساب)",d.ipc)+chk("f_pub","نمایش در فهرست عمومی",d.pub!==false)+
'<small class="muted" style="display:block;margin:8px 0">اگر کسی بدون لینک دعوت فعال کند، سهم دعوتش به خودت برمی‌گردد؛ با لغو چک هم باقی‌مانده برمی‌گردد.</small><button class="btn full" data-a="ckCreate" data-v="'+cur+'">ساخت چک</button>')}
function ckGrab(cur){S._ckd={cur,n:fv("f_n"),act:fv("f_act"),ref:fv("f_ref"),chs:fv("f_chs"),ttl:fv("f_ttl"),cap:!!($("#f_cap")||{}).checked,phone:!!($("#f_phone")||{}).checked,dev:!!($("#f_dev")||{}).checked,ipc:!!($("#f_ipc")||{}).checked,pub:!!($("#f_pub")||{}).checked};return S._ckd}
Object.assign(ACT,{
ckNew:()=>{LOAD.checks();S._ckd=null;ckNewSheet("ton")},
ckcur:v=>{ckGrab(v);ckNewSheet(v)},
ckView:v=>ckSheet(v),
ckClaim:(v,b)=>run(b,()=>ckDo(v)),
ckAns:(v,b)=>run(b,()=>{const i=v.indexOf(":");return ckDo(v.slice(0,i),v.slice(i+1))}),
ckPhone:(v,b)=>run(b,async()=>{if(!tg||!tg.requestContact)throw Error("نسخهٔ تلگرام شما ارسال شماره را پشتیبانی نمی‌کند؛ در چت ربات شماره را بفرست.");await new Promise(res=>tg.requestContact(()=>res()));await new Promise(r=>setTimeout(r,1800));await ckDo(v)}),
ckShare:(v,b)=>run(b,async()=>{const r=await api("/api/mini/checks/link",{id:Number(v)});share(r.link,"با این لینک جایزهٔ چک بگیر")}),ckClose:()=>{try{tg.close()}catch(e){closeSheet()}},
ckCancel:(v,b)=>run(b,async()=>{const r=await api("/api/mini/checks/cancel",{id:Number(v)});closeSheet();S.checks=null;await reloadMe();toast(r.back?"لغو شد؛ "+money(r.cur,r.back)+" برگشت":"لغو شد");render()}),
ckCreate:(v,b)=>run(b,async()=>{const d=ckGrab(v);const r=await api("/api/mini/checks/create",{cur:v,n:d.n,act:d.act,ref:d.ref,channels:d.chs.split(/[\n,\s]+/).filter(Boolean),title:d.ttl,cap:d.cap,phone:d.phone,dev:d.dev,ipc:d.ipc,pub:d.pub});S._ckd=null;closeSheet();S.checks=null;await reloadMe();toast("چک ساخته شد");render();if(r.link)copy(r.link)})
});

const __load19=load;load=async function(){await __load19.apply(this,arguments);ckHash()};

/* ───── پیام به مدیر (پشتیبانی تیکتی) + کاربر مسدود/محدود ───── */
function tkSheet(){sheet(I("send")+"پیام به مدیر",'<div class="field"><label>مشکل یا درخواستت را بنویس (برای رفع محدودیت هم از اینجا پیام بده)</label><textarea id="f_tk" rows="5" maxlength="1000"></textarea></div><button class="btn full" data-a="tkSend">ارسال برای مدیر</button><small class="muted" style="display:block;margin-top:8px">پاسخ مدیر در همین ربات برایت فرستاده می‌شود.</small>')}
Object.assign(ACT,{tkOpen:()=>tkSheet(),tkSend:(v,b)=>run(b,async()=>{const t=fv("f_tk");if(t.trim().length<5)throw Error("پیام را کامل‌تر بنویس.");await api("/api/mini/ticket",{text:t});closeSheet();toast("پیامت برای مدیر فرستاده شد")})});
(function(){const a0=api;api=async function(){try{return await a0.apply(this,arguments)}catch(e){if(/حساب شما مسدود|دسترسی شما محدود/.test(e&&e.message||"")&&!S._tkShown){S._tkShown=1;setTimeout(tkSheet,400)}throw e}}})();
