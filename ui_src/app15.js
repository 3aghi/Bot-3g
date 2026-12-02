/* ───── بازار بوست ───── */
LOAD.boost=()=>ensure("boost","/api/mini/boost");
const BDAYS=[1,7,15,30];
function boostOn(){return !!(S.boost&&S.boost.enabled)}
function bqSave(){if(!S.bq)S.bq={days:7,cur:"ton",qty:10,chat:""};const q=document.getElementById("bq_qty"),c=document.getElementById("bq_chat");if(q)S.bq.qty=q.value;if(c)S.bq.chat=c.value}
function bqQuote(){const b=S.boost,s=S.bq,f=b.folders.find(x=>x.days===s.days),p=f&&f[s.cur];if(!p)return null;const q=Math.max(1,Math.min(100,parseInt(String(s.qty).replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d)),10)||0));
const base=p.price*q,tax=s.cur==="stars"?Math.ceil(base*p.tax/100):base*p.tax/100;return{q,base,tax,total:base+tax,p}}
function vBoostCard(){LOAD.boost();if(!boostOn())return"";return '<button class="card gcard" style="width:100%;text-align:right" data-a="boostBuy"><div class="gbody"><b>'+I("rocket")+' خرید بوست کانال</b><small class="muted" style="display:block">۱، ۷، ۱۵ و ۳۰ روزه؛ بوست از کاربران پرمیوم تأمین می‌شود</small></div></button>'}
function bqBox(q){const c=S.bq.cur;return '<div class="row"><span>قیمت هر بوست</span><b>'+rw(c,q.p.price)+'</b></div>'+(q.p.tax?'<div class="row"><span>مالیات ('+fa(q.p.tax)+'٪)</span><b>'+rw(c,q.tax)+'</b></div>':'')+'<div class="row"><span>مبلغ نهایی</span><b>'+rw(c,q.total)+'</b></div>'}
document.addEventListener("input",e=>{if(e.target&&e.target.id==="bq_qty"){bqSave();const q=bqQuote(),bx=document.getElementById("bq_box");if(q&&bx)bx.innerHTML=bqBox(q)}});
function boostSheet(){bqSave();const b=S.boost,s=S.bq,q=bqQuote();
let h='<small class="muted" style="display:block;margin-bottom:8px">بوست‌ها را کاربران پرمیوم تلگرام می‌زنند و تا پایان مدتِ قرارداد نگه می‌دارند. قبل از سفارش ربات کارخانه را ادمین کانالت کن. پولت همان لحظه کم می‌شود؛ اگر سفارش تا ۷ روز پر نشود یا بوستی زودتر برداشته شود و جایش پر نشود، سهمِ پرنشده برمی‌گردد.</small>'+
chips(BDAYS.map(d=>[d,fa(d)+" روزه"]),s.days,"bqDays")+'<div style="height:8px"></div>'+seg([["ton","تون","ton"],["stars","استارز","star"]],s.cur,"bqCur")+
'<div class="field" style="margin-top:8px"><label>کانال یا گروه عمومی (@name)</label><input id="bq_chat" dir="ltr" placeholder="@mychannel" value="'+esc(s.chat)+'"></div><div class="field"><label>تعداد بوست</label><input id="bq_qty" inputmode="numeric" value="'+esc(s.qty)+'"></div>';
if(!q)h+='<div class="card muted">این پوشه با این ارز قیمت ندارد.</div>';
else h+='<div class="card" id="bq_box">'+bqBox(q)+'</div><button class="btn full" style="margin-top:10px" data-a="bqPay">'+I("rocket")+'پرداخت و ثبت سفارش</button>';
const mine=b.mine.filter(o=>o.status==="open"||o.filled>0);
if(mine.length)h+=sec("سفارش‌های بوست من","list")+'<div class="card">'+mine.map(o=>'<div class="row"><span>'+esc(o.chat)+' · '+fa(o.days)+' روزه<br><small class="muted">'+fa(o.filled)+' از '+fa(o.qty)+' بوست ثبت شده'+(o.status==="open"?"":" · بسته")+'</small></span>'+(o.status==="open"?'<button class="btn sm ghost" data-a="bqCancel" data-v="'+o.id+'">لغو و بازگشت باقی‌مانده</button>':"")+'</div>').join("")+'</div>';
sheet("خرید بوست کانال",h)}
function vBoostEarn(){LOAD.boost();const b=S.boost;if(!b||!b.enabled)return"";
let h=sec("درآمد بوست (کاربران پرمیوم)","rocket")+'<div class="card"><small class="muted" style="display:block;margin-bottom:8px">اول با «لینک بوست» به کانال بوست بزن، بعد «ثبت» را بزن. پاداش بعد از پایان مدت قرارداد و فقط اگر بوستت مانده باشد به کیف پولت می‌آید؛ اگر زودتر برداری پولی نمی‌آید.</small>';
h+=(b.open.map(o=>'<div class="row"><span>'+esc(o.chat)+' · '+fa(o.days)+' روزه<br><small class="muted">پاداش '+rw(o.cur,o.payout)+' · '+fa(o.left)+' جای خالی</small></span><span class="flex"><button class="btn sm ghost" data-a="openLink" data-v="'+esc(o.link)+'">لینک بوست</button><button class="btn sm" data-a="bqClaim" data-v="'+o.id+'">ثبت</button></span></div>').join("")||'<div class="muted">فعلاً سفارش بازی نیست.</div>')+'</div>';
if(b.slots.length)h+='<div class="card" style="margin-top:10px"><b>قراردادهای من</b>'+b.slots.map(s=>{const st=s.status==="paid"?pillF("پرداخت شد","good"):s.status==="broken"?pillF("شکسته شد","bad"):pillF(Math.max(0,Math.ceil((s.ends-b.now)/86400))+" روز دیگر","warn");return '<div class="row"><span>'+esc(s.chat)+' · '+rw(s.cur,s.payout)+'</span>'+st+'</div>'}).join("")+'</div>';
return h}
function vBoostAdmin(){if(!S.badm){if(!S._lbadm){S._lbadm=1;api("/api/mini/admin/boost").then(r=>{S.badm=r;S._lbadm=0;render()}).catch(()=>{S._lbadm=0})}return '<div class="card" style="margin-top:14px">'+skel(3)+'</div>'}
const a=S.badm;
return '<div class="card" style="margin-top:14px"><div class="row" style="padding-top:0"><b>'+I("rocket")+' بازار بوست</b>'+pillF(a.on?"روشن":"خاموش",a.on?"on":"off")+'</div><small class="muted" style="display:block;margin-bottom:8px">قیمت هر بوست و مالیات (٪) را برای هر پوشه و هر ارز جدا بگذار؛ قیمت خالی = آن پوشه/ارز بسته است. کمیسیون از قیمت هر بوست کم می‌شود و بقیه به بوست‌زننده می‌رسد (مثلاً ۱۰ بوست = ۵ تون، کمیسیون ۱۰٪ ⇒ ۰٫۵ تون برای تو). مالیات روی مبلغ خریدار اضافه می‌شود و برای توست. استارز فقط صحیح است.</small>'+
'<div class="row"><span>کمیسیون ٪</span><input id="ba_comm" inputmode="decimal" value="'+esc(a.comm)+'" style="width:80px"></div>'+
a.folders.map(f=>'<div style="margin-top:10px"><b>'+fa(f.days)+' روزه</b><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:4px"><input id="ba_'+f.days+'_tp" dir="ltr" inputmode="decimal" placeholder="قیمت تون" value="'+esc(f.ton?f.ton.price:"")+'"><input id="ba_'+f.days+'_tt" inputmode="decimal" placeholder="مالیات تون ٪" value="'+esc(f.ton?f.ton.tax:"")+'"><input id="ba_'+f.days+'_sp" dir="ltr" inputmode="numeric" placeholder="قیمت استارز" value="'+esc(f.stars?f.stars.price:"")+'"><input id="ba_'+f.days+'_st" inputmode="decimal" placeholder="مالیات استارز ٪" value="'+esc(f.stars?f.stars.tax:"")+'"></div></div>').join("")+
'<div class="row" style="margin-top:10px"><span>سفارش‌ها / فعال / پرداخت‌شده / شکسته</span><b>'+fa(a.stats.orders)+' / '+fa(a.stats.active)+' / '+fa(a.stats.paid)+' / '+fa(a.stats.broken)+'</b></div>'+
'<div class="flex" style="margin-top:10px"><button class="btn sm" data-a="boostAdm" data-v="set">ذخیره</button><button class="btn sm ghost" data-a="boostAdm" data-v="toggle">'+(a.on?"خاموش کردن":"روشن کردن")+'</button></div></div>'}
Object.assign(ACT,{
boostBuy:()=>{if(!S.bq)S.bq={days:7,cur:"ton",qty:10,chat:""};boostSheet()},
bqDays:v=>{bqSave();S.bq.days=Number(v);boostSheet()},bqCur:v=>{bqSave();S.bq.cur=v;boostSheet()},
bqPay:(v,b)=>{bqSave();const q=bqQuote();if(!q)return;ask("پرداخت "+rw(S.bq.cur,q.total)+" برای "+fa(q.q)+" بوست "+fa(S.bq.days)+" روزه؟",()=>run(b,async()=>{await api("/api/mini/boost/order",{chat:S.bq.chat,days:S.bq.days,qty:q.q,cur:S.bq.cur});S.boost=await api("/api/mini/boost");await reloadMe();toast("سفارش ثبت شد");boostSheet()}))},
bqCancel:(v,b)=>run(b,async()=>{const r=await api("/api/mini/boost/cancel",{id:Number(v)});S.boost=await api("/api/mini/boost");await reloadMe();toast("برگشت: "+rw(r.cur,r.refunded));boostSheet()}),
bqClaim:(v,b)=>run(b,async()=>{await api("/api/mini/boost/claim",{id:Number(v)});S.boost=await api("/api/mini/boost");toast("ثبت شد؛ تا پایان قرارداد بوستت را نگه دار");render()}),
boostAdm:(v,b)=>run(b,async()=>{const body={action:v};if(v==="set"){body.comm=Number(fv("ba_comm"));body.folders=BDAYS.map(d=>({days:d,ton_price:fv("ba_"+d+"_tp"),ton_tax:fv("ba_"+d+"_tt")||0,stars_price:fv("ba_"+d+"_sp"),stars_tax:fv("ba_"+d+"_st")||0}))}if(v==="toggle")body.on=!(S.badm&&S.badm.on);S.badm=await api("/api/mini/admin/boost",body);S.boost=null;toast("انجام شد");render()})
});
