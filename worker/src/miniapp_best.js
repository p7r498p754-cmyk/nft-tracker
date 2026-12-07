// Client side of the "🏆 Лучшее" tab (PREMIUM). Added to the page by miniapp_page.js.
// Rules for this text: no backticks and no dollar-brace anywhere (it lives inside a template string).
export const BEST_CSS = String.raw`
.bv h2{margin:4px 0 2px;font-size:20px}.bv .bsub{color:var(--hint);font-size:13px;margin-bottom:10px}
.bc{background:var(--card);border-radius:16px;padding:12px;margin-bottom:10px;animation:in .35s both}
.bc .bh{display:flex;align-items:center;gap:12px}.bc img{width:46px;height:46px;border-radius:12px;object-fit:cover;flex:none}
.bc .bt{flex:1;min-width:0}.bc .bt b{display:block;font-size:16px}.bc .bt span{color:var(--hint);font-size:12px}
.bc .bp{text-align:right;font-weight:700;color:#2fbf71;font-size:17px}.bc .bp small{display:block;color:var(--hint);font-weight:500;font-size:11px}
.bc .bn{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0 6px}.bc .bn div{background:rgba(255,255,255,.05);border-radius:10px;padding:8px;font-size:12px;color:var(--hint)}.bc .bn b{display:block;color:var(--fg,inherit);font-size:15px;margin-top:2px}
.bc ul{margin:6px 0 0;padding-left:18px;font-size:13px;line-height:1.45}
.bnote{color:var(--hint);font-size:12px;line-height:1.4;margin:6px 2px 14px}
`;
export const BEST_JS = String.raw`
/* ---------- "Лучшее" (PREMIUM) ---------- */
var bData=null;
function bestTab(){var v=$("bview");
if(!me){v.innerHTML='<div class="nsk"></div>';api("/api/me").then(function(x){me=x;bestTab()}).catch(function(){});return}
if(!me.premium){v.innerHTML='<div class="bv"><h2>🏆 Лучшее</h2><div class="bsub">Подарки, которые скорее всего вырастут в цене: купить сейчас и продать выгоднее. Учитываются тренд продаж, цена лота против продаж, ликвидность и праздники (например, Pet Snake дорожает перед Новым годом).</div><div class="bc"><b>Доступно в PREMIUM</b><div class="bsub" style="margin:6px 0 10px">Откройте вкладку «Premium», чтобы подключить.</div></div></div>';return}
v.innerHTML='<div class="nsk"></div><div class="nsk"></div><div class="nsk"></div>';
api("/api/best").then(function(d){bData=d;bestDraw()}).catch(function(e){v.innerHTML='<div class="empty"><big>⚠️</big>'+nEsc(e.message)+"</div>"})}
function bestDraw(){var v=$("bview"),d=bData,rt=d.rates||{},h='<div class="bv"><h2>🏆 Лучшее</h2><div class="bsub">Подарки, которые скорее всего вырастут: можно купить сейчас и продать выгоднее. График — медиана продаж за всё время, что бот следит за рынком, оранжевая точка — цена самого дешёвого лота сейчас. Обновляется каждые 30 минут.</div>';
if(!d.items.length)h+='<div class="empty"><big>🕐</big>Пока нет уверенных кандидатов. Данные накапливаются, загляните позже.</div>';
d.items.forEach(function(x,i){h+='<div class="bc"><div class="bh"><img src="'+nEsc(x.img)+'" onerror="this.style.visibility=\'hidden\'"><div class="bt"><b>'+nEsc(x.name)+'</b><span>Оценка '+x.score+' · '+x.sales14+' продаж за 14 дн</span></div><div class="bp">+'+x.profit+'%<small>потенциал</small></div></div>'
+'<div class="ncv" style="margin:10px 0 0;padding:4px;background:rgba(255,255,255,.03)"><canvas id="bc'+i+'"></canvas><div class="tip" id="bt'+i+'"></div></div>'+'<div class="bn"><div>Купить от<b>'+nMoney(x.floor,rt)+'</b></div><div>Продать около<b>'+nMoney(x.target,rt)+'</b></div></div><ul>'+x.why.map(function(w){return "<li>"+nEsc(w)+"</li>"}).join("")+"</ul></div>"});
h+='<div class="bnote">Это оценка по статистике и календарю праздников, а не гарантия дохода. Цены могут измениться, перед покупкой проверьте лот и комиссию маркета.</div></div>';v.innerHTML=h;d.items.forEach(function(x,i){nLine($("bc"+i),$("bt"+i),(x.pts||[]).map(function(p){return {t:p[0],v:p[1]}}),[{t:Date.now(),v:x.floor}],rt)})}
`;
