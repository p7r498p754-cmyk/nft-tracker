import { NFT_CSS, NFT_JS } from "./miniapp_nft.js";
import { BEST_CSS, BEST_JS } from "./miniapp_best.js";
export const PAGE = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>NFT Tracker · Аналитика</title><script src="https://telegram.org/js/telegram-web-app.js"></script><script src="https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js"></script>
<style>
:root{--bg:var(--tg-theme-bg-color,#0e0f14);--fg:var(--tg-theme-text-color,#f3f4f8);--hint:var(--tg-theme-hint-color,#8b8fa3);--card:var(--tg-theme-secondary-bg-color,#1a1c25);--accent:var(--tg-theme-button-color,#5b8cff);--on:var(--tg-theme-button-text-color,#fff);--up:#35c76f;--down:#ff5c6c}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.4 -apple-system,system-ui,sans-serif;padding:0 16px 32px;overflow-x:hidden}
.hero{margin:0 -16px 14px;padding:20px 16px 14px;background:linear-gradient(120deg,#5b8cff,#9b5bff,#ff5bb0,#5b8cff);background-size:300% 300%;animation:flow 9s ease infinite;color:#fff;position:relative;overflow:hidden}
.badge[hidden]{display:none}.badge{display:inline-block;margin-left:8px;vertical-align:middle;position:relative;background:#ffffff33;border:1px solid #ffffff55;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700;backdrop-filter:blur(4px)}.hero h1{margin:0;font-size:22px;display:inline-block;vertical-align:middle}.hero p{margin:4px 0 0;opacity:.88;font-size:13px}
.hero i{position:absolute;font-style:normal;font-size:34px;opacity:.28;animation:float 5s ease-in-out infinite}.hero i:nth-child(1){right:18px;top:12px}.hero i:nth-child(2){right:70px;top:34px;animation-delay:-1.6s;font-size:24px}.hero i:nth-child(3){right:36px;top:58px;animation-delay:-3s;font-size:20px}
@keyframes flow{50%{background-position:100% 50%}}@keyframes float{50%{transform:translateY(-10px) rotate(12deg)}}@keyframes in{from{opacity:0;transform:translateY(8px)}}@keyframes sh{to{background-position:-200% 0}}
input{width:100%;padding:12px 14px;border-radius:14px;border:1px solid transparent;background:var(--card);color:var(--fg);font-size:16px;outline:0;transition:border .2s}input:focus{border-color:var(--accent)}
.chips{display:flex;gap:6px;margin:10px 0 2px;overflow-x:auto;scrollbar-width:none}.chips::-webkit-scrollbar{display:none}
.chips button,.tabs button{flex:none;white-space:nowrap;border:0;border-radius:18px;padding:8px 14px;background:var(--card);color:var(--hint);font-size:14px;transition:all .2s}.chips .on,.tabs .on{background:var(--accent);color:var(--on)}
.list{margin-top:10px}.row{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:14px;background:var(--card);margin-bottom:8px;animation:in .35s both;transition:transform .12s}.row:active{transform:scale(.97)}
.av{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;font-weight:700;color:#fff;flex:none;position:relative;overflow:hidden}.av img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:var(--card)}.av.big{width:64px;height:64px;border-radius:18px;font-size:26px}
.row .t{flex:1;min-width:0}.row b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lots{display:block;color:var(--hint);font-weight:400;font-size:12px;margin-top:2px}.row .p{text-align:right;font-size:14px;font-weight:600}.row .p small{display:block;font-size:12px;font-weight:600}
.head{display:flex;align-items:center;gap:14px;margin-bottom:12px}.head .nm{flex:1;min-width:0}.head .nm b{font-size:19px;display:block}.head .nm span{color:var(--hint);font-size:13px}
.cur{display:inline-flex;background:var(--card);border-radius:18px;padding:3px;margin-top:6px}.cur button{border:0;background:none;color:var(--hint);padding:5px 12px;border-radius:16px;font-size:13px}.cur .on{background:var(--accent);color:var(--on)}
.tabs{display:flex;gap:6px;margin:4px 0 12px;overflow-x:auto;scrollbar-width:none}.tabs::-webkit-scrollbar{display:none}
.price{display:flex;align-items:baseline;gap:10px;margin:2px 0 8px}.price b{font-size:32px;letter-spacing:-.5px}.price span{font-weight:600}.up{color:var(--up)}.down{color:var(--down)}
.chart{position:relative;background:var(--card);border-radius:18px;padding:8px}canvas{width:100%;height:250px;display:block;touch-action:none}.tip{position:absolute;top:8px;left:12px;font-size:12px;color:var(--hint)}
.coin{display:flex;align-items:center;gap:12px;padding:12px;border-radius:14px;background:var(--card);margin-bottom:8px;animation:in .35s both}.sec{margin:14px 0 8px;font-size:14px;color:var(--hint);font-weight:600}.coin .ic img{width:100%;height:100%;object-fit:cover;border-radius:50%}.coin .ic{overflow:hidden;width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:12px;color:#fff;flex:none}.coin .t{flex:1}.coin .t span{display:block;color:var(--hint);font-size:12px}.coin .p{text-align:right;font-weight:600}.coin .p small{display:block;font-size:12px}
.legend{display:flex;gap:14px;font-size:12px;color:var(--hint);padding:6px 8px 0}.legend i{display:inline-block;width:14px;height:3px;border-radius:2px;margin-right:5px;vertical-align:middle}
.anim{width:150px;height:150px;margin:0 auto 10px;border-radius:24px;background:var(--card);overflow:hidden;position:relative}.anim img{width:100%;height:100%;object-fit:cover;position:absolute;inset:0}.anim svg{position:relative}.anim:empty{display:none}.acap{text-align:center;color:var(--hint);font-size:12px;margin:-4px 0 10px;min-height:0}
.th{width:44px;height:44px;border-radius:12px;background:var(--card) center/cover;flex:none;display:grid;place-items:center;color:var(--hint);font-size:18px;overflow:hidden}.th img{width:100%;height:100%;object-fit:cover}.opt .l{display:flex;align-items:center;gap:12px}
.filt{display:flex;gap:6px;margin:0 0 12px;flex-wrap:wrap}.filt button{border:0;border-radius:14px;padding:8px 12px;background:var(--card);color:var(--fg);font-size:13px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.filt button.set{background:var(--accent);color:var(--on)}.filt .x{background:none;color:var(--hint)}
.sheet{position:fixed;inset:0;background:#0009;display:flex;align-items:flex-end;z-index:9;animation:fade .2s}.sheet>div{background:var(--bg);width:100%;max-height:78vh;border-radius:20px 20px 0 0;padding:14px 16px 24px;display:flex;flex-direction:column;animation:up .25s}.sheet h3{margin:0 0 10px;font-size:17px}.sheet .opts{overflow:auto;margin-top:8px}.opt{padding:12px;border-radius:12px;background:var(--card);margin-bottom:6px;display:flex;justify-content:space-between}.opt.on{outline:2px solid var(--accent)}.opt span{color:var(--hint)}
@keyframes fade{from{opacity:0}}@keyframes up{from{transform:translateY(40px)}}
.sales{margin-top:12px}.sales h4{margin:0 0 8px;font-size:15px}.sale{display:flex;justify-content:space-between;gap:8px;background:var(--card);border-radius:12px;padding:9px 12px;margin-bottom:6px;font-size:13px}.sale small{color:var(--hint);display:block}.sale b{white-space:nowrap}
.stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}.stats div{background:var(--card);border-radius:14px;padding:10px 14px;animation:in .4s both}.stats small{color:var(--hint)}.stats b{display:block;font-size:18px;margin-top:2px}
.note{color:var(--hint);font-size:13px;margin-top:12px}.sk{height:250px;border-radius:18px;background:linear-gradient(90deg,var(--card) 25%,#ffffff14 50%,var(--card) 75%);background-size:200% 100%;animation:sh 1.2s infinite}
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

.cv .top{display:flex;align-items:center;justify-content:space-between;gap:10px}.cv .big{width:64px;height:64px;border-radius:50%;overflow:hidden;display:grid;place-items:center;color:#fff;font-weight:700;font-size:20px;position:relative}.cv .big img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.cv h2{margin:12px 0 2px;font-size:20px}.cv .px{font-size:34px;font-weight:800;letter-spacing:-.5px;margin:2px 0 8px}.cv .chg{display:flex;align-items:center;gap:10px;font-weight:700;font-size:15px;margin-bottom:10px}.cv .pill{border-radius:10px;padding:4px 9px}.cv .pill.up{background:#2fbf7122}.cv .pill.down{background:#e5484d22}
.cv canvas{height:260px}.pers{display:flex;background:var(--card);border-radius:16px;padding:3px;margin:10px 0;overflow-x:auto;scrollbar-width:none}.pers button{flex:1 0 auto;padding-left:12px!important;padding-right:12px!important;border:0;background:none;color:var(--hint);padding:9px 0;border-radius:13px;font-size:14px;font-weight:600}.pers .on{background:#ffffff1f;color:var(--fg)}#gmode,#cmode{width:max-content;margin-left:auto}#gmode button,#cmode button{display:grid;place-items:center;padding:10px 20px;flex:0 0 auto}
${NFT_CSS}${BEST_CSS}</style></head><body>
<div class="hero"><i>🎁</i><i>💎</i><i>📈</i><h1 id="title">Аналитика цен</h1><span id="badge" class="badge" hidden>💎 PREMIUM</span><p id="sub">Цены подарков Telegram: Portals и Fragment</p></div>
<div class="chips" id="mode" style="margin:0 0 12px"></div><div id="home"><input id="q" placeholder="🔍 Найти коллекцию, например Plush Pepe" autocomplete="off"><div class="chips" id="sorts"></div><div class="list" id="list"></div></div>
<div id="crypto" hidden></div><div id="pview" class="pv" hidden></div><div id="nview" class="nv" hidden></div><div id="bview" class="bv" hidden></div><div id="cview" class="cv" hidden></div><div id="view" hidden><div class="head"><div id="bigav"></div><div class="nm"><b id="nm"></b><span id="fl"></span><div class="cur" id="cur"></div></div></div><div class="anim" id="anim"></div><div class="acap" id="acap"></div><div class="filt" id="filt"></div><div class="tabs" id="tabs"></div><div class="price"><b id="pv">—</b><span id="pc"></span></div>
<div class="pers" id="gmode"></div><div class="chart"><canvas id="c"></canvas><div class="tip" id="tip"></div><div class="legend"><span><i style="background:var(--accent)"></i>Медиана продаж</span><span><i style="background:#ffb020"></i>Минимальная цена</span></div></div>
<div class="stats" id="lotsbox"></div><div class="stats" id="stats"></div><div class="sales" id="sales"></div><div class="note" id="note"></div></div><div id="sheet"></div>
<script>
const tg=window.Telegram?.WebApp;try{tg?.ready();tg?.expand();tg?.setHeaderColor?.("secondary_bg_color")}catch(e){}
const $=id=>document.getElementById(id);let flt={m:"",b:"",s:""},attrs=null,cols=[],cur=null,per="all",cur_="GRAM",rate=null,sortBy="name",lotsAt=null,hover=-1,last_d=null,pts=[],fls=[],prog=1,anim=0;
const tariffEntry=new URLSearchParams(location.search).get("tab")==="tariff";
let tab=tariffEntry?"prem":"cols";const FLAG={USD:"💵"};
function showTab(k){
  tab=k;modeChips();
  for(const [id,key] of [["home","cols"],["crypto","crypto"],["pview","prem"],["nview","nft"],["bview","best"]])$(id).hidden=k!==key;
  if(k==="nft")nftTab();if(k==="best")bestTab();if(k==="crypto")loadCrypto();if(k==="prem")premView();
}
function modeChips(){const m=$("mode");m.innerHTML="";[["cols","🎁 Коллекции"],["crypto","💱 Курсы"],["best",me&&!me.premium?"🔒 Лучшее":"🏆 Лучшее"],["nft",me&&!me.premium?"🔒 Мои NFT":"💎 Мои NFT"],["prem","💎 Тариф"]].forEach(([k,t])=>{const b=document.createElement("button");b.textContent=t;b.className=k===tab?"on":"";b.onclick=()=>{haptic();showTab(k)};m.append(b)})}
async function loadCrypto(){const el=$("crypto");el.innerHTML='<div class="sk" style="height:120px"></div>';
try{const d=await api("/api/crypto");el.innerHTML="";
const row=(r,i)=>{const x=document.createElement("div");x.className="coin";x.style.animationDelay=Math.min(i,10)*25+"ms";
const ch=r.chg==null?"":'<small class="'+(r.chg>=0?"up":"down")+'">'+(r.chg>=0?"▲ +":"▼ ")+r.chg+"%</small>";
const ic=r.emo?'<div class="ic" style="background:var(--card);font-size:24px">'+r.emo+"</div>":r.img?'<div class="ic" style="background:var(--card)"><img src="'+r.img+'" alt="" onerror="this.remove()"></div>':'<div class="ic" style="background:hsl('+hue(r.sym)+',65%,50%)">'+r.sym.slice(0,4)+"</div>";
x.style.cursor="pointer";x.onclick=()=>{haptic();openCoin(r)};x.innerHTML=ic+'<div class="t"><b>'+r.sym+'</b><span>'+r.name+'</span></div><div class="p">'+(r.usd?"$"+fmt(r.usd)+"<small>":"")+(r.rub?"₽ "+fmt(r.rub):"")+(r.usd?"</small>":"")+ch+"</div>";el.append(x)};
const h=t=>{const e=document.createElement("h4");e.className="sec";e.textContent=t;el.append(e)};
if(d.fiat?.length){h("Доллар к рублю (ЦБ РФ)");d.fiat.forEach((r,i)=>row({sym:r.code,name:r.name,rub:r.rub,chg:r.chg,emo:FLAG[r.code]||"💱"},i))}
const own=[];if(d.gram_rub)own.push({sym:"GRAM",name:"Gram (бывший TON)",rub:d.gram_rub,emo:"💎"});if(d.star_rub)own.push({sym:"STARS",name:"Telegram Stars",rub:d.star_rub,emo:"⭐"});
if(own.length){h("Валюты Telegram");own.forEach(row)}
if(d.rows?.length){h("Криптовалюты");d.rows.forEach(row)}
if(!d.fiat?.length&&!d.rows?.length&&!own.length){el.innerHTML='<div class="empty"><big>💱</big>Курсы ещё не загружены. Загляните через пару минут.</div>';return}
const n=document.createElement("div");n.className="note";n.textContent="Источники: биржи OKX, KuCoin, Gate.io, MEXC, Bybit (крипта), Банк России (доллар), StarPrice (GRAM и Stars)"+(d.at?". Обновлено "+new Date(d.at).toLocaleTimeString("ru",{hour:"2-digit",minute:"2-digit"}):"")+".";el.append(n)}
catch(e){el.innerHTML='<div class="empty"><big>⚠️</big>Не удалось загрузить курсы ('+e.message+')</div>'}}
const L={all:"Всё время","24h":"24 ч","7d":"7 дн","14d":"14 дн","30d":"30 дн","90d":"90 дн","1y":"Год"};
const SORTS={name:"А–Я",fl:"💰 Дороже",up:"🔥 Растут",down:"📉 Падают",lots:"📦 Больше лотов"};
let cp="t15",cm=(function(){try{return localStorage.getItem("cm")||"candle"}catch(e){return"candle"}})(),cd=null,cpts=[],craw=[],cch=-1;
const rnum=(v,d)=>v.toLocaleString("ru",{minimumFractionDigits:d,maximumFractionDigits:d});
const dec=v=>Math.abs(v)>=100?2:Math.abs(v)>=1?2:Math.abs(v)>=0.01?4:6;
const rub=v=>rnum(v,dec(v))+" ₽";
const axis=v=>Math.abs(v)>=1e6?(v/1e6).toFixed(2)+"M":Math.abs(v)>=1e4?(v/1e3).toFixed(2)+"K":Math.abs(v)>=1?v.toFixed(2):v.toFixed(4);
const dstr=t=>new Date(t).toLocaleString("ru",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}).replace(" в ",", ");
const PL={t1:"1 мин",t5:"5 мин",t15:"15 мин",t60:"1 час",t240:"4 часа",t1440:"1 день","1d":"Сегодня","7d":"За 7 дней","1m":"За месяц","1y":"За год",all:"Всё время"};
function openCoin(r){cd=r;cp="t15";cpts=[];cch=-1;$("mode").style.display="none";$("crypto").hidden=true;const v=$("cview");v.hidden=false;
const ic=r.emo?r.emo:r.img?'<img src="'+r.img+'" alt="" onerror="this.remove()">':r.sym.slice(0,4);
v.innerHTML='<div class="top"><div class="big" style="background:hsl('+hue(r.sym)+',65%,50%)">'+ic+'</div></div><h2>'+r.name+' <small style="color:var(--hint);font-weight:500">'+r.sym+'</small></h2><div class="px" id="cpx">'+(r.rub?rub(r.rub):"—")+'</div><div class="chg" id="cchg"></div><div class="pers" id="cmode"></div><div class="chart"><canvas id="cc"></canvas></div><div class="pers" id="cper"></div><div class="note" id="cnote"></div>';
const per=$("cper");[["t1","1м"],["t5","5м"],["t15","15м"],["t60","1ч"],["t240","4ч"],["t1440","1д"],["7d","7Д"],["1m","1М"],["1y","1Г"],["all","Все"]].forEach(([k,t])=>{const b=document.createElement("button");b.textContent=t;b.className=k===cp?"on":"";b.onclick=()=>{haptic();cp=k;[...per.children].forEach(x=>x.className=x===b?"on":"");loadCoin()};per.append(b)});const cmode=$("cmode");[["line","Линия"],["candle","Свечи"]].forEach(([k,t])=>{const b=document.createElement("button");b.innerHTML=ICO[k];b.setAttribute("aria-label",t);b.className=k===cm?"on":"";b.onclick=()=>{haptic();cm=k;try{localStorage.setItem("cm",k)}catch(e){}[...cmode.children].forEach(x=>x.className=x===b?"on":"");drawCoin()};cmode.append(b)});
try{tg.BackButton.show();tg.BackButton.onClick(coinBack)}catch(e){}
const c=$("cc");const mv=e=>{if(!cpts.length)return;const t=e.touches?e.touches[0]:e;const bx=c.getBoundingClientRect();const f=Math.min(1,Math.max(0,(t.clientX-bx.left-6)/(bx.width-62)));cch=Math.round(f*(cpts.length-1));drawCoin()};
c.addEventListener("touchstart",mv,{passive:true});c.addEventListener("touchmove",mv,{passive:true});c.addEventListener("mousemove",mv);c.addEventListener("mouseleave",()=>{cch=-1;drawCoin()});c.addEventListener("touchend",()=>{cch=-1;drawCoin()});
loadCoin()}
function coinBack(){try{tg.BackButton.offClick(coinBack);tg.BackButton.hide()}catch(e){}$("cview").hidden=true;$("cview").innerHTML="";cd=null;$("mode").style.display="";$("crypto").hidden=false}
async function loadCoin(){const my=cd;const want=cp;$("cnote").textContent="";
try{const d=await api("/api/coinchart?s="+encodeURIComponent(my.sym)+"&p="+want);if(cd!==my||cp!==want)return;craw=d.pts;cpts=craw;cch=-1;drawCoin();$("cnote").textContent=d.est?"Для Stars нет биржи: форма графика повторяет цену TON, масштаб по текущему курсу Stars.":my.sym==="USD"?"ЦБ РФ публикует курс один раз в рабочий день.":""}
catch(e){if(cd!==my||cp!==want)return;cpts=[];drawCoin();$("cnote").textContent="График недоступен: "+e.message.replace(/^[0-9]+: /,"")}}
function drawCoin(){const c=$("cc");if(!c)return;if(craw.length){const full=craw.every(p=>p.length>=5);if(cm==="candle"&&full&&craw.length>28){const g=Math.ceil(craw.length/28),o=[];for(let i=0;i<craw.length;i+=g){const q=craw.slice(i,i+g);o.push([q[0][0],q[q.length-1][1],q[0][2],Math.max(...q.map(p=>p[3])),Math.min(...q.map(p=>p[4]))])}cpts=o}else cpts=craw;if(cch>=cpts.length)cch=-1}const dpr=window.devicePixelRatio||1,W=c.clientWidth,H=c.clientHeight;c.width=W*dpr;c.height=H*dpr;const x=c.getContext("2d");x.scale(dpr,dpr);
const hd=$("cpx"),ch=$("cchg");if(!cpts.length){ch.innerHTML="";x.fillStyle="#8a8f98";x.font="14px sans-serif";x.fillText("Нет данных",W/2-36,H/2);return}
const first=cpts[0][1],i=cch>=0?cch:cpts.length-1,now=cpts[i][1];const diff=now-first,pc=first?diff/first*100:0,up=diff>=0;
hd.textContent=rub(now);ch.innerHTML='<span class="pill '+(up?"up":"down")+'">'+(up?"↑ ":"↓ ")+rnum(Math.abs(pc),2)+'%</span><span class="'+(up?"up":"down")+'">'+(up?"+":"−")+rub(Math.abs(diff))+'</span><span style="color:var(--hint);font-weight:600">'+(cch>=0?dstr(cpts[i][0]):PL[cp])+"</span>";
const wick=cm==="candle"&&cpts.every(p=>p.length>=5&&p[3]>0&&p[4]>0);let lo=Math.min(...cpts.map(p=>wick?p[4]:p[1])),hi=Math.max(...cpts.map(p=>wick?p[3]:p[1]));if(hi===lo){hi+=1;lo-=1}const pad=(hi-lo)*.06;lo-=pad;hi+=pad;
const L=6,R=W-56,T=10,B=H-26,sx=k=>L+k/(cpts.length-1||1)*(R-L),sy=v=>B-(v-lo)/(hi-lo)*(B-T);
const col=up?"#2fbf71":"#e5484d";x.font="12px sans-serif";x.textBaseline="middle";
for(let g=0;g<4;g++){const v=lo+(hi-lo)*(g+.5)/4,y=sy(v);x.strokeStyle="#ffffff14";x.lineWidth=1;x.beginPath();x.moveTo(L,y);x.lineTo(R,y);x.stroke();x.fillStyle="#8a8f98";x.textAlign="left";x.fillText(axis(v),R+8,y)}
const grad=x.createLinearGradient(0,T,0,B);grad.addColorStop(0,col+"44");grad.addColorStop(1,col+"00");
const ohlc=cm==="candle"&&cpts.every(p=>p.length>=5&&p[2]>0&&p[3]>0&&p[4]>0);
if(ohlc){const w=Math.max(3,Math.min(22,(R-L)/cpts.length*.72));cpts.forEach((p,k)=>{const o=p[2],c2=p[1],h=p[3],l2=p[4],u=c2>=o,cc2=u?"#2fbf71":"#e5484d",X=sx(k);x.strokeStyle=cc2;x.fillStyle=cc2;x.lineWidth=1;x.beginPath();x.moveTo(X,sy(h));x.lineTo(X,sy(l2));x.stroke();const y1=sy(Math.max(o,c2)),y2=sy(Math.min(o,c2));x.fillRect(X-w/2,y1,w,Math.max(1.5,y2-y1))});
const ly=sy(cpts[cpts.length-1][1]);x.strokeStyle=(cpts[cpts.length-1][1]>=cpts[cpts.length-1][2]?"#2fbf71":"#e5484d")+"aa";x.setLineDash([4,4]);x.beginPath();x.moveTo(L,ly);x.lineTo(R,ly);x.stroke();x.setLineDash([])}
else{x.beginPath();cpts.forEach((p,k)=>k?x.lineTo(sx(k),sy(p[1])):x.moveTo(sx(k),sy(p[1])));x.strokeStyle=col;x.lineWidth=2;x.lineJoin="round";x.stroke();
x.lineTo(sx(cpts.length-1),B);x.lineTo(sx(0),B);x.closePath();x.fillStyle=grad;x.fill()}
x.fillStyle="#8a8f98";x.textBaseline="alphabetic";x.textAlign="left";x.fillText(dstr(cpts[0][0]),L,H-6);x.textAlign="right";x.fillText(dstr(cpts[cpts.length-1][0]),R,H-6);
if(cch>=0){x.strokeStyle="#ffffff55";x.beginPath();x.moveTo(sx(i),T);x.lineTo(sx(i),B);x.stroke();x.fillStyle=col;x.beginPath();x.arc(sx(i),sy(now),5,0,7);x.fill()}}
const hue=s=>{let h=0;for(const ch of s)h=(h*31+ch.charCodeAt(0))%360;return h};
const haptic=()=>{try{tg?.HapticFeedback?.selectionChanged()}catch(e){}};
const ICO={line:'<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l5-6 4 3 8-9"/></svg>',candle:'<svg width="46" height="46" viewBox="3 1.5 18 20"><g stroke-width="2" stroke-linecap="round"><path d="M7 3v18" stroke="#e5484d"/><rect x="4.5" y="7" width="5" height="9" rx="1.2" fill="#e5484d" stroke="none"/><path d="M17 2v19" stroke="#2fbf71"/><rect x="14.5" y="5" width="5" height="11" rx="1.2" fill="#2fbf71" stroke="none"/></g></svg>'};
let gm="line";
function gmBuild(){const el=$("gmode");if(!el)return;el.innerHTML="";el.style.display="none";return;[["line","Линия"],["candle","Свечи"]].forEach(([k,t])=>{const b=document.createElement("button");b.innerHTML=ICO[k];b.setAttribute("aria-label",t);b.className=k===gm?"on":"";b.onclick=()=>{haptic();gm=k;try{localStorage.setItem("gm",k)}catch(e){}gmBuild();draw()};el.append(b)})}gmBuild();
const av=(c,big)=>'<div class="av'+(big?" big":"")+'" style="background:linear-gradient(135deg,hsl('+hue(c.name)+',75%,58%),hsl('+(hue(c.name)+40)+',75%,45%))">'+c.name[0]+(c.img?'<img src="'+c.img+'" alt="" onerror="this.remove()">':"")+'</div>';
const fmt=n=>n==null?"—":(Math.abs(n)>=100?Math.round(n).toLocaleString("ru"):String(Math.round(n*100)/100));
const val=v=>cur_==="STARS"&&rate?v*rate:v;const money=v=>v==null?"—":cur_==="STARS"&&rate?fmt(v*rate)+" ⭐":fmt(v)+" GRAM";
const cnt=a=>a?a[0]+(a[1]?"+":""):"—";
const lotsLine=c=>c.lots&&(c.lots.portals||c.lots.fragment)?"Portals "+cnt(c.lots.portals)+" · Fragment "+cnt(c.lots.fragment):"";
async function api(p){const r=await fetch(p,{headers:{"x-init-data":tg?.initData||""}});let b=null;try{b=await r.json()}catch(e){}
if(!r.ok)throw new Error(r.status+(b?.error?": "+b.error:""));return b}
function sortChips(){$("sorts").innerHTML="";Object.keys(SORTS).forEach(k=>{const b=document.createElement("button");b.textContent=SORTS[k];b.className=k===sortBy?"on":"";b.onclick=()=>{haptic();sortBy=k;sortChips();list()};$("sorts").append(b)})}
function list(){const s=$("q").value.trim().toLowerCase();let rows=cols.filter(c=>c.name.toLowerCase().includes(s));
const lot=c=>(c.lots?.portals?.[0]||0)+(c.lots?.fragment?.[0]||0);
if(sortBy==="fl")rows.sort((a,b)=>(b.floor||0)-(a.floor||0));else if(sortBy==="up")rows=rows.filter(c=>c.chg>0).sort((a,b)=>b.chg-a.chg);
else if(sortBy==="down")rows=rows.filter(c=>c.chg<0).sort((a,b)=>a.chg-b.chg);else if(sortBy==="lots")rows.sort((a,b)=>lot(b)-lot(a));
rows=rows.slice(0,100);$("list").innerHTML="";
if(!rows.length){$("list").innerHTML='<div class="empty"><big>🔎</big>'+(sortBy==="up"||sortBy==="down"?"Изменения за сутки появятся, когда накопится история цен":"Ничего не нашлось")+'</div>';return}
rows.forEach((c,i)=>{const d=document.createElement("div");d.className="row";d.style.animationDelay=Math.min(i,12)*25+"ms";
const ch=c.chg==null?"":'<small class="'+(c.chg>=0?"up":"down")+'">'+(c.chg>=0?"▲ +":"▼ ")+c.chg+"%</small>";
d.innerHTML=av(c)+'<div class="t"><b>'+c.name+'</b><span class="lots">'+lotsLine(c)+'</span></div><div class="p">'+(c.floor?money(c.floor):"")+ch+'</div>';
d.onclick=()=>{haptic();pick(c)};$("list").append(d)})}
function show(v){$("mode").style.display=v?"none":"";$("crypto").hidden=v||tab!=="crypto";$("pview").hidden=v||tab!=="prem";$("home").hidden=v||tab!=="cols";$("view").hidden=!v;$("title").textContent=v?cur.name:"Аналитика цен";$("sub").textContent=v?"Цены в "+(cur_==="STARS"?"Stars":"GRAM")+" · история копится ежедневно":"Цены подарков Telegram: Portals и Fragment";
try{if(v){tg.BackButton.show();tg.BackButton.onClick(back)}else tg.BackButton.hide()}catch(e){}}
function back(){show(false);if(anim_){try{anim_.destroy()}catch(e){}anim_=null;$("anim").innerHTML="";$("acap").textContent=""}}
function curs(){$("cur").innerHTML="";["GRAM","STARS"].forEach(x=>{const b=document.createElement("button");b.textContent=x==="GRAM"?"GRAM":"⭐ Stars";b.className=x===cur_?"on":"";b.disabled=x==="STARS"&&!rate;b.onclick=()=>{haptic();cur_=x;curs();redraw()};$("cur").append(b)})}
function pick(c){cur=c;flt={m:"",b:"",s:""};attrs=null;api("/api/attrs?k="+encodeURIComponent(c.k)).then(a=>{attrs=a;filters();preview()}).catch(()=>{});show(true);filters();$("bigav").innerHTML=av(c,true);$("nm").textContent=c.name;$("fl").textContent=c.floor?"Сейчас от "+money(c.floor):"";
$("lotsbox").innerHTML=c.lots&&(c.lots.portals||c.lots.fragment)?"<div><small>Лотов на Portals</small><b>"+cnt(c.lots.portals)+"</b></div><div><small>Лотов на Fragment</small><b>"+cnt(c.lots.fragment)+"</b></div>":"";curs();tabs();load()}
let anim_=null,shown=0;
function bestSample(){const cs=(attrs&&attrs.combos)||[];const want=[flt.m,flt.b,flt.s];let best=null,bs=-1;
for(const c of cs){let n=0,bad=0;want.forEach((w,i)=>{if(w){if(c[i+1]===w)n++;else bad++}});const sc=bad?n-10:n;if(sc>bs){bs=sc;best=c}}
return best}
function preview(){const sel=[flt.m,flt.b,flt.s].filter(Boolean).length;const c=bestSample();const cap=$("acap");
if(!c){const f=attrs&&[...attrs.models,...attrs.backdrops,...attrs.symbols].find(y=>y.num);play(f?f.num:null);if(cap)cap.textContent="";return}
play(c[0]);const exact=[[flt.m,c[1]],[flt.b,c[2]],[flt.s,c[3]]].every(([w,v])=>!w||w===v);
if(cap)cap.innerHTML=(sel&&!exact?"⚠️ Подарка с такой комбинацией сейчас нет в продаже. Показан похожий: ":"")+[c[1],c[2],c[3]].filter(Boolean).join(" · ")}
function play(num){const el=$("anim");if(anim_){try{anim_.destroy()}catch(e){}anim_=null}el.innerHTML="";if(!num||!cur)return;
const base="https://nft.fragment.com/gift/"+cur.k+"-"+num;
const fallback=()=>{el.innerHTML='<img src="'+base+'.medium.jpg" alt="" onerror="this.remove()">'};
if(!window.lottie){fallback();return}
try{anim_=lottie.loadAnimation({container:el,renderer:"svg",loop:true,autoplay:true,path:base+".lottie.json"});anim_.addEventListener("data_failed",fallback)}catch(e){fallback()}}
const FL={m:["🎭 Модель","models"],b:["🎨 Фон","backdrops"],s:["✨ Узор","symbols"]};
function filters(){const f=$("filt");f.innerHTML="";Object.keys(FL).forEach(k=>{const b=document.createElement("button");b.className=flt[k]?"set":"";b.textContent=flt[k]||FL[k][0];b.onclick=()=>{haptic();openSheet(k)};f.append(b)});
if(flt.m||flt.b||flt.s){const x=document.createElement("button");x.className="x";x.textContent="✕ Сбросить";x.onclick=()=>{flt={m:"",b:"",s:""};filters();load();preview()};f.append(x)}}
function openSheet(k){const list=(attrs&&attrs[FL[k][1]])||[];const imgOf=n=>n&&n.num?"https://nft.fragment.com/gift/"+cur.k+"-"+n.num+".medium.jpg":"";const CDN="https://cdn.changes.tg/gifts/";const cdnOf=v=>!v||k==="b"?"":CDN+(k==="m"?"models/":"patterns/")+encodeURIComponent(cur.name)+"/png/"+encodeURIComponent(v)+".png";const sh=$("sheet");
sh.innerHTML='<div class="sheet"><div><h3>'+FL[k][0]+' · '+cur.name+'</h3><input id="sq" placeholder="Поиск"><div class="opts" id="opts"></div></div></div>';
const close=()=>{sh.innerHTML=""};sh.firstChild.onclick=e=>{if(e.target===sh.firstChild)close()};
const render=()=>{const t=$("sq").value.trim().toLowerCase();const o=$("opts");o.innerHTML="";
const add=(label,val,n)=>{const d=document.createElement("div");d.className="opt"+(flt[k]===val?" on":"");const im=imgOf(n),cdn=cdnOf(val),bg=k==="b"&&n&&n.c?' style="background:radial-gradient(circle,'+n.c[0]+','+n.c[1]+')"':"";
const fb=im?' data-fb="'+im+'"':"";const src=cdn||im;
d.innerHTML='<div class="l"><div class="th"'+bg+'>'+(src?'<img loading="lazy" src="'+src+'"'+fb+' alt="" onerror="if(this.dataset.fb&&this.src!==this.dataset.fb){this.src=this.dataset.fb}else{this.remove()}">':(bg?"":(val?label[0]:"∗")))+"</div><b>"+label+"</b></div>"+(flt[k]===val?"<span>✓</span>":"");
d.onclick=()=>{haptic();flt[k]=val;close();filters();load();preview()};o.append(d)};
if(!t)add("Все","",null);list.filter(x=>x.n.toLowerCase().includes(t)).forEach(x=>add(x.n,x.n,x));
if(!list.length)o.innerHTML='<div class="empty">Список появится после обновления каталога</div>'};
$("sq").oninput=render;render()}
function tabs(){$("tabs").innerHTML="";Object.keys(L).forEach(p=>{const b=document.createElement("button");const lock=me&&me.limits&&!me.premium&&(p==="all"||p==="90d"||p==="1y");b.textContent=(lock?"🔒 ":"")+L[p];b.className=p===per?"on":"";b.onclick=()=>{if(p===per)return;haptic();per=p;tabs();load()};$("tabs").append(b)})}
async function load(){$("stats").innerHTML="";$("note").textContent="";$("pv").textContent="—";$("pc").textContent="";
const cv=$("c");cv.style.display="none";let sk=document.querySelector(".sk");if(!sk){sk=document.createElement("div");sk.className="sk";cv.parentNode.insertBefore(sk,cv)}
try{const fq=(flt.m?"&m="+encodeURIComponent(flt.m):"")+(flt.b?"&b="+encodeURIComponent(flt.b):"")+(flt.s?"&s="+encodeURIComponent(flt.s):"");const d=await api("/api/series?k="+encodeURIComponent(cur.k)+"&p="+per+fq);sk.remove();cv.style.display="block";last_d=d;rate=d.rate||rate;curs();
pts=d.points.filter(x=>(x.med??x.lo)!=null);fls=(d.floors||[]).filter(x=>x.v>0);stats(d);if(d.limited)$("note").textContent="🔒 На тарифе FREE доступны последние 30 дней. Вся история — в PREMIUM (вкладка 💎).";prog=0;cancelAnimationFrame(anim);const t0=performance.now();
const step=t=>{prog=Math.min(1,(t-t0)/700);draw();if(prog<1)anim=requestAnimationFrame(step)};anim=requestAnimationFrame(step)}
catch(e){sk.remove();$("note").textContent="⚠️ Не удалось загрузить данные ("+e.message+"). Закройте и откройте приложение заново из бота."}}
function redraw(){if(last_d){stats(last_d);draw()}}
function sales(d){const el=$("sales");el.innerHTML="";if(!d.recent?.length)return;el.innerHTML="<h4>Последние продажи</h4>";
d.recent.forEach(r=>{const x=document.createElement("div");x.className="sale";x.innerHTML="<div>"+[r.model,r.backdrop,r.symbol].filter(Boolean).join(" · ")+"<small>"+new Date(r.at).toLocaleString("ru",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+"</small></div><b>"+money(r.price)+"</b>";el.append(x)})}
function stats(d){sales(d);const v=pts.map(x=>val(x.med??x.lo));const n=d.points.reduce((a,x)=>a+(x.n||0),0);
if(!v.length&&!fls.length){$("note").innerHTML='<div class="empty"><big>⏳</big>'+(d.filtered?"За последние "+d.days+" дн. таких продаж не было.":"Пока нет данных за этот период.")+''+(d.since_day?"<br>История копится с "+d.since_day+".":"")+"</div>";return}
const base=v.length?v:fls.map(x=>val(x.v));const last=base[base.length-1],ch=base.length>1?(last-base[0])/base[0]*100:0;
const lo=Math.min(...(fls.length?fls.map(x=>val(x.v)):base)),hi=Math.max(...base);
$("pv").textContent=money(last/(cur_==="STARS"&&rate?rate:1));$("pc").textContent=base.length>1?(ch>=0?"▲ +":"▼ ")+ch.toFixed(1)+"%":"";$("pc").className=ch>=0?"up":"down";
$("stats").innerHTML="<div><small>Минимум за период</small><b>"+money(lo/(cur_==="STARS"&&rate?rate:1))+"</b></div><div><small>Максимум (медиана)</small><b>"+money(hi/(cur_==="STARS"&&rate?rate:1))+"</b></div><div><small>Продаж</small><b>"+n+"</b></div><div><small>Точек на графике</small><b>"+base.length+"</b></div>";
$("note").textContent=(d.filtered?"С выбранными параметрами показаны продажи за последние "+d.days+" дн. (подробная история хранится 14 дней). ":"")+(lotsAt?"Число лотов обновлено "+new Date(lotsAt).toLocaleTimeString("ru",{hour:"2-digit",minute:"2-digit"})+"; «+» — лотов больше, чем удалось сосчитать. ":"")+(d.since_day?"История собирается с "+d.since_day+", поэтому длинные периоды пока короче.":"")}
function draw(){const c=$("c"),r=devicePixelRatio||1,W=c.clientWidth,H=c.clientHeight;c.width=W*r;c.height=H*r;const g=c.getContext("2d");g.scale(r,r);g.clearRect(0,0,W,H);
const cs=getComputedStyle(document.body),acc=cs.getPropertyValue("--accent").trim()||"#5b8cff",fg=cs.color;g.font="11px system-ui";g.fillStyle=fg;
const cd2=gm==="candle"&&pts.length>1&&pts.every(x=>x.o!=null&&x.c!=null&&x.h!=null&&x.l!=null);const all=[...pts.flatMap(x=>cd2?[{t:x.t,v:val(x.h)},{t:x.t,v:val(x.l)}]:[{t:x.t,v:val(x.med??x.lo)}]),...fls.map(x=>({t:x.t,v:val(x.v)}))];
if(all.length<2){g.globalAlpha=.6;g.textAlign="center";g.fillText(all.length?"Пока одна точка: "+money((all[0].v)/(cur_==="STARS"&&rate?rate:1)):"Нет данных",W/2,H/2);return}
const mn=Math.min(...all.map(x=>x.v)),mx=Math.max(...all.map(x=>x.v)),t0=Math.min(...all.map(x=>x.t)),t1=Math.max(...all.map(x=>x.t)),pl=8,pr=8,pt=22,pb=22;
const X=t=>pl+(t-t0)/(t1-t0||1)*(W-pl-pr),Y=v=>H-pb-(v-mn)/(mx-mn||1)*(H-pt-pb);
g.globalAlpha=.12;g.strokeStyle=fg;for(let i=0;i<4;i++){const y=pt+i*(H-pt-pb)/3;g.beginPath();g.moveTo(pl,y);g.lineTo(W-pr,y);g.stroke()}g.globalAlpha=1;
const line=(arr,color,dash,fill)=>{if(arr.length<1)return;const n=Math.max(1,Math.ceil(arr.length*prog)),sh=arr.slice(0,n);
const path=()=>{g.beginPath();sh.forEach((x,i)=>{i?g.lineTo(X(x.t),Y(x.v)):g.moveTo(X(x.t),Y(x.v))})};
if(fill&&sh.length>1){const gr=g.createLinearGradient(0,pt,0,H-pb);gr.addColorStop(0,color+"66");gr.addColorStop(1,color+"00");path();g.lineTo(X(sh[sh.length-1].t),H-pb);g.lineTo(X(sh[0].t),H-pb);g.closePath();g.fillStyle=gr;g.fill()}
path();g.setLineDash(dash);g.strokeStyle=color;g.lineWidth=2.5;g.lineJoin="round";g.stroke();g.setLineDash([]);if(sh.length===1){g.fillStyle=color;g.beginPath();g.arc(X(sh[0].t),Y(sh[0].v),4,0,7);g.fill()}};
line(fls.map(x=>({t:x.t,v:val(x.v)})),"#ffb020",[6,4],false);
if(cd2){const gs=Math.max(1,Math.ceil(pts.length/28)),cps=[];for(let i=0;i<pts.length;i+=gs){const q=pts.slice(i,i+gs);cps.push({t:q[0].t,o:q[0].o,c:q[q.length-1].c,h:Math.max(...q.map(z=>z.h)),l:Math.min(...q.map(z=>z.l))})}for(let i=1;i<cps.length;i++){const o=cps[i-1].c;cps[i].o=o;cps[i].h=Math.max(cps[i].h,o);cps[i].l=Math.min(cps[i].l,o)}let gap=1e18;for(let i=1;i<cps.length;i++)gap=Math.min(gap,X(cps[i].t)-X(cps[i-1].t));const bw=Math.max(3,Math.min(22,gap*.72)),n=Math.max(1,Math.ceil(cps.length*prog));
cps.slice(0,n).forEach(p=>{const u=p.c>=p.o,col2=u?"#2fbf71":"#e5484d",x0=X(p.t);g.strokeStyle=col2;g.fillStyle=col2;g.lineWidth=1.5;g.beginPath();g.moveTo(x0,Y(val(p.h)));g.lineTo(x0,Y(val(p.l)));g.stroke();const y1=Y(val(Math.max(p.o,p.c))),y2=Y(val(Math.min(p.o,p.c)));g.fillRect(x0-bw/2,y1,bw,Math.max(2,y2-y1))})}
else line(pts.map(x=>({t:x.t,v:val(x.med??x.lo)})),acc,[],true);
g.fillStyle=fg;g.globalAlpha=.55;g.textAlign="left";g.fillText(fmt(mx),pl,12);g.fillText(fmt(mn),pl,H-pb-5);
const f=t=>new Date(t).toLocaleDateString("ru",{day:"numeric",month:"short"});g.textAlign="right";g.fillText(f(t1),W-pr,H-8);g.textAlign="center";g.fillText(f(t0),pl+22,H-8);
if(hover>=0&&hover<pts.length){const p=pts[hover],px=X(p.t),py=Y(val(p.med??p.lo));g.globalAlpha=.3;g.strokeStyle=fg;g.beginPath();g.moveTo(px,pt);g.lineTo(px,H-pb);g.stroke();g.globalAlpha=1;g.fillStyle=acc;g.beginPath();g.arc(px,py,5,0,7);g.fill();
const fl=fls.find(x=>Math.abs(x.t-p.t)<43200000);
$("tip").textContent=new Date(p.t).toLocaleString("ru",{day:"numeric",month:"short",hour:per==="24h"?"2-digit":undefined,minute:per==="24h"?"2-digit":undefined})+(cd2?" · откр. "+money(p.o)+" · макс. "+money(p.h)+" · мин. "+money(p.l)+" · закр. "+money(p.c):" · медиана "+money(p.med??p.lo))+(fl?" · мин. "+money(fl.v):"")+(p.n?" · "+p.n+" прод.":"")}else $("tip").textContent=""}
const touch=e=>{const c=$("c"),b=c.getBoundingClientRect(),x=(e.touches?e.touches[0].clientX:e.clientX)-b.left;if(pts.length<2)return;
const t=pts[0].t+(x-8)/(b.width-16)*(pts[pts.length-1].t-pts[0].t);let bi=0;pts.forEach((p,i)=>{if(Math.abs(p.t-t)<Math.abs(pts[bi].t-t))bi=i});if(bi!==hover){hover=bi;draw()}};
["touchstart","touchmove","mousemove"].forEach(ev=>$("c").addEventListener(ev,touch,{passive:true}));
$("c").addEventListener("touchend",()=>{hover=-1;draw()});$("c").addEventListener("mouseleave",()=>{hover=-1;draw()});
var me=null;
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
const b=$("buy");if(b)b.onclick=async()=>{if(!(me&&me.pay))return;b.disabled=true;try{const r=await api("/api/invoice");tg.openInvoice(r.url,st=>{b.disabled=false;if(st==="paid"){$("pnote").textContent="✅ Оплата получена, PREMIUM включится через несколько секунд.";setTimeout(()=>api("/api/me").then(x=>{me=x;modeChips();premView()}),3000)}})}catch(e){b.disabled=false;$("pnote").textContent="Не получилось открыть оплату: "+e.message}}}
api("/api/me").then(x=>{me=x;modeChips();if(me.limits&&!me.premium&&per==="all")per="30d";if($("tabs").children.length)tabs();if(me.premium)$("badge").hidden=false;if(tab==="prem")premView()}).catch(()=>{if(tab==="prem")$("planStatus").textContent="Не удалось загрузить тариф. Откройте приложение из бота в Telegram."});
$("q").oninput=list;sortChips();showTab(tab);
api("/api/collections").then(d=>{cols=d.collections;rate=d.rate;lotsAt=d.lots_at;list()}).catch(e=>{$("list").innerHTML='<div class="empty"><big>🔒</big>Откройте приложение из бота в Telegram.<br><small>'+e.message+'</small></div>'});
${NFT_JS}${BEST_JS}
</script></body></html>`;
