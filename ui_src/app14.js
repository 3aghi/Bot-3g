/* ───── مأموریت‌های عضویت (درآمد) ───── */
const TSTATUS={paid:["گرفتی","good"],pending:["در انتظار تأیید","warn"],ipblock:["نیاز به تأیید مالک","warn"],rejected:["رد شد","bad"],opened:["باز شده","off"],paying:["در حال بررسی","warn"]};
const rw=(c,x)=>c==="ton"?Number(x).toLocaleString("en-US",{maximumFractionDigits:9})+" تون":fa(x)+" استارز";
LOAD.tasks=()=>ensure("tasks","/api/mini/tasks");
function vTasks(){LOAD.tasks();const t=S.tasks;if(!t)return"";if(!t.items.length)return"";
return sec("مأموریت‌ها (جایزهٔ عضویت)","gift")+'<div class="card">'+t.items.map(x=>{const st=TSTATUS[x.status];
return '<button class="row" style="width:100%;text-align:right" data-a="taskView" data-v="'+x.id+'"><span>'+I("bot")+" "+esc(x.title)+'</span><span style="display:flex;gap:6px;align-items:center"><b>'+rw(x.cur,x.amount)+'</b>'+(st?pillF(st[0],st[1]):"")+'</span></button>'}).join("")+'</div>'}
function taskSheet(id){const x=((S.tasks&&S.tasks.items)||[]).find(i=>String(i.id)===String(id));if(!x)return;
const st=TSTATUS[x.status];
sheet(esc(x.title),'<p class="muted">'+esc(x.descr)+'</p><div class="row"><span>جایزه</span><b>'+rw(x.cur,x.amount)+'</b></div>'+(x.left!=null?'<div class="row"><span>ظرفیت باقی‌مانده</span><b>'+fa(x.left)+'</b></div>':"")+(st?'<div class="row"><span>وضعیت تو</span>'+pillF(st[0],st[1])+'</div>':"")+
(x.status==="paid"?"":'<div class="flex" style="margin-top:12px"><button class="btn" data-a="taskOpen" data-v="'+x.id+'">'+I("link")+'باز کردن</button><button class="btn ghost" data-a="taskClaim" data-v="'+x.id+'">'+I("gift")+'دریافت جایزه</button></div>')+
'<small class="muted" style="display:block;margin-top:10px">هر کاربر فقط یک بار جایزه می‌گیرد. برای جلوگیری از چند اکانت، شبکهٔ اینترنت تو هم بررسی می‌شود (VPN یا Wi-Fi مشترک ممکن است خطا بدهد؛ در این صورت مالک می‌تواند دستی تأیید کند)'+(x.mode==="review"?'. این مأموریت با تأیید مالک پرداخت می‌شود.':".")+'</small>')}
async function taskNet(){const u=S.tasks&&S.tasks.ip_url;if(!u)return;try{const t=await api("/api/mini/checks/ticket",{});const r=await fetch(u,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({ticket:t.ticket})});if(!r.ok)throw 0}catch(e){throw Error("بررسی شبکه ممکن نشد؛ کمی بعد دوباره تلاش کن.")}}
function vTasksAdmin(){if(!S.tadm){if(!S._ltadm){S._ltadm=1;api("/api/mini/admin/tasks").then(r=>{S.tadm=r;S._ltadm=0;render()}).catch(()=>{S._ltadm=0})}return '<div class="card" style="margin-top:14px">'+skel(3)+'</div>'}
const a=S.tadm,e=S.tedit||{cur:"ton",mode:"auto",cap:0};
let h='<div class="card" style="margin-top:14px"><div class="row" style="padding-top:0"><b>'+I("gift")+' مأموریت جدید / ویرایش</b></div><small class="muted" style="display:block;margin-bottom:8px">هر ربات یا مینی‌اپ یک پوشه است. لینک رفرال خودت را بگذار؛ کاربر آن را باز می‌کند و بعد جایزه می‌گیرد. تلگرام به ما نمی‌گوید کاربر واقعاً Start زده یا نه: «خودکار» بعد از ۱۵ ثانیه از باز کردن لینک پرداخت می‌کند، «تأیید مالک» خودت بررسی می‌کنی. استارز فقط عدد صحیح است. سقف = حداکثر تعداد پرداخت (۰ = نامحدود).</small>'+
'<div class="field"><label>نام ربات / مینی‌اپ</label><input id="ta_title" value="'+esc(e.title||"")+'"></div>'+
'<div class="field"><label>لینک (https://t.me/…)</label><input id="ta_url" dir="ltr" value="'+esc(e.url||"")+'"></div>'+
'<div class="field"><label>توضیح (اختیاری؛ خالی = متن پیش‌فرض)</label><textarea id="ta_descr" rows="2">'+esc(e.descr&&e.descr!==""&&e.descr!==DEFAULT_TASK_DESC?e.descr:"")+'</textarea></div>'+
'<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><select id="ta_cur"><option value="ton"'+(e.cur==="ton"?" selected":"")+'>تون</option><option value="stars"'+(e.cur==="stars"?" selected":"")+'>استارز</option></select><input id="ta_amount" inputmode="decimal" placeholder="مبلغ مثلاً 0.0005" value="'+esc(e.amount||"")+'"></div>'+
'<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px"><select id="ta_mode"><option value="auto"'+(e.mode==="auto"?" selected":"")+'>خودکار</option><option value="review"'+(e.mode==="review"?" selected":"")+'>تأیید مالک</option></select><input id="ta_cap" inputmode="numeric" placeholder="سقف تعداد" value="'+esc(e.cap||"")+'"></div>'+
'<div class="flex" style="margin-top:10px"><button class="btn sm" data-a="taskSave">'+(e.id?"ذخیرهٔ ویرایش":"ثبت مأموریت")+'</button>'+(e.id?'<button class="btn sm ghost" data-a="taskEditEnd">انصراف</button>':"")+'</div></div>';
if(a.pending.length)h+='<div class="card" style="margin-top:14px"><b>درخواست‌های در انتظار</b>'+a.pending.map(p=>'<div class="row"><span>'+esc(p.title)+' · <span dir="ltr">'+esc(p.user_id)+'</span>'+(p.status==="ipblock"?" · شبکهٔ مشترک":"")+'</span><span class="flex"><button class="btn sm" data-a="taskDecide" data-v="approve:'+esc(p.key)+'">تأیید</button><button class="btn sm ghost" data-a="taskDecide" data-v="reject:'+esc(p.key)+'">رد</button></span></div>').join("")+'</div>';
h+='<div class="card" style="margin-top:14px"><b>مأموریت‌ها</b>'+(a.items.map(x=>'<div class="row"><span>'+esc(x.title)+'<br><small class="muted">'+rw(x.cur,x.amount)+" · "+(x.mode==="review"?"تأیید مالک":"خودکار")+" · "+fa(x.paid_n)+(x.cap?" از "+fa(x.cap):"")+' پرداخت</small></span><span class="flex">'+pillF(x.active?"روشن":"خاموش",x.active?"on":"off")+'<button class="btn sm ghost" data-a="taskEdit" data-v="'+x.id+'">'+I("edit")+'</button><button class="btn sm ghost" data-a="taskTog" data-v="'+x.id+'">'+(x.active?"خاموش":"روشن")+'</button></span></div>').join("")||'<div class="muted">هنوز مأموریتی ثبت نشده.</div>')+'</div>';
return h}
const DEFAULT_TASK_DESC="ربات را با لینک زیر باز کن و Start بزن. بعد از چند ثانیه برگرد و جایزه‌ات را بگیر.";
Object.assign(ACT,{
taskView:v=>taskSheet(v),
taskOpen:(v,b)=>run(b,async()=>{const r=await api("/api/mini/tasks/open",{id:Number(v)});S.tasks=await api("/api/mini/tasks");ACT.openLink(r.url);taskSheet(v)}),
taskClaim:(v,b)=>run(b,async()=>{await taskNet();const r=await api("/api/mini/tasks/claim",{id:Number(v)});S.tasks=await api("/api/mini/tasks");await reloadMe();toast(r.status==="paid"?"جایزه به کیف پولت اضافه شد":"درخواستت برای مالک رفت");closeSheet();render()}),
taskSave:(v,b)=>run(b,async()=>{const body={action:"save",id:(S.tedit&&S.tedit.id)||undefined,title:fv("ta_title"),url:fv("ta_url"),descr:fv("ta_descr"),cur:fv("ta_cur"),amount:fv("ta_amount"),mode:fv("ta_mode"),cap:fv("ta_cap")||0};S.tadm=await api("/api/mini/admin/tasks",body);S.tedit=null;S.tasks=null;toast("ثبت شد");render()}),
taskEdit:v=>{S.tedit=(S.tadm.items||[]).find(x=>String(x.id)===String(v))||null;render();window.scrollTo(0,0)},taskEditEnd:()=>{S.tedit=null;render()},
taskTog:(v,b)=>run(b,async()=>{S.tadm=await api("/api/mini/admin/tasks",{action:"toggle",id:Number(v)});S.tasks=null;render()}),
taskDecide:(v,b)=>run(b,async()=>{const i=v.indexOf(":");S.tadm=await api("/api/mini/admin/tasks",{action:v.slice(0,i),key:v.slice(i+1)});toast("انجام شد");render()})
});
