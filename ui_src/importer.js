// صفحهٔ واردکردن داده‌های v32 (فقط مالک): مینی‌اپ را با startapp=import باز کن.
(function(){
  var sp=""; try{sp=(window.Telegram&&window.Telegram.WebApp&&window.Telegram.WebApp.initDataUnsafe&&window.Telegram.WebApp.initDataUnsafe.start_param)||""}catch(e){}
  if(sp!=="import") return;
  window.__importMode=true;
  function call(b){return api("/api/mini/admin/import",b)}
  function el(h){var d=document.createElement("div");d.innerHTML=h;return d.firstChild}
  function boot(){
    var app=document.getElementById("app"); if(!app) return setTimeout(boot,50);
    app.removeAttribute("data-loading");
    app.innerHTML='<div style="padding:18px;line-height:2"><h2>📥 واردکردن داده‌های v32</h2><p>فایل <b>v32_wallet_export.json</b> (خروجی scripts/export_v32.py) را انتخاب کن. بسته‌بسته وارد می‌شود و تکرارشدنی است.</p><input id="impf" type="file" accept=".json"><button id="impgo" style="display:block;margin:14px 0;padding:12px 18px;border-radius:12px">شروع واردکردن</button><pre id="implog" style="white-space:pre-wrap;font-size:12px"></pre></div>';
    var log=function(t){var l=document.getElementById("implog");l.textContent+=t+"\n"};
    document.getElementById("impgo").onclick=async function(){
      var f=document.getElementById("impf").files[0]; if(!f) return log("اول فایل را انتخاب کن.");
      var data; try{data=JSON.parse(await f.text())}catch(e){return log("فایل JSON معتبر نیست.")}
      if(data.format!=="saghi-v32-wallet-export") return log("این فایل خروجی export_v32.py نیست.");
      var order=["mk_settings","mk_users","mk_lots","mk_tx","mk_deposits","mk_coupons","mk_coupon_uses","mk_unmatched","mk_withdrawals"];
      try{
        for(var t of order){var rows=data.tables[t]||[],ins=0;
          for(var i=0;i<rows.length;i+=150){var r=await call({table:t,rows:rows.slice(i,i+150)});ins+=r.inserted;log(t+": "+Math.min(i+150,rows.length)+"/"+rows.length)}
          log("✓ "+t+" — جدید: "+ins+" از "+rows.length)}
        var v=await call({verify:true}),ok=true;
        order.forEach(function(t){if(v.counts[t]<(data.manifest[t]||0)){ok=false;log("✗ تعداد "+t+" کمتر از خروجی است: "+v.counts[t]+" < "+data.manifest[t])}});
        ["ton","stars"].forEach(function(c){if(v.sum_remaining[c]!==data.manifest.sum_remaining[c]){ok=false;log("✗ مجموع موجودی "+c+" برابر نیست: "+v.sum_remaining[c]+" ≠ "+data.manifest.sum_remaining[c])}});
        log(ok?"✅ همه‌چیز با خروجی v32 دقیقاً برابر است.":"⚠️ مغایرت دیده شد؛ قبل از استفاده بررسی کن.")
      }catch(e){log("خطا: "+e.message)}
    };
  }
  boot();
})();
