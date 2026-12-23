/* ───── بیلبورد: بنر صفحهٔ اصلی، اجارهٔ پولی توسط کاربر، مدیریت مالک ───── */
LOAD.bb=()=>ensure("bb","/api/mini/billboards");
LOAD.bbadm=()=>ensure("bbadm","/api/mini/admin/billboards");
const BB_DAYS=[1,7,30,90];
const bbP=(prices,d)=>(Array.isArray(prices)?prices.find(x=>x.days===d):(prices||{})[d])||{};
let BB_T=null,BB_TOUCH=0;
function bbIdx(r){const c=r.children;if(!c.length)return 0;const rc=r.getBoundingClientRect(),mid=rc.left+rc.width/2;let bi=0,bd=1e9;for(let i=0;i<c.length;i++){const q=c[i].getBoundingClientRect(),d=Math.abs(q.left+q.width/2-mid);if(d<bd){bd=d;bi=i}}return bi}
function bbDots(){const r=document.getElementById("bbRail"),d=document.getElementById("bbDots");if(!r||!d)return;const k=bbIdx(r);Array.prototype.forEach.call(d.children,(x,i)=>x.classList.toggle("on",i===k))}
function bbTick(){const r=document.getElementById("bbRail");if(!r||r.children.length<2||document.hidden||Date.now()-BB_TOUCH<9000)return;const n=(bbIdx(r)+1)%r.children.length;try{r.children[n].scrollIntoView({behavior:"smooth",inline:"center",block:"nearest"})}catch(e){}}
function bbStart(){if(BB_T)return;BB_T=setInterval(bbTick,4500);document.addEventListener("scroll",e=>{if(e.target&&e.target.id==="bbRail")bbDots()},true);document.addEventListener("touchstart",e=>{if(e.target.closest&&e.target.closest("#bbRail"))BB_TOUCH=Date.now()},{passive:true})}
function vBillboards(){LOAD.bb();const b=S.bb;if(!b)return"";bbStart();const it=b.items||[];let h="";
 if(it.length){h+='<div class="bbwrap"><div class="bbrail" id="bbRail">'+it.map(x=>'<button class="bbitem" data-a="bbOpen" data-v="'+esc(x.target_url)+'"><img src="'+esc(x.image_url)+'" alt="'+esc(x.title||"بیلبورد")+'" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="var q=this.closest(\'.bbitem\');if(q)q.remove()">'+(x.title?'<div class="bbt">'+esc(x.title)+'</div>':"")+(x.kind==="rental"?'<span class="bbad">تبلیغ</span>':"")+'</button>').join("")+'</div>'+(it.length>1?'<div class="bbdots" id="bbDots">'+it.map((x,i)=>'<i class="'+(i?"":"on")+'"></i>').join("")+'</div>':"")+'</div>'}
 if(b.enabled&&it.length&&S.tab==="home")h+='<div class="bbrent"><small class="muted">برای تبلیغ خودت: بازار ← بیلبورد</small></div>';
 return h}
