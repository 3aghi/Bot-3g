/* ───── ربات‌سازی ← Telegram Serverless (فقط مالک کارخانه): ساخت با توکن app… و مدیریت ───── */
const TG_OF={anonbot:"anon",contest:"contest",uploader:"uploader",groupmgr:"groupmgr",gamebot:"game",storebuilder:"store",ultrabot:"stars",reactionbot:"react",mediabot:"media",member13:"member",saghipool:"pool"};
const tgKind=b=>Object.keys(TG_OF).find(k=>TG_OF[k]===b.kind)||b.kind;
function tgBuildBtn(k){if(!(S.me&&S.me.is_factory_owner))return"";
 return TG_OF[k.id]?'<button class="btn full good" style="margin-top:8px" data-a="tgStart" data-v="'+k.id+'">'+I("crown")+'ساخت با Telegram Serverless</button>'
  :'<small class="muted" style="display:block;margin-top:8px;text-align:center">این نوع هنوز با Telegram Serverless ساخته نمی‌شود.</small>'}
const tgState=b=>!b.ready?["ناقص","off"]:b.on?["روشن","good"]:["خاموش","off"];
function tgMine(){if(!S.me.is_factory_owner)return"";LOAD.tg();const d=S.tg;if(!d||!d.bots)return"";
 if(d.bots.length&&Date.now()-(S.tgAt||0)>30000){S.tgAt=Date.now();api("/api/mini/admin/tg",{action:"live"}).then(r=>{S.tg=r;render()}).catch(()=>{})}
 const q=S.bq.trim().toLowerCase(),f=S.bflt;
 const bs=d.bots.filter(b=>(f==="all"||(f==="on"&&b.ready&&b.on)||(f==="off"&&b.ready&&!b.on)||(f==="err"&&(!b.ready||b.error)))&&(!q||(b.title+" "+b.name+" "+b.username).toLowerCase().includes(q)));
 if(!bs.length)return"";
 const old=d.bots.filter(b=>b.outdated).length;
 return sec("Telegram Serverless","crown")+(old?'<button class="btn full ghost" style="margin-bottom:10px;color:inherit" data-a="tgUpdateAll">به‌روزرسانی همه ('+fa(old)+')</button>':"")+bs.map(b=>{const s=tgState(b);return '<button class="bot" data-a="tgOpen" data-v="'+esc(b.id)+'"><div class="avatar">'+kI(tgKind(b))+'</div><div class="botinfo"><b>'+esc(b.name||b.title)+'</b><small class="muted">'+esc(b.title)+(b.username?" · "+bdi("@"+b.username):"")+(b.users!=null?" · "+fa(b.users)+" کاربر":"")+(b.outdated?" · نسخهٔ تازه دارد":"")+'</small></div>'+pillF(s[0],s[1])+'</button>'}).join("")}
function tgSheet(id){const b=((S.tg||{}).bots||[]).find(x=>x.id===id);if(!b)return closeSheet();S.tgSel=id;const s=tgState(b);
 const btnT=(a,t,cls)=>'<button class="btn full '+(cls||"ghost")+'" style="margin-top:8px'+(cls==="good"?"":";color:inherit")+'" data-a="'+a+'" data-v="'+esc(id)+'">'+t+'</button>';
 sheet(kI(tgKind(b))+esc(b.name||b.title),'<div class="row"><span>نوع</span><b>'+esc(b.title)+'</b></div><div class="row"><span>آیدی</span><b dir="ltr">'+esc(b.username?"@"+b.username:b.id)+'</b></div><div class="row"><span>وضعیت</span><b>'+s[0]+'</b></div><div class="row"><span>تعداد کاربران</span><b>'+(b.users!=null?fa(b.users):"—")+'</b></div><div class="row"><span>مینی‌اپ ربات</span><b>'+(b.factory?"روشن":"خاموش")+'</b></div><div class="row"><span>نسخهٔ کد</span><b>'+(b.outdated?"قدیمی":"تازه")+'</b></div>'
  +(b.error?'<small class="muted" style="display:block;margin-top:6px;user-select:text;word-break:break-word">'+esc(b.error)+'</small>'+btnT("tgCopyErr","کپی متن خطا"):"")
  +(b.ready?btnT("tgPower",b.on?"خاموش کردن ربات":"روشن کردن ربات",b.on?"ghost":"good")+btnT("tgApp",b.factory?"خاموش کردن مینی‌اپ":"روشن کردن مینی‌اپ")+(b.username?btnT("tgLink","باز کردن ربات"):""):"")
  +btnT("tgUpdate","به‌روزرسانی کد")+btnT("tgRemove","حذف ربات"))}
const tgPost=async body=>{try{S.tg=await api("/api/mini/admin/tg",body)}catch(e){S.tg=await api("/api/mini/admin/tg");render();throw e}render()};
const tgDo=(btn,id,body,msg)=>run(btn,async()=>{await tgPost({...body,id});tgSheet(id);toast(msg)});
const tgBot=id=>S.tg.bots.find(x=>x.id===id);
Object.assign(ACT,{
 tgStart:v=>sheet(I("crown")+"ساخت با Telegram Serverless",'<div class="muted rtl" style="margin-bottom:10px;line-height:1.9">۱) در BotFather یک ربات تازه بساز.<br>۲) برای همان ربات Serverless را روشن کن.<br>۳) از CLI Access توکن را کپی کن و اینجا بگذار.</div><input id="tg_tk" type="password" autocomplete="off" dir="ltr" placeholder="app123456:XXXX" style="width:100%"><button class="btn full" style="margin-top:10px" data-a="tgInstall" data-v="'+v+'">ساخت ربات</button>'),
 tgInstall:(v,b)=>{const token=(($("#tg_tk")||{}).value||"").trim();if(!token)return toast("توکن را وارد کن",1);run(b,async()=>{await tgPost({action:"install",token,kind:TG_OF[v]});closeSheet();S.kind=null;S.bsub="mine";S.bflt="all";S.bq="";S.tgAt=0;render();toast("ربات ساخته شد")})},
 tgOpen:v=>tgSheet(v),
 tgCopyErr:v=>{const x=tgBot(v);if(x)copy(x.error)},
 tgPower:(v,b)=>{const x=tgBot(v);if(x)tgDo(b,v,{action:"power",on:!x.on},x.on?"ربات خاموش شد":"ربات روشن شد")},
 tgApp:(v,b)=>{const x=tgBot(v);if(x)tgDo(b,v,{action:"app",on:!x.factory},"انجام شد")},
 tgLink:v=>{const x=tgBot(v);if(x)ACT.openLink("https://t.me/"+x.username)},
 tgUpdate:(v,b)=>tgDo(b,v,{action:"update"},"به‌روز شد"),
 tgUpdateAll:(v,b)=>run(b,async()=>{for(const x of S.tg.bots.filter(y=>y.outdated))await tgPost({action:"update",id:x.id});toast("همه به‌روز شدند")}),
 tgRemove:v=>ask("کد ربات از سرور تلگرام پاک و ربات متوقف شود؟",()=>tgPost({action:"remove",id:v}).then(()=>{closeSheet();toast("حذف شد")}).catch(e=>toast(e.message,1)))
});
