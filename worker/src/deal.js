import { parseInput, lookupGift, modelRows, collRows, appraise } from "./portfolio.js";

import { unionAll } from "./salesparts.js";
import { shortName } from "./card.js";

// Older partitions have no serial. Never substitute another specimen's picture.
async function examples(env, name, rows, model) {
  const latest = [...rows].sort((a,b)=>b.at-a.at).slice(0,6);
  if (!latest.length) return [];
  const tables = (await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND sql LIKE '%serial%'").all()).results
    .map(r=>r.name).filter(t=>/^sd_(base|[0-9]+)$/.test(t));
  const cols = "at,price,model,backdrop,symbol,serial";
  const slots = latest.map((_,i)=>"?" + (i+2)).join(",");
  const sql = unionAll(tables.map(t=>"SELECT "+cols+" FROM "+t+" WHERE name=?1 AND at IN ("+slots+")"),cols);
  const hits = tables.length ? (await env.DB.prepare(sql).bind(name,...latest.map(r=>r.at)).all()).results : [];
  return latest.map(r=>{
    const m = r.model || model;
    const matches = hits.filter(h=>h.at===r.at && h.price===r.price && h.model===m && h.backdrop===r.backdrop && h.symbol===r.symbol);
    const serial = matches.length===1 && /^[1-9][0-9]{0,8}$/.test(matches[0].serial) ? matches[0].serial : null;
    return { ...r, model:m, serial };
  });
}

export async function assess(env, names, params, now) {
  const gift = parseInput(params.get("gift"), names);
  if (gift.error) return gift;
  const raw = (params.get("price") || "").trim().replace(",", ".");
  const price = Number(raw);
  if (!/^\d+(\.\d{1,9})?$/.test(raw) || !(price > 0 && price <= 1e9))
    return { error: "Введите положительную цену в GRAM, например 12,5." };
  const attrs = await lookupGift(gift.name, gift.number);
  if (!attrs.model) return { error: attrs.unavailable ? "Не удалось загрузить характеристики. Попробуйте позже." : "Подарок не найден. Проверьте номер." };
  const rows = await modelRows(env, gift.name, attrs.model, now);
  let kept = [];
  const capture = rows => { kept = rows; };
  let estimate = appraise(attrs, rows, now, [], capture);
  if (!estimate.value) estimate = appraise(attrs, rows, now, await collRows(env, gift.name, now), capture);
  const gap = estimate.value == null ? null : estimate.value - price;
  return { gift, slug:shortName(gift.name), examples:await examples(env,gift.name,kept,attrs.model), attrs, price, estimate, gap, percent: gap == null ? null : gap / estimate.value * 100 };
}

export const DEAL_PAGE = String.raw`<!doctype html><html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Оценка сделки · NFT Tracker</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:560px;padding:24px 16px 48px;background:var(--tg-theme-secondary-bg-color,#101722);color:var(--tg-theme-text-color,#f4f7ff);font:16px/1.5 system-ui}
small,p{color:var(--tg-theme-hint-color,#abb9ca)}header{font-size:12px;letter-spacing:2px;font-weight:700;color:var(--tg-theme-link-color,#62beff)}
h1{margin:6px 0;font-size:30px}form,article{background:var(--tg-theme-bg-color,#192435);padding:18px;border-radius:20px;margin:18px 0}
label{font-weight:600}input,button{display:block;width:100%;font:inherit;border-radius:13px;padding:13px}
input{margin:7px 0 17px;background:transparent;color:inherit;border:1px solid #8593a777}
button{background:var(--tg-theme-button-color,#2076cf);color:var(--tg-theme-button-text-color,white);border:0;font-weight:700}
button:disabled{opacity:.65}h2{margin:0}strong{display:block;font-size:25px;margin:12px 0}
section{display:flex;justify-content:space-between;gap:14px;border-top:1px solid #8593a733;padding:11px 0}b{text-align:right}article:empty{display:none}
.cover{background:radial-gradient(ellipse at top,#5477bc,#172844);border-radius:18px;padding:16px;text-align:center;margin-bottom:16px}
.photo{display:grid;place-items:center;overflow:hidden;background:#829bc422;border-radius:14px;width:68px;height:68px;flex:none;font-size:26px;color:inherit;text-decoration:none}
.cover .photo{width:156px;height:156px;margin:auto;border-radius:24px;font-size:48px}
img{width:100%;height:100%;object-fit:cover;grid-area:1/1}
.photo span{grid-area:1/1}
.sale{justify-content:start;align-items:center;gap:12px}
.sale small{display:block;overflow-wrap:anywhere}
.sale b{text-align:left}
strong{padding:14px;border-radius:14px;background:#428dff19;font-size:21px}
.traits{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}
.traits span{font-size:11px;border:1px solid #8593a755;border-radius:8px;padding:2px 6px}
.traits .match{background:#1ca86b20;border-color:#1ca86b66}
.sale>div{min-width:0}
h3{margin:24px 0 6px}article{overflow-wrap:anywhere}
</style></head><body><header>NFT TRACKER · PREMIUM</header><h1>Оценка сделки</h1>
<p>Сравните цену подарка с недавними продажами на Portals.</p>
<form><label>Ссылка или название и номер<input required maxlength="200" name="gift" placeholder="t.me/nft/PlushPepe-727"></label>
<label>Цена продавца · 💎 GRAM<input required inputmode="decimal" name="price" placeholder="Например, 12,5"></label>
<button>Оценить сделку</button></form><article aria-live="polite"></article>
<script>
const tg=window.Telegram?.WebApp, form=document.querySelector('form'), out=document.querySelector('article'), btn=form.querySelector('button');
tg?.ready();tg?.expand();
const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:9});
function add(tag,text,parent=out){const el=document.createElement(tag);el.textContent=text;parent.append(el);return el}
function row(k,v){const line=add('section','');add('span',k,line);add('b',v,line)}
function photo(parent,slug,num,large){
  const box=add(num?'a':'div','',parent);box.className='photo';
  add('span','🎁',box);
  if(!num)return;
  box.href='https://t.me/nft/'+slug+'-'+num;
  box.setAttribute('aria-label','Открыть подарок №'+num);
  box.onclick=event=>{if(tg?.openTelegramLink){event.preventDefault();tg.openTelegramLink(box.href)}};
  const img=add('img','',box);img.alt='';
  const base='https://nft.fragment.com/gift/'+slug+'-'+num;
  img.onerror=()=>{if(img.src.endsWith('.large.jpg'))img.src=base+'.medium.jpg';else img.remove()};
  img.src=base+(large?'.large.jpg':'.medium.jpg');
}
function show(d){
  const cover=add('div','');cover.className='cover';photo(cover,d.slug,d.gift.number,true);
  const e=d.estimate;
  add('h2',d.gift.name+' #'+d.gift.number);
  add('small',[d.attrs.model,d.attrs.backdrop,d.attrs.symbol].filter(Boolean).join(' · '));
  if(!e.value){add('p',e.reason);return}
  if(e.tier==='collection')add('p','Есть только общий ориентир по коллекции. Характеристики этого подарка в цене не учтены.');
  add('strong',d.gap===0?'Цена равна медиане':(d.gap>0?'Ниже':'Выше')+' медианы на '+Math.abs(d.percent).toLocaleString('ru-RU',{maximumFractionDigits:2})+'%');
  row('Цена продавца',fmt(d.price)+' GRAM');
  row('Медиана продаж',fmt(e.value)+' GRAM');
  row('Разница',fmt(Math.abs(d.gap))+' GRAM');
  row('Средние 50% цен',fmt(e.lo)+' – '+fmt(e.hi)+' GRAM');
  row('Сравнение',e.tier==='exact'?'Модель, фон и узор':e.tier==='collection'?'Вся коллекция':'Та же модель');
  row('Учтено продаж за '+(e.tier==='exact'?30:14)+' дн.',e.n);
  row('Последняя продажа',new Date(e.newest).toLocaleDateString('ru-RU'));
  row('Надёжность оценки',({low:'Низкая',medium:'Средняя',high:'Высокая'})[e.confidence]);
  add('h3','Продажи для сравнения');
  add('small','Совпадающие характеристики отмечены ✓. Нажмите на фото, чтобы открыть подарок.');
  for(const r of d.examples){
    const line=add('section','');line.className='sale';
    photo(line,d.slug,r.serial,false);
    const info=add('div','',line);
    add('b',fmt(r.price)+' GRAM',info);
    add('small',d.gift.name+(r.serial?' #'+r.serial:' · номер неизвестен'),info);
    const traits=add('div','',info);
    traits.className='traits';
    for(const [key,label] of [['model','Модель'],['backdrop','Фон'],['symbol','Узор']]){
      if(!r[key])continue;
      const normalize=value=>String(value??'').trim().toLowerCase();
      const match=normalize(r[key])===normalize(d.attrs[key]);
      const badge=add('span',(match?'✓ ':'')+label+' · '+r[key],traits);
      if(match)badge.className='match';
    }
    add('small',new Date(r.at).toLocaleDateString('ru-RU'),info);
  }
  add('small','Редкость номера и комиссии не учтены. Цена перепродажи может отличаться.');
}
form.oninput=()=>out.replaceChildren();
form.onsubmit=async event=>{
  event.preventDefault();
  const query=new URLSearchParams(new FormData(form)).toString();
  if(!tg?.initData){out.textContent='Откройте оценку из меню Telegram-бота.';return}
  btn.disabled=true;btn.textContent='Сравниваем продажи…';out.replaceChildren();
  try{
    const r=await fetch('/api/deal?'+query,{headers:{'x-init-data':tg.initData},cache:'no-store'});
    const d=await r.json();
    if(query!==new URLSearchParams(new FormData(form)).toString())return;
    if(!r.ok)out.textContent=r.status===401?'Откройте приложение заново из меню бота.':r.status>=500?'Сервис временно недоступен.':d.error;
    else show(d);
    out.scrollIntoView({block:'nearest'});
  }catch{out.textContent='Не удалось получить оценку. Повторите попытку.'}
  finally{btn.disabled=false;btn.textContent='Оценить сделку'}
};
</script></body></html>`;
