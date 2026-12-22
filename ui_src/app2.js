
/* ───── اجزای مشترک نما ───── */
function balBoxes(){const w=(S.me&&S.me.wallet)||{ton:0,stars:0};if(USDM())return '<div class="bal"><div class="balbox"><small>💵 موجودی دلاری</small><b>'+usdF(Number(w.stars||0)/100)+'</b></div>'+(Number(w.ton)>0?'<div class="balbox"><small>'+I("ton","c-ton")+'TON (فقط گیفت/برداشت)</small><b>'+tonF(w.ton)+'</b><button class="btn sm" style="margin-top:4px" data-a="tonConv">تبدیل به $</button></div>':'')+'</div>';return '<div class="bal"><div class="balbox"><small>'+I("ton","c-ton")+'تون</small><b>'+tonF(w.ton)+'</b></div><div class="balbox"><small>'+I("star","c-stars")+'استارز</small><b>'+starF(w.stars)+'</b></div></div>'}
function hero(title,sub,bal,ic){return '<div class="hero"><div class="brand">SAGHI BOT FACTORY</div><div class="hello">'+(ic?I(ic,"lg"):"")+title+'</div><div class="sub">'+(sub||"")+'</div>'+(bal?balBoxes():"")+'</div>'}
function stat(l,v,i){return '<div class="stat"><small>'+(i?I(i):"")+l+'</small><strong>'+(v==null?'—':fa(v))+'</strong></div>'}
function sec(t,ic,act){return '<div class="section"><span>'+(ic?I(ic):"")+t+'</span>'+(act||"")+'</div>'}
function back(act,t){return '<button class="back" data-a="'+act+'">'+I("arrow-r")+(t||"بازگشت")+'</button>'}
function txRow(t){const pos=t.amount>0,cur=t.cur,v=cur==="ton"?t.amount/1e9:t.amount;return '<button class="tx" data-a="txInfo" data-v="'+t.id+'"><div class="ic-b">'+I(TX_ICON[t.kind]||"receipt")+'</div><div class="m"><b>'+(TX_LABEL[t.kind]||esc(t.kind))+'</b><small>'+esc(noEmoji(String(t.note||"").replace(/<[^>]+>/g,"")))+" "+when(t.created_at)+'</small></div><div class="amt '+(pos?"pos":"neg")+'">'+(pos?"+":"")+money(cur,v)+'</div></button>'}
const stLabel=b=>b.status==="running"?["روشن",""]:b.status==="error"?["خطا","bad"]:["خاموش","off"];
function botCard(b,i){const st=stLabel(b);return '<button class="bot" style="animation-delay:'+Math.min(i||0,8)*40+'ms" data-a="openBot" data-v="'+b.id+'"><div class="avatar">'+kI(b.kind)+'</div><div class="botinfo"><b>'+esc(b.name)+" "+(b.username?bdi("@"+b.username):"")+'</b><small class="muted">#'+b.id+" · "+esc(b.kind_name)+(b.left?" · "+esc(b.left):"")+'</small></div>'+pillF(st[0],st[1])+'</button>'}