function bbFolders(p){return '<div class="kgrid" style="grid-template-columns:repeat(2,1fr)">'+BB_DAYS.map(d=>{const x=bbP(p,d);const pr=[x.ton>0?tonF(x.ton)+" گرام":"",x.stars>0?starF(x.stars)+" استارز":""].filter(Boolean).join(" / ");return '<button class="kcard" data-a="bbRent" data-v="'+d+'"><div class="avatar">'+I("tag")+'</div><b>'+fa(d)+' روزه</b><small>'+(pr||"قیمت تعیین نشده")+'</small></button>'}).join("")+'</div>'}
function bbPriceTable(p){return '<div class="card" style="margin:8px 0">'+BB_DAYS.map(d=>{const x=bbP(p,d);return '<div class="row"><span>'+fa(d)+' روز</span><span>'+(x.stars>0?money("stars",x.stars):'<small class="muted">—</small>')+' · '+(x.ton>0?money("ton",x.ton):'<small class="muted">—</small>')+'</span></div>'}).join("")+'</div>'}
function bbRentSheet(pre){const b=S.bb;if(!b||!b.enabled)return toast("اجارهٔ بیلبورد فعلاً غیرفعال است",1);
 const any=BB_DAYS.some(d=>{const x=bbP(b.prices,d);return x.stars>0||x.ton>0});
 if(!any)return toast("مالک هنوز قیمت بیلبورد را تعیین نکرده است",1);
 sheet(I("tag")+"اجارهٔ بیلبورد",'<div class="muted" style="margin-bottom:6px">بنر تو در صفحهٔ اصلی مینی‌اپ برای همهٔ کاربران نمایش داده می‌شود.</div>'+bbPriceTable(b.prices)+
 '<input id="bb_title" maxlength="80" placeholder="عنوان کوتاه (اختیاری)" style="width:100%;margin:5px 0">'+
 bbPicker("bb_img","")+
 '<input id="bb_url" dir="ltr" inputmode="url" placeholder="لینک مقصد (https://t.me/…)" style="width:100%;margin:5px 0">'+
 '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:5px 0"><select id="bb_days">'+BB_DAYS.map(d=>'<option value="'+d+'"'+(d===(Number(pre)||7)?" selected":"")+'>'+fa(d)+' روز</option>').join("")+'</select><select id="bb_cur"><option value="stars">استارز</option><option value="ton">گرام</option></select></div>'+
 '<small class="muted" style="display:block;margin-bottom:8px">هزینه از موجودی کیف پولت کم می‌شود. تصویر باید روی یک آدرس HTTPS در دسترس باشد.</small>'+
 '<button class="btn full" data-a="bbRentGo">'+I("check")+'پرداخت و نمایش بنر</button>')}
function vBBMarket(){LOAD.bb();const b=S.bb;if(!b)return skel(3);
 return '<div class="card"><div class="row" style="padding-top:0"><b>'+I("tag")+' اجارهٔ بیلبورد</b>'+pillF(b.enabled?"فعال":"غیرفعال",b.enabled?"on":"off")+'</div><small class="muted" style="display:block;margin-bottom:8px">بنر تو بالای صفحهٔ اصلی و بخش سرگرمی برای همهٔ کاربران نمایش داده می‌شود و خودکار ورق می‌خورد. تصویر و لینک مقصد را خودت می‌دهی؛ مدت: ۱، ۷، ۳۰ یا ۹۰ روز.</small>'+bbFolders(b.prices)+'</div>'+vBillboards()}
function bbPicker(id,val){return '<div class="bbpick"><input type="hidden" id="'+id+'" value="'+esc(val)+'"><img id="'+id+'_pv" class="bbpv" alt=""'+(val?' src="'+esc(val)+'"':' style="display:none"')+'><label class="btn sm ghost bbpl">'+I("plus")+'انتخاب عکس از گالری<input type="file" accept="image/*" class="bbfile" data-t="'+id+'" hidden></label><small class="muted">عکس خودکار کوچک و بهینه می‌شود (بهترین نسبت ۱۶:۷)</small></div>'}
function bbShrink(file,cb){const fr=new FileReader();fr.onerror=()=>cb("");fr.onload=()=>{const im=new Image();im.onerror=()=>cb("");im.onload=()=>{let out="";for(const [w,q] of [[800,.72],[640,.6],[520,.5],[400,.45]]){const k=Math.min(1,w/im.width),c=document.createElement("canvas");c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);out=c.toDataURL("image/jpeg",q);if(out.length<=110000)break}cb(out.length<=380000?out:"")};im.src=fr.result};fr.readAsDataURL(file)}
document.addEventListener("change",e=>{const t=e.target;if(!t||!t.classList||!t.classList.contains("bbfile"))return;const f=t.files&&t.files[0];if(!f)return;bbShrink(f,u=>{if(!u){toast("عکس خوانده نشد یا زیادی بزرگ است");return}const id=t.dataset.t,h=document.getElementById(id),pv=document.getElementById(id+"_pv");if(h)h.value=u;if(pv){pv.src=u;pv.style.display="block"}toast("عکس آماده شد")})});
const bbv=id=>((document.getElementById(id)||{}).value||"").trim();
function bbForm(x){x=x||{};return '<input id="bba_title" maxlength="80" placeholder="عنوان (اختیاری)" value="'+esc(x.title||"")+'" style="width:100%;margin:4px 0">'+
 bbPicker("bba_img",x.image_url||"")+
 '<input id="bba_url" dir="ltr" inputmode="url" placeholder="لینک مقصد https" value="'+esc(x.target_url||"")+'" style="width:100%;margin:4px 0">'+
 '<input id="bba_sort" inputmode="numeric" placeholder="ترتیب نمایش (کوچک‌تر اول)" value="'+(x.sort_order==null?"":esc(x.sort_order))+'" style="width:100%;margin:4px 0">'}
