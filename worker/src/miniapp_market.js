export const MARKET_HTML = `
<section id="tm" hidden>
  <div class="sky">
    <svg class="flight" viewBox="0 0 170 150" aria-hidden="true">
      <defs>
        <linearGradient id="ice" x2=".4" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#a8e7ff"/></linearGradient>
        <linearGradient id="glow" x2=".9" y2=".6"><stop stop-color="#94dfff"/><stop offset="1" stop-color="#258cff"/></linearGradient>
        <path id="spark" d="M0 -9 Q1 -1 8 0 Q1 1 0 9 Q-1 1 -8 0 Q-1 -1 0 -9" fill="#dbfaff"/>
      </defs>
      <g transform="rotate(-32 94 76)" fill="none" stroke="#d6edff44">
        <ellipse cx="94" cy="76" rx="97" ry="38"/><ellipse cx="94" cy="76" rx="113" ry="52" stroke-dasharray="2 6"/>
      </g>
      <g class="jet"><path fill="url(#ice)" d="M22 66Q16 62 25 59L142 20Q149 18 146 27L113 125Q111 131 105 126L72 97 55 113 51 79Z"/>
        <path fill="url(#glow)" d="M51 79 133 32 67 88 55 113Z"/><path fill="#307cd9" d="M55 113 67 88 79 98Z"/>
        <path fill="#fff" d="M67 88 133 32 73 88 110 126Z"/></g>
      <g class="sparks"><use href="#spark" x="48" y="28"/><use href="#spark" x="143" y="103"/><use href="#spark" x="31" y="124"/></g>
    </svg>
    <h1>Telegram Market</h1>
    <button id="tmStatus" aria-label="Обновить лоты"><i></i><span>Загружаем…</span> ↻</button>
    <button id="tmAdd" class="fill">＋ Создать фильтр</button>
  </div>
  <div id="tmNav"><button>Лоты</button><button>Каталог</button><button>Слежу <b></b></button></div>
  <div class="tools" id="tmTools"><label class="searchBox">
    <svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m16 16 5 5"/></svg>
    <input id="tmQ" type="search" aria-label="Поиск подарков" placeholder="Название или ссылка t.me/nft" autocomplete="off"></label>
    <button id="tmSort" aria-label="Фильтры лотов"><svg viewBox="0 0 24 24"><path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/></svg></button>
  </div>
  <div id="tmChips" hidden></div>
  <div id="tmNote"></div><div id="tmRows"><div class="sk"></div></div>
</section>
<dialog id="tmSheet" aria-labelledby="tmHeading"></dialog><div role="status" id="tmToast" hidden></div>`;