/* ───── خانه (کیف پول هم همین‌جاست؛ تب جدا ندارد) ───── */
function vHome(){LOAD.wallet();const me=S.me,o=S.ov||{},w=S.wallet,addr=me.ton_wallet;
return hero("سلام "+esc(me.first_name||"دوست من"),"موجودی، کیف پول و ربات‌های تو، همه یک‌جا",true,"home")+
funHomeCard()+vBillboards()+supCard()+'<div class="actions"><button class="act" data-a="dep">'+I("down")+'شارژ</button>'+(USDM()?((S.me&&S.me.wallet&&Number(S.me.wallet.ton)>0)?'<button class="act" data-a="wd">'+I("up")+'برداشت TON</button>':''):'<button class="act" data-a="xfer">'+I("swap")+'انتقال</button><button class="act" data-a="wd">'+I("up")+'برداشت</button>')+'<button class="act" data-a="tab" data-v="build">'+I("plus")+'ساخت ربات</button></div>'+
sec("کیف پول تون من","ton")+'<div class="card">'+(addr?'<div class="row"><span>آدرس متصل</span><b style="font-size:12px">'+esc(short(addr))+'</b></div>'+(S.tcBal!=null?'<div class="row"><span>موجودی کیف پول شخصی</span><b>'+money("ton",S.tcBal)+'</b></div>':"")+'<div class="flex" style="margin-top:10px"><button class="btn sm" data-a="dep" data-v="ton">شارژ از این کیف پول</button><button class="btn sm ghost" data-a="connect">تغییر</button><button class="btn sm ghost" data-a="disc">قطع اتصال</button></div>':'<div class="muted" style="margin-bottom:10px">کیف پولت را وصل کن؛ شارژ تون مستقیم از همان کیف پول انجام می‌شود و برداشت هم به همان برمی‌گردد.</div><button class="btn full" data-a="connect">'+I("link")+'اتصال کیف پول تون</button>')+'</div>'+
'<div class="grid">'+stat("ربات‌های من",o.bots,"bot")+stat("روشن",o.running,"bolt")+stat("گروه‌ها",o.groups,"users")+stat("کاربران",o.users,"user")+'</div>'+
sec("ربات‌های من","bot",'<a data-a="tab" data-v="build">همه</a>')+(S.bots.slice(0,3).map(botCard).join("")||'<div class="card">'+empty("bot","هنوز رباتی نساخته‌ای.")+'<button class="btn full" data-a="tab" data-v="build">'+I("plus")+'ساخت اولین ربات</button></div>')+
sec("دعوت دوستان","gift")+'<div class="card"><div class="row"><span>زیرمجموعه‌ها</span><b>'+fa(me.ref_count)+'</b></div><div class="row"><span>درآمد تا حالا</span><b>'+money("ton",me.ref_earned.ton)+" · "+money("stars",me.ref_earned.stars)+'</b></div><div class="flex" style="margin-top:10px"><button class="btn sm" data-a="copyRef">'+I("copy")+'کپی لینک</button><button class="btn sm ghost" data-a="shareRef">'+I("share")+'اشتراک‌گذاری</button></div><small class="muted" style="display:block;margin-top:8px">با هر شارژ دوستانت '+fa(me.ref_pct)+'٪ پاداش می‌گیری.</small></div>'+
sec("برداشت‌های من","up")+'<div class="card">'+(!w?skel(1,50):((w.withdrawals||[]).map(x=>{const st=WD_STATUS[x.status]||[x.status,"off"];const v=x.cur==="ton"?x.net/1e9:x.net;return '<div class="tx"><div class="ic-b">'+curI(x.cur)+'</div><div class="m"><b>#'+x.id+' · '+money(x.cur,v)+'</b><small>'+when(x.created_at)+'</small></div>'+pillF(st[0],st[1])+'</div>'}).join("")||empty("up","برداشتی ثبت نشده.")))+'</div>'+
sec("تراکنش‌ها","list")+'<div class="card">'+(((w&&w.history)||me.wallet.history||[]).map(txRow).join("")||empty("receipt","هنوز تراکنشی نداری."))+'</div>'}
function vWallet(){return vHome()}