function vAdminBB(){LOAD.bbadm();const a=S.bbadm;let h=hero("بیلبورد","بنرهای صفحهٔ اصلی مینی‌اپ و اجارهٔ پولی برای کاربران",false,"tag");if(!a)return h+skel(3);
 h+='<div class="card"><div class="row" style="padding-top:0"><b>اجارهٔ بیلبورد توسط کاربران</b>'+pillF(a.enabled?"روشن":"خاموش",a.enabled?"on":"off")+'</div><button class="btn sm ghost" data-a="bbMarket">'+(a.enabled?"خاموش کردن":"روشن کردن")+'</button></div>';
 h+='<div class="card" style="margin-top:12px"><div class="row" style="padding-top:0"><b>'+I("coins")+' قیمت اجاره</b></div><small class="muted" style="display:block;margin-bottom:8px">قیمت هر مدت به استارز و گرام. صفر یا خالی = آن گزینه فروخته نمی‌شود.</small>'+
 BB_DAYS.map(d=>{const p=bbP(a.prices,d);return '<div style="display:grid;grid-template-columns:60px 1fr 1fr;gap:6px;align-items:center;margin:5px 0"><span>'+fa(d)+' روز</span><input id="bbp_'+d+'_s" inputmode="numeric" placeholder="استارز" value="'+(p.stars>0?p.stars:"")+'"><input id="bbp_'+d+'_t" inputmode="decimal" placeholder="گرام" value="'+(p.ton>0?p.ton:"")+'"></div>'}).join("")+
 '<button class="btn full" style="margin-top:6px" data-a="bbPrices">ذخیرهٔ قیمت‌ها</button></div>';
 h+='<div class="section"><span>'+I("film")+'بنرهای مالک</span></div>';
 h+=(a.billboards.length?a.billboards.map(x=>'<div class="card" style="margin-bottom:8px"><div class="row" style="padding-top:0;align-items:center"><img class="bbthumb" src="'+esc(x.image_url)+'" alt="" referrerpolicy="no-referrer" onerror="this.style.visibility=\'hidden\'"><b style="flex:1;margin:0 8px">'+esc(x.title||"بدون عنوان")+'</b>'+pillF(x.active?"فعال":"خاموش",x.active?"on":"off")+'</div><div class="flex" style="margin-top:8px"><button class="btn sm ghost" data-a="bbToggle" data-v="'+x.id+'">'+(x.active?"خاموش":"فعال")+'</button><button class="btn sm ghost" data-a="bbEdit" data-v="'+x.id+'">'+I("edit")+'ویرایش</button><button class="btn sm ghost" data-a="bbDel" data-v="'+x.id+'">'+I("trash")+'</button></div></div>').join(""):'<div class="card">'+empty("film","هنوز بنری نگذاشته‌ای.")+'</div>');
 h+='<div class="card" style="margin-top:12px"><div class="row" style="padding-top:0"><b>'+I("plus")+' بنر جدید</b></div>'+bbForm()+'<button class="btn full" style="margin-top:6px" data-a="bbSave">افزودن بنر</button></div>';
 h+='<div class="section"><span>'+I("receipt")+'اجاره‌های کاربران</span></div><div class="card">'+((a.rentals||[]).map(x=>'<div class="row"><span>#'+x.id+' · کاربر '+esc(x.user_id)+'<br><small class="muted">'+esc(x.title||"")+' · تا '+when(x.ends_at*1000)+'</small></span><b>'+fa(x.duration_days)+' روز · '+money(x.cur,x.cur==="ton"?x.amount/1e9:x.amount)+'</b></div>').join("")||empty("receipt","هنوز اجاره‌ای ثبت نشده."))+'</div>';
 return h}
