// تنظیمات مدیریتی: «کمیسیون، گسترده و چک» (تنظیمات درآمد) و «شروط ورود» (سایر)
LOAD.esettings=()=>ensure("esettings","/api/mini/admin/settings?group=earn");
LOAD.msettings=()=>ensure("msettings","/api/mini/admin/settings?group=market");
LOAD.egate=()=>ensure("egate","/api/mini/admin/gate");
function vAdminEarnSet(){LOAD.esettings();const d=S.esettings;let h=hero("کمیسیون، گسترده و چک","درصد پاداش دعوت، قیمت و نرخ گسترده، محدودیت چک — هر کدام را عوض کن و «ذخیره» بزن",false,"tag");if(!d)return h+skel(4);
let open=false;d.fields.forEach((f,i)=>{if(f.sec){if(open)h+='</div>';h+=sec(f.sec,"tag")+'<div class="card">';open=true}
const id="es_"+i;h+='<div class="field"><label>'+esc(f.label)+(f.unit?' ('+esc(f.unit)+')':'')+'</label>';
if(f.type==="bool")h+='<select id="'+id+'"><option value="1"'+(f.value==="1"?" selected":"")+'>روشن</option><option value="0"'+(f.value!=="1"?" selected":"")+'>خاموش</option></select>';
else h+='<input id="'+id+'" dir="ltr" inputmode="decimal" value="'+esc(f.value)+'">';
if(f.help)h+='<div class="muted" style="font-size:12px;margin-top:4px">'+esc(f.help)+'</div>';
h+='<button class="btn sm" style="margin-top:6px" data-a="esSave" data-v="'+i+'">ذخیره</button></div>'});
if(open)h+='</div>';return h}

