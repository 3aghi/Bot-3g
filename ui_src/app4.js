
/* ───── رندر اصلی ───── */
LOAD.react=()=>ensure("react","/api/mini/react");
function tabs(){const t=[["home","خانه","home"],["build","ربات‌سازی","bot"],...((S.me&&S.me.features&&S.me.features.market)?[["market","بازار","store"]]:[]),...(funTabOn()?[["fun","سرگرمی","rocket"]]:[]),["earn","درآمد","gift"]];if(S.me&&S.me.is_factory_owner)t.push(["admin","مدیریت","crown"]);return t}
function view(){if(S.detail)return vDetail();return viewTab()+(S.tab!=="admin"&&!S.wz&&!S.kind?ownerGear():"")}
function viewTab(){switch(S.tab){case"build":return S.wz?vWizard():S.kind?vKind():vBuild();case"market":return vMarket();case"wallet":return vHome();case"earn":return vEarn();case"fun":return vFunHub();case"admin":return S.me.is_factory_owner?vAdmin():vHome();default:return vHome()}}
function render(){if(window.__importMode)return;const a=$("#app");if(!a||!S.me)return;delete a.dataset.loading;
const ae=document.activeElement;const fid=ae&&ae.id&&ae.tagName==="INPUT"&&!ae.closest(".sheet")?ae.id:null;let ss=0,se=0;try{if(fid){ss=ae.selectionStart;se=ae.selectionEnd}}catch(e){}const y=window.scrollY;
let h;try{h=view()}catch(e){h='<div class="error">خطا در نمایش: '+esc(e.message)+'</div>'}
a.innerHTML=h;
$("#nav").innerHTML=tabs().map(t=>'<button class="'+(S.tab===t[0]&&!(S.detail&&S.tab==="home"&&0)?"active":"")+'" data-a="tab" data-v="'+t[0]+'">'+I(t[2])+t[1]+'</button>').join("");
if(fid){const n=document.getElementById(fid);if(n){n.focus();try{n.setSelectionRange(ss,se)}catch(e){}}}
window.scrollTo(0,y);if(window.updProf)updProf()}

