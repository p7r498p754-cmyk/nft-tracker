import { MARKET_HTML, MARKET_CSS, MARKET_JS } from "./miniapp_market.js";
import { theme, brand } from "./ui.js";
import { NFT_CSS, NFT_JS } from "./miniapp_nft.js";
import { BEST_CSS, BEST_JS } from "./miniapp_best.js";
export const PAGE = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>NFT Tracker · Telegram Market и Аналитика</title><script src="https://telegram.org/js/telegram-web-app.js"></script><script src="https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js"></script>
<style>
${theme}
@keyframes in{from{opacity:0;transform:translateY(8px)}}@keyframes sh{to{background-position:-200% 0}}
input{width:100%;padding:12px 14px;border-radius:14px;border:1px solid transparent;background:var(--card);color:var(--fg);font-size:16px;outline:0;transition:border .2s}input:focus{border-color:var(--accent)}
.chips{display:flex;gap:6px;margin:10px 0 2px;overflow-x:auto;scrollbar-width:none}.chips::-webkit-scrollbar{display:none}
.chips button,.tabs button{flex:none;white-space:nowrap;border:0;border-radius:18px;padding:8px 14px;background:var(--card);color:var(--hint);font-size:14px;transition:all .2s}.chips .on,.tabs .on{background:var(--accent);color:var(--on)}
.list{margin-top:10px}.row{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:14px;background:var(--card);margin-bottom:8px;animation:in .35s both;transition:transform .12s}.row:active{transform:scale(.97)}
.av{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;font-weight:700;color:#fff;flex:none;position:relative;overflow:hidden}.av img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:transparent}.av.big{width:64px;height:64px;border-radius:18px;font-size:26px}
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
.cv .top{display:flex;align-items:center;justify-content:space-between;gap:10px}.cv .big{width:64px;height:64px;border-radius:50%;overflow:hidden;display:grid;place-items:center;color:#fff;font-weight:700;font-size:20px;position:relative}.cv .big img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.cv h2{margin:12px 0 2px;font-size:20px}.cv .px{font-size:34px;font-weight:800;letter-spacing:-.5px;margin:2px 0 8px}.cv .chg{display:flex;align-items:center;gap:10px;font-weight:700;font-size:15px;margin-bottom:10px}.cv .pill{border-radius:10px;padding:4px 9px}.cv .pill.up{background:#2fbf7122}.cv .pill.down{background:#e5484d22}
.cv canvas{height:260px}.pers{display:flex;background:var(--card);border-radius:16px;padding:3px;margin:10px 0;overflow-x:auto;scrollbar-width:none}.pers button{flex:1 0 auto;padding-left:12px!important;padding-right:12px!important;border:0;background:none;color:var(--hint);padding:9px 0;border-radius:13px;font-size:14px;font-weight:600}.pers .on{background:#ffffff1f;color:var(--fg)}#gmode,#cmode{width:max-content;margin-left:auto}#gmode button,#cmode button{display:grid;place-items:center;padding:10px 20px;flex:0 0 auto}
${NFT_CSS}${BEST_CSS}body{padding-bottom:calc(108px + env(safe-area-inset-bottom))}
.hero{display:flex;align-items:center;gap:10px;margin:0 0 16px}
.hero h1{margin:0;overflow-wrap:anywhere}
#count{background:var(--inset);padding:3px 9px;color:var(--hint);border-radius:9px;font-size:13px;font-weight:600}
#backTop{color:var(--accent);background:var(--card);border:0;border-radius:14px;height:40px;padding:0 14px;font-weight:600}
#mode{
  position:fixed;z-index:7;bottom:0;left:50%;transform:translateX(-50%);width:min(100%,680px);
  padding:8px 6px calc(9px + env(safe-area-inset-bottom));display:grid;grid-template-columns:repeat(5,1fr);
  border-top:1px solid var(--line);background:#10131ff5;backdrop-filter:blur(22px)
}
#mode button{position:relative;display:grid;justify-items:center;align-content:center;gap:5px;
  font-size:clamp(10px,2.68vw,12px);font-weight:550;min-width:0;height:58px;
  border:0;border-radius:16px;background:none;color:var(--hint);padding:0}
#mode .on{color:#cbd2ff}
#mode .on>svg:first-child{animation:lift .36s ease-out}
@keyframes lift{45%{transform:translateY(-3px) scale(1.12)}}
#mode::before{
  content:"";position:absolute;top:8px;left:6px;height:58px;width:calc((100% - 12px)/5);
  background:linear-gradient(160deg,#abb7ff29,#878bff12);border-radius:16px;
  transform:translateX(var(--offset,0%));transition:transform .32s cubic-bezier(.22,1,.36,1)
}
#mode svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
#mode .lock{width:11px;height:11px;position:absolute;top:6px;left:calc(50% + 13px)}
.tools{display:flex;gap:8px;margin-bottom:16px}
.tools input,.sortBox{background:var(--card);height:46px;border:1px solid var(--line);border-radius:14px;min-width:0}
.searchBox{position:relative;flex:1;min-width:0}
.tools svg{width:19px;position:absolute;top:13px;left:13px;pointer-events:none;stroke:var(--hint);fill:none;stroke-width:1.8;stroke-linecap:round}
.tools input{padding-left:40px}
input::placeholder{color:var(--hint)}
.sortBox{position:relative;display:flex;align-items:center;max-width:44%}
#sorts{appearance:none;min-width:0;background:none;border:0;font-size:13px;color:var(--fg);padding:0 12px 0 37px;height:100%;width:100%}
#sorts option{background:var(--card)}
#list,.coin,.chart,.ngraph,.stats div,.bc,.ncard,.nest,.nlock,.nform,.nadd,.sale,#converter{border:1px solid var(--line)}
#list{overflow:hidden;border-radius:20px;background:var(--card)}
.row,.coin{gap:11px;padding:13px;margin:0;border-radius:0;cursor:pointer}
.row+.row{border-top:1px solid var(--line)}
.row .t b,.coin .t b{font-size:15px;letter-spacing:-.25px}
.row .p,.coin .p{font-size:14px;letter-spacing:-.2px;max-width:44%;overflow-wrap:anywhere}
.row .p small,.coin .p small{margin-top:3px}
.lots{font-size:11px;line-height:1.4}
.coin{border-radius:16px;margin-bottom:7px}
.coin .t{min-width:0;overflow-wrap:anywhere}
.sec{margin:20px 0 9px;color:var(--fg);font-size:16px}
.sec:first-child{margin-top:0}
.empty,.nlock{text-align:center;padding:32px 16px;color:var(--hint)}
.empty big{display:block;margin-bottom:12px}
#home,#crypto,#converter,#view,#nview,#bview,#cview{animation:in .22s ease-out}
#view .head,#cview .top{margin-top:12px}
#view .head .nm b{font-size:22px}
.stats div{min-width:0;overflow-wrap:anywhere}
.stats b{font-size:17px}
.chart{padding:10px;border-radius:20px}
.legend{flex-wrap:wrap;gap:6px 12px}
.sheet>div{max-width:680px;margin:auto auto 0;padding-bottom:calc(24px + env(safe-area-inset-bottom))}
.nsum{background:linear-gradient(115deg,#292f58,#24203c);border:1px solid #a39cff30}
.ncard,.bc,.nlock,.nform,.nest{border-radius:19px}
.nv .nback,.nv .nsmall:not(.red){color:var(--accent)}
.nv .nlock big{display:none}
.nv .nlock h2{color:var(--fg)}
#converter{padding:14px;border-radius:24px}
#converter .fxField{padding:14px;background:var(--bg);border-radius:16px;color:var(--hint);font-size:13px}
.fxLine{display:flex;align-items:center;gap:6px;margin-top:5px}
#converter input,#resultFx{font-size:clamp(21px,6vw,32px);font-weight:600;color:var(--fg);margin:0;padding:0;letter-spacing:-.04em;min-width:0;flex:1;overflow-wrap:anywhere}
#converter select{max-width:46%;font-size:15px;font-weight:650;padding:10px 6px;background:var(--inset)}
#converter #swapFx{display:block;margin:-5px auto;position:relative;border:4px solid var(--card);border-radius:50%;width:52px;height:52px;padding:0;font-size:24px}
#fxUnit{display:block;font-weight:550;text-align:center;margin:18px 0 8px}
#infoFx{text-align:center;margin:6px auto}
@media(max-width:370px){.row,.coin{gap:8px;padding:12px 9px}.av{width:38px;height:38px}.lots{font-size:10px}.row .p{font-size:12px}.tools input{font-size:16px}.tools svg{left:10px}.tools input{padding-left:34px}}
#converter{background:var(--card)}
#converter input{background:transparent;border-radius:0}
#converter select,#converter button,.nv .buy{border:0;border-radius:12px;color:var(--fg)}
#converter #swapFx,.nv .buy,.nv .nadd{background:var(--accent);color:var(--on)}
.nv .buy{font-size:15px;padding:12px 20px;margin-top:14px;font-weight:600}
.nv .nform{padding:15px}
.nrow>*{min-width:0}
.nv .nlock .pp{font-size:17px;color:var(--fg)}
.bv h2,.nv>.nv>h2{font-size:26px;margin:0 0 8px}
.head .nm span{display:block}
.tabs{flex-wrap:wrap}
.tabs button{padding:8px 12px}
.row:focus-visible,.coin:focus-visible{outline-offset:-3px}
.row .p small,.coin .p small{white-space:nowrap}
@media(hover:hover){.row:hover,.coin:hover{background:var(--inset)}}
.nimg,.bc .bh img,.av{background:transparent}
.nimg img,.bc .bh img{object-fit:contain}
.bc .rank{z-index:1}
#market{
  margin-bottom:14px;padding:14px 15px 6px;border:1px solid #b8c2ff26;border-radius:20px;
  background:linear-gradient(115deg,#183235,#1b2036 48%,#362138);font-size:14px
}
#balance{display:flex;gap:3px;height:6px;margin:12px 0 3px;animation:stretch .65s cubic-bezier(.22,1,.36,1);transform-origin:left}
#balance i{background:currentColor;border-radius:5px}
@keyframes stretch{from{transform:scaleX(0)}}
.directions,#columns{display:flex;justify-content:space-between;align-items:center}
.directions button{min-height:44px;background:transparent;border:0;font-size:14px;padding:0 6px;border-radius:12px}
.directions button::before{content:"";display:inline-block;width:7px;height:7px;border:solid currentColor;border-width:2px 2px 0 0;margin-right:8px;transform:rotate(-45deg) translateY(1px)}
#falling::before{transform:rotate(135deg) translateY(2px)}
.directions button[aria-pressed=true]{background:#ffffff14;text-decoration:underline;text-underline-offset:5px}
#columns{font-size:12px;color:var(--hint);padding:0 8px;gap:6px}
.tools{margin-bottom:12px}
.tools input:focus,.sortBox:focus-within,.sheet input:focus{border-color:var(--accent);box-shadow:0 0 0 3px #abb7ff20}
#list[aria-busy=true]{height:360px;background:linear-gradient(105deg,transparent 35%,#ffffff0d,transparent 65%) 0 0/200% 100%,repeating-linear-gradient(var(--card) 0 71px,var(--inset) 71px 72px);animation:sh 1.6s infinite}
#list .row{animation:none}
#list.arrive .row:nth-child(-n+8){animation:in .34s ease-out both}
.row .p small{width:fit-content;margin-left:auto;border-radius:7px;padding:2px 6px}
.row small.up{background:#61deb916}
.row small.down{background:#ff879b16}
#backTop,.filt button,.tabs button,.cur button,.pers button,.retry{min-height:44px}
.retry,.dismiss{background:var(--inset);color:var(--accent);border:0;border-radius:12px;padding:10px 14px;font-size:15px}
.retry{display:block;margin:12px auto 0}
#sheet{padding:0;border:0;color:inherit;background:none}
body:has(#sheet[open]){overflow:hidden}
.sheet .nform{overflow:auto}
.dismiss{order:1;min-width:44px;height:44px;margin-left:auto}
.sheet h3{min-height:44px;display:flex;align-items:center}
.sheet{backdrop-filter:blur(5px)}
.opt{cursor:pointer;outline-offset:-2px}
.opts{overscroll-behavior:contain}
@media(max-width:360px){
  body{padding-inline:10px}
  #columns{font-size:11px}
  .lots{white-space:normal}
  #mode button{font-size:9.5px}
}
${MARKET_CSS}
</style></head><body>
${brand}
<header class="hero">
  <button id="backTop" hidden>‹ Назад</button>
  <h1 id="title">Коллекции</h1><span id="count" aria-live="polite" hidden></span>
</header>
<nav id="mode" aria-label="Разделы аналитики"></nav>
${MARKET_HTML}
<div id="fxTabs" hidden><button>Курсы</button><button>Конвертер</button></div>
<div id="home" hidden><p hidden id="offline" class="tmSub">Portals на паузе. Графики показывают историю, текущие цены скрыты.</p>
  <section id="market" hidden aria-label="Динамика минимальных цен">
    <strong>Минимальные цены за день</strong>
    <div id="balance" aria-hidden="true"></div>
    <div class="directions">
      <button id="rising" class="up">Растут <b></b></button>
      <button id="falling" class="down">Падают <b></b></button>
    </div>
  </section>
  <div class="tools">
    <label class="searchBox">
      <svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m16 16 5 5"/></svg>
      <input type="search" id="q" aria-label="Поиск коллекций" placeholder="Поиск" autocomplete="off">
    </label>
    <label class="sortBox">
      <svg viewBox="0 0 24 24"><path d="M3 6h18 M3 12h12 M3 18h6"/></svg>
      <select id="sorts" aria-label="Сортировка"></select>
    </label>
  </div>
  <div id="columns" hidden><span>Лоты по площадкам</span><span>Мин. цена · за день</span></div>
  <div class="list" id="list" aria-busy="true"></div></div>
<section hidden id="converter"></section><div id="crypto" hidden></div><div id="nview" class="nv" hidden></div><div id="bview" class="bv" hidden></div><div id="cview" class="cv" hidden></div><div id="view" hidden><div class="head"><div id="bigav"></div><div class="nm"><b id="nm"></b><span id="fl"></span><div class="cur" id="cur"></div></div></div><div class="anim" id="anim"></div><div class="acap" id="acap"></div><div class="filt" id="filt"></div><button class="fill" id="tmTrack">＋ Отслеживать</button><div class="tabs" id="tabs"></div><div class="price"><b id="pv">—</b><span id="pc"></span></div>
<div class="pers" id="gmode"></div><div class="chart"><canvas id="c"></canvas><div class="tip" id="tip"></div><div class="legend"><span><i style="background:var(--accent)"></i>Медиана продаж</span><span><i style="background:#ffb020"></i>Минимальная цена</span></div></div>
<div class="stats" id="lotsbox"></div><div class="stats" id="stats"></div><div class="sales" id="sales"></div><div class="note" id="note"></div></div><dialog id="sheet" aria-labelledby="sheetTitle"></dialog>
<script>
const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)");
const tg=window.Telegram?.WebApp;try{tg?.ready();tg?.expand();tg?.setHeaderColor?.("#08111d")}catch(e){}
const $=id=>document.getElementById(id);let flt={m:"",b:"",s:""},attrs=null,cols=[],cur=null,per="all",cur_="GRAM",rate=null,sortBy="name",lotsAt=null,hover=-1,last_d=null,pts=[],fls=[],prog=1,anim=0;
let tab=new URLSearchParams(location.search).get("tab")==="cols"?"cols":"tm";const FLAG={USD:"💵"};
const sections=[
  ["tm","Маркет","M3 9l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0 M5 12v9h14v-9 M10 21v-6h4v6"],
  ["cols","Аналитика","M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z"],
  ["crypto","Курсы","M3 4v16h18 M6 15l5-6 4 3 6-8 M16 4h5v5"],
  ["best","Топ","M3 20V11H9V20H3ZM9 20V4H15V20H9ZM15 20V14H21V20H15Z"],
  ["nft","Мои NFT","M3 7v12a2 2 0 0 0 2 2h16V7H5a2 2 0 0 1 0-4h13v4 M21 12h-5a2 2 0 0 0 0 4h5"]
];
function modeChips(){
  const nav=$("mode");
  nav.style.setProperty("--offset",sections.findIndex(([key])=>key===(tab==="converter"?"crypto":tab))*100+"%");
  nav.replaceChildren();
  for(const [key,label,path] of sections){
    const button=document.createElement("button");
    const locked=me&&!me.premium&&(key==="best"||key==="nft");
    button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>'+label;
    if(locked){
      button.innerHTML+='<svg class="lock" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="8" rx="2"/><path d="M5 7V5a3 3 0 0 1 6 0v2"/></svg>';
      button.setAttribute("aria-label",label+", Premium");
    }
    if(key===tab || (key==="crypto" && tab==="converter")){
      button.className="on";
      button.setAttribute("aria-current","page");
    }
    button.onclick=()=>{
      haptic();
      if(tab===key){window.scrollTo(0,0);return}
      showTab(key);
      nav.querySelector(".on").focus({preventScroll:true});
    };
    nav.append(button);
  }
}
function showTab(k){
  tab=k;
  modeChips();
  $("title").textContent=k==="converter"?"Конвертер":k==="cols"?"Коллекции":sections.find(item=>item[0]===k)[1];
  $("fxTabs").hidden=k!=="converter"&&k!=="crypto";
  Array.from($("fxTabs").children).forEach((el,i)=>{
    const dest=i?"converter":"crypto";
    el.classList.toggle("on",dest===k);el.onclick=()=>showTab(dest);
  });
  $("title").hidden=k==="nft"||k==="best"||k==="tm";
  $("count").hidden=k!=="cols"||!cols.length;
  window.scrollTo(0,0);
  for(const [id,key] of [["tm","tm"],["home","cols"],["converter","converter"],["crypto","crypto"],["nview","nft"],["bview","best"]]){
    $(id).hidden=k!==key;
    if(k===key&&!reducedMotion.matches)$(id).animate([{opacity:.25,transform:"translateY(7px)"},{opacity:1,transform:"none"}],{duration:270,easing:"ease-out"});
  }
  if(k==="tm")marketUI.enter();
  if(k==="cols"&&!collectionsStarted){collectionsStarted=true;loadCollections()}
  if(k==="nft")nftTab();
  if(k==="best")bestTab();
  if(k==="crypto")loadCrypto();
  if(k==="converter")loadConverter();
}
let listScroll=0;
function detailHeader(open){
  $("fxTabs").hidden=open||tab!=="crypto";
  $("mode").hidden=open;
  $("title").hidden=open;
  $("count").hidden=open||tab!=="cols";
  $("backTop").hidden=!open;
  if(open){
    $("backTop").onclick=tab==="crypto"?coinBack:back;
    window.scrollTo(0,0);
  }else{
    window.scrollTo(0,listScroll);
  }
}
function convertAmount(amount,from,to){
  return amount*from/to;
}
async function loadConverter(){
  const panel=$("converter");
  panel.textContent="Загружаем курсы…";
  try{
    const data=await api("/api/crypto");
    const rates=new Map([["RUB",1]]);
    function add(code,rate){
      if(code && Number.isFinite(Number(rate)) && rate>0 && !rates.has(code)) rates.set(code,Number(rate));
    }
    add("USD",data.usd_rub);
    add("GRAM",data.gram_rub);
    add("STARS",data.star_rub);
    for(const row of data.fiat||[]) add(row.code,row.rub);
    for(const row of data.rows||[]) add(row.sym,row.rub);
    if(rates.size<2) throw Error("Нет курсов");
    panel.innerHTML=
      '<div class="fxField"><label for="amountFx">Сумма</label><div class="fxLine">'+
      '<input id="amountFx" inputmode="decimal" value="1"><select aria-label="Из валюты" id="fromFx"></select></div></div>'+
      '<button aria-label="Поменять валюты местами" id="swapFx">⇅</button>'+
      '<div class="fxField">Результат<div class="fxLine"><output id="resultFx" aria-live="polite"></output>'+
      '<select aria-label="В валюту" id="toFx"></select></div></div>'+
      '<span id="fxUnit"></span><div class="note" id="infoFx"></div>';
    const from=$("fromFx"),to=$("toFx"),input=$("amountFx");
    for(const code of rates.keys()){
      from.add(new Option(code,code));
      to.add(new Option(code,code));
    }
    from.value=rates.has("USD")?"USD":from.options[1].value;
    to.value="RUB";
    function calculate(){
      const value=input.value.trim().replaceAll(" ","").replace(",",".");
      const amount=Number(value);
      const result=convertAmount(amount,rates.get(from.value),rates.get(to.value));
      const valid=/^[0-9]*[.]?[0-9]+$/.test(value)&&Number.isFinite(result);
      $("resultFx").textContent=valid?result.toLocaleString("ru-RU",{maximumSignificantDigits:12}):"—";
      const unit=convertAmount(1,rates.get(from.value),rates.get(to.value));
      $("fxUnit").textContent="1 "+from.value+" ≈ "+unit.toLocaleString("ru-RU",{maximumSignificantDigits:7})+" "+to.value;
    }
    input.oninput=from.onchange=to.onchange=calculate;
    $("swapFx").onclick=()=>{
      if(!reducedMotion.matches)$("swapFx").animate?.([{transform:"rotate(0)"},{transform:"rotate(180deg)"}],{duration:320,easing:"ease-out"});
      [from.value,to.value]=[to.value,from.value];
      calculate();
    };
    $("infoFx").textContent="Справочный расчёт по доступным курсам. "+(data.at?"Сводка от "+new Date(data.at).toLocaleString("ru-RU"):"Время обновления неизвестно.");
    calculate();
  }catch{
    panel.innerHTML='<button>Курсы недоступны. Повторить</button>';
    panel.querySelector("button").onclick=loadConverter;
  }
}
async function loadCrypto(){const el=$("crypto");el.innerHTML='<div class="sk" style="height:120px"></div>';
try{const d=await api("/api/crypto");el.innerHTML="";
const row=(r,i)=>{const x=document.createElement("div");x.className="coin";makeClickable(x);x.style.animationDelay=Math.min(i,10)*25+"ms";
const ch=changeLabel(r.chg);
const ic=r.emo?'<div class="ic" style="background:var(--card);font-size:24px">'+r.emo+"</div>":r.img?'<div class="ic" style="background:var(--card)"><img src="'+nEsc(r.img)+'" alt="" onerror="this.remove()"></div>':'<div class="ic" style="background:hsl('+hue(r.sym)+',65%,50%)">'+nEsc(r.sym.slice(0,4))+"</div>";
x.style.cursor="pointer";x.onclick=()=>{haptic();openCoin(r)};x.innerHTML=ic+'<div class="t"><b>'+nEsc(r.sym)+'</b><span>'+nEsc(r.name)+'</span></div><div class="p">'+(r.usd?"$"+fmt(r.usd)+"<small>":"")+(r.rub?"₽ "+fmt(r.rub):"")+(r.usd?"</small>":"")+ch+"</div>";el.append(x)};
const h=t=>{const e=document.createElement("h4");e.className="sec";e.textContent=t;el.append(e)};
if(d.fiat?.length){h("Валюты к рублю");d.fiat.forEach((r,i)=>row({sym:r.code,name:r.name,rub:r.rub,chg:r.chg,emo:FLAG[r.code]||"💱"},i))}
const own=[];if(d.gram_rub)own.push({sym:"GRAM",name:"Gram (бывший TON)",rub:d.gram_rub,emo:"💎"});if(d.star_rub)own.push({sym:"STARS",name:"Telegram Stars",rub:d.star_rub,emo:"⭐"});
if(own.length){h("Валюты Telegram");own.forEach(row)}
if(d.rows?.length){h("Криптовалюты");d.rows.forEach(row)}
if(!d.fiat?.length&&!d.rows?.length&&!own.length){el.innerHTML='<div class="empty"><big>💱</big>Курсы ещё не загружены. Загляните через пару минут.</div>';return}
const n=document.createElement("div");n.className="note";n.textContent="Источники: биржи OKX, KuCoin, Gate.io, MEXC, Bybit (крипта), Банк России (доллар), StarPrice (GRAM и Stars)"+(d.at?". Обновлено "+new Date(d.at).toLocaleTimeString("ru",{hour:"2-digit",minute:"2-digit"}):"")+".";el.append(n)}
catch(e){
  el.innerHTML='<div class="empty">Не удалось загрузить курсы.</div>';
  retryButton(el.firstChild,"Повторить",loadCrypto);
}}
const L={all:"Всё время","24h":"24 ч","7d":"7 дн","14d":"14 дн","30d":"30 дн","90d":"90 дн","1y":"Год"};
const SORTS={name:"А–Я",cheap:"Дешевле",fl:"Дороже",up:"Растут",down:"Падают",lots:"Больше лотов"};
function marketSummary(){
  const rising=cols.filter(c=>c.chg>0).length;
  const falling=cols.filter(c=>c.chg<0).length;
  $("market").hidden=!(rising+falling);
  $("balance").replaceChildren();
  for(const [id,key,total] of [["rising","up",rising],["falling","down",falling]]){
    const button=$(id);
    button.querySelector("b").textContent=total;
    button.disabled=!total;
    button.onclick=()=>{
      $("sorts").value=sortBy===key?"name":key;
      $("sorts").onchange();
    };
    if(total){
      const segment=document.createElement("i");
      segment.className=key;
      segment.style.flexGrow=total;
      $("balance").append(segment);
    }
  }
}
function retryButton(container,label,action){
  const button=document.createElement("button");
  button.className="retry";
  button.textContent=label;
  button.onclick=action;
  container.append(button);
}
let cp="t15",cm=(function(){try{return localStorage.getItem("cm")||"candle"}catch(e){return"candle"}})(),cd=null,cpts=[],craw=[],cch=-1;
const rnum=(v,d)=>v.toLocaleString("ru",{minimumFractionDigits:d,maximumFractionDigits:d});
const dec=v=>Math.abs(v)>=100?2:Math.abs(v)>=1?2:Math.abs(v)>=0.01?4:6;
const rub=v=>rnum(v,dec(v))+" ₽";
const axis=v=>Math.abs(v)>=1e6?(v/1e6).toFixed(2)+"M":Math.abs(v)>=1e4?(v/1e3).toFixed(2)+"K":Math.abs(v)>=1?v.toFixed(2):v.toFixed(4);
const dstr=t=>new Date(t).toLocaleString("ru",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}).replace(" в ",", ");
const PL={t1:"1 мин",t5:"5 мин",t15:"15 мин",t60:"1 час",t240:"4 часа",t1440:"1 день","1d":"Сегодня","7d":"За 7 дней","1m":"За месяц","1y":"За год",all:"Всё время"};
function openCoin(r){listScroll=window.scrollY;cd=r;cp="t15";cpts=[];cch=-1;detailHeader(true);$("crypto").hidden=true;const v=$("cview");v.hidden=false;
const ic=r.emo?r.emo:r.img?'<img src="'+nEsc(r.img)+'" alt="" onerror="this.remove()">':nEsc(r.sym.slice(0,4));
v.innerHTML='<div class="top"><div class="big" style="background:hsl('+hue(r.sym)+',65%,50%)">'+ic+'</div></div><h2>'+nEsc(r.name)+' <small style="color:var(--hint);font-weight:500">'+nEsc(r.sym)+'</small></h2><div class="px" id="cpx">'+(r.rub?rub(r.rub):"—")+'</div><div class="chg" id="cchg"></div><div class="pers" id="cmode"></div><div class="chart"><canvas id="cc"></canvas></div><div class="pers" id="cper"></div><div class="note" id="cnote"></div>';
const per=$("cper");[["t1","1м"],["t5","5м"],["t15","15м"],["t60","1ч"],["t240","4ч"],["t1440","1д"],["7d","7Д"],["1m","1М"],["1y","1Г"],["all","Все"]].forEach(([k,t])=>{const b=document.createElement("button");b.textContent=t;b.className=k===cp?"on":"";b.onclick=()=>{haptic();cp=k;[...per.children].forEach(x=>x.className=x===b?"on":"");loadCoin()};per.append(b)});const cmode=$("cmode");[["line","Линия"],["candle","Свечи"]].forEach(([k,t])=>{const b=document.createElement("button");b.innerHTML=ICO[k];b.setAttribute("aria-label",t);b.className=k===cm?"on":"";b.onclick=()=>{haptic();cm=k;try{localStorage.setItem("cm",k)}catch(e){}[...cmode.children].forEach(x=>x.className=x===b?"on":"");drawCoin()};cmode.append(b)});
try{tg.BackButton.show();tg.BackButton.onClick(coinBack)}catch(e){}
const c=$("cc");const mv=e=>{if(!cpts.length)return;const t=e.touches?e.touches[0]:e;const bx=c.getBoundingClientRect();const f=Math.min(1,Math.max(0,(t.clientX-bx.left-6)/(bx.width-62)));cch=Math.round(f*(cpts.length-1));drawCoin()};
c.addEventListener("touchstart",mv,{passive:true});c.addEventListener("touchmove",mv,{passive:true});c.addEventListener("mousemove",mv);c.addEventListener("mouseleave",()=>{cch=-1;drawCoin()});c.addEventListener("touchend",()=>{cch=-1;drawCoin()});
loadCoin()}
function coinBack(){try{tg.BackButton.offClick(coinBack);tg.BackButton.hide()}catch(e){}$("cview").hidden=true;$("cview").innerHTML="";cd=null;$("crypto").hidden=false;detailHeader(false)}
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
function baseGiftImage(key){
  const slug=String(key).toLowerCase().replace(/[^a-z0-9]/g,"");
  return "https://fragment.com/file/gifts/"+slug+"/thumb.webp";
}
function av(c,big){
  return '<div class="av'+(big?" big":"")+'"><img loading="lazy" src="'+baseGiftImage(c.k)+'" alt="" onerror="this.parentElement.textContent=&quot;◇&quot;"></div>';
}
const fmt=n=>n==null?"—":(Math.abs(n)>=100?Math.round(n).toLocaleString("ru"):String(Math.round(n*100)/100));
const val=v=>cur_==="STARS"&&rate?v*rate:v;const money=v=>v==null?"—":cur_==="STARS"&&rate?fmt(v*rate)+" ⭐":fmt(v)+" GRAM";
const cnt=a=>a?a[0]+(a[1]?"+":""):"—";
const lotsLine=c=>c.lots&&(c.lots.portals||c.lots.fragment)?"Portals "+cnt(c.lots.portals)+" · Fragment "+cnt(c.lots.fragment):"";
async function api(p){const r=await fetch(p,{headers:{"x-init-data":tg?.initData||""}});let b=null;try{b=await r.json()}catch(e){}
if(!r.ok)throw new Error(r.status+(b?.error?": "+b.error:""));return b}
function sortChips(){
  const select=$("sorts");
  for(const [key,label] of Object.entries(SORTS))select.add(new Option(label,key));
  select.onchange=()=>{sortBy=select.value;haptic();list()};
}
function changeLabel(value){
  if(value==null||!Number.isFinite(Number(value)))return "";
  const percent=Number(value).toLocaleString("ru-RU",{maximumFractionDigits:2,signDisplay:"exceptZero"});
  const state=value>0?"up":value<0?"down":"lots";
  return '<small class="'+state+'">'+percent+'%</small>';
}
function makeClickable(element){
  element.tabIndex=0;
  element.setAttribute("role","button");
  element.onkeydown=e=>{
    if(e.key==="Enter"||e.key===" "){e.preventDefault();element.click()}
  };
}
function list(){const s=$("q").value.trim().toLowerCase();let rows=cols.filter(c=>c.name.toLowerCase().includes(s));
const lot=c=>(c.lots?.portals?.[0]||0)+(c.lots?.fragment?.[0]||0);
if(sortBy==="cheap")rows.sort((a,b)=>(a.floor??Infinity)-(b.floor??Infinity));
else if(sortBy==="fl")rows.sort((a,b)=>(b.floor||0)-(a.floor||0));else if(sortBy==="up")rows=rows.filter(c=>c.chg>0).sort((a,b)=>b.chg-a.chg);
else if(sortBy==="down")rows=rows.filter(c=>c.chg<0).sort((a,b)=>a.chg-b.chg);else if(sortBy==="lots")rows.sort((a,b)=>lot(b)-lot(a));
$("count").textContent=rows.length;$("count").hidden=tab!=="cols"||!$("view").hidden;$("list").innerHTML="";
$("columns").hidden=!rows.length;
$("rising").setAttribute("aria-pressed",sortBy==="up");
$("falling").setAttribute("aria-pressed",sortBy==="down");
if(!rows.length){
  $("list").innerHTML='<div class="empty">Нет подходящих коллекций</div>';
  if(s||sortBy!=="name")retryButton($("list").firstChild,"Сбросить поиск и сортировку",()=>{
    $("q").value="";
    $("sorts").value="name";
    $("sorts").onchange();
  });
  return;
}
rows.forEach((c,i)=>{const d=document.createElement("div");d.className="row";makeClickable(d);d.style.animationDelay=Math.min(i,7)*32+"ms";
const ch=changeLabel(c.chg);
d.innerHTML=av(c)+'<div class="t"><b>'+nEsc(c.name)+'</b><span class="lots">'+lotsLine(c)+'</span></div><div class="p">'+(c.floor?money(c.floor):"—")+ch+'</div>';
d.onclick=()=>{haptic();pick(c)};$("list").append(d)})}
function show(v){
  if(v)listScroll=window.scrollY;
  $("home").hidden=v||tab!=="cols";
  $("view").hidden=!v;
  detailHeader(v);
  try{
    tg.BackButton.offClick(back);
    if(v){tg.BackButton.show();tg.BackButton.onClick(back)}
    else tg.BackButton.hide();
  }catch(e){}
}
function back(){seriesRequest++;cancelAnimationFrame(anim);cur=null;show(false);if(anim_){try{anim_.destroy()}catch(e){}anim_=null;$("anim").innerHTML="";$("acap").textContent=""}}
function curs(){$("cur").innerHTML="";["GRAM","STARS"].forEach(x=>{const b=document.createElement("button");b.textContent=x==="GRAM"?"GRAM":"⭐ Stars";b.className=x===cur_?"on":"";b.disabled=x==="STARS"&&!rate;b.onclick=()=>{haptic();cur_=x;curs();redraw()};$("cur").append(b)})}
function pick(c){cur=c;flt={m:"",b:"",s:""};attrs=null;preview();api("/api/attrs?k="+encodeURIComponent(c.k)).then(a=>{if(cur!==c)return;attrs=a;filters();preview()}).catch(()=>{});show(true);filters();$("bigav").innerHTML=av(c,true);$("nm").textContent=c.name;$("fl").textContent=c.floor?"Сейчас от "+money(c.floor):"";
$("lotsbox").innerHTML=c.lots&&(c.lots.portals||c.lots.fragment)?"<div><small>Лотов на Portals</small><b>"+cnt(c.lots.portals)+"</b></div><div><small>Лотов на Fragment</small><b>"+cnt(c.lots.fragment)+"</b></div>":"";curs();tabs();load()}
let anim_=null,shown=0;
function bestSample(){const cs=(attrs&&attrs.combos)||[];const want=[flt.m,flt.b,flt.s];let best=null,bs=-1;
for(const c of cs){let n=0,bad=0;want.forEach((w,i)=>{if(w){if(c[i+1]===w)n++;else bad++}});const sc=bad?n-10:n;if(sc>bs){bs=sc;best=c}}
return best}
function preview(){const sel=[flt.m,flt.b,flt.s].filter(Boolean).length;const c=bestSample();const cap=$("acap");
if(!sel){play(null);cap.textContent="";return}
if(!c){const f=attrs&&[...attrs.models,...attrs.backdrops,...attrs.symbols].find(y=>y.num);play(f?f.num:null);if(cap)cap.textContent="";return}
play(c[0]);const exact=[[flt.m,c[1]],[flt.b,c[2]],[flt.s,c[3]]].every(([w,v])=>!w||w===v);
if(cap)cap.innerHTML=(sel&&!exact?"⚠️ Подарка с такой комбинацией сейчас нет в продаже. Показан похожий: ":"")+[c[1],c[2],c[3]].filter(Boolean).join(" · ")}
function play(num){const el=$("anim");if(anim_){try{anim_.destroy()}catch(e){}anim_=null}el.innerHTML="";if(!num||!cur)return;
const base="https://nft.fragment.com/gift/"+cur.k+"-"+num;
const fallback=()=>{el.innerHTML='<img src="'+base+'.medium.jpg" alt="" onerror="this.remove()">'};
if(reducedMotion.matches||!window.lottie){fallback();return}
try{anim_=lottie.loadAnimation({container:el,renderer:"svg",loop:true,autoplay:true,path:base+".lottie.json"});anim_.addEventListener("data_failed",fallback)}catch(e){fallback()}}
const FL={m:["Модель","models"],b:["Фон","backdrops"],s:["Узор","symbols"]};
function filters(){const f=$("filt");f.innerHTML="";Object.keys(FL).forEach(k=>{const b=document.createElement("button");b.className=flt[k]?"set":"";b.textContent=flt[k]||FL[k][0];b.onclick=()=>{haptic();openSheet(k)};f.append(b)});
if(flt.m||flt.b||flt.s){const x=document.createElement("button");x.className="x";x.textContent="✕ Сбросить";x.onclick=()=>{flt={m:"",b:"",s:""};filters();load();preview()};f.append(x)}}
function presentSheet(){
  const dialog=$("sheet");
  const overlay=dialog.firstChild;
  const heading=overlay.querySelector("h3");
  heading.id="sheetTitle";
  const dismiss=document.createElement("button");
  dismiss.className="dismiss";
  dismiss.setAttribute("aria-label","Закрыть");
  dismiss.textContent="✕";
  heading.prepend(dismiss);
  const close=()=>{
    if(dialog.firstChild!==overlay)return;
    dialog.close();
    dialog.replaceChildren();
  };
  dismiss.onclick=close;
  overlay.onclick=e=>{if(e.target===overlay)close()};
  dialog.oncancel=e=>{e.preventDefault();close()};
  dialog.showModal();
  return close;
}
function openSheet(k){const list=(attrs&&attrs[FL[k][1]])||[];const imgOf=n=>n&&n.num?"https://nft.fragment.com/gift/"+cur.k+"-"+n.num+".medium.jpg":"";const CDN="https://cdn.changes.tg/gifts/";const cdnOf=v=>!v||k==="b"?"":CDN+(k==="m"?"models/":"patterns/")+encodeURIComponent(cur.name)+"/png/"+encodeURIComponent(v)+".png";const sh=$("sheet");
sh.innerHTML='<div class="sheet"><div><h3>'+FL[k][0]+' · '+nEsc(cur.name)+'</h3><input id="sq" aria-label="Поиск по списку" placeholder="Поиск"><div class="opts" id="opts"></div></div></div>';
const close=presentSheet();
const render=()=>{const t=$("sq").value.trim().toLowerCase();const o=$("opts");o.innerHTML="";
const add=(label,val,n)=>{const d=document.createElement("div");d.className="opt"+(flt[k]===val?" on":"");const im=imgOf(n),cdn=cdnOf(val),bg=k==="b"&&n&&n.c?' style="background:radial-gradient(circle,'+n.c[0]+','+n.c[1]+')"':"";
const fb=im?' data-fb="'+im+'"':"";const src=cdn||im;
d.innerHTML='<div class="l"><div class="th"'+bg+'>'+(src?'<img loading="lazy" src="'+src+'"'+fb+' alt="" onerror="if(this.dataset.fb&&this.src!==this.dataset.fb){this.src=this.dataset.fb}else{this.remove()}">':(bg?"":(val?nEsc(label[0]):"∗")))+"</div><b>"+nEsc(label)+"</b></div>"+(flt[k]===val?"<span>✓</span>":"");
makeClickable(d);d.onclick=()=>{haptic();flt[k]=val;close();filters();load();preview()};o.append(d)};
if(!t)add("Все","",null);list.filter(x=>x.n.toLowerCase().includes(t)).forEach(x=>add(x.n,x.n,x));
if(!o.children.length&&t)o.innerHTML='<div class="empty">Ничего не найдено</div>';
else if(!list.length)o.innerHTML='<div class="empty">Список появится после обновления каталога</div>'};
$("sq").oninput=render;render()}
function tabs(){$("tabs").innerHTML="";Object.keys(L).forEach(p=>{const b=document.createElement("button");const lock=me&&me.limits&&!me.premium&&(p==="90d"||p==="1y");b.textContent=(lock?"🔒 ":"")+L[p];b.className=p===per?"on":"";b.onclick=()=>{if(p===per)return;haptic();per=p;tabs();load()};$("tabs").append(b)})}
let seriesRequest=0;
async function load(){
  const request=++seriesRequest;
  cancelAnimationFrame(anim);
  last_d=null;
  pts=[];
  fls=[];
  $("sales").replaceChildren();
  $("stats").innerHTML="";$("note").textContent="";$("pv").textContent="—";$("pc").textContent="";
const cv=$("c");cv.style.display="none";let sk=cv.parentNode.querySelector(".sk");if(!sk){sk=document.createElement("div");sk.className="sk";cv.parentNode.insertBefore(sk,cv)}
try{const fq=(flt.m?"&m="+encodeURIComponent(flt.m):"")+(flt.b?"&b="+encodeURIComponent(flt.b):"")+(flt.s?"&s="+encodeURIComponent(flt.s):"");const d=await api("/api/series?k="+encodeURIComponent(cur.k)+"&p="+per+fq);if(request!==seriesRequest)return;sk.remove();cv.style.display="block";last_d=d;rate=d.rate||rate;curs();
pts=d.points.filter(x=>(x.med??x.lo)!=null);fls=(d.floors||[]).filter(x=>x.v>0);stats(d);if(d.limited)$("note").textContent="🔒 Для этого периода на тарифе Free показаны последние 30 дней. Полную историю коллекции можно открыть кнопкой «Всё время».";prog=0;cancelAnimationFrame(anim);const t0=performance.now();
const step=t=>{prog=reducedMotion.matches?1:1-Math.pow(1-Math.min(1,(t-t0)/620),3);draw();if(prog<1)anim=requestAnimationFrame(step)};anim=requestAnimationFrame(step)}
catch(e){
  if(request!==seriesRequest)return;
  sk.remove();
  $("note").textContent="Не удалось загрузить график.";
  retryButton($("note"),"Повторить",load);
}}
function redraw(){if(last_d){stats(last_d);draw()}}
function sales(d){const el=$("sales");el.innerHTML="";if(!d.recent?.length)return;el.innerHTML="<h4>Последние продажи</h4>";
d.recent.forEach(r=>{const x=document.createElement("div");x.className="sale";x.innerHTML="<div>"+[r.model,r.backdrop,r.symbol].filter(Boolean).map(nEsc).join(" · ")+"<small>"+new Date(r.at).toLocaleString("ru",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+"</small></div><b>"+money(r.price)+"</b>";el.append(x)})}
function stats(d){sales(d);const v=pts.map(x=>val(x.med??x.lo));const n=d.points.reduce((a,x)=>a+(x.n||0),0);
if(!v.length&&!fls.length){$("note").innerHTML='<div class="empty"><big>⏳</big>'+(d.filtered?"За последние "+d.days+" дн. таких продаж не было.":"Пока нет данных за этот период.")+''+(d.since_day?"<br>История копится с "+d.since_day+".":"")+"</div>";return}
const base=v.length?v:fls.map(x=>val(x.v));const last=base[base.length-1],ch=base.length>1?(last-base[0])/base[0]*100:0;
const lo=Math.min(...(fls.length?fls.map(x=>val(x.v)):base)),hi=Math.max(...base);
$("pv").textContent=money(last/(cur_==="STARS"&&rate?rate:1));$("pc").textContent=base.length>1?(ch>=0?"▲ +":"▼ ")+ch.toFixed(1)+"%":"";$("pc").className=ch>=0?"up":"down";
$("stats").innerHTML="<div><small>Минимум за период</small><b>"+money(lo/(cur_==="STARS"&&rate?rate:1))+"</b></div><div><small>Максимум (медиана)</small><b>"+money(hi/(cur_==="STARS"&&rate?rate:1))+"</b></div><div><small>Продаж</small><b>"+n+"</b></div><div><small>Точек на графике</small><b>"+base.length+"</b></div>";
$("note").textContent=(d.filtered?"С выбранными параметрами показаны продажи за последние "+d.days+" дн. (подробная история хранится 14 дней). ":"")+(lotsAt?"Число лотов обновлено "+new Date(lotsAt).toLocaleString("ru",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+"; «+» — лотов больше, чем удалось сосчитать. ":"")+(d.since_day?"История собирается с "+d.since_day+", поэтому длинные периоды пока короче.":"")}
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
var me=null,collectionsStarted=false;
${MARKET_JS}
api("/api/me").then(x=>{me=x;modeChips();if($("tabs").children.length)tabs();if(me.premium)document.querySelector(".plan").textContent="✓ Premium";}).catch(()=>{});
$("q").oninput=list;sortChips();showTab(tab);
async function loadCollections(){
  const results=$("list");
  results.replaceChildren();
  results.setAttribute("aria-busy","true");
  $("q").disabled=$("sorts").disabled=true;
  try{
    const data=await api("/api/collections");
    $("offline").hidden=!data.paused;
    cols=data.collections;
    rate=data.rate;
    lotsAt=data.lots_at;
    marketSummary();
    results.classList.add("arrive");
    list();
    setTimeout(()=>results.classList.remove("arrive"),650);
    $("q").disabled=$("sorts").disabled=false;
  }catch(error){
    const message=document.createElement("div");
    message.className="empty";
    message.textContent=/^(401|403)/.test(error.message)?"Откройте приложение из бота в Telegram.":"Не удалось загрузить коллекции.";
    retryButton(message,"Повторить",loadCollections);
    results.append(message);
  }finally{
    results.setAttribute("aria-busy","false");
  }
}
${NFT_JS}${BEST_JS}
</script></body></html>`;

