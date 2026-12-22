/* ───── مدیریت ← سرور تلگرام (فقط مالک): ساخت ربات با توکن app… و مینی‌اپ اختصاصی ───── */
function vAdminTg(){LOAD.tg();const d=S.tg;let h=hero("سرور تلگرام","ساخت ربات روی سرور رایگان تلگرام، هر ربات با مینی‌اپ خودش",false,"crown");if(!d||!d.kinds)return h+skel(4);
 h+=sec("ربات جدید","key")+'<div class="card"><small class="muted" style="display:block;margin-bottom:8px">در BotFather: یک ربات تازه ← Serverless را روشن کن ← CLI Access ← Access token را کپی کن.</small>';
 h+='<input id="tg_tk" type="password" autocomplete="off" dir="ltr" placeholder="app123456:XXXX" style="width:100%">';
 h+='<select id="tg_kind" style="width:100%;margin-top:8px">'+d.kinds.map(k=>'<option value="'+esc(k.id)+'">'+esc(k.title)+'</option>').join("")+'</select>';
 h+='<button class="btn full" style="margin-top:10px" data-a="tgInstall">ساخت ربات</button></div>';
 h+=sec("ربات‌های ساخته‌شده","chart");if(!d.bots.length)h+='<div class="muted">هنوز رباتی نساخته‌ای.</div>';
 h+=d.bots.map(b=>'<div class="card"><div class="row"><span>'+esc(b.title)+'<br><small class="muted" dir="ltr">'+esc(b.username?"@"+b.username:b.id)+'</small></span><b>'+(b.ready?"فعال":"ناقص")+'</b></div>'+(b.error?'<small class="muted">'+esc(b.error)+'</small>':'')
  +'<button class="btn full ghost" style="margin-top:8px" data-a="tgApp" data-v="'+esc(b.id)+'">مینی‌اپ: '+(b.factory?"روشن (خاموش کن)":"خاموش (روشن کن)")+'</button>'
  +'<button class="btn full ghost" style="margin-top:8px" data-a="tgUpdate" data-v="'+esc(b.id)+'">به‌روزرسانی کد</button>'
  +'<button class="btn full ghost" style="margin-top:8px" data-a="tgRemove" data-v="'+esc(b.id)+'">حذف</button></div>').join("");
 return h}
const tgPost=async body=>{try{S.tg=await api("/api/mini/admin/tg",body)}catch(e){S.tg=await api("/api/mini/admin/tg");render();throw e}render()};
Object.assign(ACT,{
 tgInstall:(v,b)=>{const token=(($("#tg_tk")||{}).value||"").trim(),kind=($("#tg_kind")||{}).value;if(!token)return toast("توکن را وارد کن",1);run(b,async()=>{await tgPost({action:"install",token,kind});toast("ربات ساخته شد")})},
 tgApp:(v,b)=>{const x=S.tg.bots.find(y=>y.id===v);if(x)run(b,()=>tgPost({action:"app",id:v,on:!x.factory}))},
 tgUpdate:(v,b)=>run(b,async()=>{await tgPost({action:"update",id:v});toast("به‌روز شد")}),
 tgRemove:v=>ask("کد ربات از سرور تلگرام پاک و ربات متوقف شود؟",()=>tgPost({action:"remove",id:v}).then(()=>toast("حذف شد")).catch(e=>toast(e.message,1)))
});