export const MARKET_CSS = `
#mode{bottom:max(8px,env(safe-area-inset-bottom));width:min(calc(100% - 16px),658px);padding:6px;border:1px solid #cae7ff22;border-radius:25px;background:#111e2ff2;box-shadow:0 10px 24px #020d1c88}
#mode::before{top:6px;background:linear-gradient(160deg,#6bd3ff30,#418aff15);border-radius:19px}
#mode .on{color:#88dbff}#mode button{font-size:clamp(10px,2.7vw,12px)}
#tm button,#tmSheet button,.fill,#fxTabs button{border:0;font:inherit;color:inherit;background:var(--inset);font-weight:600;min-height:44px;border-radius:14px}
#tm button:disabled,#tmSheet :disabled{opacity:.52;cursor:default}
#tm .sky{isolation:isolate;position:relative;overflow:hidden;padding:22px 18px 18px;border-radius:24px;
 background:radial-gradient(ellipse 58% 125% at 87% 45%,#259ef5 0%,#1261b8 45%,transparent 100%),linear-gradient(122deg,#103156,#0d4485);
 box-shadow:inset 0 0 0 1px #bdefff28}
#tm .sky h1{font-size:clamp(21px,5.9vw,31px);margin:0;letter-spacing:-.05em}
.flight{position:absolute;height:96%;width:43%;top:1%;right:0;z-index:-1;overflow:visible}
.jet{filter:drop-shadow(0 13px 10px #003f9770);animation:plane 5.2s ease-in-out infinite}
.sparks{animation:glint 3.4s ease-in-out infinite}
@keyframes plane{0%,100%{transform:translate(-3px,4px)}50%{transform:translate(3px,-4px)}}
@keyframes glint{50%{opacity:.38}}
#tm #tmStatus{padding:0 2px;color:#d4e8ff;font-size:12px;background:none;display:flex;align-items:center;gap:6px;min-height:38px;margin-bottom:8px}
#tmStatus i{width:7px;height:7px;border-radius:50%;background:#ffc675}
#tmStatus.ok i{background:#70ffda;box-shadow:0 0 10px #47ffbe66}
#tm .fill,#tmSheet .fill,.fill{background:linear-gradient(120deg,#90e4ff,#5eb8ff);color:#082241;padding:0 16px;font-weight:700}
#tm .sky .fill{background:white;color:#0b396d;font-size:14px}
#tmNav,#fxTabs{position:relative;display:flex;border-radius:16px;margin:17px 0 12px;background:var(--card);padding:4px}
#tmNav:before{content:"";position:absolute;inset:4px auto 4px 4px;background:#283e56;border-radius:13px;width:calc((100% - 8px)/3);transition:transform .32s cubic-bezier(.22,1,.36,1);transform:translateX(var(--pos,0%))}
#tmNav button,#fxTabs button{position:relative;flex:1;background:none;color:var(--hint);font-size:14px;min-height:39px;padding:0}
#tmNav button[aria-pressed=true],#fxTabs button.on{color:white}#fxTabs button.on{background:#283e56}
#tmNav b{color:var(--accent);font-size:12px}
#tm #tmSort{position:relative;width:46px;background:var(--card);border:1px solid var(--line)}
#tm #tmSort.on{background:#234e74}#tm #tmSort svg{stroke:var(--accent);top:11px;left:11px;width:22px}
#tmChips,#tmPresets{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;padding:1px 0 10px}
#tm #tmChips button,#tmSheet #tmPresets button{flex:none;padding:0 12px;border:1px solid #75ceff35;background:#133453;color:#a6e2ff;font-size:13px;border-radius:18px;min-height:36px}
#tm #tmChips .save{background:var(--action);color:var(--on)}
#tmSheet #tmPresets{padding:7px 0 0}
#tmSheet #tmPresets .picked{background:var(--accent);color:var(--on)}
#tmSheet .tmRule{background:var(--raised);border-radius:18px}
#tmDiscount{padding:0 12px 10px;background:var(--surface);border:1px solid var(--line);border-radius:18px;margin:12px 0}
#tmPercents{display:grid;grid-template-columns:repeat(6,1fr);gap:4px;margin:9px 0}
#tmSheet #tmPercents button{min-width:0;font-size:13px;padding:0;min-height:39px;border-radius:12px;color:var(--accent)}
#tmSheet #tmPercents button[aria-pressed=true]{background:var(--action);color:var(--on)}
@media(max-width:355px){#tmPercents{grid-template-columns:repeat(3,1fr)}}
#tmSheet #tmPreview{padding:10px 0;font-size:13px;color:#b1e6ff;overflow-wrap:anywhere}
#tmSheet footer{box-shadow:0 -8px 12px var(--bg)}
#tm .tmRow button{flex:1}
#tm .tmRule .tmRow:last-child{border-top:1px solid var(--line);padding-top:10px}
#tmNote,.tmSub,.tmEmpty{color:var(--hint);font-size:13px;overflow-wrap:anywhere}
#tmNote{margin:0 1px 12px}.tmEmpty{grid-column:1/-1;text-align:center;padding:28px 12px;background:var(--card);border-radius:18px}
#tm .tmEmpty button{display:block;color:var(--accent);padding:0 16px;margin:14px auto 0}
#tmRows{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(145px,46%),1fr));gap:12px}
#tmRows.catalog{grid-template-columns:repeat(auto-fill,minmax(min(109px,30%),1fr));gap:9px}
#tmRows.follow{display:flex;flex-direction:column}
#tmRows article,#tm .tmGift{min-width:0;background:var(--card);border:1px solid var(--line);border-radius:19px;overflow:hidden}
#tmRows article,#tmRows .tmGift{animation:floatIn .38s cubic-bezier(.2,.8,.25,1) var(--delay,0s) backwards}
@keyframes floatIn{from{opacity:0;transform:translateY(12px) scale(.978)}}
#tm .tmGift{position:relative;padding:8px 5px 12px;font-size:13px;overflow-wrap:anywhere;line-height:1.28}
.tmPic{display:grid;place-items:center;position:relative;overflow:hidden;aspect-ratio:1;background:radial-gradient(ellipse at 50% 45%,hsla(var(--h),75%,65%,.26),transparent 72%)}
.tmPic img{display:block;width:100%;height:100%;object-fit:cover;position:absolute;transition:transform .4s}
.tmPic span{font-size:29px;font-weight:800;color:#e3f2ff}
.tmGift .tmPic{aspect-ratio:1.15;margin-bottom:6px}.tmGift img,.tmRule img{object-fit:contain}
.tmGift i{position:absolute;right:6px;top:6px;border-radius:50%;background:#233b56;width:22px;line-height:22px;color:var(--accent);font-style:normal}
.tmOpen{display:block;color:inherit;text-decoration:none}
.tmOpen em{position:absolute;bottom:8px;left:8px;color:white;background:#091122ad;font:600 11px system-ui;padding:4px 8px;border-radius:9px}
.tmOpen b,.tmOpen small{display:block;margin:10px 11px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tmOpen small{margin-top:3px;color:var(--hint);font-size:12px}
.tmBar,.tmRow{display:flex;align-items:center;justify-content:space-between;gap:8px}
.tmBar{margin:6px 8px 8px 11px;color:#ffda76;font-weight:700;font-size:15px}
#tm .tmBar button{width:44px;font-size:22px;background:#1f354c;color:#8cdcff;flex:none}
.tmRule{padding:13px}.tmRule .tmPic{width:52px;flex:none;border-radius:14px}.tmRule .tmRow>div{flex:1;min-width:0;overflow-wrap:anywhere}
.tmRule p{margin:10px 0 12px;overflow-wrap:anywhere;font-size:14px}
#tm .tmRow button,#tmSheet .tmRow button{font-size:13px;padding:0 12px}
#tm .tmRow .del,#tmSheet .del{color:#ffa3a8;background:#ff728315}
#tm .tmRow .active{color:var(--up);background:#143334}
body:has(#tmSheet[open]){overflow:hidden}
#tmSheet{background:var(--bg);color:var(--fg);border:1px solid #c5e1ff22;border-bottom:0;border-radius:26px 26px 0 0;padding:0 16px;max-width:640px;width:100%;margin:auto auto 0;max-height:91dvh;overscroll-behavior:contain}
#tmSheet::backdrop{background:#020910b8;backdrop-filter:blur(6px)}
#tmSheet[open]{animation:rise .35s cubic-bezier(.16,1,.3,1)}
@keyframes rise{from{transform:translateY(45%);opacity:.2}}
#tmSheet header,#tmSheet footer{position:sticky;z-index:2;background:var(--bg);padding:12px 0}
#tmSheet header{top:0}#tmSheet footer{bottom:0;padding-bottom:max(16px,env(safe-area-inset-bottom))}
#tmSheet h2{margin:0;font-size:22px}#tmSheet .close{min-width:44px}
#tmSheet label,#tmSheet summary{display:block;font-size:13px;color:#bed1e6;margin:11px 0 5px}
#tmSheet summary{cursor:pointer;display:list-item;padding:12px 0;color:var(--accent);font-size:15px}
#tmSheet select,#tmSheet input{min-width:0;display:block;width:100%;margin-top:6px;border-radius:14px;padding:12px;background:var(--card);font-size:16px;border:1px solid var(--line);color:white;height:48px}
.tmPair{display:grid;grid-template-columns:1fr 1fr;gap:10px}.tmPair>*{min-width:0}
#tmSheet .tmToggle{margin-top:8px;font-size:13px;color:var(--accent);padding:0 12px}#tmSheet .fill,#tmTrack{width:100%}#tmTrack{margin:0 0 12px}
#tmSheet .tmSub{margin:8px 0}#tmSheet .error{color:#ffb2b0;font-size:13px;margin:0 0 8px}
#tmToast{position:fixed;z-index:10;bottom:calc(95px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);padding:12px 18px;border-radius:18px;background:#d6f6ff;color:#053145;box-shadow:0 8px 30px #030e26cc;width:max-content;max-width:92%;font-size:14px;font-weight:600}
@media(min-width:520px){.flight{right:5%}#tm .sky{padding:26px}}
@media(max-width:365px){#tmRows{gap:8px}.tmBar{font-size:13px;margin-left:7px}#tm .sky{padding-inline:13px}.flight{right:-2%}#tm .tmRow button{padding-inline:8px}}
@media(hover:hover){.tmOpen:hover img,.tmGift:hover img{transform:scale(1.05)}}
`;

