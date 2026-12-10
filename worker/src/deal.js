import { theme, brand } from "./ui.js";
const HISTORY_DAYS = 90;
import { kvJson } from "./db.js";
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
  if (params.get("mode") === "item") return estimateGift(env, names, params, now, "a");
  if (params.get("mode") === "trade") {
    const [give, receive] = await Promise.all(["a", "b"].map(side => estimateGift(env, names, params, now, side)));
    if (give.error || receive.error) return { error: give.error ? "Отдаёте · " + give.error : "Получаете · " + receive.error };
    const delta = give.estimate.value && receive.estimate.value ? receive.estimate.value - give.estimate.value : null;
    return { give, receive, delta };
  }
  const raw = (params.get("price") || "").trim().replace(",", ".");
  const price = Number(raw);
  if (!/^\d+(\.\d{1,9})?$/.test(raw) || !(price > 0 && price <= 1e9))
    return { error: "Введите положительную цену в GRAM, например 12,5." };
  const result = await estimateGift(env, names, params, now, "a");
  if (result.error) return result;
  const gap = result.estimate.value == null ? null : result.estimate.value - price;
  return { ...result, price, gap, percent: gap == null ? null : gap / result.estimate.value * 100 };
}

async function estimateGift(env, names, params, now, side) {
  const field = key => (params.get(side + key) || "").trim().slice(0,200);
  let gift, attrs;
  if (field("source") === "manual") {
    const name = names.find(name => name === field("name"));
    if (!name) return { error: "Выберите коллекцию из списка." };
    gift = { name, number:null };
    attrs = { model:field("model"), backdrop:field("backdrop"), symbol:field("symbol") };
    if (Object.values(attrs).some(value => !value || value.length > 64))
      return { error: "Укажите модель, фон и узор." };
  } else {
    gift = parseInput(field("gift") || (side === "a" ? params.get("gift") : ""), names);
    if (gift.error) return gift;
    attrs = await lookupGift(gift.name, gift.number);
  }
  if (!attrs.model) return { error: attrs.unavailable ? "Не удалось загрузить характеристики. Попробуйте позже." : "Подарок не найден. Проверьте номер." };
  const rows = await modelRows(env, gift.name, attrs.model, now);
  let kept = [];
  const capture = rows => { kept = rows; };
  let estimate = appraise(attrs, rows, now, [], capture);
  if (!estimate.value) estimate = appraise(attrs, rows, now, await collRows(env, gift.name, now), capture);
  const slug = shortName(gift.name);
  const since = new Date(now - HISTORY_DAYS * 86400e3).toISOString().slice(0,10);
  const [snapshot, history, rarity, comparable] = await Promise.all([
    kvJson(env, "floors", null),
    env.DB.prepare("SELECT day, floor_last, sales_n FROM daily WHERE k=? AND day>=? ORDER BY day").bind(slug,since).all(),
    giftRarity(env, gift, slug, attrs),
    examples(env,gift.name,kept,attrs.model),
  ]);
  const floor = Number(snapshot?.map?.[slug]);
  const age = now - Number(snapshot?.at);
  const current = Number.isFinite(floor) && floor > 0 && age >= 0 && age <= 6 * 3600e3 ? floor : null;
  if (!estimate.value && current != null) estimate = { value:current, tier:"floor", confidence:"low" };
  return { gift, slug, examples:comparable, attrs, estimate, current, history:history.results, rarity };

}

