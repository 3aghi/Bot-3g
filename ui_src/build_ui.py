import re,sys
import os;D=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,D)
from icons import sprite
d=D+'/'
css=open(d+'style.css',encoding='utf8').read()
js=''.join(open(d+f,encoding='utf8').read()+'\n' for f in ('app1.js','app2.js','app3.js','app4.js','app5.js','app7.js','app8.js','app9.js','app10.js','app11.js','app6.js','app12.js','wheelart.js','app13.js','app14.js','app15.js','app16.js','app17.js','app18.js','app19.js','app21.js','app20.js','app22.js','app23.js','app24.js','importer.js'))
import time;js=js.replace('__BUILD__',time.strftime('%m%d-%H%M',time.gmtime()));assert '"""' not in js and '"""' not in css
html=('<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no"><title>Saghi Bot Factory</title><script src="https://telegram.org/js/telegram-web-app.js"></script><style>'+css+'</style></head><body>'
 +'<svg width="0" height="0" style="position:absolute" aria-hidden="true">'+sprite()+'</svg><svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="gPW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#aebddc"/></linearGradient><linearGradient id="gPB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset=".55" stop-color="#e0a21b"/><stop offset="1" stop-color="#8f5a00"/></linearGradient></defs></svg><div id="app" data-loading="1"><div class="skel" style="height:160px;margin:14px"></div></div><nav class="bottom" id="nav"></nav><div id="layer"></div><div class="topbar"><button class="tbtn" id="themeBtn" aria-label="تم"></button><button class="tbtn" id="backBtn" aria-label="بازگشت" hidden></button><button class="tbtn" id="closeBtn" aria-label="بستن" hidden></button><button class="prof" id="profBtn" data-a="profile" aria-label="پروفایل" hidden></button></div><script>'+js+'</script></body></html>')
os.makedirs(os.path.join(D,'..','static'),exist_ok=True)
open(os.path.join(D,'..','static','index.html'),'w',encoding='utf8').write(html)
print(len(html))