/* ───── ربات‌سازی ───── */
function vBuild(){LOAD.kinds();const o=S.ov||{};
let h=hero("ربات‌سازی","ساخت، تمدید و مدیریت ربات‌های خودت",true,"bot")+seg([["new","ساخت ربات","plus"],["mine","ربات‌های من","bot"]],S.bsub,"bsub");
if(S.bsub==="mine")return h+vMyBots();
const K=S.kinds;if(!K)return h+searchBox("bq",S.bq,"جستجوی نوع ربات…","bq")+'<div class="kgrid">'+skel(6,132)+'</div>';
if(!K.allowed)h+=note("ساخت ربات فعلاً فقط برای افراد مجاز است.",true);h+='';if(K.kinds.some(k=>k.needs_api&&k.ready===true))h+='<button class="btn ghost full" style="margin:8px 0" data-a="acOpen">'+I("key")+'دریافت API ID و HASH</button>';
if(K.exempt)h+=note("دسترسی ویژه داری؛ ساخت ربات برای تو رایگان است.",0,"crown");
const q=S.bq.trim().toLowerCase();const ks=K.kinds.filter(k=>!q||k.name.toLowerCase().includes(q)||k.desc.includes(q));
return h+searchBox("bq",S.bq,"جستجوی نوع ربات…","bq")+'<div class="kgrid" id="kgrid">'+kgrid(ks)+'</div>'}
function kgrid(ks){return ks.map((k,i)=>{const from=kFrom(k),fr=k.tiers.some(t=>t.free),paid=k.tiers.some(t=>!t.free);return '<button class="kcard th-'+k.id+'" style="animation-delay:'+Math.min(i,10)*35+'ms" data-a="kind" data-v="'+k.id+'">'+(k.ready===false?pillF("به‌زودی",""):fr?pillF("رایگان","good"):"")+'<div class="avatar">'+kI(k.id)+'</div><b>'+esc(k.name)+'</b><small>'+(S.kinds.exempt?"رایگان برای تو":fr?(paid&&from!=="رایگان"?"رایگان · پولی "+from:"رایگان"):from)+'</small></button>'}).join("")||empty("search","نتیجه‌ای پیدا نشد.")}
function kFrom(k){const c=[];["ton","stars"].forEach(cu=>{let m=Infinity;k.tiers.forEach(t=>{if(t.free)return;if(t.options.length){t.options.forEach(o=>{if(o[cu]>0)m=Math.min(m,o[cu])})}else if(t.surcharge[cu]>0)m=Math.min(m,t.surcharge[cu])});const v=(k.build[cu]||0)+(m===Infinity?0:m);if(v>0)c.push(moneyT(cu,v))});return c.length?"از "+c.join(" / "):"رایگان"}
function vMyBots(){const bs=S.bots;const fo=S.me.is_factory_owner;
const flt=S.bflt,q=S.bq.trim().toLowerCase();
let list=bs.filter(b=>(flt==="all"||(flt==="on"&&b.status==="running")||(flt==="off"&&b.status!=="running"&&b.status!=="error")||(flt==="err"&&b.status==="error")||(flt==="users"&&!b.mine))&&(!q||(b.name+" "+(b.username||"")+" "+b.kind_name).toLowerCase().includes(q)));
const items=[["all","همه"],["on","روشن"],["off","خاموش"],["err","خطا"]].concat(fo?[["users","کاربران"]]:[]);
return '<div class="grid">'+stat("کل ربات‌ها",(S.ov||{}).bots,"bot")+stat("در حال اجرا",(S.ov||{}).running,"bolt")+'</div>'+searchBox("bq",S.bq,"جستجو بین ربات‌ها…","bq")+chips(items,flt,"bflt",1)+'<div id="blist" style="margin-top:10px">'+(list.map(botCard).join("")||'<div class="card">'+empty("bot","رباتی پیدا نشد.")+'</div>')+'</div>'}
function optTable(t){if(t.free)return '<div class="muted">'+(t.free_days?"رایگان برای "+fa(t.free_days)+" روز؛ بعد باید نسخهٔ پولی بخری.":"رایگان و دائمی.")+'</div>';if(!t.options.length){const sc=[t.surcharge.ton?money("ton",t.surcharge.ton):"",t.surcharge.stars?money("stars",t.surcharge.stars):""].filter(Boolean).join(" · ");return '<div class="muted">'+(sc?"یک‌بار: ":"")+(sc||"بدون اشتراک جداگانه")+'</div>'}return '<table class="price-t"><tr><th>مدت</th><th>تون</th><th>استارز</th></tr>'+t.options.map(p=>'<tr><td>'+fa(p.days)+' روز</td><td>'+(p.ton?money("ton",p.ton):"—")+'</td><td>'+(p.stars?money("stars",p.stars):"—")+'</td></tr>').join("")+'</table>'}
function vKind(){const k=S.kinds.kinds.find(x=>x.id===S.kind);if(!k){S.kind=null;return vBuild()}const ex=S.kinds.exempt;
const needs=["توکن ربات (از BotFather)"].concat(k.needs_api?["API ID و API HASH (از my.telegram.org)"]:[]).concat(k.needs_login?["ورود با شماره‌ی یک اکانت اختصاصی (کد تأیید)"]:[]);
return back("kindBack","همه‌ی ربات‌ها")+hero(esc(k.name),esc(k.desc),false,KIND_ICON[k.id])+
sec("چه چیزهایی لازم است","list")+'<div class="card">'+needs.map((n,i)=>'<div class="row"><span>'+fa(i+1)+". "+esc(n)+'</span>'+I("check-c")+'</div>').join("")+'</div>'+
sec("نسخه‌ها و قیمت‌ها","tag")+(ex?note("برای تو رایگان است.",0,"crown"):!k.priced?note("مالک هنوز قیمتی تعیین نکرده؛ ساخت پایه رایگان است."):
 '<div class="card">'+((k.build.ton||k.build.stars)?'<div class="row"><span>هزینه‌ی ساخت (یک‌بار)</span><b>'+((k.build.ton?money("ton",k.build.ton):"")+(k.build.ton&&k.build.stars?" · ":"")+(k.build.stars?money("stars",k.build.stars):""))+'</b></div>':"")+
 k.tiers.map(t=>'<div style="margin-top:10px"><div class="row" style="border:0;padding:0"><b class="rtl">'+esc(t.name)+'</b>'+(t.free?pillF("رایگان","good"):"")+'</div>'+(t.info?'<small class="muted" style="display:block;margin:2px 0 6px">'+esc(t.info)+'</small>':"")+optTable(t)+'</div>').join("")+'</div>')+
(S.kinds.managed&&k.auto&&k.ready!==false?'<button class="btn full good" style="margin-top:16px" data-a="managed" data-v="'+k.id+'">'+I("bolt")+'ساخت خودکار (بدون توکن)</button>':"")+
'<button class="btn full" style="margin-top:8px" data-a="wzStart" '+(k.ready===false?"disabled":"")+(S.kinds.allowed?"":"disabled")+'>'+I("plus")+'ساخت با توکن</button>'}