async function giftRarity(env, gift, slug, attrs) {
  const keys = ["model","backdrop","symbol"];
  const rarity = { ...attrs.rarity };
  if (keys.every(key=>rarity[key]!=null)) return rarity;
  const samples = await kvJson(env, "samples:"+slug, {});
  const numbers = [...new Set(keys.filter(key=>rarity[key]==null)
    .map(key=>Number(samples[key]?.[attrs[key]])).filter(n=>Number.isSafeInteger(n)&&n>0))];
  const gifts = await Promise.all(numbers.map(number=>lookupGift(gift.name,number)));
  for (const key of keys) {
    const sample = gifts.find(item=>item[key]===attrs[key]&&item.rarity?.[key]!=null);
    if (rarity[key]==null && sample) rarity[key]=sample.rarity[key];
  }
  return rarity;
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
select{display:block;width:100%;margin:7px 0 17px;padding:12px;border-radius:13px;font:inherit;color:inherit;background:var(--tg-theme-bg-color,#192435)}
fieldset{min-width:0;border:1px solid #8593a755;border-radius:14px;margin:0 0 16px;padding:12px}
legend{font-weight:700}
.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.pair>div{min-width:0;background:#829bc415;border-radius:14px;padding:10px;text-align:center}
.pair .photo{width:min(100%,135px);height:auto;aspect-ratio:1;margin:8px auto}
.pair b{display:block;text-align:center}
.delta{text-align:center}.comparison{margin-top:16px}
.comparison h4{margin:12px 0 6px}
.collection-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;max-height:300px;overflow:auto;margin:8px 0}
.collection-list button{font-size:13px;padding:7px;overflow-wrap:anywhere}
.collection-list img{display:block;width:48px;height:48px;margin:0 auto 4px;object-fit:contain}
.collection-preview{text-align:center}.collection-preview .photo{margin:auto}
details{margin-bottom:12px}summary{cursor:pointer;padding:6px}
.collection-list .photo{margin:auto;font-size:12px}
.comparison .photo{font-size:13px}
.collection-list .photo img{object-fit:contain;margin:auto}
summary .photo{display:inline-grid;width:42px;height:42px;vertical-align:middle;margin-right:10px;font-size:10px}
.collection-list button{background:#829bc419;color:inherit}
.collection-list .photo{width:88px;max-width:100%;height:88px}
.collection-list img{width:100%;height:100%}
[hidden]{display:none!important}
${theme}
form,article{background:var(--card);border:1px solid var(--line);padding:16px}
input,select{background:var(--bg);color:var(--fg);border:1px solid #ffffff25;min-height:46px}
button{background:var(--accent);color:var(--on)}
small,p{color:var(--hint)}
.cover{background:linear-gradient(140deg,#343762,#1e243b)}
section,details{border-color:var(--line)}
.collection-list button{border-radius:14px;background:var(--inset)}
strong{color:#d1d8ff;background:#9dacf518}
.collection-list .photo,.collection-preview .photo{background:transparent}
.photo img{object-fit:contain}
</style></head><body><p id="entry" role="status">Проверяем подписку…</p><main hidden>${brand}<h1>Оценка сделки</h1>
<p>Сравните цену подарка с недавними продажами на Portals.</p>
<form><label>Что оцениваем<select name="mode"><option value="buy">Покупку за GRAM</option><option value="trade">Обмен NFT ↔ NFT</option></select></label>
<div id="sides"></div>
<label id="price">Цена продавца · 💎 GRAM<input required inputmode="decimal" name="price" placeholder="Например, 12,5"></label>
<button>Оценить</button></form><article aria-live="polite"></article>
<template id="gift"><fieldset><legend></legend></fieldset></template>
</main><script>
(async()=>{
const tg=window.Telegram?.WebApp, form=document.querySelector('form'), out=document.querySelector('article'), btn=form.querySelector('button');
tg?.ready();tg?.expand();
const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:9});
function add(tag,text,parent=out){const el=document.createElement(tag);el.textContent=text;parent.append(el);return el}
function row(k,v){const line=add('section','');add('span',k,line);add('b',v,line)}
function photo(parent,slug,num,large){
  const box=add(num?'a':'div','',parent);box.className='photo';
  const placeholder=add('span','◇',box);
  if(!num){
    if(slug){
      const img=add('img','',box);img.alt='';img.loading='lazy';
      img.onload=()=>placeholder.remove();
      img.onerror=()=>img.remove();
      img.src='https://fragment.com/file/gifts/'+slug+'/thumb.webp';
    }
    return box;
  }
  box.href='https://t.me/nft/'+slug+'-'+num;
  box.setAttribute('aria-label','Открыть подарок №'+num);
  box.onclick=event=>{if(tg?.openTelegramLink){event.preventDefault();tg.openTelegramLink(box.href)}};
  const img=add('img','',box);img.alt='';
  const base='https://nft.fragment.com/gift/'+slug+'-'+num;
  img.onload=()=>placeholder.remove();
  img.onerror=()=>{if(img.src.endsWith('.large.jpg'))img.src=base+'.medium.jpg';else img.remove()};
  img.src=base+(large?'.large.jpg':'.medium.jpg');
  return box;
}
const headers={'x-init-data':tg?.initData||''};
const entry=document.getElementById('entry');
if(!tg?.initData){entry.textContent='Откройте оценку из меню Telegram-бота.';return}
let catalog;
try{
  const response=await fetch('/api/deal/options',{headers,cache:'no-store'});
  if(response.status===403){location.replace('/tariff'+location.hash);return}
  if(!response.ok)throw Error();
  catalog=Promise.resolve(await response.json());
}catch{
  entry.textContent='Не удалось проверить подписку. ';
  const retry=add('button','Повторить',entry);retry.onclick=()=>location.reload();return
}
entry.remove();document.querySelector('main').hidden=false;
function traitPicture(parent,name,key,value,sample){
  const box=add('div','',parent);box.className='photo';
  if(key==='backdrop' && sample?.c?.length>=2){
    box.style.background='radial-gradient(circle,'+sample.c[0]+','+sample.c[1]+')';
    return;
  }
  const sources=[];
  if(key!=='backdrop')sources.push('https://cdn.changes.tg/gifts/'+(key==='model'?'models':'patterns')+'/'+encodeURIComponent(name)+'/png/'+encodeURIComponent(value)+'.png');
  if(sample?.num)sources.push('https://nft.fragment.com/gift/'+collectionSlug(name)+'-'+sample.num+'.medium.jpg');
  const img=add('img','',box);img.loading='lazy';img.alt=value;
  function next(){
    if(sources.length)img.src=sources.shift();
    else box.textContent='Нет фото';
  }
  img.onerror=next;next();
}
function side(prefix,parent){
  const block=document.querySelector('#gift').content.firstElementChild.cloneNode(true);
  parent.append(block);block.dataset.prefix=prefix;
  function hidden(key,value){
    const input=add('input','',block);
    input.type='hidden';input.name=prefix+key;input.value=value;
    return input;
  }
  const source=hidden('source','manual');
  const direct=add('input','',block);
  direct.name=prefix+'gift';direct.placeholder='Ссылка на NFT или название и номер';
  direct.setAttribute('aria-label','Ссылка на NFT или название и номер');
  direct.oninput=()=>{
    source.value=direct.value.trim()?'link':'manual';
    for(const menu of Object.values(menus))menu.panel.hidden=source.value==='link'||(menu!==menus.name&&!menus.name.input.value);
  };
  const labels={name:'Коллекция',model:'Модель',backdrop:'Фон',symbol:'Узор'};
  const keys=Object.keys(labels);
  const menus={};
  let revision=0;
  for(const key of keys){
    const panel=add('details','',block);
    const title=add('summary',labels[key],panel);
    const grid=add('div','',panel);grid.className='collection-list';
    panel.hidden=key!=='name';panel.open=!panel.hidden;
    menus[key]={panel,title,grid,input:hidden(key,'')};
  }
  function fill(key,values,media={}){
    const menu=menus[key];
    menu.grid.replaceChildren();
    const samples=new Map((media[key+'s']||[]).map(item=>[item.n,item]));
    for(const value of values){
      const tile=add('button','',menu.grid);tile.type='button';
      if(key==='name')photo(tile,collectionSlug(value),null,false);
      else traitPicture(tile,menus.name.input.value,key,value,samples.get(value));
      add('span',value,tile);
      tile.onclick=async()=>{
        out.replaceChildren();
        menu.input.value=value;
        menu.title.textContent=labels[key]+' · '+value;
        menu.title.prepend(tile.firstChild.cloneNode(true));
        menu.panel.open=false;
        if(key==='name'){
          const current=++revision;
          for(const other of keys.slice(1)){
            const item=menus[other];
            item.input.value='';item.title.textContent=labels[other];
            item.panel.hidden=true;item.panel.open=false;
          }
          status.textContent='Загружаем картинки…';
          try{
            const [response,images]=await Promise.all([
              fetch('/api/deal/options?name='+encodeURIComponent(value),{headers}),
              attributes({slug:collectionSlug(value)})
            ]);
            const data=await response.json();
            if(current!==revision)return;
            if(!response.ok)throw Error();
            for(const other of keys.slice(1)){
              const values=[...new Set([...data[other],...(images[other+'s']||[]).map(x=>x.n)])];
              fill(other,values,images);
              menus[other].panel.hidden=false;
            }
            status.textContent='';
          }catch{
            if(current===revision)status.textContent='Загрузка не удалась. Выберите коллекцию ещё раз.';
            return;
          }
        }
        const next=keys.slice(keys.indexOf(key)+1).find(k=>!menus[k].input.value);
        if(next)menus[next].panel.open=true;
      };
    }
    if(!values.length)add('small','В каталоге пока нет вариантов.',menu.grid);
  }
  const status=add('small','Загружаем коллекции…',block);
  const search=add('input','',menus.name.panel);
  menus.name.grid.before(search);
  search.type='search';search.placeholder='Поиск коллекции';
  search.setAttribute('aria-label','Поиск коллекции');
  catalog.then(data=>{
    if(!data?.collections){status.textContent='Откройте приложение в Telegram с доступом PREMIUM.';return}
    status.textContent='';
    search.oninput=()=>{
      const query=collectionSlug(search.value);
      fill('name',data.collections.filter(name=>collectionSlug(name).includes(query)));
    };
    search.oninput();
  });
  return block;
}
const groups=['a','b'].map((key,index)=>{
  const group=add('div','',document.querySelector('#sides'));
  const list=add('div','',group);
  const title=index?'Получаете':'Отдаёте';
  const first=side(key,list);
  const more=add('button','＋ Добавить NFT',group);more.type='button';
  group.style.marginBottom='16px';
  let serial=0;
  function refresh(){
    Array.from(list.children).forEach((item,i)=>item.querySelector('legend').textContent=title+' · NFT '+(i+1));
    out.replaceChildren();
  }
  more.onclick=()=>{
    const item=side(key+(++serial)+'_',list);
    const remove=add('button','Удалить этот NFT',item);remove.type='button';
    remove.onclick=()=>{item.remove();refresh()};
    refresh();
  };
  return {group,list,first,more,refresh};
});
function mode(){
  const trade=form.elements.mode.value==='trade';
  for(const [index,g] of groups.entries()){
    g.refresh();g.more.hidden=!trade;g.group.hidden=!trade&&index===1;
    for(const item of g.list.children){
      item.disabled=item.hidden=!trade&&(index===1||item!==g.first);
    }
  }
  if(!trade)groups[0].first.querySelector('legend').textContent='Подарок';
  document.querySelector('#price').hidden=trade;
  form.elements.price.disabled=trade;
  out.replaceChildren();
}
form.elements.mode.onchange=mode;
mode();
function collectionSlug(name){return name.toLowerCase().replace(/[^a-z0-9]/g,'')}
const gram=value=>fmt(value)+' 💎 GRAM';
async function attributes(d){
  try{
    const response=await fetch('/api/attrs?k='+encodeURIComponent(d.slug),{headers});
    return response.ok?await response.json():{};
  }catch{return {}}
}
function compare(give,receive,delta,media){
  const pair=add('div','');pair.className='pair';
  for(const [label,d] of [['Вы отдаёте',give],['Вы получаете',receive]]){
    const card=add('div','',pair);
    add('b',label,card);
    if(d){
      traitPicture(card,d.gift.name,'model',d.attrs.model,media[give===d?0:1]?.models?.find(x=>x.n===d.attrs.model));
      add('b',d.gift.name+(d.gift.number?' #'+d.gift.number:''),card);
      add('small',d.current==null?'Мин. цена недоступна':'На Portals от '+gram(d.current),card);
      add('br','',card);
      add('small',d.estimate.value==null?'Нет цен по коллекции':(d.estimate.tier==='floor'?'Ориентир ':'Оценка ')+gram(d.estimate.value),card);
    }else{
      const coin=add('div','💎',card);coin.className='photo';
      add('b',gram(receive.price),card);
    }
  }
  const difference=add('strong',delta==null?'Не хватает цены одной из сторон':(give?.estimate.tier==='floor'||receive.estimate.tier==='floor'?'Разница по ориентиру · ':'Разница · ')+(delta>0?'+':delta<0?'−':'')+gram(Math.abs(delta)));
  difference.className='delta';
  historyChart(give,receive);
  const specs=add('div','');specs.className='comparison';
  for(const [label,key,list] of [['Коллекция',null,null],['Модель','model','models'],['Фон','backdrop','backdrops'],['Узор','symbol','symbols']]){
    add('h4',label,specs);
    const line=add('div','',specs);line.className='pair';
    for(const [i,d] of [give,receive].entries()){
      const cell=add('div','',line);
      if(!d){add('span',key?'—':'💎 GRAM',cell);continue}
      const value=key?d.attrs[key]:d.gift.name;
      const sample=media[i]?.[list]?.find(item=>item.n===value);
      if(!key)photo(cell,d.slug,d.gift.number,false);
      else if(value)traitPicture(cell,d.gift.name,key,value,sample||{num:d.gift.number});
      add('b',value||'—',cell);
      if(key)add('small',d.rarity?.[key]!=null?fmt(d.rarity[key])+'% тиража':'Редкость неизвестна',cell);
    }
  }
}
function historyChart(give,receive){
  add('h3','Минимальная цена за ${HISTORY_DAYS} дней');
  const sets=(give?[give,receive]:[receive]).map((d,i)=>({
    d,color:i?'#e98d38':'#5a9df8',
    points:d.history.filter(r=>r.floor_last>0).map(r=>[Date.parse(r.day),r.floor_last])
  }));
  const points=sets.flatMap(s=>s.points);
  if(!points.length){add('p','Истории цен пока нет.');return}
  const grid=add('div','');grid.className='pair';
  const max=Math.max(...points.map(p=>p[1]))*1.05;
  const day=86400e3;
  const end=Math.floor(Date.now()/day)*day;
  const start=end-${HISTORY_DAYS}*day;
  const updates=[];
  const dateLabel=new Intl.DateTimeFormat('ru',{day:'numeric',month:'short',timeZone:'UTC'});
  const dates=[...new Set(points.map(([time])=>time))].sort((a,b)=>a-b);
  for(const set of sets){
    const panel=add('div','',grid);
    add('b',set.d.gift.name,panel);
    if(!set.points.length){add('small','Нет истории цен',panel);continue}
    const chart=add('canvas','',panel);
    chart.width=360;chart.height=240;chart.style.width='100%';
    chart.setAttribute('aria-label',set.d.gift.name+' · минимальная цена в GRAM');
    const g=chart.getContext('2d'), left=86,right=345,top=20,bottom=195;
    const x=t=>left+(right-left)*(t-start)/(end-start);
    const y=v=>bottom-(bottom-top)*v/max;
    const tick=new Intl.NumberFormat('ru',{notation:'compact',maximumFractionDigits:2});
    g.font='20px system-ui';g.fillStyle='#8493a8';g.strokeStyle='#8493a855';
    for(let i=0;i<4;i++){
      const value=max*i/3;
      g.fillText(tick.format(value),4,y(value)+5);
      g.beginPath();g.moveTo(left,y(value));g.lineTo(right,y(value));g.stroke();
    }
    g.fillText('−${HISTORY_DAYS} дн.',left,225);g.fillText('Сейчас',268,225);
    g.strokeStyle=g.fillStyle=set.color;g.lineWidth=10;g.lineCap='round';g.lineJoin='round';
    g.beginPath();
    for(const [i,[t,v]] of set.points.entries())i?g.lineTo(x(t),y(v)):g.moveTo(x(t),y(v));
    g.stroke();
    if(set.points.length===1){const [[t,v]]=set.points;g.beginPath();g.arc(x(t),y(v),8,0,Math.PI*2);g.fill()}
    const snapshot=g.getImageData(0,0,chart.width,chart.height);
    const readout=add('b','',panel);
    const values=new Map(set.points);
    updates.push(time=>{
      const value=values.get(time);
      readout.textContent=value==null?'Нет цены за день':gram(value);
      g.putImageData(snapshot,0,0);
      g.strokeStyle='#8493a8';g.lineWidth=1.5;
      g.beginPath();g.moveTo(x(time),top);g.lineTo(x(time),bottom);g.stroke();
      if(value!=null){
        g.fillStyle=set.color;g.beginPath();g.arc(x(time),y(value),10,0,Math.PI*2);g.fill();
      }
    });
    chart.onclick=event=>{
      const rect=chart.getBoundingClientRect();
      if(!rect.width)return;
      const position=(event.clientX-rect.left)*chart.width/rect.width;
      const target=start+(position-left)/(right-left)*(end-start);
      selectDate(dates.reduce((best,time,i)=>Math.abs(time-target)<Math.abs(dates[best]-target)?i:best,0));
    };
    add('small',set.d.history.reduce((n,r)=>n+r.sales_n,0)+' продаж',panel);
  }
  const label=add('label','');
  const date=add('b','',label);
  const slider=add('input','',label);
  slider.type='range';slider.min='0';slider.max=String(dates.length-1);
  slider.disabled=dates.length<2;
  slider.setAttribute('aria-label','Дата для сравнения цен');
  function selectDate(index){
    const time=dates[index];
    slider.value=String(index);
    date.textContent='Цены за '+dateLabel.format(time);
    slider.setAttribute('aria-valuetext',dateLabel.format(time));
    for(const update of updates)update(time);
  }
  slider.oninput=()=>selectDate(Number(slider.value));
  selectDate(dates.length-1);
  add('small','Нажмите на график или передвиньте ползунок. Цены Portals в GRAM. График показывает только дни, за которые есть данные.');

}
function verdict(give,receive,delta){
  const a=give?.estimate,b=receive.estimate;
  let message='Мало данных';
  if(delta!=null){
    if([a?.tier,b.tier].includes('floor'))message='Ориентир по минимальной цене Portals';
    else if(a?.tier==='collection'||b.tier==='collection')message='Есть только ориентир по коллекции';
    else if(a ? a.lo<=b.hi && b.lo<=a.hi : receive.price>=b.lo && receive.price<=b.hi)message='Примерно равноценно';
    else message=delta>0?'Выгодно для вас':delta<0?'Невыгодно для вас':'Равноценно';
    if(a?.confidence==='low'||b.confidence==='low')message+=' · низкая точность';
  }
  add('h3','Итог сделки');
  add('b',message);
}
function show(d){
  const cover=add('div','');cover.className='cover';photo(cover,d.slug,d.gift.number,true);
  const e=d.estimate;
  add('h2',d.gift.name+(d.gift.number?' #'+d.gift.number:''));
  add('small',[d.attrs.model,d.attrs.backdrop,d.attrs.symbol].filter(Boolean).join(' · '));
  if(!e.value){add('p',e.reason);return}
  if(e.tier==='floor'){add('p','Минимальная цена объявления в коллекции · '+gram(e.value));return}
  if(e.tier==='collection')add('p','Есть только общий ориентир по коллекции. Характеристики этого подарка в цене не учтены.');
  if(d.price!=null){
  add('strong',d.gap===0?'Цена равна медиане':(d.gap>0?'Ниже':'Выше')+' медианы на '+Math.abs(d.percent).toLocaleString('ru-RU',{maximumFractionDigits:2})+'%');
  row('Цена продавца',fmt(d.price)+' 💎 GRAM');
  row('Разница',fmt(Math.abs(d.gap))+' 💎 GRAM');
  }
  row('Медиана продаж',fmt(e.value)+' 💎 GRAM');
  row('Средние 50% цен',fmt(e.lo)+' – '+fmt(e.hi)+' 💎 GRAM');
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
    add('b',fmt(r.price)+' 💎 GRAM',info);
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
  const missing=Array.from(form.querySelectorAll('input[type=hidden]:enabled')).find(input=>!input.value&&input.closest('fieldset').querySelector('input[name$=source]').value==='manual');
  if(missing){
    const panel=missing.previousElementSibling;
    panel.open=true;panel.scrollIntoView({block:'center'});
    out.textContent='Выберите все характеристики подарка.';
    return;
  }
  const query=new URLSearchParams(new FormData(form)).toString();
  if(!tg?.initData){out.textContent='Откройте оценку из меню Telegram-бота.';return}
  btn.disabled=true;btn.textContent='Сравниваем продажи…';out.replaceChildren();
  try{
    if(form.elements.mode.value==='trade'&&groups.some(g=>g.list.children.length>1)){
      const snapshot=new URLSearchParams(query);
      const results=[];
      const seen=new Set();
      for(const group of groups){
        const gifts=[];
        for(const item of Array.from(group.list.children)){
          const params=new URLSearchParams({mode:'item'});
          for(const key of ['source','gift','name','model','backdrop','symbol']){
            params.set('a'+key,snapshot.get(item.dataset.prefix+key)||'');
          }
          const response=await fetch('/api/deal?'+params,{headers,cache:'no-store'});
          const gift=await response.json();
          if(query!==new URLSearchParams(new FormData(form)).toString())return;
          if(!response.ok){out.textContent=item.querySelector('legend').textContent+' · '+(gift.error||'Ошибка оценки');return}
          if(gift.gift.number){
            const id=gift.slug+'-'+gift.gift.number;
            if(seen.has(id)){out.textContent='Один и тот же NFT указан дважды: '+id;return}
            seen.add(id);
          }
          gifts.push(gift);
        }
        results.push(gifts);
      }
      const totals=results.map(gifts=>gifts.every(g=>g.estimate.value!=null)?gifts.reduce((sum,g)=>sum+g.estimate.value,0):null);
      for(const [i,gifts] of results.entries()){
        add('h3',i?'Вы получаете':'Вы отдаёте');
        for(const g of gifts)row(g.gift.name+(g.gift.number?' #'+g.gift.number:' · '+g.attrs.model),g.estimate.value==null?'Нет оценки':gram(g.estimate.value));
        row('Всего',totals[i]==null?'Недостаточно данных':gram(totals[i]));
      }
      const delta=totals.includes(null)?null:totals[1]-totals[0];
      add('strong',delta==null?'Для сравнения нужна оценка каждого NFT':'Разница (получаете минус отдаёте) · '+(delta>0?'+':'')+gram(delta));
      out.scrollIntoView({block:'nearest'});return;
    }
    const r=await fetch('/api/deal?'+query,{headers:{'x-init-data':tg.initData},cache:'no-store'});
    const d=await r.json();
    if(query!==new URLSearchParams(new FormData(form)).toString())return;
    if(!r.ok)out.textContent=r.status===401?'Откройте приложение заново из меню бота.':r.status>=500?'Сервис временно недоступен.':d.error;
    else{
      const give=d.give||null,receive=d.receive||d;
      const media=await Promise.all([give?attributes(give):null,attributes(receive)]);
      if(query!==new URLSearchParams(new FormData(form)).toString())return;
      const delta=give?d.delta:d.gap;
      compare(give,receive,delta,media);
      const detailStart=out.children.length;
      if(give){add('h3','Продажи подарка, который вы отдаёте');show(give);}
      add('h3','Продажи подарка, который вы получаете');show(receive);
      const extra=Array.from(out.children).slice(detailStart);
      verdict(give,receive,delta);
      const details=add('details','');
      add('summary','Подробности продаж',details);
      details.append(...extra);
    }
    out.scrollIntoView({block:'nearest'});
  }catch{out.textContent='Не удалось получить оценку. Повторите попытку.'}
  finally{btn.disabled=false;btn.textContent='Оценить'}
};
})();
</script></body></html>`;

