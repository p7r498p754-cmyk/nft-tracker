export const TARIFF_PAGE = `<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>NFT Tracker · Тариф</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
:root{--bg:var(--tg-theme-bg-color,#0e0f14);--fg:var(--tg-theme-text-color,#f3f4f8);--hint:var(--tg-theme-hint-color,#a0a4b8);--card:var(--tg-theme-secondary-bg-color,#1a1c25)}
*{box-sizing:border-box}
body{margin:0;padding:16px 14px 28px;background:var(--bg);color:var(--fg);font:15px/1.45 system-ui,sans-serif}
@keyframes in{from{opacity:0;transform:translateY(8px)}}
.note{color:var(--hint);font-size:13px;margin-top:12px}
.pcard{max-width:560px;margin:0 auto;text-align:center}
.phead,.ptrade,.pcompare,.pcheckout{border-radius:20px;margin-bottom:12px;padding:18px;background:var(--card);animation:in .42s ease-out both}
.phead{color:#fff;background:radial-gradient(ellipse at 50% 0%,#6746b0,#2b2148 68%);overflow:hidden}
.phead h2,.ptrade h3,.pcompare h3{margin:0 0 6px}
.gem{display:block;width:min(100%,320px);height:188px;margin:auto;touch-action:pan-y;cursor:grab;background:radial-gradient(ellipse at center,#a69eff44,transparent 65%);animation:gem-float 5.2s ease-in-out infinite}.gem:active{cursor:grabbing}
@keyframes gem-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
.pst{color:#e5dafa}
.ptrade{text-align:left;position:relative;overflow:hidden;color:#f8f6ff;background:linear-gradient(145deg,#33255c,#202746);animation-delay:.08s}
.ptrade::before{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(110deg,transparent 35%,#d1b8ff24 50%,transparent 65%);transform:translateX(-100%);animation:trade-glint 1.6s ease-out .24s both}
@keyframes trade-glint{to{transform:translateX(100%)}}
.ptrade .pnew{display:inline-block;font-size:12px;font-weight:700;color:#e5d3ff;margin:0 0 6px}
.ptrade p{margin:0;color:#e5e0f2}.ptrade ul{padding-left:19px;margin:12px 0}.ptrade li+li{margin-top:7px}
.ptrade a{display:inline-block;color:#fff;text-decoration:underline;text-underline-offset:3px;padding:5px 0;font-weight:700}
.pcompare{animation-delay:.15s}.pcompare h3{text-align:left}
.pr{width:100%;border-collapse:collapse;table-layout:fixed;font-size:13px;text-align:left}
.pr th,.pr td{vertical-align:top;padding:9px 5px;border-bottom:1px solid #8884;overflow-wrap:break-word}
.pr thead th{color:var(--hint);font-size:12px}.pr th:first-child{width:40%;padding-left:0}.pr tbody th{font-weight:500}.pr .g{font-weight:700}
.pcheckout{animation-delay:.21s}.pp{font-size:21px;margin-bottom:10px}
.buy{width:100%;border:0;border-radius:14px;padding:14px;font-size:16px;font-weight:700;color:#fff;background:linear-gradient(135deg,#6944be,#315ab7);transition:transform .15s}.buy:active{transform:scale(.98)}.buy:disabled{opacity:.55}
@media(prefers-reduced-motion:reduce){.pcard *,.pcard *::before,.pcard *::after{animation:none;transition:none}.diamond,.buy:active{transform:none}}

</style></head>
<body><main id="pview" aria-label="Тариф NFT Tracker"></main>
<script>
const tg=window.Telegram?.WebApp;
try{tg?.ready();tg?.expand();tg?.setHeaderColor?.("secondary_bg_color")}catch(e){}
const $=id=>document.getElementById(id);
let me=null;
async function api(path){
  const res=await fetch(path,{headers:{"x-init-data":tg?.initData||""}});
  if(!res.ok)throw new Error(res.status);
  return res.json();
}
function showLoadError(){
  $("pnote").textContent="Не удалось загрузить тариф. Откройте его из меню бота в Telegram.";
}
function mountGem(canvas){
  const ctx=canvas.getContext("2d");
  if(!ctx)return;
  const faces=[];
  const ring=(radius,y,offset)=>Array.from({length:12},(_,i)=>{
    const angle=(i+offset)*Math.PI/6;
    return [radius*Math.cos(angle),y,radius*Math.sin(angle)];
  });
  const table=ring(.56,.48,.5), waist=ring(1,.08,0), edge=ring(.995,.035,0);
  faces.push(table);
  for(let i=0;i<12;i++){
    const j=(i+1)%12;
    faces.push([waist[i],table[i],waist[j]],[table[i],table[j],waist[j]],
      [waist[i],waist[j],edge[j],edge[i]],[edge[i],edge[j],[0,-.94,0]]);
  }
  const restYaw=.3,restPitch=.29,maxTilt=Math.PI/24;
  let yaw=restYaw,pitch=restPitch;
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const d=Math.min(devicePixelRatio||1,3);
    if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
      canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
    }
    ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
    const scale=Math.min(w*.39,h*.49);
    const rotate=([x,y,z])=>{
      const depth=z*Math.cos(yaw)-x*Math.sin(yaw);
      return [x*Math.cos(yaw)+z*Math.sin(yaw),y*Math.cos(pitch)-depth*Math.sin(pitch),y*Math.sin(pitch)+depth*Math.cos(pitch)];
    };
    const polygons=faces.map(face=>face.map(rotate));
    const depth=points=>points.reduce((sum,p)=>sum+p[2],0)/points.length;
    polygons.sort((a,b)=>depth(a)-depth(b));
    for(const points of polygons){
      const [a,b,c]=points;
      const u=b.map((v,i)=>v-a[i]),v=c.map((n,i)=>n-a[i]);
      const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      const length=Math.hypot(...n);
      const light=Math.abs((-.48*n[0]+.72*n[1]+.5*n[2])/length);
      const shine=Math.pow(light,5);
      const xy=points.map(([x,y,z])=>[w/2+x*scale/(1-z*.12),h*.46-y*scale/(1-z*.12)]);
      const grad=ctx.createLinearGradient(...xy[0],...xy[2]);
      const hue=218+34*Math.abs(n[0]/length);
      const reflection=Math.pow(Math.max(0,1-Math.abs(light-.63)*4),3);
      grad.addColorStop(0,"hsl("+hue+" 21% "+(43+47*light)+"%)");
      grad.addColorStop(.38,"hsl("+hue+" "+(18+24*reflection)+"% "+(37+40*light+18*reflection)+"%)");
      grad.addColorStop(.74,"hsl("+hue+" 28% "+(50+36*light+12*shine)+"%)");
      grad.addColorStop(1,"hsl(220 20% "+(63+33*light)+"%)");
      ctx.beginPath();xy.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
      ctx.fillStyle=grad;ctx.fill();
    }
  }
  let last=null, idleTimer=0, frame=0;
  function scheduleReturn(){
    clearTimeout(idleTimer);
    cancelAnimationFrame(frame);
    idleTimer=setTimeout(()=>{
      if(!canvas.isConnected)return;
      const start=performance.now(),delta=pitch-restPitch;
      const angle=Math.atan2(Math.sin(yaw-restYaw),Math.cos(yaw-restYaw));
      function settle(now){
        if(!canvas.isConnected)return;
        const t=Math.min(1,Math.max(0,(now-start)/650));
        const weight=1-t*t*(3-2*t);
        yaw=restYaw+angle*weight;
        pitch=restPitch+delta*weight;
        draw();
        if(t<1)frame=requestAnimationFrame(settle);
      }
      frame=requestAnimationFrame(settle);
    },1500);
  }
  canvas.onpointerdown=e=>{last=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{
    if(last){
      yaw+=(e.clientX-last[0])*.012;
      pitch=Math.max(restPitch-maxTilt,Math.min(restPitch+maxTilt,pitch+(e.clientY-last[1])*.003));
      draw();scheduleReturn();
    }
    last=[e.clientX,e.clientY];
  };
  canvas.onpointerleave=canvas.onpointerup=canvas.onpointercancel=()=>{last=null};
  draw();
  const resize=()=>{if(canvas.isConnected)draw();else window.removeEventListener("resize",resize)};
  window.addEventListener("resize",resize);
}
function premView(){
const v=$("pview");const left=me?.until?Math.max(0,Math.ceil((me.until-Date.now())/864e5)):0;
const status=me?.lifetime?"PREMIUM навсегда":me?.premium?"PREMIUM до "+me.until_text+" (ещё "+left+" дн.)":me?"FREE":"Загрузка тарифа…";
const row=(a,b,c)=>'<tr><th scope="row">'+a+'</th><td>'+b+'</td><td class="g">'+c+'</td></tr>';
v.innerHTML='<div class="pcard"><header class="phead"><canvas class="gem" id="gem" aria-label="Вращающийся бриллиант"></canvas><h2>PREMIUM</h2><div class="pst" id="planStatus"></div></header>'+
'<section class="ptrade"><span class="pnew">Новое в PREMIUM</span><h3>Оценка трейдов</h3><p>Сравните подарок, который отдаёте, с тем, который получаете. Если есть данные по обоим подаркам, трекер покажет ориентир по стоимости и разницу в GRAM.</p>'+
'<ul><li>Вставьте ссылку на подарок или укажите коллекцию, модель, фон и узор вручную.</li>'+
'<li>Сопоставьте два графика за 30 дней и цены на выбранную дату.</li>'+
'<li>Проверьте минимальные цены коллекций, редкость атрибутов и примеры продаж, если они доступны.</li></ul>'+
(me?.premium?'<a href="/deal">Открыть оценку трейдов →</a>':'')+'</section>'+
'<section class="pcompare"><h3>Возможности тарифов</h3><table class="pr"><thead><tr><th scope="col">Возможность</th><th scope="col">FREE</th><th scope="col">PREMIUM</th></tr></thead><tbody>'+
row("Коллекции Portals и Fragment","До 2","Все")+row("Уведомления в сутки","5","Без лимита")+row("Доставка уведомлений","Раз в 5 ч","Без ожидания, с приоритетом")+row("Фильтры","Коллекция и цена","Модель, фон, узор, скидка к рынку")+row("Алерты на изменение цены","—","Есть")+row("История продаж и аналитика","30 дней","Полная")+row("Лучшие предложения и «Мои NFT»","—","Есть")+row("Оценка трейдов и цен","—","Есть")+row("Значок PREMIUM","—","Есть")+'</tbody></table></section>'+
'<section class="pcheckout"><div class="pp"><b>'+Number(me?.pay?me.price:150)+' ⭐</b> / '+Number(me?.days??30)+' дней</div>'+
(me&&!me.lifetime?'<button class="buy" id="buy" '+(me.pay?"":"disabled")+'>'+("Оформить подписку с автопродлением")+'</button>':'')+
'<div class="note" id="pnote">'+(me?.pay&&!me.lifetime?"Автопродление каждые 30 дней. Отменить можно в Telegram → Мои звёзды → Подписки.":me&&!me.pay&&!me.lifetime?"Оплата сейчас недоступна.":"")+'</div></section></div>';
$("planStatus").textContent=me?"Ваш тариф: "+status:status;
mountGem($("gem"));
const b=$("buy");if(b)b.onclick=async()=>{if(!(me&&me.pay))return;b.disabled=true;try{const r=await api("/api/invoice");tg.openInvoice(r.url,st=>{b.disabled=false;if(st==="paid"){$("pnote").textContent="✅ Оплата получена, PREMIUM включится через несколько секунд.";setTimeout(()=>api("/api/me").then(x=>{me=x;premView()}).catch(showLoadError),3000)}})}catch(e){b.disabled=false;$("pnote").textContent="Не получилось открыть оплату: "+e.message}}}
premView();
api("/api/me").then(x=>{me=x;premView()}).catch(showLoadError);
</script></body></html>`;
