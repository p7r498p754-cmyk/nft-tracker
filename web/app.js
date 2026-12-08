const el = id => document.getElementById(id);
const fmt = n => n.toLocaleString('ru-RU',{maximumFractionDigits:2});
const day = d => new Date(d*86400000).toLocaleDateString('ru-RU',{timeZone:'UTC'});
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const panel = (label,value) => '<div class="panel"><small>'+label+'</small><strong>'+value+'</strong></div>';
let market, names, onlySaved=false, favorites=new Set();
try {const saved=JSON.parse(localStorage.getItem('nt-web-favs'));if(Array.isArray(saved)) favorites=new Set(saved)} catch {}
function art(name){
  const model=market[name].model?.[0]?.[0];
  return model?'https://cdn.changes.tg/gifts/models/'+encodeURIComponent(name)+'/png/'+encodeURIComponent(model)+'.png':'https://nft.fragment.com/gift/'+name.toLowerCase().replace(/[^a-z0-9]/g,'')+'-1.medium.jpg';
}
function star(name){return '<button class="star" data-save="'+esc(name)+'" aria-label="Избранное · '+esc(name)+'" aria-pressed="'+favorites.has(name)+'">'+(favorites.has(name)?'★':'☆')+'</button>'}
function cards(){
  const q=el('search').value.toLowerCase().trim(),sort=el('sort').value;
  const list=names.filter(n=>n.toLowerCase().includes(q)&&(!onlySaved||favorites.has(n))).sort((a,b)=>sort==='name'?a.localeCompare(b):market[b][sort]-market[a][sort]);
  el('count').textContent=list.length?'Коллекций: '+list.length:'По этим условиям коллекций нет.';
  el('catalog').innerHTML=list.map(n=>'<article class="card"><a href="#gift/'+encodeURIComponent(n)+'"><div class="art"><img loading="lazy" alt="" src="'+esc(art(n))+'"></div><strong>'+esc(n)+'</strong><small>'+fmt(market[n].sales)+' продаж · '+fmt(market[n].volume)+' TON</small></a>'+star(n)+'</article>').join('');
}
function chart(rows){
  const draw=()=>{
    const last=rows.at(-1)[0],span=Number(el('period').value);
    const points=rows.filter(([d])=>!span||d>last-span);
    const x=i=>points.length===1?150:5+290*(points[i][0]-points[0][0])/(points.at(-1)[0]-points[0][0]);
    const avg=i=>points[i][2]/points[i][1],max=Math.max(...points.map((_,i)=>avg(i))),y=i=>145-132*avg(i)/max;
    const line=points.map((_,i)=>x(i)+','+y(i)).join(' ');
    el('pick').max=points.length-1;el('pick').value=points.length-1;
    const pick=()=>{const i=Number(el('pick').value);
      el('plot').innerHTML='<path d="M5 145 H295 M5 75 H295" stroke="#333440"/><polyline fill="none" stroke="#a997ff" stroke-width="2.5" points="'+line+'"/><circle fill="#e1dcff" cx="'+x(i)+'" cy="'+y(i)+'" r="4"/>';
      el('readout').textContent=day(points[i][0])+' · '+fmt(avg(i))+' TON · продаж: '+fmt(points[i][1]);
    };
    el('pick').oninput=pick;el('plot').onpointerdown=e=>{const box=el('plot').getBoundingClientRect(),at=(e.clientX-box.left)/box.width*300;el('pick').value=points.reduce((best,_,i)=>Math.abs(x(i)-at)<Math.abs(x(best)-at)?i:best,0);pick()};pick();
  };
  el('period').onchange=draw;draw();
}
function route(){
  let name;try{name=decodeURIComponent(location.hash.slice(6))}catch{}
  const details=location.hash.startsWith('#gift/');
  el('home').hidden=details;el('detail').hidden=!details;
  if(!details){cards();return}
  const link='<a class="back" href="#">← Все коллекции</a>';
  if(!Object.hasOwn(market,name)){el('detail').innerHTML=link+'<h1>Коллекция не найдена</h1>';return}
  const data=market[name];
  const traits=[['model','Модели'],['backdrop','Фоны'],['symbol','Узоры']].map(([key,title])=>'<section class="panel"><h3>'+title+'</h3><ul>'+(data[key]||[]).map(([v,n])=>'<li>'+esc(v)+'<span>'+fmt(n)+(key==='model'&&data.rarity?.[v]!=null?' · '+fmt(data.rarity[v])+'%':'')+'</span></li>').join('')+'</ul></section>').join('');
  el('detail').innerHTML=link+'<div class="hero"><span class="kicker">КОЛЛЕКЦИЯ</span><h1>'+esc(name)+'</h1><img alt="" src="'+esc(art(name))+'">'+star(name)+'</div><div class="stats">'+panel('Продаж',fmt(data.sales))+panel('Объём, TON',fmt(data.volume))+panel('Средняя, TON',fmt(data.volume/data.sales))+'</div><section class="panel graph"><div class="row"><h2>Средняя цена продажи</h2><select id="period" aria-label="Период"><option value="0">Весь архив</option><option value="7">7 дней</option><option value="3">3 дня</option></select></div><p id="readout"></p><svg class="chart" id="plot" viewBox="0 0 300 155" preserveAspectRatio="none" aria-label="Средняя цена по дням, TON"></svg><input class="slider" type="range" min="0" id="pick" aria-label="Выбрать день графика"></section><h2>Характеристики проданных подарков</h2><p class="muted">До пяти самых частых вариантов по числу продаж. Процент рядом с моделью — её редкость по справочнику Changes.</p><div class="traits">'+traits+'</div><div class="source">'+source(data.days.flatMap(r=>[r[3]]))+' · <a href="https://api.changes.tg/models/'+encodeURIComponent(name)+'">Редкость моделей ↗</a></div>';
  chart(data.days);
}
function source(times){return 'Источник: <a href="https://portal-market.com/">Portals ↗</a> · Последняя сделка в снимке: '+new Date(Math.max(...times)).toLocaleString('ru-RU',{timeZone:'UTC'})+' UTC'}
async function start(){
  const res=await fetch('/market.json');if(!res.ok)throw Error();market=await res.json();names=Object.keys(market);
  let total=0,volume=0;const times=[],days=[];
  for(const d of Object.values(market)){d.days.sort((a,b)=>a[0]-b[0]);d.sales=d.days.reduce((a,r)=>a+r[1],0);d.volume=d.days.reduce((a,r)=>a+r[2],0);total+=d.sales;volume+=d.volume;for(const r of d.days){times.push(r[3]);days.push(r[0])}}
  el('heroImg').src=art('Plush Pepe');el('overview').innerHTML=panel('Коллекций',fmt(names.length))+panel('Продаж в архиве',fmt(total))+panel('Объём, TON',fmt(volume));el('stamp').innerHTML=source(times)+'<br>Период снимка: '+day(Math.min(...days))+' — '+day(Math.max(...days));
  el('saved').onclick=()=>{onlySaved=!onlySaved;el('saved').setAttribute('aria-pressed',onlySaved);cards()};el('search').oninput=cards;el('sort').onchange=cards;
  document.addEventListener('click',e=>{const b=e.target.closest('[data-save]');if(!b)return;const n=b.dataset.save;if(favorites.has(n))favorites.delete(n);else favorites.add(n);try{localStorage.setItem('nt-web-favs',JSON.stringify([...favorites]))}catch{}b.setAttribute('aria-pressed',favorites.has(n));b.textContent=favorites.has(n)?'★':'☆';if(!el('home').hidden&&onlySaved)cards()});
  window.addEventListener('hashchange',()=>{route();window.scrollTo(0,0)});route();
}
document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement)e.target.hidden=true},true);
start().catch(()=>{el('stamp').textContent='Не удалось загрузить рыночный архив. Обновите страницу.'});
