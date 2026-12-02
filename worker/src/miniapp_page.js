export const PAGE = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>NFT Tracker · Аналитика</title><script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
:root{--bg:var(--tg-theme-bg-color,#fff);--fg:var(--tg-theme-text-color,#111);--hint:var(--tg-theme-hint-color,#888);--card:var(--tg-theme-secondary-bg-color,#f1f1f4);--accent:var(--tg-theme-button-color,#2481cc);--on:var(--tg-theme-button-text-color,#fff)}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.4 system-ui,sans-serif;padding:12px 16px 24px}
h1{font-size:18px;margin:4px 0 10px}input{width:100%;padding:10px 12px;border-radius:10px;border:0;background:var(--card);color:var(--fg);font-size:16px}
.list{margin-top:8px;max-height:38vh;overflow:auto;border-radius:10px;background:var(--card)}.list div{padding:10px 12px;display:flex;justify-content:space-between;cursor:pointer}.list div:active{opacity:.6}.list span{color:var(--hint)}
.tabs{display:flex;gap:6px;margin:12px 0;overflow-x:auto}.tabs button{border:0;border-radius:16px;padding:6px 12px;background:var(--card);color:var(--fg);font-size:14px}.tabs .on{background:var(--accent);color:var(--on)}
canvas{width:100%;height:240px;background:var(--card);border-radius:12px}.stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}.stats div{background:var(--card);border-radius:10px;padding:8px 12px}.stats b{display:block;font-size:17px}.stats small,.note{color:var(--hint)}.note{margin-top:10px;font-size:13px}.up{color:#2a9d4a}.down{color:#d64545}
</style></head><body><h1 id="title">📈 Аналитика цен</h1><input id="q" placeholder="Найти коллекцию, например Plush Pepe" autocomplete="off"><div class="list" id="list"></div>
<div id="view" hidden><div class="tabs" id="tabs"></div><canvas id="c"></canvas><div class="stats" id="stats"></div><div class="note" id="note"></div></div>
<script>
const tg=window.Telegram?.WebApp;tg?.ready();tg?.expand();
const $=id=>document.getElementById(id);let cols=[],cur=null,per="7d";
const L={"24h":"24 ч","7d":"7 дн","14d":"14 дн","30d":"30 дн","90d":"90 дн","1y":"Год",all:"Всё время"};
const api=async p=>{const r=await fetch(p,{headers:{"x-init-data":tg?.initData||""}});if(!r.ok)throw new Error(r.status);return r.json()};
const fmt=n=>n==null?"—":Math.round(n*100)/100>=100?Math.round(n).toLocaleString("ru"):String(Math.round(n*100)/100);
function list(){const s=$("q").value.trim().toLowerCase();const rows=cols.filter(c=>c.name.toLowerCase().includes(s)).slice(0,60);
$("list").innerHTML="";rows.forEach(c=>{const d=document.createElement("div");d.innerHTML="<b>"+c.name+"</b><span>"+(c.floor?fmt(c.floor)+" GRAM":"")+"</span>";d.onclick=()=>pick(c);$("list").append(d)})}
function pick(c){cur=c;$("view").hidden=false;$("list").style.display="none";$("title").textContent=c.name;
$("tabs").innerHTML="";Object.keys(L).forEach(p=>{const b=document.createElement("button");b.textContent=L[p];b.className=p===per?"on":"";b.onclick=()=>{per=p;pick(c)};$("tabs").append(b)});load()}
async function load(){try{const d=await api("/api/series?k="+encodeURIComponent(cur.k)+"&p="+per);draw(d.points);stats(d)}catch(e){$("note").textContent="Не удалось загрузить данные. Откройте приложение из бота."}}
function stats(d){const p=d.points;const v=p.map(x=>x.med??x.lo).filter(x=>x!=null);const n=p.reduce((a,x)=>a+(x.n||0),0);
if(!v.length){$("stats").innerHTML="";$("note").textContent="Пока нет данных за этот период."+(d.since_day?" История копится с "+d.since_day+".":"");return}
const ch=(v[v.length-1]-v[0])/v[0]*100;const lo=Math.min(...p.map(x=>x.lo??Infinity));
$("stats").innerHTML="<div><small>Сейчас</small><b>"+fmt(v[v.length-1])+"</b></div><div><small>Изменение</small><b class='"+(ch>=0?"up":"down")+"'>"+(ch>=0?"+":"")+ch.toFixed(1)+"%</b></div><div><small>Минимум</small><b>"+fmt(lo)+"</b></div><div><small>Продаж</small><b>"+n+"</b></div>";
$("note").textContent="Цена в GRAM: медиана продаж"+(d.since_day?". История копится с "+d.since_day+", поэтому длинные периоды пока короче.":".")}
function draw(p){const c=$("c"),r=devicePixelRatio||1;c.width=c.clientWidth*r;c.height=c.clientHeight*r;const g=c.getContext("2d");g.scale(r,r);const W=c.clientWidth,H=c.clientHeight;g.clearRect(0,0,W,H);
const pts=p.filter(x=>(x.med??x.lo)!=null);const col=getComputedStyle(document.body).getPropertyValue("--accent")||"#2481cc";
g.fillStyle=getComputedStyle(document.body).color;g.font="12px system-ui";if(pts.length<2){g.fillText(pts.length?"Одна точка: "+fmt(pts[0].med??pts[0].lo):"Нет данных",16,H/2);return}
const ys=pts.map(x=>x.med??x.lo),mn=Math.min(...ys),mx=Math.max(...ys),t0=pts[0].t,t1=pts[pts.length-1].t,pad=34;
const X=t=>pad+(t-t0)/(t1-t0||1)*(W-pad-10),Y=v=>H-22-(v-mn)/(mx-mn||1)*(H-44);
g.strokeStyle=col;g.lineWidth=2;g.beginPath();pts.forEach((x,i)=>{const px=X(x.t),py=Y(x.med??x.lo);i?g.lineTo(px,py):g.moveTo(px,py)});g.stroke();
g.globalAlpha=.6;g.fillText(fmt(mx),4,16);g.fillText(fmt(mn),4,H-8);g.fillText(new Date(t0).toLocaleDateString("ru"),pad,H-6);const e=new Date(t1).toLocaleDateString("ru");g.fillText(e,W-g.measureText(e).width-8,H-6)}
$("q").oninput=list;api("/api/collections").then(d=>{cols=d.collections;list()}).catch(()=>{$("list").textContent="Откройте приложение из бота в Telegram."});
</script></body></html>`;
