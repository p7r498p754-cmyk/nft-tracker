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
.diamond-stage{position:relative;display:grid;place-items:center;height:106px;margin:0 auto 6px;perspective:340px}
.diamond-stage::before{content:"";position:absolute;width:136px;height:95px;background:radial-gradient(ellipse,#a6a8ff63,transparent 71%);pointer-events:none}
.diamond{position:relative;width:106px;height:84px;filter:drop-shadow(0 10px 12px #100a3699);animation:diamond-turn 4.2s ease-in-out 2}
.diamond-gem,.diamond-gem span{position:absolute;inset:0}
.diamond-gem{overflow:hidden;clip-path:polygon(0 34%,22% 4%,78% 4%,100% 34%,50% 100%);background:#d9e8ff}
.diamond-gem span:nth-child(1){clip-path:polygon(22% 4%,78% 4%,63% 23%,37% 23%);background:linear-gradient(32deg,#84a8f3,#fff 68%,#c6daff)}
.diamond-gem span:nth-child(2){clip-path:polygon(0 34%,22% 4%,37% 23%,28% 42%);background:linear-gradient(145deg,#fff,#a9c7ff 62%,#7d8ed5)}
.diamond-gem span:nth-child(3){clip-path:polygon(37% 23%,63% 23%,72% 42%,28% 42%);background:linear-gradient(156deg,#f8fbff,#cbdcff 52%,#899ce9)}
.diamond-gem span:nth-child(4){clip-path:polygon(63% 23%,78% 4%,100% 34%,72% 42%);background:linear-gradient(32deg,#425bb4,#b8c5f8 71%,#e0e8ff)}
.diamond-gem span:nth-child(5){clip-path:polygon(0 34%,28% 42%,50% 100%);background:linear-gradient(35deg,#5473bf,#d2e7ff 72%,#fff)}
.diamond-gem span:nth-child(6){clip-path:polygon(28% 42%,72% 42%,50% 100%);background:linear-gradient(155deg,#d2e0ff 29%,#8c8edc 56%,#f0efff 86%)}
.diamond-gem span:nth-child(7){clip-path:polygon(72% 42%,100% 34%,50% 100%);background:linear-gradient(149deg,#b2b7ff 34%,#5863bd 63%,#a7c7ff)}
.diamond-gem::after{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 36%,#fff9 49%,transparent 62%);transform:translateX(-105%);animation:diamond-shine 4.2s ease-in-out 2}
@keyframes diamond-turn{30%{transform:translateY(-5px) rotateY(-19deg) rotateZ(-5deg)}65%{transform:translateY(-2px) rotateY(17deg) rotateZ(4deg)}}
@keyframes diamond-shine{48%,100%{transform:translateX(105%)}}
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
function premView(){
const v=$("pview");const left=me?.until?Math.max(0,Math.ceil((me.until-Date.now())/864e5)):0;
const status=me?.lifetime?"PREMIUM навсегда":me?.premium?"PREMIUM до "+me.until_text+" (ещё "+left+" дн.)":me?"FREE":"Загрузка тарифа…";
const row=(a,b,c)=>'<tr><th scope="row">'+a+'</th><td>'+b+'</td><td class="g">'+c+'</td></tr>';
v.innerHTML='<div class="pcard"><header class="phead"><div class="diamond-stage" aria-hidden="true"><div class="diamond"><div class="diamond-gem"><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div></div></div><h2>PREMIUM</h2><div class="pst" id="planStatus"></div></header>'+
'<section class="ptrade"><span class="pnew">Новое в PREMIUM</span><h3>Оценка трейдов</h3><p>Сравните подарок, который отдаёте, с тем, который получаете. Если есть данные по обоим подаркам, трекер покажет ориентир по стоимости и разницу в GRAM.</p>'+
'<ul><li>Вставьте ссылку на подарок или укажите коллекцию, модель, фон и узор вручную.</li>'+
'<li>Сопоставьте два графика за 30 дней и цены на выбранную дату.</li>'+
'<li>Проверьте минимальные цены коллекций, редкость атрибутов и примеры продаж, если они доступны.</li></ul>'+
(me?.premium?'<a href="/deal">Открыть оценку трейдов →</a>':'')+'</section>'+
'<section class="pcompare"><h3>Возможности тарифов</h3><table class="pr"><thead><tr><th scope="col">Возможность</th><th scope="col">FREE</th><th scope="col">PREMIUM</th></tr></thead><tbody>'+
row("Коллекции Portals и Fragment","До 2","Все")+row("Уведомления в сутки","5","Без лимита")+row("Доставка уведомлений","Раз в 5 ч","Без ожидания, с приоритетом")+row("Фильтры","Коллекция и цена","Модель, фон, узор, скидка к рынку")+row("Алерты на изменение цены","—","Есть")+row("История продаж и аналитика","30 дней","Полная")+row("Лучшие предложения и «Мои NFT»","—","Есть")+row("Оценка трейдов и цен","—","Есть")+row("Значок PREMIUM","—","Есть")+'</tbody></table></section>'+
'<section class="pcheckout"><div class="pp"><b>'+Number(me?.pay?me.price:150)+' ⭐</b> / '+Number(me?.days??30)+' дней</div>'+
(me?.pay&&!me.lifetime?'<button class="buy" id="buy">'+(me.premium?"Продлить подписку":"Оформить подписку")+'</button>':'')+
'<div class="note" id="pnote">'+(me?.pay&&!me.lifetime?"Автопродление каждые 30 дней. Отменить можно в Telegram → Мои звёзды → Подписки.":me&&!me.pay&&!me.lifetime?"Оплата сейчас недоступна.":"")+'</div></section></div>';
$("planStatus").textContent=me?"Ваш тариф: "+status:status;
const b=$("buy");if(b)b.onclick=async()=>{if(!(me&&me.pay))return;b.disabled=true;try{const r=await api("/api/invoice");tg.openInvoice(r.url,st=>{b.disabled=false;if(st==="paid"){$("pnote").textContent="✅ Оплата получена, PREMIUM включится через несколько секунд.";setTimeout(()=>api("/api/me").then(x=>{me=x;premView()}).catch(showLoadError),3000)}})}catch(e){b.disabled=false;$("pnote").textContent="Не получилось открыть оплату: "+e.message}}}
premView();
api("/api/me").then(x=>{me=x;premView()}).catch(showLoadError);
</script></body></html>`;
