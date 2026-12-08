const el = id => document.getElementById(id);
const fmt = n => n.toLocaleString('ru-RU',{maximumFractionDigits:2});
const day = d => new Date(d*86400000).toLocaleDateString('ru-RU',{timeZone:'UTC'});
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const panel = (label,value) => '<div class="panel"><small>'+label+'</small><strong>'+value+'</strong></div>';
let market, names, onlySaved=false, favorites=new Set();
try {const saved=JSON.parse(localStorage.getItem('nt-web-favs'));if(Array.isArray(saved)) favorites=new Set(saved)} catch {}
const units=['GRAM','USD','Stars'], DAY=86400000;
let currency='GRAM',reference={},live={},spot=null,history={},snapshot,first=true;
try{const v=localStorage.getItem('nt-currency');if(units.includes(v))currency=v}catch{}
const slug=n=>n.toLowerCase().replace(/[^a-z0-9]/g,'');
const iso=d=>new Date(d*DAY).toISOString().slice(0,10);
const time=t=>t?new Date(t).toLocaleString('ru-RU',{timeZone:'UTC'})+' UTC':'нет подтверждения';
function converted(value,unit=currency,d){
  if(!Number.isFinite(value))return null;
  if(unit==='GRAM')return value;
  const rate=d===undefined?spot:history[iso(d)];
  if(!(rate>0))return null;
  return value*rate/(unit==='Stars'?0.013:1);
}
function money(value,unit=currency,d){
  const n=converted(value,unit,d);
  return n===null?'— '+unit:(unit==='Stars'?'≈ ':'')+fmt(n)+' '+unit;
}
function art(name){
  const model=reference.images?.[name]||market[name]?.model?.[0]?.[0];
  return model?'https://cdn.changes.tg/gifts/models/'+encodeURIComponent(name.replaceAll('’',"'"))+'/png/'+encodeURIComponent(model)+'.png':'https://nft.fragment.com/gift/'+slug(name)+'-1.medium.jpg';
}
function star(name){return '<button class="star" data-save="'+esc(name)+'" aria-label="Избранное · '+esc(name)+'" aria-pressed="'+favorites.has(name)+'">'+(favorites.has(name)?'★':'☆')+'</button>'}
let cardLimit=24;
function cards(){
  const q=el('search').value.toLowerCase().trim(),sort=el('sort').value;
  const list=names.filter(n=>n.toLowerCase().includes(q)&&(!onlySaved||favorites.has(n))).sort((a,b)=>sort==='name'?a.localeCompare(b):market[b][sort]-market[a][sort]);
  el('count').textContent=list.length?'Коллекций: '+list.length:'По этим условиям коллекций нет.';
  el('more').hidden=list.length<=cardLimit;
  el('catalog').innerHTML=list.slice(0,cardLimit).map(n=>'<article class="card"><a href="/collection/'+slug(n)+'"><div class="art"><img decoding="async" loading="lazy" alt="" src="'+esc(art(n))+'"></div><strong>'+esc(n)+'</strong><small>'+fmt(market[n].sales)+' продаж</small><div class="price">'+money(market[n].volume/market[n].sales)+'</div><small>Средняя цена продажи</small><small class="equiv">'+units.filter(u=>u!==currency).map(u=>money(market[n].volume/market[n].sales,u)).join(' · ')+'</small><small>Объём '+money(market[n].volume)+'</small></a><a class="back" href="/#history" data-compare="'+esc(n)+'">Сравнить ↗</a>'+star(n)+'</article>').join('');
}
const colors=['#bba5ff','#59c5ff','#ffb984'];
function chart(series){
  function draw(){
    const dates=Array.from(new Set(series.flatMap(s=>s.rows.map(r=>r[0])))).sort((a,b)=>a-b);
    const last=dates.at(-1),span=+el('period').value;
    const days=dates.filter(d=>!span||d>last-span);
    const data=series.map(s=>new Map(s.rows.map(([d,n,v])=>[d,[converted(v/n,currency,d),n]])));
    const values=days.flatMap(d=>data.map(m=>m.get(d)?.[0])).filter(Number.isFinite);
    const max=Math.max(...values,0.000001);
    const x=d=>days.length<2?150:6+288*(d-days[0])/(days.at(-1)-days[0]);
    const y=v=>145-132*v/max;
    el('pick').max=Math.max(days.length-1,0);el('pick').value=el('pick').max;
    const lines=data.map((m,i)=>{
      let path='',previous=-Infinity,dots='';
      for(const d of days){const v=m.get(d)?.[0];if(!Number.isFinite(v))continue;
        path+=(previous===d-1?' L':' M')+x(d)+' '+y(v);previous=d;
        dots+='<circle cx="'+x(d)+'" cy="'+y(v)+'" r="2" fill="'+colors[i]+'"/>'}
      return '<path d="'+path+'" stroke="'+colors[i]+'" stroke-width="2.5" vector-effect="non-scaling-stroke" fill="none"/>'+dots;
    }).join('');
    function pick(){const d=days[+el('pick').value];if(d===undefined)return;
      el('plot').innerHTML='<path d="M5 145 H295 M5 75 H295 M5 13 H295" stroke="#333440"/>'+lines+'<path stroke="#aaa5bb" stroke-dasharray="3 4" d="M'+x(d)+' 5 V148"/>';
      el('readout').textContent=day(d)+' · '+series.map((s,i)=>{const entry=data[i].get(d);return s.name+' — '+(!entry?'нет наблюдений':entry[0]==null?'нет курса':fmt(entry[0])+' '+(currency==='Stars'?'≈ Stars':currency)+' ('+fmt(entry[1])+' продаж)')}).join(' · ');
    }
    el('axis').textContent=days.length?day(days[0])+' — '+day(last)+' · '+(values.length?'шкала 0–'+fmt(max)+' '+currency:'нет исторического курса'):'Нет данных';
    el('pick').oninput=pick;el('plot').onpointerdown=e=>{if(!days.length)return;const box=el('plot').getBoundingClientRect(),at=(e.clientX-box.left)/box.width*300;el('pick').value=days.reduce((j,d,i)=>Math.abs(x(d)-at)<Math.abs(x(days[j])-at)?i:j,0);pick()};pick();
  }
  el('period').onchange=draw;draw();
}
function route(){
  let name;try{name=decodeURIComponent(location.hash.slice(6))}catch{}
  const key=location.hash.slice(1);
  if(['quality','about'].includes(key)){el('home').hidden=true;el('compare').hidden=true;el('detail').hidden=false;infoPage(key);return}
  const compare=['compare','history'].includes(key);
  el('syncStatus').hidden=!(compare||location.hash.startsWith('#gift/'));
  const stale=!live.updated||Date.now()-Date.parse(live.through)>900000;
  el('syncStatus').className=stale?'source warning':'source';
  el('syncStatus').textContent=(stale?'Данные продаж устарели · ':'')+'Синхронизация Portals: '+time(live.updated);
  document.querySelector('nav a').setAttribute('aria-current',compare?'page':'false');
  el('compare').hidden=!compare;
  if(compare){el('home').hidden=true;el('detail').hidden=true;el('detail').replaceChildren();if(key==='compare')giftCompare();else comparison();return}
  el('compare').replaceChildren();
  if(!location.hash&&location.pathname.startsWith('/collection/'))name=names.find(n=>slug(n)===location.pathname.slice(12));
  const details=Boolean(name)||location.hash.startsWith('#gift/');
  el('home').hidden=details;el('detail').hidden=!details;
  if(!details){cards();return}
  const link='<a class="back" href="/#">← Все коллекции</a>';
  if(!Object.hasOwn(market,name)){el('detail').innerHTML=link+'<h1>Коллекция не найдена</h1>';return}
  const data=market[name];
  const traits=[['model','Модели'],['backdrop','Фоны'],['symbol','Узоры']].map(([key,title])=>'<section class="panel"><h3>'+title+'</h3><ul>'+(data[key]||[]).map(([v,n])=>'<li>'+esc(v)+'<span>'+fmt(n)+(key==='model'&&data.rarity?.[v]!=null?' · '+fmt(data.rarity[v])+'%':'')+'</span></li>').join('')+'</ul></section>').join('');
  el('detail').innerHTML=link+'<div class="hero"><span class="kicker">КОЛЛЕКЦИЯ</span><h1>'+esc(name)+'</h1><img alt="" src="'+esc(art(name))+'">'+star(name)+'</div><div class="stats">'+panel('Продаж',fmt(data.sales))+panel('Объём',money(data.volume))+panel('Средняя цена',money(data.volume/data.sales))+'</div><section class="panel graph"><div class="row"><h2>Средняя цена продажи</h2><select id="period" aria-label="Период"><option value="0">Весь архив</option><option value="7">7 дней</option><option value="3">3 дня</option></select></div><p id="readout"></p><svg class="chart" id="plot" viewBox="0 0 300 155" preserveAspectRatio="none" aria-label="Средняя цена по дням"></svg><div id="axis" class="axis"></div><input class="slider" type="range" min="0" id="pick" aria-label="Выбрать день графика"></section><h2>Характеристики проданных подарков</h2><p class="muted">По архивному снимку до 8 декабря 2026 года. До пяти самых частых вариантов по числу продаж. Процент рядом с моделью — её редкость по справочнику Changes.</p><div class="traits">'+traits+'</div><div class="source">'+source(data.days.flatMap(r=>[r[3]]))+' · <a href="https://api.changes.tg/models/'+encodeURIComponent(name)+'">Редкость моделей ↗</a></div>';
  const floor=live.quotes?.floors?.[slug(name)];
  if(floor)el('detail').querySelector('.stats').insertAdjacentHTML('afterend','<p class="source">Минимальная цена предложения на Fragment: '+money(floor)+' · '+esc(live.quotes.floorDate)+(Date.now()-Date.parse(live.quotes.floorDate)>2*DAY?' · цена предложения устарела':'')+' · <a href="https://atlannn.github.io/telegram-gifts-floor-price/">Telegram gifts floor prices, Baltic Assets (CC BY 4.0)</a></p>');
  el('detail').querySelector('.hero').insertAdjacentHTML('beforeend','<a class="cta" href="/#history" data-compare="'+esc(name)+'">Сравнить коллекцию ⇄</a>');
  chart([{name,rows:data.days}]);
}
function source(times){return 'Источник: <a href="https://portal-market.com/">Portals ↗</a> · Последняя сделка в снимке: '+new Date(Math.max(...times)).toLocaleString('ru-RU',{timeZone:'UTC'})+' UTC'}
let chosen=['Plush Pepe','Pet Snake',''];
function comparison(){
  const options=names.slice().sort().map(n=>'<option>'+esc(n)+'</option>').join('');
  el('compare').innerHTML='<a class="back" href="/#">← Обзор рынка</a><h1>История коллекций</h1>'+modes()+'<p class="muted">Средняя цена продажи за день · общая шкала</p><div class="compare-picks">'+chosen.map((n,i)=>'<select aria-label="Коллекция '+(i+1)+'" id="cmp'+i+'"><option value="">Выбрать коллекцию</option>'+options+'</select>').join('')+'</div><div class="panel graph"><select id="period" aria-label="Период"><option value="0">Весь архив</option><option value="7">7 дней</option><option value="3">3 дня</option></select><p class="legend">'+chosen.filter(Boolean).map(n=>'<span style="color:'+colors[chosen.filter(Boolean).indexOf(n)]+'">● '+esc(n)+'</span>').join('')+'</p><svg class="chart" id="plot" viewBox="0 0 300 155" preserveAspectRatio="none" aria-label="Сравнительный график"></svg><div class="axis" id="axis"></div><input class="slider" type="range" min="0" id="pick" aria-label="День сравнения"><p id="readout"></p></div>';
  chosen.forEach((v,i)=>{const select=el('cmp'+i);select.value=v;for(const opt of select.options)opt.disabled=!!opt.value&&chosen.some((n,j)=>j!==i&&n===opt.value);select.onchange=()=>{chosen[i]=select.value;comparison()}});
  const series=chosen.filter(n=>market[n]).map(name=>({name,rows:market[name].days}));
  if(series.length)chart(series);else el('readout').textContent='Выберите коллекцию';
}
async function json(url){
  const r=await fetch(url,{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();return r.json();
}
function renderMarket(){
  market=structuredClone(snapshot);
  for(const [name,rows] of Object.entries(live.days||{})){
    const d=market[name]??={days:[]};
    for(const row of Object.values(rows)){
      const old=d.days.find(r=>r[0]===row[0]);if(old){old[1]+=row[1];old[2]+=row[2];old[3]=Math.max(old[3],row[3])}else d.days.push([...row]);
    }
  }
  names=Object.keys(market);
  let total=0,volume=0;const times=[],days=[];
  for(const d of Object.values(market)){d.days.sort((a,b)=>a[0]-b[0]);d.sales=d.days.reduce((a,r)=>a+r[1],0);d.volume=d.days.reduce((a,r)=>a+r[2],0);total+=d.sales;volume+=d.volume;for(const r of d.days){times.push(r[3]);days.push(r[0])}}
  const q=live.quotes||{},now=Date.now();
  spot=q.spot?.at&&now-q.spot.at<86400000?q.spot.usd:null;
  history={...q.history,...reference.historical,...q.daily};
  el('heroImg').src=art('Plush Pepe');el('overview').innerHTML=panel('Коллекций',fmt(names.length))+panel('Учтено продаж',fmt(total))+panel('Объём',money(volume));
  el('stamp').innerHTML=source(times)+'<br>Последняя успешная синхронизация продаж: '+time(live.updated)+' · период '+day(Math.min(...days))+' — '+day(Math.max(...days))+
    (!live.updated||now-Date.parse(live.through)>900000?' <b class="warning">Статистика продаж устарела</b>':'');
  const gaps=live.gaps||[];
  el('method').innerHTML='<p>Курс GRAM/USD: '+(spot?spot.toLocaleString('ru-RU',{maximumSignificantDigits:6}):'нет свежего курса')+' · '+time(q.spot?.at)+' · '+(q.spot?.source==='CoinPaprika'?'<a href="https://api.coinpaprika.com/v1/tickers/ton-toncoin">CoinPaprika</a>':'<a href="https://www.coingecko.com/en/coins/toncoin">CoinGecko</a>')+'. Карточки используют текущий курс, графики — дневную отметку <a href="https://api.coingecko.com/api/v3/coins/the-open-network/market_chart?vs_currency=usd&amp;days=14&amp;interval=daily">CoinGecko в 00:00 UTC</a>. Для остальных дат используется доступный курс TonAPI из <a href="https://github.com/atlannn/telegram-gifts-floor-price">архива Baltic Assets</a>.</p><p>Stars приблизительно: по справочной ставке вознаграждения за платные публикации 0,013 USD за звезду. Стоимость покупки может отличаться. <a href="https://telegram.org/tos/content-creator-rewards">Условия Telegram</a> · проверено 08.12.2026.</p><p>Полнота исходного архива Portals до 08.12 не подтверждена. Интервал без продаж может означать пропуск сбора. Пропуски после запуска: '+(gaps.length?gaps.map(([a,b])=>time(a)+' — '+time(b)).join(', '):live.updated?'не обнаружены':'сбор ожидает подтверждения')+'.</p>';
  const period=el('period')?.value,dayIndex=el('pick')?.value;
  route();
  if(period&&el('period')&&el('period').onchange){el('period').value=period;el('period').onchange();if(dayIndex!=null){el('pick').value=dayIndex;el('pick').oninput()}}
}
async function sync(){
  try{live=await json('/live.json');renderMarket()}catch{if(first)renderMarket();el('stamp').insertAdjacentText('beforeend',' · Обновление временно недоступно')}
  first=false;
}
async function start(){
  [snapshot,reference]=await Promise.all([json('/market.json'),json('/reference.json')]);
  el('currency').value=currency;el('currency').onchange=()=>{currency=el('currency').value;try{localStorage.setItem('nt-currency',currency)}catch{}renderMarket()};
  renderMarket();await sync();setInterval(()=>{if(!document.hidden)sync()},300000);
  el('saved').onclick=()=>{onlySaved=!onlySaved;el('saved').setAttribute('aria-pressed',onlySaved);cards()};el('search').oninput=()=>{cardLimit=24;cards()};el('sort').onchange=()=>{cardLimit=24;cards()};el('more').onclick=()=>{cardLimit+=24;cards()};
  document.addEventListener('click',e=>{const b=e.target.closest('[data-save]');if(!b)return;const n=b.dataset.save;if(favorites.has(n))favorites.delete(n);else favorites.add(n);try{localStorage.setItem('nt-web-favs',JSON.stringify([...favorites]))}catch{}b.setAttribute('aria-pressed',favorites.has(n));b.textContent=favorites.has(n)?'★':'☆';if(!el('home').hidden&&onlySaved)cards()});
  window.addEventListener('hashchange',()=>{route();window.scrollTo(0,0)});route();
}
document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement){e.target.hidden=true;const art=e.target.closest('.art');if(art)art.textContent='Изображение недоступно'}},true);
queueMicrotask(()=>start().catch(()=>{el('stamp').textContent='Не удалось загрузить рыночный архив. Обновите страницу.'}));

