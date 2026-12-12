/* ───── قفل ورود (تگ، جوین، کپچا، شماره، دستگاه) ───── */
function devId(){let d="";try{d=localStorage.getItem("sg_dev")||""}catch(e){}if(!/^[A-Za-z0-9_-]{8,64}$/.test(d)){try{const a=new Uint8Array(12);crypto.getRandomValues(a);d=[...a].map(x=>x.toString(16).padStart(2,"0")).join("")}catch(e){d=String(Date.now())+Math.random().toString(16).slice(2,8)}try{localStorage.setItem("sg_dev",d)}catch(e){}}return d}
async function gateLoad(force){try{S.gt=await api("/api/mini/gate?dev="+devId()+(force?"&force=1":""))}catch(e){S.gt=null}return S.gt}
function gateBlock(tab){const g=S.gt;if(!g||!g.on||!g.tabs||!g.tabs[tab]||!g.tabs[tab].on||g.tabs[tab].ok)return false;openGate();return true}
async function gateCap(){try{S.gc=await api("/api/mini/gate/captcha")}catch(e){S.gc=null}}
function openGate(){const g=S.gt;if(!g||!g.need||!g.need.length){closeSheet();return}
const has=k=>g.need.some(n=>n.k===k);let h='';
g.need.forEach(n=>{
if(n.k==="tag")h+='<div class="row"><span class="gk no">'+I("x-c")+'تگ <b dir="ltr">'+esc(n.text)+'</b> در نام</span></div><small class="muted" style="display:block;margin:6px 0 10px">تلگرام ← تنظیمات ← ویرایش پروفایل ← در «نام» یا «نام خانوادگی» این عبارت را اضافه کن.</small>';
else if(n.k==="join")n.channels.forEach(c=>{h+='<div class="row"><span class="gk '+(c.joined?"ok":"no")+'">'+I(c.joined?"check-c":"x-c")+'عضو '+esc(c.title||"کانال")+'</span>'+(c.joined?'':'<button class="btn sm" data-a="gateOpen" data-v="'+esc(c.url||"")+'">'+I("link")+'عضو شو</button>')+'</div>'});
else if(n.k==="phone")h+='<div class="row"><span class="gk no">'+I("x-c")+'تأیید شماره'+(n.ir?' (ایران)':'')+'</span><button class="btn sm" data-a="gtPhone">ارسال شماره</button></div>';
});
if(has("captcha")||has("device")){const c=S.gc;h+='<div class="row"><span class="gk no">'+I("x-c")+(has("device")&&!has("captcha")?'تأیید این دستگاه':'کپچا')+'</span></div>';
if(c){h+='<div style="margin:8px 0;font-weight:700;text-align:center" dir="ltr">'+esc(c.q)+'</div><div class="flex" style="gap:8px;justify-content:center">'+c.opts.map(o=>'<button class="btn sm" data-a="gtAns" data-v="'+o+'">'+o+'</button>').join("")+'</div>'}else{h+='<button class="btn sm" data-a="gtCap">دریافت سؤال</button>'}}
h+='<button class="btn full" style="margin-top:12px" data-a="gtCheck">'+I("refresh")+'بررسی دوباره</button>';
sheet(I("lock")||"🔐","<div>"+h+"</div>","برای ادامه این شرط‌ها را کامل کن");
if((has("captcha")||has("device"))&&!S.gc)gateCap().then(()=>{if(S.gt&&S.gt.need&&S.gt.need.length)openGate()})}
Object.assign(ACT,{
gtCheck:(v,b)=>run(b,async()=>{await gateLoad(true);if(S.gt&&S.gt.need&&S.gt.need.length)openGate();else{closeSheet();toast("تأیید شد");S.fun=null;render()}}),
gtCap:(v,b)=>run(b,async()=>{await gateCap();openGate()}),
gtAns:(v,b)=>run(b,async()=>{const r=await api("/api/mini/gate/answer",{a:v,dev:devId()});if(!r.ok){S.gc=r.captcha||null;toast(r.error||"جواب درست نبود",1);openGate();return}S.gc=null;await gateLoad(true);if(S.gt&&S.gt.need&&S.gt.need.length)openGate();else{closeSheet();toast("تأیید شد");render()}}),
gtPhone:(v,b)=>run(b,async()=>{if(!tg||!tg.requestContact)throw Error("نسخهٔ تلگرام شما ارسال شماره را پشتیبانی نمی‌کند؛ تلگرام را به‌روز کن یا در چت ربات شماره را بفرست.");await new Promise(res=>tg.requestContact(()=>res()));await new Promise(r=>setTimeout(r,1800));await gateLoad(true);if(S.gt&&S.gt.need&&S.gt.need.length)openGate();else{closeSheet();toast("تأیید شد");render()}})});
const __api0=api;api=function(p,b){return __api0(p,b).catch(e=>{if(e&&/^GATE:/.test(e.message||"")){gateLoad(true).then(()=>openGate());e=Error("اول شرط‌های ورود را کامل کن")}throw e})};