export const MARKET_JS = String.raw`
const marketUI = (()=>{
  const sheet=$("tmSheet"), rows=$("tmRows"), search=$("tmQ"), nav=$("tmNav");
  const markets={telegram:"Telegram Market",portals:"Portals",fragment:"Fragment",any:"Все маркеты"};
  const units={telegram:"Stars",portals:"GRAM",fragment:"TON",any:"GRAM / TON"};
  const patterns={mirror:"Зеркальный номер",same:"Одинаковые цифры"};
  const slug=s=>String(s||"").replace(/[^a-z0-9]/gi,"").toLowerCase();
  const link=s=>s.trim().match(/^(?:https?:\/\/)?(?:www\.)?t\.me\/nft\/([a-z0-9]+)-([1-9]\d{0,8})\/?(?:[?#].*)?$/i);
  const esc=nEsc;
  let data, section=0, sort={}, busy=false, loading=false, toastTimer, session=0, fetched=0;
  const stamp=t=>new Date(t).toLocaleTimeString("ru",{hour:"2-digit",minute:"2-digit"});
  function toast(text){
    clearTimeout(toastTimer);
    $("tmToast").textContent=text;$("tmToast").hidden=false;
    toastTimer=setTimeout(()=>$("tmToast").hidden=true,2800);
  }
  function picture(name,id){
    const src=id?"https://nft.fragment.com/gift/"+slug(name)+"-"+id+".medium.jpg":baseGiftImage(name);
    return '<div class="tmPic" style="--h:'+hue(name)+'"><span>'+esc(name.slice(0,2))+'</span><img loading="lazy" src="'+src+'" alt="" onerror="this.remove()"></div>';
  }
  function option(value,label,selected){
    return '<option value="'+esc(value)+'"'+(String(value)===String(selected)?' selected':'')+'>'+esc(label)+'</option>';
  }
  const opts=(obj,v)=>Object.entries(obj).map(([k,label])=>option(k,label,v)).join("");
  function empty(text,label,action){
    rows.innerHTML='<div class="tmEmpty">'+esc(text)+'</div>';
    if(label) retryButton(rows.firstChild,label,action);
  }
  function go(i,keep=false){
    section=i;if(!keep) search.value="";
    nav.style.setProperty("--pos",i*100+"%");
    Array.from(nav.children).forEach((el,j)=>el.setAttribute("aria-pressed",i===j));
    $("tmTools").hidden=i===2;$("tmSort").hidden=i!==0;
    rows.className=["","catalog","follow"][i];
    render();
  }
  function describe(f){
    const price=[f.min?"от "+f.min:"",f.max?"до "+f.max:"",f.max||f.min?units[f.market||"portals"]:""].filter(Boolean).join(" ");
    return [price,
      f.fromNo && f.fromNo===f.toNo?"#"+f.fromNo:[f.fromNo?"с #"+f.fromNo:"",f.toNo?"по #"+f.toNo:""].filter(Boolean).join(" "),
      patterns[f.pattern],f.model,f.backdrop,f.symbol,f.discount?"Скидка от "+f.discount+"%":""].filter(Boolean).join(" · ") || "Все новые лоты";
  }
  function render(){
    if(!data)return;
    const age=data.now+Date.now()-fetched;
    data.lots=data.lots.filter(l=>age-l.at<1800000);
    data.fresh=data.fresh && age-data.last<1800000;
    const q=search.value.trim().toLowerCase(), ref=link(q);
    const chips=$("tmChips");
    const labels={min:"От ",max:"До ",name:"",fromNo:"С №",toNo:"По №",model:"",backdrop:"",symbol:""};
    const active=Object.keys(labels).filter(k=>sort[k]);
    chips.hidden=section!==0 || !active.length || !!ref;
    chips.innerHTML=(sort.name?'<button class="save">＋ Следить</button>':'')+active.map(k=>'<button data-clear="'+k+'">'+labels[k]+esc(sort[k])+(["min","max"].includes(k)?" ★":"")+' ×</button>').join("");
    chips.onclick=e=>{
      const key=e.target.dataset.clear;
      if(key){delete sort[key];render()}
      else if(e.target.classList.contains("save")){
        if(!data.advanced && (sort.model || sort.backdrop || sort.symbol)){
          toast("Для отслеживания по характеристикам нужен PREMIUM.");return;
        }
        editor({...sort,market:"telegram"});
      }
    };
    const note=$("tmNote"); note.textContent="";
    $("tmNav").querySelector("b").textContent=data.filters.length;
    $("tmSort").classList.toggle("on",Object.values(sort).some(Boolean));
    const status=$("tmStatus");status.classList.toggle("ok",data.connected && data.fresh);
    status.querySelector("span").textContent=!data.connected?"Сборщик отключён":!data.last?"Ждём первую проверку":data.fresh?"Проверено в "+stamp(data.last):"Данные устарели";
    if(ref){
      const name=data.names.find(n=>slug(n)===slug(ref[1]));
      if(!name)return empty("Не нашли коллекцию по ссылке.","Открыть каталог",()=>go(1));
      return empty(name+" #"+ref[2],"Отслеживать подарок",()=>editor({name,fromNo:ref[2],toNo:ref[2]}));
    }
    const delay=i=>' style="--delay:'+Math.min(i,7)*32+'ms"';
    if(section===2){
      note.textContent=!data.active?"Отправьте /start боту, чтобы включить отслеживание.":!data.notifications?"Уведомления приостановлены в боте.": "Фильтры синхронизированы с /watch · "+data.filters.length+" из "+data.limit;
      if(!data.filters.length)return empty("Здесь появятся ваши фильтры.","Выбрать подарок",()=>go(1));
      rows.innerHTML=data.filters.map((f,i)=>{
        const state=f.locked?"Нужен PREMIUM":f.paused?"Пауза":!data.portals && (!f.market || f.market==="portals" || (f.market!=="telegram" && f.discount))?"Portals на паузе":f.market==="telegram"&&!data.connected?"Сборщик отключён":
          data.muted.some(n=>n.toLowerCase()===f.name?.toLowerCase())?"Скрыто в боте":"";
        return '<article class="tmRule"'+delay(i)+'><div class="tmRow"><section>'+picture(f.name||"Все")+'</section><div><b>'+esc(f.name||"Любая коллекция")+'</b><div class="tmSub">'+esc(markets[f.market||"portals"])+(state?" · "+state:"")+'</div></div></div><p>'+esc(describe(f))+'</p><div class="tmRow"><button data-edit="'+i+'">Изменить</button><button class="'+(f.paused?"active":"")+'" data-pause="'+i+'">'+(f.paused?"Включить":"Пауза")+'</button><button class="del" data-delete="'+i+'">Удалить</button></div></article>';
      }).join("");return;
    }
    if(section===1){
      const names=data.names.filter(n=>!q || n.toLowerCase().includes(q) || (slug(q) && slug(n).includes(slug(q))));
      note.textContent="Выберите коллекцию для отслеживания · "+names.length;
      if(!names.length)return empty("Коллекция не найдена.","Сбросить поиск",()=>go(1));
      rows.innerHTML=names.map((n,i)=>'<button class="tmGift" data-name="'+esc(n)+'"'+delay(i)+'>'+picture(n)+esc(n)+'<i aria-hidden="true">'+(data.filters.some(f=>f.name===n)?"✓":"＋")+'</i></button>').join("");
      return;
    }
    const lots=data.lots.filter(l=>{
      const n=+l.slug.split("-")[1];
      return !(l.price < +sort.min || l.price > +sort.max || n < +sort.fromNo || n > +sort.toNo) &&
        ["name","model","backdrop","symbol"].every(k=>!sort[k]||sort[k]===l[k]) && [l.name,l.model,l.backdrop,l.symbol,l.slug,"#"+n].join(" ").toLowerCase().includes(q);
    });
    lots.sort((a,b)=>sort.order==="high"?b.price-a.price:sort.order==="num"?+a.slug.split("-")[1]-b.slug.split("-")[1]:a.price-b.price);
    note.textContent="Подборка из "+new Set(data.lots.map(l=>l.name)).size+" коллекций · "+lots.length+" лотов";
    if(!data.lots.length){
      note.textContent="";
      return empty(data.connected?"Свежих лотов пока нет. Можно настроить отслеживание по каталогу.":"Telegram Market пока отключён. Доступны Portals и Fragment.","Открыть каталог",()=>go(1));
    }
    if(!lots.length)return empty("В подборке нет совпадений.","Сбросить фильтры",()=>{sort={};go(0)});
    rows.innerHTML=lots.map((l,i)=>{
      const num=l.slug.split("-")[1];
      return '<article'+delay(i)+'><a class="tmOpen" href="https://t.me/nft/'+esc(l.slug)+'" target="_blank" rel="noopener">'+picture(l.name,num).replace("</div>","<em>#"+num+"</em></div>")+'<b>'+esc(l.name)+'</b><small>'+esc(l.model||l.backdrop||"Telegram")+' · '+stamp(l.at)+'</small></a><div class="tmBar"><span>★ '+fmt(l.price)+'</span><button aria-label="Отслеживать '+esc(l.name)+' номер '+num+'" data-lot="'+data.lots.indexOf(l)+'">＋</button></div></article>';
    }).join("");
  }
  async function load(){
    if(busy||loading||sheet.open)return;
    loading=true;$("tmStatus").disabled=true;
    try{
      data=await api("/api/watch");fetched=Date.now();
      go(section,true);
    }catch(e){
      if(data) toast("Не удалось обновить список.");
      else {
        $("tmStatus").querySelector("span").textContent="Нет данных";
        empty(/^401/.test(e.message)?"Откройте приложение из бота в Telegram.":"Не удалось загрузить маркет.","Повторить",load);
      }
    }finally{loading=false;$("tmStatus").disabled=false}
  }
  function close(){
    if(busy)return;
    session++;sheet.close();
    try{tg.BackButton.offClick(close);if($("view").hidden)tg.BackButton.hide();else tg.BackButton.onClick(back)}catch{}
  }
  function panel(title,body,label){
    const version=++session;
    sheet.innerHTML='<form><header class="tmRow"><h2 id="tmHeading">'+esc(title)+'</h2><button class="close" type="button" aria-label="Закрыть">✕</button></header>'+body+'<footer><div id="tmError" role="alert" class="error"></div><button id="tmSave" class="fill">'+esc(label)+'</button></footer></form>';
    sheet.querySelector(".close").onclick=close;
    if(!sheet.open)sheet.showModal();sheet.scrollTop=0;
    try{tg.BackButton.offClick(back);tg.BackButton.show();tg.BackButton.onClick(close)}catch{}
    return version;
  }
  sheet.oncancel=e=>{e.preventDefault();close()};
  async function save(change){
    if(busy||loading)return;
    busy=true;const button=$("tmSave");if(button)button.disabled=true;
    try{
      const res=await fetch("/api/watch",{method:"POST",headers:{"x-init-data":tg?.initData||"","content-type":"application/json"},body:JSON.stringify({...change,revision:data.revision})});
      const result=await res.json();
      if(!res.ok){
        if(res.status===409){busy=false;close();load();toast("Список изменился. Откройте фильтр заново.");return}
        throw new Error(result.error);
      }
      Object.assign(data,result);busy=false;close();
      if(!$("view").hidden)back();
      if(tab!=="tm")showTab("tm");
      go(2);window.scrollTo(0,0);
      try{tg.HapticFeedback.notificationOccurred("success")}catch{}
      toast(({add:"Добавлено в отслеживание",edit:"Изменения сохранены",delete:"Фильтр удалён",pause:change.paused?"Фильтр на паузе":"Фильтр включён"})[change.action]);
    }catch(e){
      if(sheet.open)$("tmError").textContent=e.message;
      else toast(e.message);
    }finally{busy=false;if(button)button.disabled=false}
  }
  function ranges(f){
    const input=(key,title)=>'<label>'+title+'<input autocomplete="off" inputmode="numeric" name="'+key+'" value="'+esc(f[key])+'" placeholder="Любая"></label>';
    return '<div class="tmPair">'+input("min","Цена от")+input("max","Цена до")+'</div><div class="tmPair">'+input("fromNo","Номер от")+input("toNo","Номер до")+'</div>';
  }
  function values(form){
    return Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]).filter(([,v])=>v));
  }
  $("tmSort").onclick=()=>{
    if(!data)return;
    const names=[...new Set(data.lots.map(l=>l.name))];
    const traits=Object.entries({model:"Модель",backdrop:"Фон",symbol:"Узор"}).map(([k,label])=>{
      const list=[...new Set(data.lots.map(l=>l[k]).filter(Boolean))].sort();
      return '<label>'+label+'<select name="'+k+'">'+option("","Все")+list.map(v=>option(v,v,sort[k])).join("")+'</select></label>';
    }).join("");
    panel("Фильтры лотов",'<label>Сортировка<select name="order">'+opts({"":"Сначала дешевле",high:"Сначала дороже",num:"По номеру"},sort.order)+'</select></label><label>Коллекция<select name="name">'+option("","Все")+names.map(n=>option(n,n,sort.name)).join("")+'</select></label><div class="tmSub">Цена в Stars</div>'+ranges(sort)+traits+'<button id="tmReset" type="button">Сбросить</button>',"Показать лоты");
    $("tmReset").onclick=()=>{sort={};close();go(0)};
    sheet.onsubmit=e=>{
      e.preventDefault();const f=values(e.target);
      if(["min","max","fromNo","toNo"].some(k=>f[k]&&!/^[1-9]\d{0,8}$/.test(f[k]))||+f.min>+f.max||+f.fromNo>+f.toNo){
        $("tmError").textContent="Проверьте границы цены и номера.";return;
      }
      sort=f;close();render();
    };
  };
  async function editor(f={}){
    if(!data || loading || busy){toast("Дождитесь загрузки маркета.");return}
    if(!f.name){if(f.id){toast("Фильтр на все коллекции можно изменить в /watch.");return}go(1);return}
    const selected=f.market || (f.id?"portals":data.connected?"telegram":data.portals?"portals":"fragment");
    const number=f.fromNo && f.fromNo===f.toNo?f.fromNo:"";
    const choices={...markets};if(!data.connected && selected!=="telegram")delete choices.telegram;
    if(!data.portals && selected!=="portals")delete choices.portals;
    const advanced=data.advanced||!!(f.pattern||f.discount||f.model||f.backdrop||f.symbol);
    const version=panel(f.id?"Изменить фильтр":"Новый фильтр",
      '<div class="tmRule tmRow"><section>'+picture(f.name,number)+'</section><div><b>'+esc(f.name)+'</b><div class="tmSub">'+(number?"Подарок #"+number:"Вся коллекция")+'</div></div></div>'+
      '<label>Площадка<select name="market">'+opts(choices,selected)+'</select></label><div id="tmUnit" class="tmSub"></div>'+
      '<button class="tmToggle" id="tmNumber" type="button"></button>'+ranges(f)+
      (advanced?'<div id="tmDiscount"></div>':'')+
      (advanced?'<details '+(f.model||f.backdrop||f.symbol||f.pattern?"open":"")+'><summary>Модель, фон, узор и тип номера</summary>'+
      '<label>Тип номера<select name="pattern">'+opts({"":"Любой",mirror:"Зеркальный · 1221",same:"Одинаковые цифры · 777"},f.pattern)+'</select></label>'+
      '<div id="tmTraits" class="tmSub">Загружаем варианты…</div>'+
      '</details>':
      '<p class="tmSub">Скидка, модель, фон, узор и тип номера доступны в PREMIUM.</p>')+
      '<div class="tmSub" id="tmHint"></div><div id="tmPreview"></div>' ,f.id?"Сохранить":"Добавить в отслеживание");
    const form=sheet.querySelector("form"), fields=form.elements;
    let exact=Boolean(number);
    function numberMode(){
      $("tmNumber").textContent=exact?"Указать диапазон номеров":"Указать точный номер";
      fields.fromNo.parentElement.firstChild.textContent=exact?"Точный номер":"Номер от";
      fields.toNo.parentElement.hidden=exact;
      fields.toNo.disabled=exact;
      fields.fromNo.required=exact;
      fields.fromNo.placeholder=exact?"Например, 727":"Любой";
      fields.toNo.placeholder="Любой";
      fields.fromNo.parentElement.style.gridColumn=exact?"1 / -1":"auto";
    }
    $("tmNumber").onclick=()=>{exact=!exact;numberMode();preview();fields.fromNo.focus()};
    numberMode();
    function unit(){
      const m=fields.market.value, isTg=m==="telegram";
      $("tmUnit").textContent="Цена в "+units[m]+(m==="any"?" · С ценой или скидкой поиск только на Portals и Fragment.":"");
      for(const k of ["min","max"])fields[k].inputMode=isTg?"numeric":"decimal";
      if(advanced){
        const box=$("tmDiscount");
        const val=m===selected?f.discount:"";
        box.hidden=!isTg && !data.portals && !val;
        box.innerHTML=box.hidden?"":isTg?
          '<label>Скидка от, %<input type="number" min="1" max="99" step="1" inputmode="numeric" name="discount" placeholder="Без ограничения" value="'+esc(val)+'"></label>'+
          '<div id="tmPercents">'+[5,10,15,20,30,50].map(n=>'<button type="button" data-pct="'+n+'">'+n+'%</button>').join("")+'</div>'+
          '<div class="tmSub" id="tmExample"></div>':
          '<label>Скидка к продажам Portals<select name="discount">'+option("","Любая")+[10,20,30,40,50,60].map(n=>option(n,"От "+n+"%",val)).join("")+'</select></label>';
        box.onclick=e=>{
          const pct=e.target.dataset.pct;
          if(!pct)return;
          fields.discount.value=fields.discount.value===pct?"":pct;
          haptic();preview();
        };
      }
      $("tmHint").textContent=!data.active?"Сначала отправьте /start боту.":isTg?"Сборщик проверяет новые лоты в Stars. Первая проверка коллекции проходит без уведомлений.":"Уведомления придут в чат с ботом.";
    }
    const prices=fields.min.parentElement.parentElement;
    prices.after($("tmNumber"));
    prices.insertAdjacentHTML("afterend",'<div id="tmPresets"></div>');
    function preview(){
      const v=values(form);
      if(exact)v.toNo=v.fromNo;
      $("tmPreview").textContent=describe(v);
      if($("tmExample")){
        const pct=Number(v.discount);
        const example=Number.isInteger(pct)&&pct>0&&pct<100?" При следующем лоте за 500 ⭐ порог — "+(500-5*pct)+" ⭐.":"";
        $("tmExample").textContent="Сравниваем с самым дешёвым другим лотом коллекции в Telegram Market."+example;
        for(const b of $("tmPercents").children)b.setAttribute("aria-pressed",String(+b.dataset.pct===pct));
      }
      for(const b of $("tmPresets").children)b.classList.toggle("picked",b.dataset.max===fields.max.value);
    }
    function presets(){
      const stars=fields.market.value==="telegram";
      $("tmPresets").innerHTML=(stars?[250,500,1000,2500]:[1,5,10,25]).map(n=>'<button type="button" data-max="'+n+'">До '+n+(stars?" ★":"")+'</button>').join("");
      preview();
    }
    $("tmPresets").onclick=e=>{
      if(!e.target.dataset.max)return;
      fields.max.value=fields.max.value===e.target.dataset.max?"":e.target.dataset.max;
      haptic();preview();
    };
    form.oninput=preview;
    unit();presets();
    fields.market.onchange=()=>{fields.min.value=fields.max.value="";unit();presets()};
    sheet.onsubmit=e=>{
      e.preventDefault();
      const filter={name:f.name,...values(form)};
      if(exact)filter.toNo=filter.fromNo;
      save({action:f.id?"edit":"add",id:f.id,filter});
    };
    if(!advanced)return;
    const fill=traits=>{
      $("tmTraits").innerHTML=Object.entries({model:"Модель",backdrop:"Фон",symbol:"Узор"}).map(([k,label])=>{
        const list=[...new Set([f[k],...(traits[k]||[])].filter(Boolean))];
        return '<label>'+label+'<select name="'+k+'">'+option("","Без ограничений")+list.map(v=>option(v,v,f[k])).join("")+'</select></label>';
      }).join("");
    };
    fill({});preview();
    try{
      const traits=await api("/api/watch?traits="+encodeURIComponent(f.name));
      if(version===session && !busy){fill(traits);preview()}
    }catch{if(version===session)$("tmTraits").insertAdjacentHTML("beforeend","Не удалось загрузить варианты. Закройте фильтр и попробуйте снова.")}
  }
  rows.addEventListener("click",e=>{
    const a=e.target.closest("a");
    if(a && tg?.openTelegramLink){e.preventDefault();tg.openTelegramLink(a.href);return}
    const b=e.target.closest("button");if(!b||busy||loading||!data)return;
    const d=b.dataset;
    if(d.name)editor({name:d.name});
    if(d.lot!=null){
      const l=data.lots[d.lot],num=l.slug.split("-")[1];
      editor({name:l.name,market:"telegram",fromNo:num,toNo:num,max:String(l.price)});
    }
    if(d.edit!=null)editor(data.filters[d.edit]);
    if(d.pause!=null){
      const f=data.filters[d.pause];save({action:"pause",id:f.id,paused:!f.paused});
    }
    if(d.delete!=null){
      const f=data.filters[d.delete];
      panel("Удалить фильтр?","<b>"+esc(f.name||"Все коллекции")+"</b><p>"+esc(describe(f))+"</p>","Удалить из приложения и бота");
      $("tmSave").className="del";$("tmSave").style.width="100%";
      sheet.onsubmit=e=>{e.preventDefault();save({action:"delete",id:f.id})};
    }
  });
  $("tmAdd").onclick=()=>{go(1);search.focus()};
  $("tmStatus").onclick=load;
  Array.from(nav.children).forEach((el,i)=>el.onclick=()=>{haptic();go(i)});
  search.oninput=render;
  $("tmTrack").onclick=async()=>{
    if(!data)await load();
    if(!data){toast("Не удалось загрузить фильтры.");return}
    if(cur)editor({name:cur.name,...(data.advanced?{model:flt.m,backdrop:flt.b,symbol:flt.s}:{})});
  };
  setInterval(()=>{
    if(tab==="tm" && !document.hidden && !sheet.open && data){
      if(data.lots.some(l=>data.now+Date.now()-fetched-l.at>=1800000))render();
      if(Date.now()-fetched>600000)load();
    }
  },60000);
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden && tab==="tm" && !sheet.open && Date.now()-fetched>30000)load();
  });
  go(new URLSearchParams(location.search).get("tab")==="watch"?2:0);
  return {enter(){if(!data||Date.now()-fetched>30000)load()}};
})();
`;