function infoPage(key){
  const box=el('detail');
  box.innerHTML=key==='about'?'<h1>О проекте</h1><p>NFT Tracker собирает публичную статистику Telegram Gifts. Каталог и сравнение доступны без входа.</p><a class="cta" href="https://t.me/nfttrecker_bot">@nfttrecker_bot ↗</a>':
    '<h1>Качество данных</h1><div class="stats">'+panel('Последняя синхронизация',time(live.updated))+panel('Открытых пропусков',(live.gaps||[]).length)+panel('Повторы внутри страниц с начала диагностики',live.duplicates||0)+'</div><h2>Покрытие архива</h2><p>Старый сборщик брал две последние страницы по 20 покупок за цикл. Если между опросами проходило больше 40 сделок, часть продаж могла выпасть. Дневной объём рассчитан как сумма цен покупок в GRAM по суткам UTC.</p><p>За 1–7 декабря 2026 года совпали 12 из 868 дневных объёмов. Точная доля расхождения из-за пропуска сделок или границ интервалов не установлена. <a class="back" href="https://github.com/p7r498p754-cmyk/nft-tracker/actions/runs/47975434028">Протокол сверки ↗</a></p><h2>Диагностика</h2><p>'+((live.gaps||[]).map(([a,b])=>time(a)+' — '+time(b)).join('<br>')||'Открытых пропусков не зарегистрировано')+'</p><p>Последняя зарегистрированная ошибка: '+(live.health?esc(live.health.error)+' · '+time(live.health.at):'нет записи')+'</p>'+el('method').innerHTML;
}
const baskets=[[],[]];
function modes(){return '<div class="mode"><a href="/#compare">⇄ Подарки</a><a href="/#history">Графики коллекций</a></div>'}
function giftCompare(){
  const samples=Object.values(live.samples||{});
  function side(i){
    const cards=baskets[i].map(g=>{
      const d=market[g.name], model=g.attrs.find(a=>a.type==='model')?.value;
      return '<article class="token"><img alt="" src="https://nft.fragment.com/gift/'+esc(g.id)+'.medium.jpg"><a href="https://t.me/nft/'+esc(g.id)+'">'+esc(g.name)+' #'+esc(g.id.split('-').at(-1))+' ↗</a>'+[['model','Модель'],['backdrop','Фон'],['symbol','Узор']].map(([k,l])=>'<small>'+l+' · '+esc(g.attrs.find(a=>a.type===k)?.value||'нет данных')+'</small>').join('')+'<small>Редкость модели · '+(d?.rarity?.[model]!=null?fmt(d.rarity[model])+'%':'нет данных')+'</small><p>Средняя по коллекции · '+(d?money(d.volume/d.sales):'нет данных')+'</p><small>Portals · '+(d?fmt(d.sales)+' учтённых продаж':'нет истории')+'</small><button data-rm="'+i+'" data-id="'+esc(g.id)+'">Удалить</button></article>'
    }).join('');
    return '<section class="panel"><h2>'+['Ваши NFT','NFT другой стороны'][i]+'</h2><select aria-label="Добавить подарок, сторона '+(i+1)+'" data-side="'+i+'"><option value="">＋ Добавить NFT</option>'+samples.filter(g=>!baskets.flat().some(v=>v.id===g.id)).map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+' #'+esc(g.id.split('-').at(-1))+'</option>').join('')+'</select>'+cards+'</section>';
  }
  el('compare').innerHTML='<h1>Сравнение подарков</h1>'+modes()+'<p class="muted">Выберите конкретные подарки из недавних продаж Portals. Средняя по коллекции служит историческим ориентиром.</p>'+(!samples.length?'<p>Ожидаем экземпляры из ленты Portals.</p>':'')+'<div class="sides">'+side(0)+'<span class="versus" aria-hidden="true">⇄</span>'+side(1)+'</div>';
  for(const s of el('compare').querySelectorAll('[data-side]'))s.onchange=()=>{const g=samples.find(g=>g.id===s.value);if(g)baskets[+s.dataset.side].push(g);giftCompare()};
  for(const b of el('compare').querySelectorAll('[data-rm]'))b.onclick=()=>{b.disabled=true;const list=baskets[+b.dataset.rm];list.splice(list.findIndex(g=>g.id===b.dataset.id),1);b.closest('article').classList.add('leaving');setTimeout(()=>{if(location.hash==='#compare')giftCompare()},matchMedia('(prefers-reduced-motion: reduce)').matches?0:150)};
}

document.addEventListener('click',e=>{const a=e.target.closest('[data-compare]');if(!a)return;try{sessionStorage.setItem('nt-compare-first',a.dataset.compare)}catch{}chosen=[a.dataset.compare,'',''];if(location.hash==='#history')comparison()});
try{const n=sessionStorage.getItem('nt-compare-first');if(n)chosen=[n,'','']}catch{}