/* ───── ویزارد ساخت ───── */
const wzK=()=>S.kinds.kinds.find(x=>x.id===S.wz.kind);
function wzTier(){const k=wzK();return k.tiers.find(x=>x.id===S.wz.tier)||k.tiers[0]}
function wzFixCur(){const t=wzTotals(),o=S.wz.cur==="ton"?"stars":"ton";if(!t[S.wz.cur].ok&&t[o].ok)S.wz.cur=o}
function wzMode(){const k=wzK(),w=S.wz;if(S.kinds.exempt)return"exempt";if(wzTier().free)return"free";if(!k.priced)return"free";return"paid"}
function wzTotals(){const k=wzK(),w=S.wz,t=wzTier(),o={};["ton","stars"].forEach(c=>{let tot=k.build[c]||0,ok=true;if(t.free){o[c]={t:0,ok:true};return}if(t.options.length){const op=t.options.find(x=>x.days===w.days);const p=op?(op[c]||0):0;tot=p;ok=p>0}else if(t.id!=="normal"){const p=t.surcharge[c]||0;tot+=p;ok=p>0}if(w.cpct&&ok&&tot>0){tot=tot-tot*w.cpct/100;if(c==="stars")tot=Math.floor(tot)}if(w.cfix&&c==="ton"&&ok&&tot>0)tot=Math.max(0,tot-w.cfix);o[c]={t:tot,ok}});return o}
function wzSteps(){const k=wzK(),s=[];if(!S.kinds.exempt&&k.priced)s.push("plan");s.push("token");if(k.needs_api||wzTier().needs_api)s.push("api");if(k.needs_login)s.push("login");s.push("confirm");return s}
const STEP_T={plan:"پلن و پرداخت",token:"توکن ربات",api:"اطلاعات API",login:"ورود اکانت",confirm:"تأیید و ساخت"};
function wzStart(){const k=S.kinds.kinds.find(x=>x.id===S.kind);const nt=k.tiers.find(t=>t.id==="normal")||k.tiers[0];S.wz={kind:k.id,step:null,tier:nt.id,days:(nt.options[0]||{}).days||0,cur:"ton",token:"",tinfo:null,other:false,owner:"",api_id:"",api_hash:"",busy:false};S.lg=null;wzFixCur();S.wz.step=wzSteps()[0];render();window.scrollTo(0,0)}
function wzOkStep(){const w=S.wz,k=wzK();const s=w.step;if(s==="plan"){if(wzMode()!=="paid")return true;return wzTotals()[w.cur].ok}if(s==="token")return !!w.tinfo;if(s==="api")return /^\d+$/.test(w.api_id.trim())&&/^[0-9a-fA-F]{32}$/.test(w.api_hash.trim());if(s==="login")return !!(S.lg&&S.lg.ctx==="wz"&&S.lg.phase==="done");return true}
function vWizard(){const w=S.wz,k=wzK(),steps=wzSteps(),i=steps.indexOf(w.step);
let h=back("wzBack",i>0?"مرحله‌ی قبل":"انصراف")+hero("ساخت "+esc(k.name),"مرحله "+fa(i+1)+" از "+fa(steps.length)+" — "+STEP_T[w.step],false,KIND_ICON[k.id])+'<div class="steps">'+steps.map((s,j)=>'<i class="'+(j<=i?"on":"")+'"></i>').join("")+'</div>';
h+='<div class="card fade-in" id="wzBody">'+wzBody(w,k)+'</div>';
if(w.step!=="confirm")h+='<button class="btn full" style="margin-top:14px" data-a="wzNext" id="wzNext" '+(wzOkStep()?"":"disabled")+'>ادامه'+I("chev-l")+'</button>';
return h}
function wzBody(w,k){const s=w.step;
if(s==="plan"){const t=wzTotals(),ex=wzMode()==="free";let h="";
 if(k.tiers.length>1)h+='<div class="field"><label>نسخهٔ ربات</label><div class="chips">'+k.tiers.map(x=>'<button class="chip '+(w.tier===x.id?"on":"")+'" data-a="wzTier" data-v="'+x.id+'">'+esc(x.name)+(x.free&&x.name.indexOf("رایگان")<0?" · رایگان":"")+'</button>').join("")+'</div>'+(wzTier().info?'<small class="muted" style="display:block;margin-top:6px">'+esc(wzTier().info)+'</small>':"")+'<button class="btn ghost sm" style="margin-top:8px" data-a="wzChart">'+I("tag")+'مقایسهٔ همهٔ نسخه‌ها</button></div>';
 if(ex)return h+note(wzTier().free&&wzTier().free_days?"این نسخه "+fa(wzTier().free_days)+" روز رایگان است؛ بعد از آن باید به نسخهٔ پولی ارتقا بدهی.":"این نسخه رایگان است و نیاز به پرداخت ندارد.",0,"check-c");
 if(wzTier().options.length)h+='<div class="field"><label>مدت اشتراک</label><div class="chips">'+wzTier().options.map(p=>'<button class="chip '+(w.days===p.days?"on":"")+'" data-a="wzDays" data-v="'+p.days+'">'+fa(p.days)+' روز'+((p.ton||p.stars)?' · '+[p.ton?tonF(p.ton)+" تون":"",p.stars?starF(p.stars)+" استارز":""].filter(Boolean).join(" / "):"")+'</button>').join("")+'</div></div>';
 h+='<div class="field"><label>پرداخت با</label><div class="chips">'+["ton","stars"].map(c=>'<button class="chip '+(w.cur===c?"on":"")+'" data-a="wzCur" data-v="'+c+'" '+(t[c].ok?"":'style="opacity:.45"')+'>'+curI(c)+CN[c]+(t[c].ok?" — "+moneyT(c,t[c].t):" — ندارد")+'</button>').join("")+'</div></div>';
 h+='<div class="field"><label>کد تخفیف (اختیاری)</label>'+((w.cpct||w.cfix)?'<div class="row"><span>'+I("check-c")+' کد <b dir="ltr">'+esc(w.coupon)+'</b> — '+(w.cfix?fa(w.cfix)+' تون تخفیف (فقط پرداخت با تون)':fa(w.cpct)+'٪ تخفیف')+'</span><button class="btn sm ghost" data-a="wzCouponClear">حذف</button></div>':'<div style="display:flex;gap:8px"><input id="wz_coupon" data-w="ccode" dir="ltr" placeholder="مثلاً SAGHI20" value="'+esc(w.ccode||"")+'" style="flex:1"><button class="btn sm" data-a="wzCoupon">اعمال</button></div>')+'</div>';
 const bal=(S.me.wallet||{})[w.cur]||0;const need=t[w.cur].t;
 h+='<div class="row"><span>موجودی تو</span><b>'+money(w.cur,bal)+'</b></div><div class="row"><span>مبلغ قابل پرداخت</span><b>'+money(w.cur,need)+'</b></div>';
 if(t[w.cur].ok&&bal<need)h+=note("موجودی کافی نیست؛ بعداً هم می‌توانی کیف پول را شارژ کنی.",true)+'<button class="btn sm ghost" data-a="dep" data-v="'+w.cur+'">'+I("down")+'شارژ کیف پول</button>';
 return h}
if(s==="token"){return '<div class="field"><label>توکن ربات از @BotFather</label><input id="wz_token" data-w="token" placeholder="123456789:AA…" autocomplete="off" autocapitalize="off" spellcheck="false" value="'+esc(w.token)+'"></div><button class="btn sm ghost" data-a="wzCheck">'+I("check")+'بررسی توکن</button><div id="wzTok" style="margin-top:12px">'+(w.tinfo?'<div class="note">'+I("check-c")+'<div>ربات پیدا شد: '+bdi("@"+w.tinfo.username)+(w.tinfo.name?" · "+esc(w.tinfo.name):"")+'</div></div>':"")+'</div>'+note("توکن فقط روی سرور برای ساخت ربات استفاده می‌شود و ذخیره‌ی اضافه یا لاگ نمی‌شود.",0,"lock")}
if(s==="api")return '<div class="field"><label>API ID</label><input id="wz_aid" data-w="api_id" inputmode="numeric" autocomplete="off" value="'+esc(w.api_id)+'"></div><div class="field"><label>API HASH (۳۲ کاراکتر)</label><input id="wz_ah" data-w="api_hash" type="password" autocomplete="off" autocapitalize="off" value="'+esc(w.api_hash)+'"></div>'+note("این دو مقدار را از my.telegram.org بخش API development tools بگیر. فقط سمت سرور استفاده می‌شوند.",0,"key")+'<button class="btn ghost full" style="margin-top:8px" data-a="apiGuide">'+I("key")+"گرفتن API ID و HASH با شماره (۱ دقیقه)</button>";
if(s==="login")return '<div id="lgBox">'+loginUI()+'</div>';
if(s==="confirm"){const m=wzMode(),t=wzTotals();let h='<div class="row"><span>نوع ربات</span><b class="rtl">'+esc(k.name)+'</b></div><div class="row"><span>ربات</span><b>'+bdi("@"+(w.tinfo?w.tinfo.username:""))+'</b></div>';
 if(k.tiers.length>1||w.tier!=="normal"){const tr=wzTier();h+='<div class="row"><span>نسخه</span><b class="rtl">'+esc(tr?tr.name:"پایه")+'</b></div>'}
 if(m==="free"&&wzTier().free_days)h+='<div class="row"><span>مدت رایگان</span><b class="rtl">'+fa(wzTier().free_days)+' روز</b></div>';
 if(w.days&&m==="paid")h+='<div class="row"><span>اشتراک</span><b class="rtl">'+fa(w.days)+' روز</b></div>';
 h+='<div class="row"><span>مالک ربات</span><b>'+esc(w.other&&w.owner?w.owner:"خودت")+'</b></div>';
 h+='<div class="row"><span>پرداخت</span><b>'+(m==="paid"?money(w.cur,t[w.cur].t):"رایگان")+'</b></div>';
 return h+(m==="paid"?note("اگر ساخت ناموفق باشد، مبلغ خودکار به کیف پولت برمی‌گردد.",0,"undo"):"")+'<button class="btn full good" style="margin-top:12px" data-a="wzCreate" '+(w.busy?"disabled":"")+'>'+I("bolt")+(m==="paid"?"پرداخت و ساخت ربات":"ساخت ربات")+'</button>'}
return ""}

