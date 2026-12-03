/* v31: دریافت API ID / API HASH از my.telegram.org */
function acSheet(){const a=S.ac||(S.ac={step:"phone"});let h;
if(a.step==="phone")h='<div class="field"><label>شماره‌ی تلگرام (با کد کشور)</label><input id="ac_phone" dir="ltr" inputmode="tel" autocomplete="off" placeholder="+98912…" value="'+esc(a.phone||"")+'"></div>'+note("تلگرام یک کد (حروف و عدد) داخل خود تلگرام برایت می‌فرستد. شماره و کد ذخیره نمی‌شوند.",0,"key")+'<button class="btn full" style="margin-top:12px" data-a="acSend">'+I("send")+'ارسال کد</button>';
else if(a.step==="app")h='<div class="muted" style="margin-bottom:8px">'+esc(a.why||"برنامهٔ API ساخته نشد.")+' نام‌ها را (اگر خواستی) عوض کن و بزن «ساخت برنامه».</div><div class="field"><label>نام برنامه</label><input id="ac_title" autocomplete="off" value="'+esc(a.title)+'"></div><div class="field"><label>نام کوتاه (انگلیسی، ۵ تا ۳۲ حرف و عدد)</label><input id="ac_short" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" dir="ltr" value="'+esc(a.short)+'"></div><button class="btn full" data-a="acCreate">ساخت برنامه و دریافت API</button>'+warn;
else if(a.step==="code")h=note("کد به تلگرامت (چت «Telegram») ارسال شد. همان را بدون تغییر وارد کن؛ حروف کوچک و بزرگ فرق دارند.",0,"key")+'<div class="field"><label>کد ورود</label><input id="ac_code" dir="ltr" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="مثلاً aB3x9Q"></div><button class="btn full" data-a="acVerify">'+I("check-c")+'تأیید و دریافت</button><button class="btn ghost full" style="margin-top:8px" data-a="acBack">شماره را عوض می‌کنم</button>';
else h='<div class="receipt"><div class="row"><span>API ID</span><b dir="ltr">'+esc(String(a.res.api_id))+'</b><button class="btn sm" data-a="acCopy" data-v="id">کپی</button></div><div class="row"><span>API HASH</span><b dir="ltr" style="word-break:break-all">'+esc(a.res.api_hash)+'</b><button class="btn sm" data-a="acCopy" data-v="hash">کپی</button></div></div>'+note(a.res.created?"برنامه‌ی جدیدی برایت ساخته شد.":"برنامه‌ی قبلی‌ات پیدا شد.",0,"key")+(a.fill?'<button class="btn full" style="margin-top:12px" data-a="acUse">استفاده در ساخت ربات</button>':"");
sheet(I("key")+"دریافت API ID و HASH",h,"بدون نیاز به my.telegram.org")}
function acOpen(fill){S.ac={step:"phone",fill:!!fill};acSheet()}
function apiManual(){sheet(I("key")+"گرفتن API ID و HASH",'<ol style="line-height:2;padding-inline-start:20px;margin:0 0 8px"><li>مرورگر گوشی را باز کن و برو به <b dir="ltr">my.telegram.org</b></li><li>شمارهٔ اکانتت را با کد کشور بزن (مثل +98912…) و کدی را که داخل تلگرام برایت می‌آید همان‌جا وارد کن.</li><li>روی <b>API development tools</b> بزن.</li><li>اگر برنامه نداری، <b>App title</b> و <b>Short name</b> را هر چیزی بنویس (مثلاً mybots)، Platform را Other بگذار و Create را بزن.</li><li>دو مقدار <b>api_id</b> (عدد) و <b>api_hash</b> (۳۲ حرف و عدد) را کپی کن و اینجا بگذار.</li></ol>'+note("کد ورود را فقط در سایت رسمی my.telegram.org وارد کن، نه جای دیگر. اگر سایت «ERROR» داد، چند دقیقه صبر کن یا VPN را خاموش کن.",0,"key"),"")}
function apiGuide(st){const a=S.ac=st||S.ac||{step:"phone"};
const own=S.me&&S.me.is_factory,sh=S.acs;
const ownBox=own?'<div class="section" style="margin:12px 0 4px">API مشترک همهٔ ربات‌ها</div><div class="muted" style="margin-bottom:8px">'+(sh&&sh.set?"ثبت شده: <b dir=\"ltr\">"+esc(sh.api_id)+"</b> / …"+esc(sh.hash_tail)+" — کاربران دیگر API نمی‌دهند.":"ثبت نشده؛ کاربران باید خودشان API بدهند. بعد از گرفتن API، دکمهٔ «ثبت برای همه» را بزن.")+'</div>'+(sh&&sh.set?'<button class="btn sm ghost danger" data-a="acShClear">پاک کردن API مشترک</button>':""):"";
const warn=note("شماره و کد فقط برای گرفتن همین API از سایت رسمی my.telegram.org استفاده می‌شود و ذخیره نمی‌شود. کد را به هیچ‌کس دیگر نده. اگر دوست نداری، «راهنمای دستی» را بزن.",0,"key");
let h;
if(a.step==="done")h='<div class="muted" style="margin-bottom:8px">'+(a.created?"برنامهٔ جدید ساخته شد.":"برنامهٔ قبلی‌ات پیدا شد.")+' این دو مقدار را کپی کن و در ساخت ربات بگذار:</div><label class="muted">API ID</label><div class="codebox" dir="ltr">'+esc(a.id)+'</div><button class="btn sm ghost" data-a="copyv" data-v="'+esc(a.id)+'">'+I("copy")+'کپی API ID</button><label class="muted" style="display:block;margin-top:10px">API HASH</label><div class="codebox" dir="ltr" style="word-break:break-all">'+esc(a.hv)+'</div><button class="btn sm ghost" data-a="copyv" data-v="'+esc(a.hv)+'">'+I("copy")+'کپی API HASH</button>'+(own?'<button class="btn full success" style="margin-top:12px" data-a="acShSave">ثبت برای همهٔ ربات‌ها (کاربران API نمی‌دهند)</button>':"")+'<button class="btn full" style="margin-top:8px" data-a="acDone">تمام شد</button>'+note("این مقادیر جای دیگری ذخیره نمی‌شود؛ همین‌جا کپی کن.",0,"key");
else if(a.step==="code")h='<div class="muted" style="margin-bottom:8px">تلگرام یک کد (حروف و عدد) داخل خود تلگرام برای <b dir="ltr">'+esc(a.phone)+'</b> فرستاد؛ همان را اینجا بنویس.</div><div class="field"><label>کد تلگرام</label><input id="ac_code" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" dir="ltr" placeholder="مثلاً aB3dE9"></div><button class="btn full" data-a="acVerify">تأیید و دریافت API</button><button class="btn sm ghost" style="margin-top:8px" data-a="acBack">شمارهٔ دیگر</button>'+warn;
else h='<div class="muted" style="margin-bottom:8px">شمارهٔ اکانتت را با کد کشور بنویس تا API ID و HASH را برایت بگیرم.</div><div class="field"><label>شماره</label><input id="ac_phone" inputmode="tel" autocomplete="off" dir="ltr" placeholder="+98912…" value="'+esc(a.phone||"")+'"></div><button class="btn full" data-a="acSend">ارسال کد</button><button class="btn sm ghost" style="margin-top:8px" data-a="apiManual">راهنمای دستی</button>'+warn;
sheet(I("key")+"گرفتن API ID و HASH",h+ownBox,"")}
function acResult(r){if(r.need_app)apiGuide({step:"app",jar:r.jar,title:r.title,short:r.short,why:r.why});else apiGuide({step:"done",id:String(r.api_id),hv:r.api_hash,created:r.created})}
Object.assign(ACT,{
acCreate:(v,b)=>run(b,async()=>{const a=S.ac||{};acResult(await api("/api/mini/apicreds/create",{jar:a.jar,title:fv("ac_title"),short:fv("ac_short")}))}),
apiManual:()=>apiManual(),acBack:()=>apiGuide({step:"phone"}),acDone:()=>{S.ac=null;closeSheet()},
acSend:(v,b)=>run(b,async()=>{const phone=fv("ac_phone");const r=await api("/api/mini/apicreds/send",{phone});apiGuide({step:"code",phone:r.phone,hash:r.hash,jar:r.jar})}),
acVerify:(v,b)=>run(b,async()=>{const a=S.ac||{};const r=await api("/api/mini/apicreds/verify",{phone:a.phone,hash:a.hash,jar:a.jar,code:fv("ac_code")});acResult(r)}),
apiGuide:()=>{(S.me&&S.me.is_factory?api("/api/mini/admin/apicreds").then(r=>{S.acs=r}).catch(()=>{}):Promise.resolve()).then(()=>apiGuide({step:"phone"}))},
acShSave:(v,b)=>run(b,async()=>{const a=S.ac||{};S.acs=await api("/api/mini/admin/apicreds",{api_id:a.id,api_hash:a.hv});toast("برای همهٔ ربات‌ها ثبت شد");apiGuide({step:"done",id:a.id,hv:a.hv,created:a.created})}),
acShClear:(v,b)=>run(b,async()=>{S.acs=await api("/api/mini/admin/apicreds",{clear:1});apiGuide({step:"phone"})}),
acOpen:()=>acOpen(false),
acOpenWz:()=>acOpen(true),
acSend:(v,b)=>run(b,async()=>{const phone=fv("ac_phone").trim();await api("/api/mini/apicreds/send",{phone});S.ac.phone=phone;S.ac.step="code";acSheet()}),
acVerify:(v,b)=>run(b,async()=>{const code=fv("ac_code").trim();const r=await api("/api/mini/apicreds/verify",{code});S.ac.res={api_id:r.api_id,api_hash:r.api_hash,created:r.created};S.ac.step="done";acSheet()}),
acBack:()=>{api("/api/mini/apicreds/cancel",{}).catch(()=>{});S.ac.step="phone";acSheet()},
acCopy:v=>copy(v==="id"?String(S.ac.res.api_id):S.ac.res.api_hash),
acUse:()=>{if(S.wz){S.wz.api_id=String(S.ac.res.api_id);S.wz.api_hash=S.ac.res.api_hash}S.ac=null;closeSheet();render()}
});