function vAdminWideSet(){LOAD.msettings();const d=S.msettings;let h=hero("ممبر گسترده و آپلودرها","تنظیم نرخ، مهلت ماندگاری و قیمت بسته‌های شبکهٔ آپلودرها؛ قیمت صفر یعنی آن بسته فروخته نمی‌شود.",false,"users");if(!d)return h+skel(4);let open=false;d.fields.forEach((f,i)=>{if(f.sec){if(open)h+='</div>';h+=sec(f.sec,"tag")+'<div class="card">';open=true}const id="ms_"+i;h+='<div class="field"><label>'+esc(f.label)+(f.unit?' ('+esc(f.unit)+')':'')+'</label>';if(f.type==="bool")h+='<select id="'+id+'"><option value="1"'+(f.value==="1"?" selected":"")+'>روشن</option><option value="0"'+(f.value!=="1"?" selected":"")+'>خاموش</option></select>';else h+='<input id="'+id+'" dir="ltr" inputmode="decimal" value="'+esc(f.value)+'">';if(f.help)h+='<div class="muted" style="font-size:12px;margin-top:4px">'+esc(f.help)+'</div>';h+='<button class="btn sm" style="margin-top:6px" data-a="msSave" data-v="'+i+'">ذخیره</button></div>'});if(open)h+='</div>';return h}
function vAdminGate(){LOAD.egate();const g=S.egate;let h=hero("شروط ورود","جوین اجباری، تگ در نام، کپچا، شماره و دستگاه — برای هر تب مینی‌اپ و پیوی ربات‌ها",false,"tag");if(!g)return h+skel(4);
const c=g.cfg;const sw=(k,v,t)=>'<label class="row" style="gap:8px"><input type="checkbox" id="gt_'+k+'"'+(v?" checked":"")+'> <span>'+t+'</span></label>';
h+=sec("شروط","tag")+'<div class="card">'+sw("on",c.on,"قفل ورود روشن باشد (کلید اصلی)")+sw("join",c.join.on,"جوین اجباری در کانال‌های زیر")+sw("tag",c.tag.on,"تگ در نام کاربر")+
'<div class="field"><label>متن تگ (حداکثر ۴۰ حرف)</label><input id="gt_tagtext" class="rtl" value="'+esc(c.tag.text)+'"></div>'+sw("captcha",c.captcha.on,"کپچا")+sw("phone",c.phone.on,"شماره تلفن")+sw("ir",c.phone.ir,"فقط شمارهٔ ایران (+98)")+sw("device",c.device.on,"محدودیت دستگاه")+
'<div class="field"><label>حداکثر حساب برای هر دستگاه (۱ تا ۵)</label><input id="gt_devmax" dir="ltr" inputmode="numeric" value="'+esc(c.device.max)+'"></div></div>';
h+=sec("اعمال روی","tag")+'<div class="card">';Object.keys(g.tabs).forEach(k=>{h+=sw("t_"+k,c.scope.tabs[k],"تب "+esc(g.tabs[k]))});
h+=sw("pm",c.scope.pm,"پیوی ربات مادر")+sw("child",c.scope.child,"پیوی ربات‌های ساخته‌شده (فرزندها)")+'<button class="btn full" style="margin-top:8px" data-a="gateSave">ذخیره شروط</button></div>';
h+=sec("کانال‌های جوین اجباری (حداکثر ۳)","tag")+'<div class="card">';
const chs=(g.channels&&g.channels.ch)||[];if(!chs.length)h+='<div class="muted">کانالی ثبت نشده.</div>';
chs.forEach(x=>{h+='<div class="row" style="justify-content:space-between"><span>'+esc(x.title||x.chat_id)+'</span><button class="btn bad sm" data-a="gateCh" data-v="del:'+esc(x.chat_id)+'">حذف</button></div>'});
h+='<div class="row" style="margin-top:8px;gap:8px"><span>جوین کانال‌ها: <b>'+(g.channels&&g.channels.on?"روشن":"خاموش")+'</b></span><button class="btn ghost sm" data-a="gateCh" data-v="on:'+(g.channels&&g.channels.on?"0":"1")+'">'+(g.channels&&g.channels.on?"خاموش کن":"روشن کن")+'</button></div>'+
'<div class="field" style="margin-top:8px"><label>افزودن کانال (@username یا لینک t.me یا آیدی؛ ربات مادر باید ادمین باشد)</label><input id="gt_newch" dir="ltr"></div><button class="btn full" data-a="gateCh" data-v="add:">افزودن کانال</button></div>';
if(g.warn)h+=note(esc(g.warn),1);return h}
Object.assign(ACT,{
esSave:(v,b)=>run(b,async()=>{const f=S.esettings.fields[+v],el=document.getElementById("es_"+v);const val=f.type==="bool"?el.value:el.value;await api("/api/mini/admin/settings",{group:"earn",key:f.key,value:val});f.value=String(val);toast("ذخیره شد");render()}),
msSave:(v,b)=>run(b,async()=>{const f=S.msettings.fields[+v],el=document.getElementById("ms_"+v);const val=el.value;await api("/api/mini/admin/settings",{group:"market",key:f.key,value:val});f.value=String(val);toast("ذخیره شد");render()}),
gateSave:(v,b)=>run(b,async()=>{const ck=k=>!!document.getElementById("gt_"+k).checked;const cfg={on:ck("on"),tag:{on:ck("tag"),text:fv("gt_tagtext")},join:{on:ck("join")},captcha:{on:ck("captcha")},phone:{on:ck("phone"),ir:ck("ir")},device:{on:ck("device"),max:+fv("gt_devmax")||1},scope:{pm:ck("pm"),child:ck("child"),tabs:{}}};Object.keys(S.egate.tabs).forEach(k=>cfg.scope.tabs[k]=ck("t_"+k));S.egate=await api("/api/mini/admin/gate",{cfg});toast(S.egate.warn||"ذخیره شد",!!S.egate.warn);render()}),
gateCh:(v,b)=>run(b,async()=>{const i=v.indexOf(":"),act=v.slice(0,i),arg=v.slice(i+1);const body={action:act};if(act==="add")body.ref=fv("gt_newch");else if(act==="del")body.chat_id=arg;else body.on=arg==="1";S.egate=Object.assign({},S.egate,await api("/api/mini/admin/gate/channel",body));toast("انجام شد");render()})
});