/* ───── ورود اکانت (مشترک: سلف و شکارچی) ───── */
function loginUI(){const L=S.lg||{phase:"phone"};const ctxOk=L.ctx===(S.wz&&S.tab==="build"&&S.wz?"wz":"acc");
const e=L.err?'<div class="err">'+I("warn")+'<span>'+esc(L.err)+'</span></div>':"";
if(L.phase==="done")return note("ورود انجام شد"+(L.me?" ("+bdi(L.me.username?"@"+L.me.username:L.me.name||"")+")":"")+".",0,"check-c");
if(L.phase==="code")return '<div class="muted" style="margin-bottom:8px">کد تأیید به تلگرام شماره‌ی '+bdi(L.phone)+' ارسال شد.</div><div class="field"><label>کد تأیید</label><input id="lg_code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="12345"></div>'+note("کد را فقط همین‌جا وارد کن؛ آن را در هیچ چت تلگرامی نفرست.",true,"lock")+e+'<div class="flex"><button class="btn" data-a="lgCode">تأیید کد</button><button class="btn ghost" data-a="lgCancel">انصراف</button></div>';
if(L.phase==="pw")return '<div class="field"><label>رمز دومرحله‌ای (Two-Step)</label><input id="lg_pw" type="password" autocomplete="off"></div>'+e+'<div class="flex"><button class="btn" data-a="lgPw">تأیید رمز</button><button class="btn ghost" data-a="lgCancel">انصراف</button></div>';
return '<div class="field"><label>شماره‌ی اکانت با کد کشور</label><input id="lg_phone" inputmode="tel" placeholder="+989120000000" autocomplete="off"></div>'+e+'<button class="btn full" data-a="lgSend">'+I("phone")+'ارسال کد</button>'}
function renderLg(){const b=$("#lgBox");if(b)b.innerHTML=loginUI();const n=$("#wzNext");if(n&&S.wz)n.disabled=!wzOkStep()}
