// Client side of the "💎 Мои NFT" tab (PREMIUM). Added to the page by miniapp_page.js.
// Rules for this text: no backticks and no dollar-brace anywhere (it lives inside a template string).
export const NFT_CSS = String.raw`
.ngraph{background:var(--card);border-radius:20px;padding:16px;margin:12px 0}.ngraph h3{margin:0}.ngraph small,.ngraph p{color:var(--hint)}.nsummary{display:grid;grid-template-columns:1fr 1fr;gap:12px;border-top:1px solid #8884;margin-top:12px;padding-top:12px}.nsummary b{display:block;font-size:20px}.nv .nhero .anim{width:min(190px,65vw);height:auto;aspect-ratio:1}.ngraph .ncv{margin-top:12px}

.nv h2{margin:4px 0 2px;font-size:20px}.nsub{color:var(--hint);font-size:13px}
.nsum{background:linear-gradient(135deg,#2b1f5c,#1c3b7a);color:#fff;border-radius:22px;padding:18px;margin:8px 0 12px;animation:in .4s both}
.nsum .big{font-size:34px;font-weight:800;letter-spacing:-.5px;margin:2px 0}.nsum small{opacity:.75}.nsum .row2{display:flex;gap:18px;flex-wrap:wrap;margin-top:8px}
.nsum .row2 div b{display:block;font-size:16px}.npill{display:inline-block;border-radius:10px;padding:3px 9px;font-weight:700;font-size:13px}.npill.up{background:#2fbf7133;color:#58e39a}.npill.down{background:#e5484d33;color:#ff8a8d}.npill.na{background:#ffffff22;color:#ddd}
.ncur{display:inline-flex;background:#ffffff1f;border-radius:16px;padding:2px;margin:8px 0 0}.ncur button{border:0;background:none;color:#fff9;padding:4px 10px;border-radius:14px;font-size:12px}.ncur .on{background:#ffffff33;color:#fff}
.nchips{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 10px}.nchips div{background:var(--card);border-radius:14px;padding:8px 12px;font-size:12px;flex:1;min-width:130px}.nchips b{display:block;font-size:14px;margin-top:2px}
.ngrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:8px}
.ncard{background:var(--card);border-radius:18px;overflow:hidden;animation:in .4s both;transition:transform .15s;cursor:pointer}.ncard:active{transform:scale(.97)}
.nimg{aspect-ratio:1;background:#ffffff0a;position:relative;display:grid;place-items:center;font-size:40px}.nimg img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.nbody{padding:10px 12px 12px}.nbody b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nbody span{color:var(--hint);font-size:12px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nbody .v{font-size:16px;font-weight:700;margin-top:6px}.nconf{font-size:11px;color:var(--hint)}
.nadd{width:100%;border:0;border-radius:14px;padding:13px;font-size:15px;font-weight:700;color:#fff;background:linear-gradient(135deg,#8b5cf6,#3b82f6);margin:6px 0}
.nlock{max-width:560px;margin:10px auto;background:var(--card);border-radius:22px;padding:22px;text-align:center}.nlock big{font-size:48px;display:block;animation:float 3s ease-in-out infinite}.nlock p{color:var(--hint);margin:8px 0 14px}
.nsmall{display:block;width:100%;border:0;border-radius:12px;padding:11px;background:var(--card);color:var(--fg);font-size:14px;margin-top:8px}.nsmall.red{color:#ff7a7d}
.nhero{background:var(--card);border-radius:22px;padding:14px;margin-bottom:12px;text-align:center}.nhero .anim{width:200px;height:200px}
.nrar{display:flex;flex-direction:column;gap:8px;margin:10px 0;text-align:left}.nrar div{background:#ffffff0d;border-radius:12px;padding:8px 12px;font-size:13px;display:flex;justify-content:space-between;gap:8px}.nrar small{color:var(--hint)}
.nest{background:var(--card);border-radius:18px;padding:14px;margin:10px 0}.nest .px{font-size:28px;font-weight:800}.nest .rng{color:var(--hint);font-size:13px}.nest .why{font-size:12px;color:var(--hint);margin-top:6px}
.nconf.h{color:#58e39a}.nconf.m{color:#ffb020}.nconf.l{color:#ff8a8d}
.nform label{display:block;font-size:12px;color:var(--hint);margin:10px 0 4px}.nform select,.nform input{width:100%}.nform select{padding:12px;border-radius:14px;border:0;background:var(--card);color:var(--fg);font-size:16px}
.nrow{display:flex;gap:8px}.nrow>*{flex:1}.nerr{color:#ff7a7d;font-size:13px;margin-top:8px}.ntog{display:flex;justify-content:space-between;align-items:center;gap:8px;background:var(--card);border-radius:12px;padding:10px 12px;margin-bottom:6px;font-size:14px}
.ntog input[type=checkbox]{width:22px;height:22px}.nsrc{color:var(--hint);font-size:12px;margin:8px 2px;line-height:1.35}.nback{border:0;background:none;color:var(--accent);font-size:15px;padding:6px 0}
.ncv{position:relative;background:var(--card);border-radius:18px;padding:8px;margin:8px 0}.ncv canvas{width:100%;height:200px;display:block;touch-action:none}.ncv .tip{position:absolute;top:8px;left:12px;font-size:12px;color:var(--hint)}
.nsk{height:90px;border-radius:18px;background:linear-gradient(90deg,var(--card) 25%,#ffffff14 50%,var(--card) 75%);background-size:200% 100%;animation:sh 1.2s infinite;margin-bottom:10px}
`;

