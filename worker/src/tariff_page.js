import { theme, brand } from "./ui.js";
export const TARIFF_PAGE = `<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>NFT Tracker · Тариф</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
${theme}
.pcard{max-width:570px;margin:auto}
.phead{text-align:center;position:relative;isolation:isolate;padding:0 0 24px}
.phead::before{content:"";position:absolute;inset:-54px -16px 0;z-index:-1;background:radial-gradient(ellipse 52% 58% at 50% 46%,#5256d05e,transparent)}
.gemStage{position:relative;pointer-events:none;user-select:none}
.gemStage::after{content:"";position:absolute;width:112px;height:10px;bottom:3px;left:calc(50% - 56px);border-radius:50%;background:#777dff66;filter:blur(7px);animation:shadow 4.6s ease-in-out infinite}
.gem{width:min(100%,320px);height:202px;display:block;margin:auto;pointer-events:none;animation:levitate 4.6s ease-in-out infinite}
@keyframes levitate{0%,100%{transform:translateY(4px)}50%{transform:translateY(-8px)}}
@keyframes shadow{50%{transform:scaleX(.73);opacity:.42}}
.phead h1{font-size:36px;margin:16px 0 6px;letter-spacing:-1.4px}
.pst{font-size:14px;color:var(--hint)}
.ptrade,.pcompare,.pcheckout{padding:18px;border:1px solid var(--line);background:var(--card);border-radius:22px;margin-bottom:14px}
.pcard h2{font-size:20px;margin:0 0 12px}
.ptrade p{margin:0;color:#c3c9de;font-size:14px;line-height:1.55}
.ptrade a{display:inline-block;color:var(--accent);text-decoration:none;font-weight:600;margin-top:12px}
.ptrade details{font-size:14px;color:var(--hint);margin-top:12px}
summary{cursor:pointer;color:var(--accent);font-weight:550;padding:4px 0}
.ptrade ul{padding-left:18px;margin:8px 0}
.ptrade li+li{margin-top:8px}
.pcompare{padding:18px 14px 6px}
.pr{width:100%;border-collapse:collapse;table-layout:fixed;font-size:13px;text-align:left}
.pr th,.pr td{vertical-align:middle;padding:12px 6px;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
.pr thead th{font-size:12px;color:var(--hint)}
.pr th:first-child{width:38%;padding-left:0}
.pr th:nth-child(2){width:26%}
.pr tbody th{font-weight:500}
.pr tr:last-child td,.pr tbody tr:last-child th{border-bottom:0}
.pr tbody td{color:var(--hint)}
.pr tr .g,.pr thead th:last-child{font-weight:600;color:#c0caff;padding-right:0}
.pcheckout{text-align:center}
.pp{font-size:15px;color:var(--hint);margin-bottom:14px}
.pp b{font-size:24px;color:var(--fg)}
.buy{width:100%;font-size:16px;font-weight:650;border:0;border-radius:15px;min-height:52px;padding:13px;color:var(--on);background:var(--accent)}
.buy:disabled{opacity:.5;cursor:default}
@media(max-width:360px){.pr{font-size:12px}.pr th,.pr td{padding:10px 4px}.pcompare{padding:14px 10px}}
</style></head>
<body>${brand}<main id="pview" aria-label="Тариф NFT Tracker"></main>
<script>
const planLink=document.querySelector(".plan");
planLink.href="/app";
planLink.textContent="Аналитика";
const tg=window.Telegram?.WebApp;
try{tg?.ready();tg?.expand();tg?.setHeaderColor?.("#0b0d15")}catch(e){}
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
  // Fixed cut, with the upper table visible and a 16 degree tilt.
  const table=[[-62,-48],[-34,-61],[28,-61],[61,-48],[35,-34],[-32,-34]];
  const rim=[[-103,-12],[-76,-44],[-28,-53],[37,-53],[76,-43],[103,-12],[62,4],[0,10],[-59,4]];
  const tip=[0,86];
  const colors=["#effaff","#98c4ff","#5961c9","#c0a9ff","#333891","#8f8bfe","#e0f3ff","#526fe0","#c6d5ff","#6654d3"];
  function facet(points,index){
    const [a,b,c]=points;
    const gradient=ctx.createLinearGradient(...a,(b[0]+c[0])/2,(b[1]+c[1])/2);
    gradient.addColorStop(0,colors[index%10]);
    gradient.addColorStop(1,colors[(index+3)%10]);
    ctx.beginPath();
    ctx.moveTo(...a);
    for(const point of points.slice(1))ctx.lineTo(...point);
    ctx.closePath();
    ctx.fillStyle=gradient;
    ctx.fill();
    ctx.strokeStyle="rgba(233,247,255,.42)";
    ctx.lineWidth=.48;
    ctx.stroke();
  }
  function sparkle(x,y,size){
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(.28);
    ctx.fillStyle="white";
    ctx.shadowColor="#c2dfff";
    ctx.shadowBlur=10;
    ctx.beginPath();
    ctx.moveTo(0,-size);
    for(let n=0;n<4;n++){
      ctx.quadraticCurveTo(0,0,size,0);
      ctx.rotate(Math.PI/2);
    }
    ctx.fill();
    ctx.restore();
  }
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const d=Math.min(devicePixelRatio||1,3);
    canvas.width=Math.round(w*d);
    canvas.height=Math.round(h*d);
    const scale=d*Math.min(w/268,h/198);
    ctx.setTransform(scale,0,0,scale,w*d/2,h*d*.46);
    ctx.rotate(-.28);
    const [left,l1,l2,r2,r1,right,frontR,front,frontL]=rim;
    const [a,b,c,e,f,g]=table;
    facet([left,l1,a],6);
    facet([a,l1,b],1);
    facet([b,l2,r2,c],8);
    facet([e,c,r1],6);
    facet([right,r1,e],3);
    const girdle=[left,frontL,front,frontR,right];
    for(let i=0;i<4;i++){
      const p=girdle[i],q=girdle[i+1];
      const waist=[(p[0]+q[0])*.30,30+(i%2)*5];
      const split=[(p[0]+q[0])*.5,(p[1]+q[1])*.5];
      facet([p,waist,tip],[4,1,9,5][i]);
      facet([q,tip,waist],[7,4,0,2][i]);
      facet([split,waist,p],[0,2,5,1][i]);
      facet([q,split,waist],[9,6,7,4][i]);
      facet([p,q,[q[0],q[1]+3],[p[0],p[1]+3]],i*2);
    }
    const crown=[left,a,g,f,e,right];
    for(let i=0;i<4;i++){
      facet([girdle[i],crown[i+1],girdle[i+1]],[7,0,5,8][i]);
      if(i<3)facet([crown[i+1],crown[i+2],girdle[i+1]],[1,3,2][i]);
    }
    for(let i=0;i<table.length;i++)facet([[4,-47],table[i],table[(i+1)%6]],[8,1,6,5,0,3][i]);
    sparkle(-60,-47,12);
    sparkle(62,4,9);
    sparkle(26,-61,5);
  }
  draw();
  if(window.ResizeObserver){
    gemObserver=new ResizeObserver(draw);
    gemObserver.observe(canvas);
  }
}
let gemObserver;
function premView(){
const v=$("pview");const left=me?.until?Math.max(0,Math.ceil((me.until-Date.now())/864e5)):0;
const status=me?.lifetime?"Premium навсегда":me?.premium?"Premium до "+me.until_text+" (ещё "+left+" дн.)":me?"Free":"Загрузка тарифа…";
const row=(a,b,c)=>'<tr><th scope="row">'+a+'</th><td>'+b+'</td><td class="g">'+c+'</td></tr>';
gemObserver?.disconnect();
v.innerHTML='<div class="pcard"><header class="phead">'+
'<div class="gemStage"><canvas class="gem" id="gem" aria-label="Парящий бриллиант" role="img"></canvas></div>'+
'<h1>Premium</h1><div class="pst" id="planStatus"></div></header>'+
'<section class="ptrade"><h2>Оценка трейдов</h2><p>Сравнение двух подарков, их графиков за 30 дней и разницы в GRAM, если по обоим доступны данные.</p>'+
'<details><summary>Что входит в оценку</summary><ul>'+
'<li>Выбор по ссылке или по коллекции, модели, фону и узору.</li>'+
'<li>История цен на выбранную дату.</li>'+
'<li>Минимальные цены, редкость атрибутов и примеры продаж при наличии данных.</li></ul></details>'+
(me?.premium?'<a href="/deal">Открыть оценку трейдов →</a>':'')+'</section>'+
'<section class="pcompare"><h2>Сравнение тарифов</h2><table class="pr"><thead><tr><th scope="col">Возможность</th><th scope="col">Free</th><th scope="col">Premium</th></tr></thead><tbody>'+
row("Коллекции Portals и Fragment","До 2","Все")+row("Уведомления в сутки","5","Без лимита")+row("Доставка уведомлений","Раз в 5 ч","Без ожидания, с приоритетом")+row("Фильтры","Коллекция и цена","Модель, фон, узор, скидка к рынку")+row("Алерты на изменение цены","—","Есть")+row("История коллекций","Всё время","Всё время и больше периодов")+row("Лучшие предложения и «Мои NFT»","—","Есть")+row("Оценка трейдов и цен","—","Есть")+row("Значок PREMIUM","—","Есть")+'</tbody></table></section>'+
'<section class="pcheckout"><div class="pp"><b>'+Number(me?.pay?me.price:150)+' ⭐</b> / '+Number(me?.days??30)+' дней</div>'+
(me&&!me.lifetime?'<button class="buy" id="buy" '+(me.pay?"":"disabled")+'>'+("Оформить подписку с автопродлением")+'</button>':'')+
'<div class="note" id="pnote">'+(me?.pay&&!me.lifetime?"Автопродление каждые 30 дней. Отменить можно в Telegram → Мои звёзды → Подписки.":me&&!me.pay&&!me.lifetime?"Оплата сейчас недоступна.":"")+'</div></section></div>';
$("planStatus").textContent=me?"Ваш тариф: "+status:status;
mountGem($("gem"));
const b=$("buy");if(b)b.onclick=async()=>{if(!(me&&me.pay))return;b.disabled=true;try{const r=await api("/api/invoice");tg.openInvoice(r.url,st=>{b.disabled=false;if(st==="paid"){$("pnote").textContent="✅ Оплата получена, PREMIUM включится через несколько секунд.";setTimeout(()=>api("/api/me").then(x=>{me=x;premView()}).catch(showLoadError),3000)}})}catch(e){b.disabled=false;$("pnote").textContent="Не получилось открыть оплату: "+e.message}}}
premView();
api("/api/me").then(x=>{me=x;premView()}).catch(showLoadError);
</script></body></html>`;

