export const PAGE = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>NFT Tracker · Аналитика</title><script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
:root{--bg:var(--tg-theme-bg-color,#0e0f14);--fg:var(--tg-theme-text-color,#f3f4f8);--hint:var(--tg-theme-hint-color,#8b8fa3);--card:var(--tg-theme-secondary-bg-color,#1a1c25);--accent:var(--tg-theme-button-color,#5b8cff);--on:var(--tg-theme-button-text-color,#fff);--up:#35c76f;--down:#ff5c6c}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.4 -apple-system,system-ui,sans-serif;padding:0 16px 32px;overflow-x:hidden}
.hero{margin:0 -16px 14px;padding:22px 16px 16px;background:linear-gradient(120deg,#5b8cff,#9b5bff,#ff5bb0,#5b8cff);background-size:300% 300%;animation:flow 9s ease infinite;color:#fff;position:relative;overflow:hidden}
.hero h1{margin:0;font-size:22px}.hero p{margin:4px 0 0;opacity:.85;font-size:13px}
.hero i{position:absolute;font-style:normal;font-size:34px;opacity:.28;animation:float 5s ease-in-out infinite}.hero i:nth-child(1){right:18px;top:12px}.hero i:nth-child(2){right:70px;top:34px;animation-delay:-1.6s;font-size:24px}.hero i:nth-child(3){right:36px;top:60px;animation-delay:-3s;font-size:20px}
@keyframes flow{50%{background-position:100% 50%}}@keyframes float{50%{transform:translateY(-10px) rotate(12deg)}}
input{width:100%;padding:12px 14px;border-radius:14px;border:1px solid transparent;background:var(--card);color:var(--fg);font-size:16px;outline:0;transition:border .2s}input:focus{border-color:var(--accent)}
.list{margin-top:10px}.row{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:14px;background:var(--card);margin-bottom:8px;animation:in .35s both;transition:transform .12s}.row:active{transform:scale(.97)}
.av{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;font-weight:700;color:#fff;flex:none;position:relative;overflow:hidden}.av img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.av.big{width:64px;height:64px;border-radius:18px;font-size:26px}.head{display:flex;align-items:center;gap:14px;margin-bottom:12px}.cur{display:inline-flex;background:var(--card);border-radius:18px;padding:3px}.cur button{border:0;background:none;color:var(--hint);padding:6px 14px;border-radius:16px;font-size:14px}.cur .on{background:var(--accent);color:var(--on)}.row b{flex:1;font-weight:600}.lots{display:block;color:var(--hint);font-weight:400;font-size:12px;margin-top:2px}.row span{color:var(--hint);font-size:13px}
@keyframes in{from{opacity:0;transform:translateY(8px)}}
.tabs{display:flex;gap:6px;margin:4px 0 12px;overflow-x:auto;scrollbar-width:none}.tabs::-webkit-scrollbar{display:none}.tabs button{flex:none;white-space:nowrap;border:0;border-radius:18px;padding:8px 14px;background:var(--card);color:var(--hint);font-size:14px;transition:all .2s}.tabs .on{background:var(--accent);color:var(--on);transform:scale(1.04)}
.price{display:flex;align-items:baseline;gap:10px;margin:2px 0 8px}.price b{font-size:32px;letter-spacing:-.5px}.price span{font-weight:600}.up{color:var(--up)}.down{color:var(--down)}
.chart{position:relative;background:var(--card);border-radius:18px;padding:8px}canvas{width:100%;height:250px;display:block;touch-action:none}
.tip{position:absolute;top:8px;left:12px;font-size:12px;color:var(--hint)}
.stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}.stats div{background:var(--card);border-radius:14px;padding:10px 14px;animation:in .4s both}.stats small{color:var(--hint)}.stats b{display:block;font-size:18px;margin-top:2px}
.note{color:var(--hint);font-size:13px;margin-top:12px}.sk{height:250px;border-radius:18px;background:linear-gradient(90deg,var(--card) 25%,#ffffff14 50%,var(--card) 75%);background-size:200% 100%;animation:sh 1.2s infinite}@keyframes sh{to{background-position:-200% 0}}
.empty{text-align:center;color:var(--hint);padding:30px 0}.empty big{display:block;font-size:42px;animation:float 3s ease-in-out infinite}
</style></head><body>
<div class="hero"><i>🎁</i><i>💎</i><i>📈</i><h1 id="title">Аналитика цен</h1><p id="sub">Цены подарков Telegram: от суток до всего времени</p></div>
<div id="home"><input id="q" placeholder="🔍 Найти коллекцию, например Plush Pepe" autocomplete="off"><div class="list" id="list"></div></div>
<div id="view" hidden><div class="head"><div id="bigav"></div><div class="cur" id="cur"></div></div><div class="tabs" id="tabs"></div><div class="price"><b id="pv">—</b><span id="pc"></span></div>
<div class="chart"><canvas id="c"></canvas><div class="tip" id="tip"></div></div><div class="stats lotsbox" id="lotsbox"></div><div class="stats" id="stats"></div><div class="note" id="note"></div></div>
<script>
const tg=window.Telegram?.WebApp;try{tg?.ready();tg?.expand();tg?.setHeaderColor?.("secondary_bg_color")}catch(e){}
const $=id=>document.getElementById(id);let cols=[],cur=null,per="all",cur_="GRAM",rate=null,pts=[],prog=1,anim=0;
const L={all:"Всё время","24h":"24 ч","7d":"7 дн","14d":"14 дн","30d":"30 дн","90d":"90 дн","1y":"Год"};
const hue=s=>{let h=0;for(const ch of s)h=(h*31+ch.charCodeAt(0))%360;return h};
const av=(c,big)=>'<div class="av'+(big?" big":"")+'" style="background:linear-gradient(135deg,hsl('+hue(c.name)+',75%,58%),hsl('+(hue(c.name)+40)+',75%,45%))">'+c.name[0]+(c.img?'<img src="'+c.img+'" alt="" onerror="this.remove()">':"")+'</div>';
const val=v=>cur_==="STARS"&&rate?v*rate:v;const money=v=>v==null?"—":cur_==="STARS"&&rate?fmt(v*rate)+" ⭐":fmt(v)+" GRAM";
const cnt=a=>a?a[0]+(a[1]?"+":""):"—";const lotsLine=c=>c.lots&&(c.lots.portals||c.lots.fragment)?"Portals "+cnt(c.lots.portals)+" · Fragment "+cnt(c.lots.fragment):"";
const haptic=()=>{try{tg?.HapticFeedback?.selectionChanged()}catch(e){}};
async function api(p){const r=await fetch(p,{headers:{"x-init-data":tg?.initData||""}});let b=null;try{b=await r.json()}catch(e){}
if(!r.ok)throw new Error(r.status+(b?.error?": "+b.error:""));return b}
const fmt=n=>n==null?"—":(Math.abs(n)>=100?Math.round(n).toLocaleString("ru"):String(Math.round(n*100)/100));
function list(){const s=$("q").value.trim().toLowerCase();const rows=cols.filter(c=>c.name.toLowerCase().includes(s)).slice(0,80);$("list").innerHTML="";
if(!rows.length){$("list").innerHTML='<div class="empty"><big>🔎</big>Ничего не нашлось</div>';return}
rows.forEach((c,i)=>{const d=document.createElement("div");d.className="row";d.style.animationDelay=Math.min(i,12)*25+"ms";
d.innerHTML=av(c)+'<b>'+c.name+'<small class="lots">'+lotsLine(c)+'</small></b><span>'+(c.floor?money(c.floor):"")+'</span>';
d.onclick=()=>{haptic();pick(c)};$("list").append(d)})}
function show(v){$("home").hidden=v;$("view").hidden=!v;$("title").textContent=v?cur.name:"Аналитика цен";$("sub").textContent=v?"Медиана продаж по дням":"Цены подарков Telegram: от суток до всего времени";
try{if(v){tg.BackButton.show();tg.BackButton.onClick(back)}else tg.BackButton.hide()}catch(e){}}
function back(){show(false)}
function curs(){$("cur").innerHTML="";["GRAM","STARS"].forEach(x=>{const b=document.createElement("button");b.textContent=x==="GRAM"?"GRAM":"⭐ Stars";b.className=x===cur_?"on":"";b.disabled=x==="STARS"&&!rate;b.onclick=()=>{haptic();cur_=x;curs();redraw()};$("cur").append(b)})}
function pick(c){cur=c;$("lotsbox").innerHTML=c.lots&&(c.lots.portals||c.lots.fragment)?"<div><small>Выставлено на Portals</small><b>"+cnt(c.lots.portals)+"</b></div><div><small>Выставлено на Fragment</small><b>"+cnt(c.lots.fragment)+"</b></div>":"";show(true);$("bigav").innerHTML=av(c,true);curs();tabs();load()}
function tabs(){$("tabs").innerHTML="";Object.keys(L).forEach(p=>{const b=document.createElement("button");b.textContent=L[p];b.className=p===per?"on":"";b.onclick=()=>{if(p===per)return;haptic();per=p;tabs();load()};$("tabs").append(b)})}
async function load(){$("stats").innerHTML="";$("note").textContent="";$("pv").textContent="—";$("pc").textContent="";
const cv=$("c");cv.style.display="none";let sk=document.querySelector(".sk");if(!sk){sk=document.createElement("div");sk.className="sk";cv.parentNode.insertBefore(sk,cv)}
try{const d=await api("/api/series?k="+encodeURIComponent(cur.k)+"&p="+per);sk.remove();cv.style.display="block";last_d=d;rate=d.rate||rate;curs();pts=d.points.filter(x=>(x.med??x.lo)!=null);stats(d);prog=0;cancelAnimationFrame(anim);const t0=performance.now();
const step=t=>{prog=Math.min(1,(t-t0)/700);draw();if(prog<1)anim=requestAnimationFrame(step)};anim=requestAnimationFrame(step)}
catch(e){sk.remove();$("note").textContent="⚠️ Не удалось загрузить данные ("+e.message+"). Закройте и откройте приложение заново из бота."}}
function stats(d){const v=pts.map(x=>val(x.med??x.lo));const n=d.points.reduce((a,x)=>a+(x.n||0),0);
if(!v.length){$("note").innerHTML='<div class="empty"><big>⏳</big>Пока нет данных за этот период.'+(d.since_day?"<br>История копится с "+d.since_day+".":"")+"</div>";return}
const last=v[v.length-1],ch=v.length>1?(last-v[0])/v[0]*100:0,lo=val(Math.min(...pts.map(x=>x.lo??x.med))),hi=Math.max(...v);
$("pv").textContent=money(last);$("pc").textContent=v.length>1?(ch>=0?"▲ +":"▼ ")+ch.toFixed(1)+"%":"";$("pc").className=ch>=0?"up":"down";
$("stats").innerHTML="<div><small>Минимум</small><b>"+money(lo)+"</b></div><div><small>Максимум</small><b>"+money(hi)+"</b></div><div><small>Продаж</small><b>"+n+"</b></div><div><small>Точек</small><b>"+pts.length+"</b></div>";
$("note").textContent=(lotsAt?"Число лотов обновлено "+new Date(lotsAt).toLocaleTimeString("ru",{hour:"2-digit",minute:"2-digit"})+"; «+» — лотов больше, чем удалось сосчитать. ":"")+(d.since_day?"История собирается с "+d.since_day+", поэтому длинные периоды пока короче.":"")}
let lotsAt=null,hover=-1,last_d=null;function redraw(){if(last_d){stats(last_d);draw()}}
function draw(){const c=$("c"),r=devicePixelRatio||1,W=c.clientWidth,H=c.clientHeight;c.width=W*r;c.height=H*r;const g=c.getContext("2d");g.scale(r,r);g.clearRect(0,0,W,H);
const cs=getComputedStyle(document.body),acc=cs.getPropertyValue("--accent").trim()||"#5b8cff",fg=cs.color;g.font="11px system-ui";g.fillStyle=fg;
if(pts.length<2){g.globalAlpha=.6;g.textAlign="center";g.fillText(pts.length?"Пока одна точка: "+money(pts[0].med??pts[0].lo):"Нет данных",W/2,H/2);return}
const ys=pts.map(x=>val(x.med??x.lo)),mn=Math.min(...ys),mx=Math.max(...ys),t0=pts[0].t,t1=pts[pts.length-1].t,pl=8,pr=8,pt=22,pb=22;
const X=t=>pl+(t-t0)/(t1-t0||1)*(W-pl-pr),Y=v=>H-pb-(v-mn)/(mx-mn||1)*(H-pt-pb);
g.globalAlpha=.12;g.strokeStyle=fg;for(let i=0;i<4;i++){const y=pt+i*(H-pt-pb)/3;g.beginPath();g.moveTo(pl,y);g.lineTo(W-pr,y);g.stroke()}
const n=Math.max(2,Math.ceil(pts.length*prog)),sh=pts.slice(0,n);g.globalAlpha=1;
const path=()=>{g.beginPath();sh.forEach((x,i)=>{const px=X(x.t),py=Y(val(x.med??x.lo));i?g.lineTo(px,py):g.moveTo(px,py)})};
const gr=g.createLinearGradient(0,pt,0,H-pb);gr.addColorStop(0,acc+"66");gr.addColorStop(1,acc+"00");
path();g.lineTo(X(sh[sh.length-1].t),H-pb);g.lineTo(X(sh[0].t),H-pb);g.closePath();g.fillStyle=gr;g.fill();
path();g.strokeStyle=acc;g.lineWidth=2.5;g.lineJoin="round";g.stroke();
g.fillStyle=fg;g.globalAlpha=.55;g.textAlign="left";g.fillText(fmt(mx),pl,12);g.fillText(fmt(mn),pl,H-8);
const f=t=>new Date(t).toLocaleDateString("ru",{day:"numeric",month:"short"});g.textAlign="right";g.fillText(f(t1),W-pr,H-8);g.textAlign="center";g.fillText(f(t0),pl+22,H-8);
if(hover>=0&&hover<pts.length){const p=pts[hover],px=X(p.t),py=Y(val(p.med??p.lo));g.globalAlpha=.3;g.beginPath();g.moveTo(px,pt);g.lineTo(px,H-pb);g.stroke();g.globalAlpha=1;g.fillStyle=acc;g.beginPath();g.arc(px,py,5,0,7);g.fill();
$("tip").textContent=new Date(p.t).toLocaleString("ru",{day:"numeric",month:"short",hour:per==="24h"?"2-digit":undefined,minute:per==="24h"?"2-digit":undefined})+" · "+money(p.med??p.lo)+(p.n?" · "+p.n+" прод.":"")}else $("tip").textContent=""}
const touch=e=>{const c=$("c"),b=c.getBoundingClientRect(),x=(e.touches?e.touches[0].clientX:e.clientX)-b.left;if(pts.length<2)return;
const t=pts[0].t+(x-8)/(b.width-16)*(pts[pts.length-1].t-pts[0].t);let bi=0;pts.forEach((p,i)=>{if(Math.abs(p.t-t)<Math.abs(pts[bi].t-t))bi=i});if(bi!==hover){hover=bi;draw()}};
["touchstart","touchmove","mousemove"].forEach(ev=>$("c").addEventListener(ev,touch,{passive:true}));
$("c").addEventListener("touchend",()=>{hover=-1;draw()});$("c").addEventListener("mouseleave",()=>{hover=-1;draw()});
$("q").oninput=list;
api("/api/collections").then(d=>{cols=d.collections;rate=d.rate;lotsAt=d.lots_at;list()}).catch(e=>{$("list").innerHTML='<div class="empty"><big>🔒</big>Откройте приложение из бота в Telegram.<br><small>'+e.message+'</small></div>'});
</script></body></html>`;