export const NFT_JS = String.raw`
var nCur="GRAM",nData=null,nPer="30d",nGid=null;
try{nCur=localStorage.getItem("ncur")||"GRAM"}catch(e){}
function nPost(p,b){return fetch(p,{method:"POST",headers:{"x-init-data":(tg&&tg.initData)||"","content-type":"application/json"},body:JSON.stringify(b||{})}).then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(!r.ok)throw new Error(j.error||("HTTP "+r.status));return j})})}
function nEsc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
function nNum(g,rt){rt=rt||{};if(nCur==="RUB"&&rt.gram_rub)return g*rt.gram_rub;if(nCur==="STARS"&&rt.gram_rub&&rt.star_rub)return g*rt.gram_rub/rt.star_rub;if(nCur==="USD"&&rt.gram_rub&&rt.usd_rub)return g*rt.gram_rub/rt.usd_rub;return g}
function nMoney(g,rt,cur){cur=cur||nCur;if(g==null)return "—";rt=rt||{};
if(cur==="RUB"&&rt.gram_rub)return fmt(g*rt.gram_rub)+" ₽";
if(cur==="STARS"&&rt.gram_rub&&rt.star_rub)return fmt(g*rt.gram_rub/rt.star_rub)+" ⭐";
if(cur==="USD"&&rt.gram_rub&&rt.usd_rub)return "$"+fmt(g*rt.gram_rub/rt.usd_rub);
return fmt(g)+" GRAM"}
function nPill(p,na){if(p==null)return '<span class="npill na">'+(na||"нет данных")+'</span>';return '<span class="npill '+(p>=0?"up":"down")+'">'+(p>=0?"▲ +":"▼ ")+p+"%</span>"}
function nDate(t){return t?new Date(t).toLocaleDateString("ru",{day:"numeric",month:"short",year:"numeric"}):"—"}
function nDT(t){return new Date(t).toLocaleString("ru",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}
var NCONF={high:["высокая","h"],medium:["средняя","m"],low:["низкая","l"]};
function nImg(g){
  var slug=(g.media||"").split("/").pop().split("-")[0]||g.name;
  return '<div class="nimg"><img loading="lazy" src="'+baseGiftImage(slug)+'" alt="" onerror="this.parentElement.textContent=&quot;◇&quot;"></div>';
}
function nCurBar(on){return '<div class="ncur" id="ncur">'+["GRAM","STARS","RUB","USD"].map(function(c){return '<button data-c="'+c+'" class="'+(c===nCur?"on":"")+'">'+({GRAM:"GRAM",STARS:"⭐ Stars",RUB:"₽",USD:"$"})[c]+"</button>"}).join("")+"</div>"}
function nBindCur(rerender){var b=$("ncur");if(!b)return;Array.prototype.forEach.call(b.children,function(x){x.onclick=function(){haptic();nCur=x.dataset.c;try{localStorage.setItem("ncur",nCur)}catch(e){}rerender()}})}

/* ---------- tab ---------- */
function nftTab(){var v=$("nview");if(nGid){nOpen(nGid);return}
if(!me){v.innerHTML='<div class="nsk"></div>';api("/api/me").then(function(x){me=x;nftTab()}).catch(function(){});return}
if(!me.premium){nLocked();return}
nList()}
function nLocked(){var v=$("nview");v.innerHTML='<div class="nlock"><big>💎</big><h2>Персональная аналитика NFT</h2><p>Отслеживайте стоимость своих подарков, изучайте историю продаж, анализируйте редкость и контролируйте изменение стоимости портфеля.<br><br>Доступно с NFT Tracker PREMIUM.</p><div class="pp"><b>'+(me.price||150)+' ⭐</b> / '+(me.days||30)+' дн.</div><button class="buy" id="nbuy">'+(me.pay?"Получить PREMIUM":"Скоро")+'</button><div class="note" id="nnote">'+(me.pay?"Подписка в звёздах Telegram, продлевается автоматически. Отменить можно в Telegram → Мои звёзды → Подписки.":"Оплата откроется позже.")+'</div><div id="nmine"></div></div>';
var b=$("nbuy");if(b)b.onclick=function(){if(!me.pay)return;b.disabled=true;api("/api/invoice").then(function(r){tg.openInvoice(r.url,function(st){b.disabled=false;if(st==="paid"){$("nnote").textContent="✅ Оплата получена, PREMIUM включится через несколько секунд.";setTimeout(function(){api("/api/me").then(function(x){me=x;modeChips();nftTab()})},3000)}})}).catch(function(e){b.disabled=false;$("nnote").textContent="Не получилось открыть оплату: "+e.message})};
api("/api/nft/status").then(function(s){if(s.count>0){$("nmine").innerHTML='<div class="note">У вас сохранено подарков: '+s.count+'. Данные не потеряны: после продления PREMIUM доступ восстановится автоматически.</div><button class="nsmall red" id="nwipe">Удалить все мои данные портфеля</button>';$("nwipe").onclick=function(){if(confirm("Удалить портфель и всю историю без возможности восстановления?"))nPost("/api/nft/wipe").then(function(){nLocked()})}}}).catch(function(){})}

/* ---------- portfolio ---------- */
function nList(){var v=$("nview");v.innerHTML='<div class="nsk"></div><div class="nsk"></div><div class="nsk"></div>';
api("/api/nft/list").then(function(d){nData=d;nRender()}).catch(function(e){if(/premium/.test(e.message)){me.premium=false;nLocked();return}v.innerHTML='<div class="empty"><big>⚠️</big>Не удалось загрузить портфель ('+nEsc(e.message)+')<br><button class="nsmall" onclick="nList()">Повторить</button></div>'})}
function nRender(){var d=nData,v=$("nview"),s=d.summary,rt=d.rates;
var h='<div class="nv"><h2>Мои NFT</h2><div class="nsub">Личный портфель. Подарки добавлены вами и не подтверждают право собственности.</div>';
if(!d.gifts.length){h+='<div class="empty"><big>🎁</big>Портфель пуст. Добавьте первый подарок по ссылке Telegram или по названию и номеру.</div><button class="nadd" id="nadd">＋ Добавить NFT</button>';v.innerHTML=h+"</div>";$("nadd").onclick=nAddSheet;return}
h+='<div class="nsum"><small>Оценочная стоимость портфеля · '+s.valued+" из "+s.count+' оценены</small><div class="big">'+(s.valued?nMoney(s.value,rt):"нет оценки")+"</div>"
+(s.pnl_pct!=null?nPill(s.pnl_pct)+' <small>'+(s.pnl>=0?"прибыль ":"убыток ")+nMoney(Math.abs(s.pnl),rt)+" (оценка против цены покупки)</small>":'<small>Прибыль и убыток считаются, когда указаны цена покупки и есть оценка.</small>')
+'<div class="row2"><div><small>Подарков</small><b>'+s.count+'</b></div><div><small>Сумма приобретения</small><b>'+(s.costed?nMoney(s.cost,rt):"не указана")+'</b></div></div>'+nCurBar()+"</div>";
if(s.note)h+='<div class="nsrc">ℹ️ '+nEsc(s.note)+"</div>";
var chips="";if(s.top)chips+='<div>💰 Самый дорогой<b>'+nEsc(s.top.name)+" #"+s.top.number+"</b>"+nMoney(s.top.value,rt)+"</div>";
if(s.best)chips+='<div>🚀 Выросший<b>'+nEsc(s.best.name)+" #"+s.best.number+"</b>"+nPill(s.best.pnl_pct)+"</div>";
if(s.worst)chips+='<div>📉 Подешевевший<b>'+nEsc(s.worst.name)+" #"+s.worst.number+"</b>"+nPill(s.worst.pnl_pct)+"</div>";
if(chips)h+='<div class="nchips">'+chips+"</div>";
h+='<div class="pers" id="nper">'+[["24h","24 ч"],["7d","7 дн"],["30d","30 дн"],["90d","90 дн"],["all","Всё"]].map(function(p){return '<button data-p="'+p[0]+'" class="'+(p[0]===nPer?"on":"")+'">'+p[1]+"</button>"}).join("")+'</div><div class="ncv"><canvas id="nc"></canvas><div class="tip" id="ntip"></div></div><div class="nsrc" id="nchn"></div>';
h+='<button class="nadd" id="nadd">＋ Добавить NFT</button><div class="ngrid">';
d.gifts.forEach(function(g,i){var a=g.appraisal;h+='<div class="ncard" style="animation-delay:'+Math.min(i,8)*40+'ms" data-g="'+nEsc(g.gid)+'">'+nImg(g)+'<div class="nbody"><b>'+nEsc(g.name)+" #"+g.number+"</b><span>"+nEsc(g.model||"модель не определена")+"</span>"+'<div class="v">'+(a.value?nMoney(a.value,rt):"нет оценки")+"</div>"+(a.value?'<span class="nconf '+NCONF[a.confidence][1]+'">достоверность: '+NCONF[a.confidence][0]+"</span>":"")+(g.pnl_pct!=null?"<div>"+nPill(g.pnl_pct)+"</div>":"")+"</div></div>"});
h+='</div><div class="nsrc">Оценка — ориентировочная, по последним реальным продажам Portals (GRAM); это не предложение купить или продать. Если данных мало, бот пишет «нет оценки».</div></div>';
v.innerHTML=h;nBindCur(nRender);$("nadd").onclick=nAddSheet;
Array.prototype.forEach.call(document.querySelectorAll(".ncard"),function(c){c.onclick=function(){haptic();nGid=c.dataset.g;nOpen(nGid)}});
Array.prototype.forEach.call($("nper").children,function(b){b.onclick=function(){haptic();nPer=b.dataset.p;Array.prototype.forEach.call($("nper").children,function(x){x.className=x===b?"on":""});nPfChart()}});nPfChart()}
function nPfChart(){api("/api/nft/chart?p="+nPer).then(function(d){var pts=(d.points||[]).map(function(p){return{t:p.t,v:p.value}});
$("nchn").textContent=pts.length>1?(d.change_pct!=null?"Изменение за период: "+(d.change_pct>=0?"+":"")+d.change_pct+"%. ":"")+d.note:"Для графика пока мало данных: снимки портфеля копятся раз в сутки, а продажи моделей нужны для оценок. "+(d.note||"");
nLine($("nc"),$("ntip"),pts,null,nData.rates)}).catch(function(){$("nchn").textContent="График недоступен"})}

/* ---------- line chart (canvas) ---------- */
function nLine(cv,tip,pts,dots,rt){if(!cv)return;var dpr=window.devicePixelRatio||1,W=cv.clientWidth||300,H=200;cv.width=W*dpr;cv.height=H*dpr;var g=cv.getContext("2d");g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
if(!pts.length){g.fillStyle="#8b8fa3";g.font="14px sans-serif";g.textAlign="center";g.fillText("Нет данных за период",W/2,H/2);if(tip)tip.textContent="";return}
var vs=pts.map(function(p){return p.v}).concat((dots||[]).map(function(p){return p.v}));var mn=Math.min.apply(null,vs),mx=Math.max.apply(null,vs);if(mn===mx){mn=mn*0.95;mx=mx*1.05||1}
var t0=Math.min(pts[0].t,dots&&dots.length?dots[0].t:pts[0].t),t1=Math.max(pts[pts.length-1].t,dots&&dots.length?dots[dots.length-1].t:pts[pts.length-1].t);if(t0===t1)t1=t0+1;
var L=8,R=W-52,T=10,B=H-20,X=function(t){return L+(t-t0)/(t1-t0)*(R-L)},Y=function(v){return B-(v-mn)/(mx-mn)*(B-T)};
var up=pts[pts.length-1].v>=pts[0].v,col=up?"#2fbf71":"#e5484d";
g.strokeStyle="#ffffff14";g.fillStyle="#8b8fa3";g.font="11px sans-serif";g.textAlign="left";for(var i=0;i<4;i++){var v=mn+(mx-mn)*i/3,y=Y(v);g.beginPath();g.moveTo(L,y);g.lineTo(R,y);g.stroke();g.fillText(axis(nNum(v,rt)),R+4,y+4)}
var gr=g.createLinearGradient(0,T,0,B);gr.addColorStop(0,col+"55");gr.addColorStop(1,col+"00");g.beginPath();pts.forEach(function(p,k){k?g.lineTo(X(p.t),Y(p.v)):g.moveTo(X(p.t),Y(p.v))});g.strokeStyle=col;g.lineWidth=2.2;g.lineJoin="round";g.stroke();g.lineTo(X(pts[pts.length-1].t),B);g.lineTo(X(pts[0].t),B);g.fillStyle=gr;g.fill();
if(pts.length===1){g.fillStyle=col;g.beginPath();g.arc(X(pts[0].t),Y(pts[0].v),4,0,7);g.fill()}
(dots||[]).forEach(function(p){g.fillStyle="#ffb020";g.beginPath();g.arc(X(p.t),Y(p.v),4,0,7);g.fill()});
g.fillStyle="#8b8fa3";g.textAlign="left";g.fillText(new Date(t0).toLocaleDateString("ru",{day:"numeric",month:"short"}),L,H-4);g.textAlign="right";g.fillText(new Date(t1).toLocaleDateString("ru",{day:"numeric",month:"short"}),R,H-4);
var all=pts.concat(dots||[]),snap=g.getImageData(0,0,cv.width,cv.height);var move=function(e){var b=cv.getBoundingClientRect(),x=((e.touches?e.touches[0].clientX:e.clientX)-b.left),t=t0+(x-L)/(R-L)*(t1-t0),best=all[0];all.forEach(function(p){if(Math.abs(p.t-t)<Math.abs(best.t-t))best=p});g.putImageData(snap,0,0);var bx=X(best.t),by=Y(best.v);g.strokeStyle="#ffffff55";g.lineWidth=1;g.beginPath();g.moveTo(bx,T);g.lineTo(bx,B);g.stroke();g.fillStyle="#fff";g.strokeStyle=col;g.lineWidth=3;g.beginPath();g.arc(bx,by,5,0,7);g.fill();g.stroke();if(tip)tip.textContent=nDT(best.t)+" · "+nMoney(best.v,rt)};cv.onpointermove=move;cv.onpointerdown=move}

/* ---------- add / edit ---------- */
function nForm(g){var cur=(g&&g.buy&&g.buy.cur)||"GRAM",pr=(g&&g.buy&&g.buy.price)||"",dt=g&&g.buy&&g.buy.at?new Date(g.buy.at).toISOString().slice(0,10):"";
return (g?"":'<label>Ссылка Telegram или название и номер</label><input id="fin" placeholder="t.me/nft/PlushPepe-727 или Plush Pepe 727" autocomplete="off">')+'<div class="nrow"><div><label>Цена покупки</label><input id="fpr" type="number" inputmode="decimal" min="0" step="any" placeholder="не обязательно" value="'+nEsc(pr)+'"></div><div><label>Валюта</label><select id="fcu">'+["GRAM","STARS","RUB","USD"].map(function(c){return '<option value="'+c+'"'+(c===cur?" selected":"")+">"+c+"</option>"}).join("")+'</select></div></div><label>Дата покупки</label><input id="fdt" type="date" value="'+dt+'"><div class="nerr" id="ferr"></div>'}
function nAddSheet(){var sh=$("sheet");sh.innerHTML='<div class="sheet"><div class="nform"><h3>＋ Добавить NFT</h3>'+nForm(null)+'<button class="nadd" id="fok">Добавить</button><div class="nsrc">Бот проверит подарок на публичных страницах Telegram и Fragment. Добавление не подтверждает право собственности.</div></div></div>';
var close=function(){sh.innerHTML=""};sh.firstChild.onclick=function(e){if(e.target===sh.firstChild)close()};
$("fok").onclick=function(){var b=$("fok");b.disabled=true;$("ferr").textContent="";nPost("/api/nft/add",{input:$("fin").value,price:$("fpr").value,cur:$("fcu").value,date:$("fdt").value}).then(function(r){close();if(r.note)alert(r.note);nOpen(r.gid)}).catch(function(e){b.disabled=false;$("ferr").textContent=e.message})}}
function nEditSheet(g){var sh=$("sheet");sh.innerHTML='<div class="sheet"><div class="nform"><h3>✏️ '+nEsc(g.name)+" #"+g.number+"</h3>"+nForm(g)+'<button class="nadd" id="fok">Сохранить</button></div></div>';
var close=function(){sh.innerHTML=""};sh.firstChild.onclick=function(e){if(e.target===sh.firstChild)close()};
$("fok").onclick=function(){nPost("/api/nft/edit",{gid:g.gid,price:$("fpr").value,cur:$("fcu").value,date:$("fdt").value}).then(function(){close();nOpen(g.gid)}).catch(function(e){$("ferr").textContent=e.message})}}

/* ---------- one gift ---------- */
var nAnim=null;
function nOpen(gid){nGid=gid;var v=$("nview");v.innerHTML='<div class="nsk"></div><div class="nsk"></div>';
api("/api/nft/gift?g="+encodeURIComponent(gid)+"&p="+(nPer==="all"||nPer==="90d"?"30d":nPer)).then(nGift).catch(function(e){nGid=null;nList()})}
function nGift(d){var v=$("nview"),g=d.card,a=g.appraisal,rt=d.rates,ms=d.model_stats;
var h='<div class="nv"><button class="nback" id="nbk">‹ Мои NFT</button><div class="nhero"><div class="anim" id="nanim"></div><h2>'+nEsc(g.name)+" #"+g.number+"</h2><div class=nsub>"+(g.issued?"выпущено: "+nEsc(g.issued.replace("/"," из ")):"")+"</div>";
h+=nCurBar()+"</div>";
var trades=d.own_sales.slice().reverse().map(function(s){return {t:s.at,v:s.price}});
h+='<section class="ngraph"><h3>История цены</h3><small>Продажи этого номера · Portals · за всё время наблюдений</small>';
if(trades.length){
  h+='<div class="ncv"><canvas id="ownChart" aria-label="Цены продаж этого NFT"></canvas><div class="tip" id="ownTip"></div></div>';
}else{
  h+='<p>В архиве пока нет продаж этого номера. График появится после первой зафиксированной сделки.</p>';
}
h+='<div class="nsummary"><div><small>Известных продаж</small><b>'+trades.length+'</b></div><div><small>Последняя цена сделки</small><b>'+(trades.length?nMoney(trades[trades.length-1].v,rt):"—")+'</b></div></div></section>';

h+='<div class="nest"><small class="nsub">Ориентировочная рыночная стоимость</small>';
if(a.value){var c=NCONF[a.confidence];h+='<div class="px">'+nMoney(a.value,rt)+'</div><div class="rng">Диапазон: '+nMoney(a.lo,rt)+" – "+nMoney(a.hi,rt)+'</div><div class="nconf '+c[1]+'">Достоверность: '+c[0]+"</div>"
+'<div class="why">'+({exact:"По "+a.n+" продажам с тем же фоном и узором за 30 дней.",model:"По "+a.n+" продажам этой модели за 14 дней; фон и узор в цене не учтены.",model_lite:"Мало продаж этой модели ("+a.n+" за 14 дней): грубый ориентир, фон и узор не учтены.",collection:"Продаж этой модели почти нет, поэтому это ориентир по коллекции целиком ("+a.n+" продаж за 14 дней): модель, фон и узор не учтены."})[a.tier]+(a.excluded?" Исключено аномальных цен: "+a.excluded+".":"")+" Последняя продажа в выборке: "+nDT(a.newest)+(a.trend!=null?". Динамика модели: "+(a.trend>=0?"+":"")+a.trend+"% (последние 24 ч к предыдущим 7 дням).":"")+"</div>"}
else h+='<div class="px">нет оценки</div><div class="why">'+nEsc(a.reason||"Недостаточно данных.")+" Цена не выдумывается.</div>";
h+="</div>";
h+='<h3>Редкость характеристик</h3>';
h+='<div class="nrar">'+[["🎭 Модель",g.model,g.rarity.model],["🎨 Фон",g.backdrop,g.rarity.backdrop],["🔹 Узор",g.symbol,g.rarity.symbol]].map(function(x){return "<div><span>"+x[0]+": <b>"+nEsc(x[1]||"не определено")+"</b></span><small>"+(x[2]!=null?"редкость "+x[2]+"%":"редкость неизвестна")+"</small></div>"}).join("")+"</div>";
h+='<div class="stats"><div><small>Мин. цена коллекции (Portals)</small><b>'+nMoney(g.collection_floor,rt)+'</b></div><div><small>Мин. цена модели в продажах 14 дн.</small><b>'+(g.model_sales_low!=null?nMoney(g.model_sales_low,rt):"нет данных")+'</b></div>'
+'<div><small>Последняя продажа этого NFT</small><b>'+(g.own_sales.last?nMoney(g.own_sales.last.price,rt):"не зафиксирована")+'</b>'+(g.own_sales.last?"<small>"+nDate(g.own_sales.last.at)+"</small>":"")+'</div><div><small>Известных продаж этого NFT</small><b>'+g.own_sales.n+'</b></div>'
+'<div><small>Изменение к последней продаже</small><b>'+nPill(g.last_vs_value,"нет данных")+'</b></div><div><small>Цена покупки / результат</small><b>'+(g.buy.gram?nMoney(g.buy.gram,rt):"не указана")+'</b>'+nPill(g.pnl_pct,"—")+'</div></div>';
h+='<div class="sec">Продажи этой модели (Portals, GRAM)</div><div class="pers" id="gper">'+[["24h","24 ч"],["7d","7 дн"],["30d","30 дн"]].map(function(p){return '<button data-p="'+p[0]+'" class="'+(p[0]===(d.period)?"on":"")+'">'+p[1]+"</button>"}).join("")+'</div><div class="ncv"><canvas id="gc"></canvas><div class="tip" id="gtip"></div></div>';
h+='<div class="nsrc">Тип данных: медиана цен реальных продаж модели «'+nEsc(g.model||"—")+'» по периодам; оранжевые точки — продажи именно этого номера. Бот хранит продажи около 14 дней, поэтому периоды 90 дней и «всё время» для моделей недоступны, а динамика коллекции — ниже.</div>';
if(ms)h+='<div class="stats"><div><small>Продаж за период</small><b>'+ms.n+'</b></div><div><small>Объём продаж</small><b>'+nMoney(ms.volume,rt)+'</b></div><div><small>Мин. / макс.</small><b>'+nMoney(ms.min,rt)+" / "+nMoney(ms.max,rt)+'</b></div><div><small>Медиана</small><b>'+nMoney(ms.median,rt)+'</b></div><div><small>Ликвидность</small><b>'+(ms.liquidity||"мало данных")+'</b><small>'+ms.per_day+' продаж/день</small></div><div><small>Похожие (тот же фон и узор)</small><b>'+ms.exact_n+'</b></div></div>';
else h+='<div class="note">За этот период продаж этой модели не записано (редкая модель или бот ещё не накопил данных).</div>';
if(d.coll_stats){var cs=d.coll_stats;h+='<div class="sec">Коллекция «'+nEsc(g.name)+'» целиком</div><div class="stats"><div><small>Продаж за период</small><b>'+cs.n+'</b><small>'+cs.models+' моделей</small></div><div><small>Объём продаж</small><b>'+nMoney(cs.volume,rt)+'</b></div><div><small>Мин. / макс.</small><b>'+nMoney(cs.min,rt)+' / '+nMoney(cs.max,rt)+'</b></div><div><small>Медиана</small><b>'+nMoney(cs.median,rt)+'</b></div><div><small>Продаж в день</small><b>'+cs.per_day+'</b></div></div>'}
if(d.own_sales.length)h+='<div class="sales"><h4>История продаж этого NFT</h4>'+d.own_sales.map(function(s){return '<div class="sale"><span>'+nDT(s.at)+"</span><b>"+nMoney(s.price,rt)+"</b></div>"}).join("")+"</div>";
else h+='<div class="note">Продаж именно этого номера бот пока не зафиксировал: история накапливается с запуска раздела, чужие продажи за него не выдаются.</div>';
if(d.similar.length)h+='<div class="sales"><h4>Сравнение: недавние продажи с тем же фоном и узором</h4>'+d.similar.map(function(s){return '<div class="sale"><span>'+nDT(s.at)+" · "+nEsc(s.backdrop)+" / "+nEsc(s.symbol)+"</span><b>"+nMoney(s.price,rt)+"</b></div>"}).join("")+"</div>";
h+='<div class="sec">Динамика коллекции</div><div class="ncv"><canvas id="cc2"></canvas><div class="tip" id="ctip"></div></div><div class="nsrc">Медиана продаж коллекции по дням, Portals. Данные накапливаются ботом.</div>';
h+='<div class="sales"><h4>Маркетплейсы</h4><div class="sale"><span>Portals: мин. цена коллекции</span><b>'+(d.markets.portals.floor!=null?nMoney(d.markets.portals.floor,rt):"нет данных")+"</b></div><div class=sale><span>Portals · лотов</span><b>"+(d.markets.portals.lots!=null?d.markets.portals.lots:"—")+"</b></div><div class=sale><span>Fragment · лотов</span><b>"+(d.markets.fragment.lots!=null?d.markets.fragment.lots:"—")+"</b></div></div>";
h+='<div class="note">Ссылка на подарок: <a href="'+nEsc(g.links.telegram)+'" target="_blank" rel="noopener">'+nEsc(g.links.telegram.replace("https://",""))+'</a>. Ссылка на объявление не показывается: бот не хранит актуальные объявления по конкретным номерам, поэтому выдавать её было бы неточно.</div>';
h+=nAlertForm(g);
h+='<button class="nsmall" id="ned">✏️ Изменить цену и дату покупки</button><button class="nsmall red" id="ndel">🗑 Удалить из портфеля</button><div class="nsrc">'+nEsc(d.notes.join(" "))+"</div></div>";
v.innerHTML=h;nBindCur(function(){nGift(d)});
$("nbk").onclick=function(){haptic();nGid=null;nList()};
nPlay(g);
if(trades.length)nLine($("ownChart"),$("ownTip"),trades,null,rt);
Array.prototype.forEach.call($("gper").children,function(b){b.onclick=function(){nPer=b.dataset.p;nOpen(g.gid)}});
nLine($("gc"),$("gtip"),d.series.map(function(s){return{t:s.t,v:s.med}}),d.own_sales.filter(function(s){return s.at>=Date.now()-d.window_days*86400000}).map(function(s){return{t:s.at,v:s.price}}),rt);
nLine($("cc2"),$("ctip"),(d.collection_daily||[]).filter(function(x){return x.med!=null}).map(function(x){return{t:Date.parse(x.day+"T12:00:00Z"),v:x.med}}),null,rt);
$("ned").onclick=function(){nEditSheet(g)};
$("ndel").onclick=function(){if(confirm("Удалить этот подарок из портфеля?"))nPost("/api/nft/delete",{gid:g.gid}).then(function(){nGid=null;nList()})};
nBindAlerts(g)}
function nPlay(g){var el=$("nanim");if(nAnim){try{nAnim.destroy()}catch(e){}nAnim=null}if(!el)return;var base=g.media;
var fb=function(){el.innerHTML='<img src="'+nEsc(base)+'.large.jpg" alt="" onerror="this.remove()">'};
if(!window.lottie){fb();return}try{nAnim=lottie.loadAnimation({container:el,renderer:"svg",loop:true,autoplay:true,path:base+".lottie.json"});nAnim.addEventListener("data_failed",fb)}catch(e){fb()}}

/* ---------- alerts ---------- */
function nAlertForm(g){var a=g.alerts||{};var t=a.target||{};
return '<div class="sec">🔔 Уведомления по этому NFT</div><div class="ntog"><span>📈 Рост оценки на</span><span><input id="aup" type="number" min="1" max="1000" placeholder="%" value="'+(a.up||"")+'" style="width:80px"> %</span></div>'
+'<div class="ntog"><span>📉 Падение оценки на</span><span><input id="adn" type="number" min="1" max="99" placeholder="%" value="'+(a.down||"")+'" style="width:80px"> %</span></div>'
+'<div class="ntog"><span>🎯 Оценка</span><span><select id="atd"><option value="above"'+(t.dir!=="below"?" selected":"")+'>выше</option><option value="below"'+(t.dir==="below"?" selected":"")+'>ниже</option></select> <input id="atp" type="number" min="0" step="any" placeholder="GRAM" value="'+(t.price||"")+'" style="width:90px"></span></div>'
+'<div class="ntog"><span>🔔 Продан похожий подарок</span><input type="checkbox" id="asm"'+(a.similar?" checked":"")+'></div><div class="ntog"><span>🪙 Появился более дешёвый аналог</span><input type="checkbox" id="ach"'+(a.cheaper?" checked":"")+'></div>'
+'<button class="nsmall" id="asv">Сохранить уведомления</button><div class="nsrc" id="amsg">Не чаще одного уведомления одного типа в 6 часов по подарку. При окончании PREMIUM уведомления приостанавливаются, после продления возобновятся.</div>'}
function nBindAlerts(g){$("asv").onclick=function(){var up=Number($("aup").value),dn=Number($("adn").value),tp=Number($("atp").value);
var al={similar:$("asm").checked,cheaper:$("ach").checked};if(up>0)al.up=up;if(dn>0)al.down=dn;if(tp>0)al.target={price:tp,dir:$("atd").value};
nPost("/api/nft/alerts",{gid:g.gid,alerts:al}).then(function(){$("amsg").textContent="✅ Сохранено."}).catch(function(e){$("amsg").textContent="Ошибка: "+e.message})}}
`;