const bbAdmin=async(body)=>{const r=await api("/api/mini/admin/billboards",body);S.bbadm=r;S.bb=null;render();return r};
Object.assign(ACT,{
 bbOpen:v=>{if(!v)return;try{if(tg&&tg.openTelegramLink&&/^https:\/\/(t\.me|telegram\.me)\//i.test(v))tg.openTelegramLink(v);else if(tg&&tg.openLink)tg.openLink(v);else window.open(v,"_blank")}catch(e){window.open(v,"_blank")}},
 bbRent:v=>{if(S.bb)bbRentSheet(v);else ensure("bb","/api/mini/billboards",1).then(()=>bbRentSheet(v))},
 bbRentGo:(v,b)=>run(b,async()=>{await api("/api/mini/billboards/rent",{title:bbv("bb_title"),image_url:bbv("bb_img"),target_url:bbv("bb_url"),days:Number(bbv("bb_days")),cur:bbv("bb_cur")});S.bb=null;closeSheet();toast("بیلبورد فعال شد");try{await afterMoney()}catch(e){}render()}),
 bbMarket:(v,b)=>run(b,async()=>{await bbAdmin({action:"market_toggle",on:!(S.bbadm&&S.bbadm.enabled)});toast("ذخیره شد")}),
 bbPrices:(v,b)=>run(b,async()=>{const prices=BB_DAYS.map(d=>({days:d,stars:bbv("bbp_"+d+"_s"),ton:bbv("bbp_"+d+"_t")}));await bbAdmin({action:"prices",prices});toast("قیمت‌ها ذخیره شد")}),
 bbSave:(v,b)=>run(b,async()=>{await bbAdmin({action:"save",title:bbv("bba_title"),image_url:bbv("bba_img"),target_url:bbv("bba_url"),sort_order:Number(bbv("bba_sort"))||0});toast("بنر اضافه شد")}),
 bbToggle:(v,b)=>run(b,async()=>{await bbAdmin({action:"toggle",id:Number(v)})}),
 bbDel:v=>ask("این بنر حذف شود؟",()=>bbAdmin({action:"delete",id:Number(v)}).then(()=>toast("حذف شد")).catch(e=>toast(e.message,1))),
 bbEdit:v=>{const x=((S.bbadm||{}).billboards||[]).find(q=>String(q.id)===String(v));if(!x)return;sheet(I("edit")+"ویرایش بنر",bbForm(x)+'<button class="btn full" style="margin-top:8px" data-a="bbEditGo" data-v="'+x.id+'">ذخیره</button>')},
 bbEditGo:(v,b)=>run(b,async()=>{const x=((S.bbadm||{}).billboards||[]).find(q=>String(q.id)===String(v))||{};await bbAdmin({action:"save",id:Number(v),active:!!x.active,title:bbv("bba_title"),image_url:bbv("bba_img"),target_url:bbv("bba_url"),sort_order:Number(bbv("bba_sort"))||0});closeSheet();toast("ذخیره شد")})
});