/* v32: حریف‌های هوش مصنوعی (پنل مالک) */
let _aiLoad=0;
function aiForm(b){const id=b?b.id:"new",G=(S.pvAi||{}).games||{};const P="ai_"+id+"_";
return '<div class="card" style="margin-top:10px"><div class="row" style="padding-top:0"><b>'+(b?esc(b.name):"حریف جدید")+'</b>'+(b?pillF(b.busy?"در بازی":(b.on?"آماده":"خاموش"),b.busy?"warn":(b.on?"on":"off")):"")+'</div>'+
'<div style="display:grid;grid-template-columns:2fr 1fr 1fr;gap:6px;margin:8px 0"><input id="'+P+'n" placeholder="نام (مثل یک کاربر واقعی)" maxlength="24" value="'+(b?esc(b.name):"")+'"><input id="'+P+'s" inputmode="numeric" placeholder="هوش ٪" value="'+(b?b.skill:50)+'"><input id="'+P+'a" inputmode="numeric" placeholder="دقت ٪" value="'+(b?b.acc:50)+'"></div>'+
'<div class="chips" style="margin-bottom:8px">'+Object.keys(G).map(g=>'<label class="chip" style="cursor:pointer"><input type="checkbox" id="'+P+g+'" '+((!b||b.games.includes(g))?"checked":"")+' style="margin-left:4px">'+esc(G[g])+'</label>').join("")+'</div>'+
'<div class="flex"><button class="btn sm" data-a="aiSave" data-v="'+id+'">'+(b?"ذخیره":"افزودن")+'</button>'+(b?'<button class="btn sm ghost" data-a="aiTog" data-v="'+id+'">'+(b.on?"خاموش":"روشن")+'</button><button class="btn sm ghost" data-a="aiDel" data-v="'+id+'">حذف</button>':"")+'</div></div>'}
function vPvpAi(){const A=S.pvAi;if(!A){if(!_aiLoad){_aiLoad=1;api("/api/mini/admin/pvp/ai").then(r=>{S.pvAi=r;_aiLoad=0;render()}).catch(()=>{_aiLoad=0})}return '<div class="card" style="margin-top:14px">'+skel(3)+'</div>'}
const pn=A.pnl_raw;
return '<div class="card" style="margin-top:14px"><div class="row" style="padding-top:0"><b>'+I("bot")+' حریف‌های هوش مصنوعی</b>'+pillF(A.on?"روشن":"خاموش",A.on?"on":"off")+'</div>'+
'<small class="muted" style="display:block;margin-bottom:8px">وقتی بازیکنی جستجوی حریف می‌زند و کسی نیست، بعد از چند ثانیهٔ تصادفی به یکی از این حریف‌ها وصل می‌شود و کاربر متوجه نمی‌شود. «هوش» قدرت تصمیم و واکنش و «دقت» کم‌اشتباه‌بودن است. ورودی حریف از جیب مالک حساب می‌شود: اگر کاربر ببرد جایزهٔ دو ورودی را می‌گیرد، اگر ببازد ورودی‌اش برای تو می‌ماند. وقتی بازیکن واقعی زیاد شد، حریف‌ها را حذف کن.</small>'+
'<div class="row"><span>سود/زیان خانه از حریف‌ها</span><b>'+fa(pn.stars)+' '+CUR_IC("stars")+' · '+fa(pn.ton/1e9)+' '+CUR_IC("ton")+'</b></div>'+
'<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:10px 0"><input id="ai_wmin" inputmode="numeric" placeholder="کمترین انتظار (ثانیه)" value="'+esc(A.wait_min)+'"><input id="ai_wmax" inputmode="numeric" placeholder="بیشترین انتظار (ثانیه)" value="'+esc(A.wait_max)+'"></div>'+
'<div class="flex"><button class="btn sm" data-a="aiSet">ذخیره</button><button class="btn sm ghost" data-a="aiSet" data-v="toggle">'+(A.on?"خاموش کردن همه":"روشن کردن همه")+'</button><button class="btn sm ghost" data-a="aiPnl">صفر کردن سود/زیان</button></div></div>'+
A.bots.map(aiForm).join("")+aiForm(null)+(A.bots.length?'<button class="btn ghost full" style="margin-top:10px" data-a="aiDelAll">حذف همهٔ حریف‌ها</button>':"")}
function aiBody(id){const P="ai_"+id+"_";const G=Object.keys((S.pvAi||{}).games||{});return {name:fv(P+"n").trim(),skill:fv(P+"s"),acc:fv(P+"a"),games:G.filter(g=>{const e=document.getElementById(P+g);return e&&e.checked})}}
async function aiPost(body){S.pvAi=await api("/api/mini/admin/pvp/ai",body);toast("انجام شد");render()}
Object.assign(ACT,{
aiSave:(v,b)=>run(b,async()=>{const body=aiBody(v);body.action="save";if(v!=="new"){body.id=Number(v);const it=S.pvAi.bots.find(x=>x.id===Number(v));body.on=it?it.on:true}await aiPost(body)}),
aiTog:(v,b)=>run(b,async()=>{const it=S.pvAi.bots.find(x=>x.id===Number(v));if(!it)return;await aiPost({action:"save",id:it.id,name:it.name,skill:it.skill,acc:it.acc,games:it.games,on:!it.on})}),
aiDel:(v,b)=>run(b,async()=>aiPost({action:"delete",id:Number(v)})),
aiDelAll:()=>ask("همهٔ حریف‌های هوش مصنوعی حذف شوند؟",async()=>aiPost({action:"delete_all"})),
aiSet:(v,b)=>run(b,async()=>aiPost({action:"settings",on:v==="toggle"?!S.pvAi.on:S.pvAi.on,wait_min:fv("ai_wmin"),wait_max:fv("ai_wmax")})),
aiPnl:(v,b)=>run(b,async()=>aiPost({action:"reset_pnl"}))
});