/* ───── اکشن‌ها ───── */
const NUMK=s=>String(s==null?"":s).trim();
const fv=id=>{const e=document.getElementById(id);return e?e.value:""};
const doneM=async()=>{S.market=null;S.react=null;await afterMoney();LOAD.market()};
const ACT={
tab:v=>{if(v==="wallet")v="home";if(typeof gateBlock==="function"&&gateBlock(v))return;stopAllFun();S.game=null;S.tab=v;S.detail=null;S.win=null;S.prod=null;if(v!=="build"){S.kind=null;S.wz=null}render();window.scrollTo(0,0)},
bg:()=>closeSheet(),
keysExport:(v,b)=>run(b,async()=>{const r=await api('/api/mini/admin/keys',{});toast(r.bad?fa(r.bad)+' توکن نیامد: '+r.why:r.left?'فرستاده شد؛ '+r.left+' ربات مانده، دوباره بزن':'کلیدها و توکن‌ها به پیوی تلگرامت فرستاده شد')}),
resetStats:(v,b)=>ask("همهٔ تراکنش‌ها، موجودی‌ها، سفارش‌ها، کاربران و ربات‌های بقیه پاک می‌شود. فقط ربات‌های خودت و توکن/کلیدها می‌مانند. قابل برگشت نیست (بکاپ به پیوی‌ات می‌رود). ادامه می‌دهی؟",()=>run(b,async()=>{await api("/api/mini/admin/reset",{confirm:true});S.admin=S.market=S.amarket=S.report=S.aorders=S.wallet=S.income=S.wide=S.react=null;await Promise.all([reloadMe(),reloadBots()]);toast("همه‌چیز صفر شد؛ آمار واقعی از حالا شروع می‌شود");render()})),
reqRefresh:()=>{S.reqs=null;render()},
ndSave:(v,b)=>run(b,async()=>{await api('/api/mini/admin/node',{a:'set',url:($('#nd_url')||{}).value||'',key:($('#nd_key')||{}).value||''});S.node=null;toast('سرور سوم ذخیره شد');render()}),
ndOff:(v,b)=>run(b,async()=>{await api('/api/mini/admin/node',{a:'off'});S.node=null;toast('خاموش شد');render()}),
ndCap:(v,b)=>run(b,async()=>{await api('/api/mini/admin/node',{a:'cap',n:Number(($('#nd_cap')||{}).value)||80000});S.node=null;toast('ذخیره شد');render()}),
ndMove:(v,b)=>run(b,async()=>{const r=await api('/api/mini/admin/node',{a:'move'});S.node=null;toast(r.moved.map(x=>x.error?'خطا '+x.id+': '+x.error:x.id+' ✓').join(' · ')||'چیزی منتقل نشد');render()}),notesClear:(v,b)=>run(b,async()=>{S.notes=await api("/api/mini/admin/notices",{action:"clear"});render()}),bsub:v=>{S.bsub=v;render()},msub:v=>{S.msub=v;S.win=null;S.prod=null;render()},bflt:v=>{S.bflt=v;render()},agrp:v=>{S.asub=({home:'wd',earn:'tasks',fun:'fun',mk:'market',build:'price',oth:'usr'})[v]||'wd';render()},agoto:v=>adminGo(v),asub:v=>{S.asub=v;if(v==="note")S.notes=null;render()},
rstGo:(v,b)=>run(b,async()=>{const fs=($('#rst_file')||{}).files||[];if(!fs.length)throw new Error('فایلی انتخاب نشده');let tot=0;for(const f of fs){let j;try{j=JSON.parse(await f.text())}catch(e){throw new Error('فایل JSON معتبر نیست')}if(j.kind!=='mother'||!j.tables)throw new Error('این فایل بکاپ ربات مادر نیست');for(const t of Object.keys(j.tables)){const d=j.tables[t],R=d.rows||[];for(let i=0;i<R.length||i===0;i+=250){toast('بازگردانی '+t+' …');const r=await api('/api/mini/admin/restore',{table:t,cols:d.cols,rows:R.slice(i,i+250),last:i+250>=R.length});tot+=r.n||0;if(!R.length)break}}}toast('انجام شد: '+tot+' ردیف')}),rdays:v=>{S.rdays=Number(v);S.report=null;render()},rcur:v=>{S.rcur=v;render()},
aoflt:v=>{S.aoflt=v;S.aorders=null;render()},
openLink:v=>{if(tg&&tg.openTelegramLink)tg.openTelegramLink(v);else window.open(v,"_blank")},
copyRef:()=>copy(S.me.ref_link),shareRef:()=>share(S.me.ref_link,"با این لینک به کارخانه ربات‌ساز بیا"),copyv:v=>copy(v),sharev:v=>share(v,""),copyRc:()=>copy(S._rc||""),chainGo:(v,b)=>run(b,async()=>{const r=await api('/api/mini/deposit/chain',{cur:v,amount:Number((document.getElementById('f_amt')||{}).value)});const o=document.getElementById('chainOut');if(o)o.innerHTML=chainBox(r)}),
/* کیف پول */
dep:v=>{if(!S.wallet){ensure("wallet","/api/mini/wallet").then(()=>depSheet(v))}else depSheet(v)},depTab:v=>depTab(v),
xfer:()=>{if(!S.wallet){ensure("wallet","/api/mini/wallet").then(()=>xferSheet())}else xferSheet()},xcur:v=>xferSheet(v),
wd:()=>{if(!S.wallet){ensure("wallet","/api/mini/wallet").then(()=>wdSheet())}else wdSheet()},wcur:v=>wdSheet(v),
reloadW:()=>{S.wallet=null;reloadMe().then(render)},connect:()=>{closeSheet();connectWallet()},disc:()=>ask("اتصال کیف پول قطع شود؟",disconnectWallet),
saveAddr:(v,b)=>run(b,async()=>{const a=fv("f_addr").trim();await api("/api/mini/wallet/address",{address:a});S.me.ton_wallet=a;if(S.wallet)S.wallet.ton_wallet=a;closeSheet();toast("ذخیره شد");render()}),
payStars:(v,b)=>run(b,async()=>{const r=await api("/api/mini/deposit/stars",{amount:fv("f_amt")});closeSheet();if(tg&&tg.openInvoice)tg.openInvoice(r.link,st=>{if(st==="paid"){toast("پرداخت موفق؛ موجودی به‌زودی اضافه می‌شود");setTimeout(afterMoney,2500)}else if(st==="failed")toast("پرداخت ناموفق بود",1)});else location.href=r.link}),
payTon:(v,b)=>run(b,async()=>{const a=parseFloat(fv("f_amt"));await sendDeposit(a)}),openWallet:()=>openWallet(),manualDep:()=>manualDep(parseFloat(fv('f_amt'))),chkDep:(v,b)=>run(b,async()=>{const r=await api('/api/mini/deposit/check',{});if(r&&r.found>0){S.wallet=r.wallet||null;toast('✅ شارژ ثبت شد');closeSheet();await afterMoney()}else toast(r&&r.checked?'هنوز واریزی دیده نشد؛ چند دقیقه بعد دوباره بزن.':'بررسی الان ممکن نبود؛ دوباره بزن.',1)}),connectPay:(v,b)=>{const a=parseFloat(fv("f_amt")),d=(S.wallet&&S.wallet.deposit)||{};if(!(a>0)){toast("اول مقدار را وارد کن.",1);return}if(a<parseFloat(d.min_ton||0)){toast("کمتر از حداقل شارژ است.",1);return}S.pendPay=a;setTimeout(()=>{S.pendPay=0},180000);closeSheet();connectWallet()},doXfer:(v,b)=>run(b,async()=>{const r=await api("/api/mini/transfer",{cur:v,to:fv("f_to"),amount:fv("f_amt")});closeSheet();toast(moneyT(v,r.net)+" ارسال شد");afterMoney()}),
setWalletCfg:(v,b)=>run(b,async()=>{await api("/api/mini/admin/wallet",{ton_address:fv("f_tonaddr"),memo_prefix:fv("f_memo"),toncenter_key:fv("f_tckey")});S.admin=null;toast("ذخیره شد");render()}),setHold:(v,b)=>run(b,async()=>{await api("/api/mini/admin/hold",{days:fv("f_hold")});S.admin=null;toast("ذخیره شد");render()}),doWd:(v,b)=>run(b,async()=>{const r=await api("/api/mini/withdraw",{cur:v,amount:fv("f_amt")});closeSheet();toast("درخواست #"+r.id+" ثبت شد");afterMoney()}),
txInfo:v=>{const all=((S.wallet&&S.wallet.history)||[]).concat((S.me.wallet&&S.me.wallet.history)||[]).concat((S.income&&S.income.tx)||[]);const t=all.find(x=>String(x.id)===String(v));if(t)txSheet(t)},
/* ممبر گسترده */
order:v=>orderSheet(v),usrFind:(v,b)=>run(b,async()=>{S._uq=fv("f_uq");S.usr=await api("/api/mini/admin/user/find",{q:S._uq});render()}),usrMe:(v,b)=>run(b,async()=>{S._uq="";S.usr=await api("/api/mini/admin/user/find",{q:"me"});render()}),usrCur:v=>{S._uq=fv("f_uq");S._ucur=v;render()},usrAdj:(v,b)=>run(b,async()=>{const r=await api("/api/mini/admin/user/adjust",{q:String(S.usr.id),cur:S._ucur||"ton",amount:fv("f_uamt")});S.usr=r.user;toast("انجام شد");await afterMoney();render()}),ld:()=>ldSheet(),ldpick:v=>{const i=$("#f_ldref");if(i)i.value=v},ldcur:v=>{S._ldcur=v;document.querySelectorAll(".sheet .chip").forEach(c=>c.classList.toggle("on",c.dataset.v===v))},doLd:(v,b)=>run(b,async()=>{const ref=fv("f_ldref"),cur=S._ldcur||"ton",l=S.ld||{};
const fin=async()=>{const r=await api("/api/mini/linkdoni/register",{ref,cur});closeSheet();toast(r.total>1?"ثبت شد؛ پست در "+fa(r.posted)+" از "+fa(r.total)+" گروه/کانال لینکدونی گذاشته شد":"ثبت شد و پست در لینکدونی گذاشته شد");S.ld=null;await afterMoney();LOAD.ld()};
const need=cur==="stars"?Math.ceil(Number(l.stars||0))-Math.floor(Number((S.me.wallet||{}).stars||0)):0;
if(need>0&&tg&&tg.openInvoice){const r=await api("/api/mini/deposit/stars",{amount:String(need)});toast("😅 "+fa(need)+" ⭐ کم داری؛ فاکتور باز شد، پرداخت کن تا پستت خودکار برود");tg.openInvoice(r.link,st=>{if(st==="paid"){let n=0;const t=setInterval(async()=>{n++;try{await afterMoney();if(Math.floor(Number((S.me.wallet||{}).stars||0))>=Math.ceil(Number(l.stars||0))){clearInterval(t);await fin()}else if(n>12)clearInterval(t)}catch(e){clearInterval(t);toast(e.message,1)}},2000)}else if(st==="failed")toast("پرداخت ناموفق بود",1)});return}
await fin()}),ldtheme:v=>{S.ldadm.theme=v;render()},ldemo:(v,b)=>run(b,async()=>{const r=await api("/api/mini/admin/linkdoni/emojitest",{});S.ldemo=r.result;render()}),ldadd:(v,b)=>run(b,async()=>{const r=await api("/api/mini/admin/linkdoni",{add:fv("f_ldch")});S.ldadm=Object.assign(S.ldadm,r);S.ld=null;toast("اضافه شد");render()}),ldtt:(v,b)=>run(b,async()=>{const [id,th]=String(v).split("|");const r=await api("/api/mini/admin/linkdoni",{settheme:{id,theme:th}});S.ldadm=Object.assign(S.ldadm,r);render()}),ldgadd:(v,b)=>run(b,async()=>{const r=await api("/api/mini/admin/linkdoni",{addgate:fv("f_ldgate")});S.ldadm=Object.assign(S.ldadm,r);S.ld=null;toast("اضافه شد");render()}),ldgrem:(v,b)=>run(b,async()=>{const r=await api("/api/mini/admin/linkdoni",{remgate:v});S.ldadm=Object.assign(S.ldadm,r);S.ld=null;render()}),ldrem:(v,b)=>run(b,async()=>{const r=await api("/api/mini/admin/linkdoni",{remove:v});S.ldadm=Object.assign(S.ldadm,r);S.ld=null;render()}),ldsave:(v,b)=>run(b,async()=>{S.ldadm=Object.assign(S.ldadm,await api("/api/mini/admin/linkdoni",{theme:S.ldadm.theme,ton:fv("f_ldton"),stars:fv("f_ldstars"),g3:fv("f_ldg3"),inv:fv("f_ldinv"),pct:fv("f_ldpct")}));S.ld=null;toast("ذخیره شد");render()}),ldon:(v,b)=>run(b,async()=>{S.ldadm=Object.assign(S.ldadm,await api("/api/mini/admin/linkdoni",{on:!S.ldadm.on}));S.ld=null;toast(S.ldadm.on?"لینکدونی روشن شد":"خاموش شد");render()}),ocur:v=>{S._ocur=v;document.querySelectorAll(".sheet .chip").forEach(c=>c.classList.toggle("on",c.dataset.v===v))},
doOrder:(v,b)=>run(b,async()=>{const r=await api("/api/mini/wide/order",{n:v,cur:S._ocur,chat:fv("f_chat")});closeSheet();toast("کمپین #"+r.id+" فعال شد");S.wide=null;await afterMoney();LOAD.wide()}),
wlink:(v,b)=>run(b,async()=>{const r=await api("/api/mini/wide/link",{});sheet(I("link")+"لینک مخصوص تو",'<div class="codebox">'+esc(r.link)+'</div><div class="flex" style="margin-top:12px"><button class="btn sm" data-a="copyv" data-v="'+esc(r.link)+'">'+I("copy")+'کپی</button><button class="btn sm ghost" data-a="sharev" data-v="'+esc(r.link)+'">'+I("share")+'اشتراک</button></div>',"هر عضوی که از این لینک بیاید و بماند به حساب تو ثبت می‌شود.")}),
wclaim:(v,b)=>run(b,async()=>{const r=await api("/api/mini/wide/claim",{});toast(fa(r.members)+" ممبر · "+tonF(r.ton)+" گرام");S.wide=null;await afterMoney();LOAD.wide()}),
/* ری‌اکشن */
rxOrder:v=>{if(!S.react)return toast("در حال دریافت اطلاعات…",1);const mm=S.react.modes.find(x=>x.id===v);if(mm&&mm.soon)return toast("این حالت به‌زودی فعال می‌شود",1);if(!(S.react.capacity||{}).accounts)return toast(S.react.note||"ظرفیت ری‌اکشن فعلاً صفر است",1);rxSheet(v)},
rxcur:v=>{S.rx.cur=v;document.querySelectorAll(".sheet .chip").forEach(c=>c.classList.toggle("on",c.dataset.v===v));rxCalc()},
rxPick:v=>{rxKeep();S.rx.emoji=v;rxDraw()},
rxProbe:(v,b)=>run(b,async()=>{rxKeep();const R=S.rx;const r=await api("/api/mini/react/probe",{target:R.target.trim(),mode:R.mode});R.info=r;R.emoji="";const list=R.mode==="premium"?r.custom:r.plain;if(list.length===1)R.emoji=R.mode==="premium"?list[0].id:list[0].e;rxDraw()}),
doRx:(v,b)=>run(b,async()=>{rxKeep();const R=S.rx;if(!R.emoji)throw Error("اول ری‌اکشن را انتخاب کن.");const r=await api("/api/mini/react/order",{mode:R.mode,target:R.target.trim(),count:R.count||0,posts:R.mode==="auto"?(R.posts||0):1,cur:R.cur,emoji:R.emoji});closeSheet();toast("سفارش ری‌اکشن #"+r.id+" ثبت شد");S.react=null;await afterMoney();LOAD.react()}),
/* بازار */
win:v=>{S.win=/^\d+$/.test(v)?Number(v):String(v);render();window.scrollTo(0,0)},winClose:()=>{S.win=null;S.prod=null;render()},
prod:v=>{S.prod=v;render();window.scrollTo(0,0)},prodBack:()=>{S.prod=null;render()},
selAcc:v=>{S.selAcc=v;render()},selTier:v=>{S.selTier=v;render()},
buy:v=>{const [id,c]=v.split(":");buySheet(id,c)},folder:v=>folderSheet(v),pf:v=>priceSheet(v),
doBuy:(v,b)=>{const [id,c]=v.split(":");const [p,w]=findProd(id);const f=document.getElementById("f_field"),q=document.getElementById("f_qty"),qty=q?Number(q.value):1,sticker=p&&p.delivery==="sticker_order",unit=p?(c==="ton"?p.ton:c==="stars"?p.stars:p.usd):0,max=Number(w?.capacity||(S.market&&S.market.sticker_capacity&&S.market.sticker_capacity.available)||0);if(sticker&&(!Number.isSafeInteger(qty)||qty<1||qty>max)){toast("تعداد باید بین ۱ تا "+fa(max)+" حساب باشد.",1);return}const go=()=>run(b,async()=>{const r=await api("/api/mini/market/buy",{product_id:id,cur:c,field:f?f.value:"",quantity:qty});closeSheet();toast(r.order&&r.order.status==="delivered"?"خرید انجام و تحویل شد ✅":"سفارش ثبت شد؛ بعد از تأیید مالک تحویل می‌شود");await afterMoney();S.market=await api("/api/mini/market");render();if(r.order)receiptSheet(r.order)});if(sticker)ask("تعداد حساب: "+fa(qty)+"\nقیمت هر حساب: "+money(c,unit)+"\nمبلغ کل: "+money(c,unit*qty)+"\n\nسفارش ثبت شود؟",go);else go()},
receipt:v=>{const o=((S.market||{}).orders||[]).find(x=>String(x.id)===String(v));if(o)receiptSheet(o)},
accAdd:v=>accSheet(v),
/* ربات‌ها */
managed:(v,b)=>run(b,async()=>{const r=await api("/api/mini/build/managed",{kind:v});ACT.openLink(r.link);toast("ساخت را در تلگرام تأیید کن؛ ربات خودکار روشن می‌شود")}),
bdel:()=>ask("ربات و همهٔ داده‌هایش برای همیشه حذف شود؟"+(S.detail.left_days>0?" ⚠ "+fa(S.detail.left_days)+" روز مدت باقی‌مانده هم از بین می‌رود و پولی برنمی‌گردد.":""),async()=>{try{await api("/api/mini/bots/"+S.detail.id+"/action",{action:"delete"});S.detail=null;await reloadBots();toast("حذف شد");render()}catch(e){toast(e.message,1)}}),
openBot:async v=>{try{S.detail=await api("/api/mini/bots/"+v);render();window.scrollTo(0,0)}catch(e){toast(e.message,1)}},closeBot:()=>{S.detail=null;render()},
gotoBot:async v=>{closeSheet();S.tab="build";S.bsub="mine";S.kind=null;S.wz=null;await reloadBots();ACT.openBot(v)},
bact:(v,b)=>run(b,async()=>{const r=await api("/api/mini/bots/"+S.detail.id+"/action",{action:v});if(!r.ok)toast(r.message||"انجام نشد",1);else toast("انجام شد");S.detail=await api("/api/mini/bots/"+S.detail.id);const x=S.bots.find(q=>q.id===S.detail.id);if(x)x.status=S.detail.status;render()}),
renew:()=>renewSheet(),upgrade:()=>upgradeSheet(),acct:()=>{S.al=null;acctSheet()},
xacc:()=>xaccSheet(),
xaAdd:(v,b)=>run(b,async()=>{const r=await api("/api/mini/bots/"+S.detail.id+"/account",{step:"xadd"});S.detail=await api("/api/mini/bots/"+S.detail.id);S.al={step:"phone",slot:r.slot};acctSheet()}),
xaLogin:v=>{S.al={step:"phone",slot:Number(v)};acctSheet()},
xaDel:(v,b)=>ask("این اکانت اسکنر حذف شود؟",()=>run(b,async()=>{await api("/api/mini/bots/"+S.detail.id+"/account",{step:"logout",slot:Number(v)});S.detail=await api("/api/mini/bots/"+S.detail.id);xaccSheet()})),
alSend:(v,b)=>run(b,async()=>{const r=await api("/api/mini/bots/"+S.detail.id+"/account",{step:"send",slot:(S.al||{}).slot||0,phone:fv("al_p").trim()});S.al={step:"code",slot:(S.al||{}).slot||0,hash:r.hash};acctSheet();toast("کد فرستاده شد")}),
alCode:(v,b)=>run(b,async()=>{const r=await api("/api/mini/bots/"+S.detail.id+"/account",{step:"code",hash:(S.al||{}).hash,code:fv("al_c").trim()});if(r.need_password){S.al={step:"password"};acctSheet();return}await alDone()}),
alPass:(v,b)=>run(b,async()=>{await api("/api/mini/bots/"+S.detail.id+"/account",{step:"password",slot:(S.al||{}).slot||0,password:fv("al_w")});await alDone()}),
alOut:(v,b)=>ask("از اکانت خارج شوم؟",()=>run(b,async()=>{await api("/api/mini/bots/"+S.detail.id+"/account",{step:"logout"});S.al=null;S.detail=await api("/api/mini/bots/"+S.detail.id);closeSheet();toast("خارج شد");render()})),
doUp:(v,b)=>{const [tier,d,c]=v.split(":");run(b,async()=>{const g=(S.detail.upgrades||[]).find(x=>x.tier===tier),body={tier,days:Number(d),cur:c};if(g&&g.needs_api&&!S.detail.api_ok){body.api_id=fv("up_aid").trim();body.api_hash=fv("up_ah").trim()}await api("/api/mini/bots/"+S.detail.id+"/upgrade",body);closeSheet();toast("ارتقا انجام شد");S.detail=await api("/api/mini/bots/"+S.detail.id);S.kinds=null;await reloadMe();await reloadBots();render()})},
doRenew:(v,b)=>{const [d,c]=v.split(":");run(b,async()=>{await api("/api/mini/bots/"+S.detail.id+"/renew",{days:d,cur:c});closeSheet();toast("تمدید شد");S.detail=await api("/api/mini/bots/"+S.detail.id);await reloadMe();render()})},
/* ویزارد ساخت */
kind:v=>{S.kind=v;render();window.scrollTo(0,0)},kindBack:()=>{S.kind=null;render()},
wzStart:()=>wzStart(),
wzBack:()=>{const st=wzSteps(),i=st.indexOf(S.wz.step);if(i>0){S.wz.step=st[i-1]}else{S.wz=null;S.lg=null}render();window.scrollTo(0,0)},
wzNext:()=>{if(!wzOkStep())return;const st=wzSteps(),i=st.indexOf(S.wz.step);S.wz.step=st[i+1];if(S.wz.step==="login"&&!(S.lg&&S.lg.ctx==="wz"))S.lg={ctx:"wz",phase:"phone"};render();window.scrollTo(0,0)},
wzTier:v=>{S.wz.tier=v;S.wz.days=((wzTier().options||[])[0]||{}).days||0;wzFixCur();render()},wzDays:v=>{S.wz.days=Number(v);wzFixCur();render()},wzCur:v=>{S.wz.cur=v;render()},
wzCoupon:(v,b)=>run(b,async()=>{const w=S.wz,code=(w.ccode||"").trim();if(!code)return;const r=await api("/api/mini/build/quote",{kind:w.kind,tier:w.tier,days:w.days||null,coupon:code});const c=r.quote&&r.quote.coupon;if(!c)throw new Error("کد معتبر نیست");w.coupon=c.code;w.cpct=c.pct;w.cfix=c.fixed_ton||0;toast("کد تخفیف اعمال شد");render()}),
wzCouponClear:()=>{const w=S.wz;w.coupon="";w.cpct=0;w.cfix=0;w.ccode="";render()},
cpSave:(v,b)=>run(b,async()=>{const g=id=>($("#"+id)||{}).value||"";const r=await api("/api/mini/admin/coupon",{code:g("cp_code"),pct:g("cp_pct"),max_uses:g("cp_max"),expires_at:g("cp_exp")});S.coupons=r.coupons;toast("کد ذخیره شد");render()}),
cpDel:(v,b)=>ask("این کد تخفیف حذف شود؟",()=>run(b,async()=>{const r=await api("/api/mini/admin/coupon",{code:v,delete:true});S.coupons=r.coupons;render()})),
cpTog:(v,b)=>run(b,async()=>{const c=(S.coupons||[]).find(x=>x.code===v);if(!c)return;const r=await api("/api/mini/admin/coupon",{code:c.code,pct:c.pct,max_uses:c.max_uses,expires_at:c.expires_at,active:!c.active});S.coupons=r.coupons;render()}),
wzChart:()=>{const k=wzK();sheet(I("tag")+"مقایسهٔ نسخه‌ها — "+esc(k.name),'<div class="rtl" style="line-height:1.9">'+k.tiers.map(t=>'<div class="card" style="margin-bottom:8px"><b>'+esc(t.name)+(t.free?' · رایگان':'')+'</b><div class="muted" style="font-size:12px;margin-top:4px">'+esc(t.info||"—")+'</div><div style="margin-top:6px;font-size:12px">'+(t.options.length?t.options.map(o=>fa(o.days)+" روز: "+[o.ton?tonF(o.ton)+" گرام":"",o.stars?starF(o.stars)+" استارز":""].filter(Boolean).join(" / ")).join(" · "):(t.free?"بدون هزینه":(t.surcharge.ton||t.surcharge.stars)?"افزونه: "+[t.surcharge.ton?tonF(t.surcharge.ton)+" گرام":"",t.surcharge.stars?starF(t.surcharge.stars)+" استارز":""].filter(Boolean).join(" / "):"قیمت توسط مالک تعیین می‌شود"))+'</div></div>').join("")+'</div>')},
wzOther:(v,b)=>{S.wz.other=b.checked;render()},
wzCheck:(v,b)=>run(b,async()=>{const r=await api("/api/mini/build/token",{token:S.wz.token.trim()});S.wz.tinfo={username:r.username,name:r.name};render()}),
wzCreate:(v,b)=>run(b,async()=>{const w=S.wz,k=wzK();const body={kind:w.kind,token:w.token.trim(),tier:w.tier,days:w.days||null,cur:w.cur};if((w.cpct||w.cfix)&&w.coupon)body.coupon=w.coupon;if(w.other&&w.owner.trim())body.owner_id=w.owner.trim();if(k.needs_api||wzTier().needs_api){body.api_id=w.api_id.trim();body.api_hash=w.api_hash.trim()}if(k.needs_login&&S.lg&&S.lg.login_id)body.login_id=S.lg.login_id;
 const r=await api("/api/mini/build/create",body);w.token="";w.api_hash="";S.wz=null;S.kind=null;S.lg=null;S.kinds=null;doneSheet(r);await Promise.all([reloadMe(),reloadBots()]);render()}),
/* ورود اکانت */
lgSend:(v,b)=>run(b,async()=>{const L=S.lg;L.err="";const phone=fv("lg_phone").trim();L.phone=phone;try{let r;if(L.ctx==="wz")r=await api("/api/mini/build/hunter/send",{api_id:S.wz.api_id.trim(),api_hash:S.wz.api_hash.trim(),phone});else r=await api("/api/mini/selfacc/send",{bot_id:L.bot_id,phone});L.login_id=r.login_id;L.phone=r.phone||phone;L.phase="code"}catch(e){L.err=e.message}renderLg()}),
lgCode:(v,b)=>run(b,async()=>{const L=S.lg;L.err="";try{const r=await api("/api/mini/login/code",{login_id:L.login_id,code:fv("lg_code").trim()});lgResult(r)}catch(e){L.err=e.message}renderLg()}),
lgPw:(v,b)=>run(b,async()=>{const L=S.lg;L.err="";try{const r=await api("/api/mini/login/password",{login_id:L.login_id,password:fv("lg_pw")});lgResult(r)}catch(e){L.err=e.message}renderLg()}),
lgCancel:async()=>{const L=S.lg;if(L&&L.login_id){try{await api("/api/mini/login/cancel",{login_id:L.login_id})}catch(e){}}if(L&&L.ctx==="acc"){closeSheet();S.lg=null}else S.lg={ctx:"wz",phase:"phone"};renderLg()},
/* مدیریت */
wdok:(v,b)=>ask("پرداخت این برداشت را تأیید می‌کنی؟ (فقط بعد از ارسال واقعی)",()=>run(b,async()=>{await api("/api/mini/admin/withdraw/"+v,{approve:true});toast("ثبت شد");S.admin=null;LOAD.admin()})),
wdno:(v,b)=>ask("رد شود و مبلغ به کاربر برگردد؟",()=>run(b,async()=>{await api("/api/mini/admin/withdraw/"+v,{approve:false});toast("رد شد");S.admin=null;LOAD.admin()})),
ordok:(v,b)=>{const o=(S.amarket?.orders||[]).find(x=>String(x.id)===String(v));const q=o?.delivery==="sticker_order"?"پک بررسی شده و کمپین استیکر شروع شود؟":"سفارش تحویل داده شد؟ (خریدار پیام می‌گیرد)";ask(q,()=>run(b,async()=>{const r=await api("/api/mini/admin/market/order/"+v,{done:true});S.amarket=r.state;S.aorders=null;toast("ثبت شد");render()}))},
ordno:(v,b)=>ask("سفارش رد شود و پول به خریدار برگردد؟",()=>run(b,async()=>{const r=await api("/api/mini/admin/market/order/"+v,{done:false});S.amarket=r.state;S.aorders=null;toast("برگشت خورد");render()})),
gridEdit:v=>gridSheet(v),selfOn:(v,b)=>run(b,async()=>{const r=await api('/api/mini/admin/market/selfon',{on:v==='1'});S.amarket=r.state;S.market=null;toast(v==='1'?'سلف هوشمند در بازار فعال شد':'سلف هوشمند خاموش شد');render()}),
uploaderWide:(v,b)=>{const [id,on]=String(v).split(":");run(b,async()=>{const r=await api("/api/mini/admin/market/uploader-wide",{bot_id:id,on:on==="1"});S.amarket=r.state;toast(on==="1"?"آپلودر به شبکهٔ گسترده اضافه شد":"آپلودر از شبکهٔ گسترده خارج شد");render()})},
upCfgSave:(v,b)=>run(b,async()=>{const r=await api("/api/mini/admin/market/uploader-config",{action:"save",ad_text:document.getElementById("up_ad_text")?.value||"",ad_btn:document.getElementById("up_ad_btn")?.value||"",ad_url:document.getElementById("up_ad_url")?.value||""});S.amarket=r.state;toast("تنظیمات روی "+r.applied+" آپلودر رایگان اعمال شد");render()}),
upFjAdd:(v,b)=>run(b,async()=>{const ref=document.getElementById("up_fj_ref")?.value||"";const r=await api("/api/mini/admin/market/uploader-config",{action:"fj_add",ref});S.amarket=r.state;toast("کانال جوین اجباری اضافه شد؛ "+r.applied+" آپلودر به‌روزرسانی شد");render()}),
upFjDel:(v,b)=>run(b,async()=>{const r=await api("/api/mini/admin/market/uploader-config",{action:"fj_del",chat_id:v});S.amarket=r.state;toast("کانال حذف شد؛ "+r.applied+" آپلودر به‌روزرسانی شد");render()}),
stickerGridEdit:()=>stickerGridSheet(),
saveStickerGrid:(v,b)=>run(b,async()=>{const grid={};[1,7,15,30].forEach(d=>grid[String(d)]={ton:fv("sg_"+d+"_t"),stars:fv("sg_"+d+"_s"),usd:fv("sg_"+d+"_u")});const r=await api("/api/mini/admin/market/stickergrid",{grid});S.amarket=r.state;S.market=null;closeSheet();toast("قیمت کمپین استیکر ذخیره شد");render()}),
saveGrid:(v,b)=>run(b,async()=>{const A=S.amarket,grid={};A.tiers.forEach(t=>A.days.forEach(d=>{const p="g_"+t+"_"+d;grid[t+":"+d]={ton:fv(p+"_t"),stars:fv(p+"_s"),snow:fv(p+"_n")}}));const r=await api("/api/mini/admin/market/selfgrid",{bot_id:v,grid});S.amarket=r.state;S.market=null;closeSheet();toast("قیمت‌ها ذخیره شد");render()}),
gmEdit:v=>gmSheet(v),
seedMarket:(v,b)=>run(b,async()=>{const r=await api("/api/mini/admin/market/seed",{});S.amarket=r.state;S.market=null;toast(r.added?r.added+" محصول به بازار اضافه شد":"چیز تازه‌ای برای افزودن نبود");render()}),
saveGm:(v,b)=>run(b,async()=>{const rows=[...document.querySelectorAll('.prows[data-tier="gm"] .prow')].map(r=>({days:r.querySelector(".pr_d").value,ton:r.querySelector(".pr_t").value,stars:r.querySelector(".pr_s").value}));const r=await api("/api/mini/admin/market/daysgrid",{bot_id:v,rows});S.amarket=r.state;S.market=null;closeSheet();toast("ذخیره شد");render()}),
winEdit:v=>winSheet(v),
saveWin:(v,b)=>run(b,async()=>{const r=await api("/api/mini/admin/market/window",{bot_id:v,title:fv("w_title"),descr:fv("w_descr"),hide:document.getElementById("w_hide").checked});S.amarket=r.state;S.market=null;closeSheet();toast("ذخیره شد");render()}),
prodEdit:v=>{const [b,p]=v.split(":");prodSheet(b,p)},
saveProd:(v,b)=>{const [bid,pid]=v.split(":");run(b,async()=>{const r=await api("/api/mini/admin/market/product",{bot_id:bid,id:pid==="0"?null:pid,title:fv("p_title"),descr:fv("p_descr"),ton:fv("p_ton"),stars:fv("p_stars"),prompt:fv("p_prompt"),coin:fv("p_coin"),active:document.getElementById("p_active").checked});S.amarket=r.state;S.market=null;closeSheet();toast("ذخیره شد");render()})},
delProd:(v,b)=>{const [bid,pid]=v.split(":");ask("این محصول حذف شود؟",()=>run(b,async()=>{const r=await api("/api/mini/admin/market/product",{bot_id:bid,id:pid,delete:true});S.amarket=r.state;S.market=null;closeSheet();toast("حذف شد");render()}))},
priceRx:()=>pricingSheet("_rx"),priceKind:v=>pricingSheet(v),
savePrice:(v,b)=>run(b,async()=>{const p=S.pricing,items=[],plans=[],free_days={};const add=(key,t,s)=>items.push({key,ton:fv(t).trim(),stars:fv(s).trim()});
 if(v==="_rx")["normal","premium","auto"].forEach(m=>add("rx:"+m,"rx_"+m+"_t","rx_"+m+"_s"));
 else{const k=p.kinds.find(x=>x.id===v);add("build:"+v,"pk_b_t","pk_b_s");k.tiers.forEach(t=>{if(t.free){free_days[v]=fv("pk_free_"+t.id).trim()||"0";return}const rows=[];document.querySelectorAll('.prows[data-tier="'+t.id+'"] .prow').forEach(r=>{const d=r.querySelector(".pr_d").value.trim(),tt=r.querySelector(".pr_t").value.trim(),ss=r.querySelector(".pr_s").value.trim();if(d||tt||ss)rows.push({days:d,ton:tt,stars:ss})});plans.push({kind:v,tier:t.id,rows})})}
 const body={items};if(plans.length)body.plans=plans;if(Object.keys(free_days).length)body.free_days=free_days;
 const r=await api("/api/mini/admin/pricing",body);S.pricing=r.state;S.kinds=null;S.react=null;closeSheet();toast("قیمت‌ها ذخیره شد؛ دکمه‌های ربات کارخانه هم همین قیمت را دارند");render()}),
prAdd:v=>{const box=document.querySelector('.prows[data-tier="'+v+'"]');if(box)box.insertAdjacentHTML("beforeend",prRow(v,{}))},
prDel:(v,b)=>{const r=b&&b.closest(".prow");if(r)r.remove()},
};
function lgResult(r){const L=S.lg;if(r.step==="password"){L.phase="pw";return}
if(r.step==="done"){if(L.ctx==="acc"){closeSheet();S.lg=null;S.selAcc=r.account_id;S.market=null;toast("اکانت اضافه شد؛ حالا پلن را انتخاب کن");LOAD.market();render()}else{L.phase="done";L.me=r.me}}}

/* ───── ورودی‌ها و کلیک ───── */
let _dt=null;const later=(f,ms)=>{clearTimeout(_dt);_dt=setTimeout(f,ms)};
document.addEventListener("input",e=>{const t=e.target;if(!t||!t.tagName)return;
if(t.dataset.w&&S.wz){S.wz[t.dataset.w]=t.value;if(t.dataset.w==="token"){S.wz.tinfo=null;const x=$("#wzTok");if(x)x.innerHTML=""}const n=$("#wzNext");if(n)n.disabled=!wzOkStep();return}
const s=t.dataset.s;if(!s)return;
if(s==="mq"){S.mq=t.value;later(render,160)}else if(s==="bq"){S.bq=t.value;later(render,160)}
else if(s==="aouser"){S.aouser=t.value.trim();later(()=>{S.aorders=null;render()},400)}
else if(s==="rxcalc")rxCalc()});
document.addEventListener("click",e=>{const t=e.target.closest("[data-a]");if(!t)return;if(t.classList.contains("sheetbg")&&e.target!==t)return;const f=ACT[t.dataset.a];if(f){if(t.type!=="checkbox")e.preventDefault();f(t.dataset.v,t)}});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeSheet()});
