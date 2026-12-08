const DAY = 86400000;
export const cutoff = 1796697626241;
const floorsUrl = 'https://atlannn.github.io/telegram-gifts-floor-price/api/v1/latest.json';
const coinpaprika='https://api.coinpaprika.com/v1/tickers/ton-toncoin';
const spotUrl = 'https://api.coingecko.com/api/v3/simple/price?ids=the-open-network&vs_currencies=usd&include_last_updated_at=true';
const instant = iso => {
  const ms=Date.parse(iso);
  if(!Number.isFinite(ms))throw Error('Invalid cursor');
  const fraction=String(iso).match(/\.(\d+)/)?.[1]||'';
  return BigInt(ms)*1000000n+BigInt(fraction.padEnd(9,'0').slice(3,9));
};
const valid = n => Number.isFinite(n) && n > 0;
async function get(url, headers) {
  const response = await fetch(url,{headers,redirect:'manual',signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error('Upstream '+response.status);
  return response.json();
}
export async function refreshQuotes(kv,now) {
  const state = await kv.get('quotes','json') || {};
  if (now-(state.checked||0)<900000) return;
  const results=await Promise.allSettled([get(spotUrl),now-(state.floorChecked||0)>3600000?get(floorsUrl).catch(()=>get('https://raw.githubusercontent.com/atlannn/telegram-gifts-floor-price/main/docs/api/v1/latest.json')):null]);
  state.errors=results.map(r=>r.status==='rejected'?String(r.reason?.message||'Unavailable').slice(0,100):null);
  const spot=results[0].value?.['the-open-network'];
  if(valid(spot?.usd)&&valid(spot.last_updated_at)&&spot.last_updated_at*1000<=now+60000){
    state.spot={usd:spot.usd,at:spot.last_updated_at*1000,source:'CoinGecko'};
  }
  if(!spot){try{
    const quote=await get(coinpaprika),at=Date.parse(quote.last_updated);
    if(valid(quote.quotes?.USD?.price)&&valid(at)&&at<=now+60000)state.spot={usd:quote.quotes.USD.price,at,source:'CoinPaprika'};
  }catch{}}
  const doc=results[1].value;
  if(doc?.unit==='GRAM'&&doc.source==='fragment.com'&&Number.isFinite(Date.parse(doc.date))&&doc.floors){
    const floors=Object.fromEntries(Object.entries(doc.floors).filter(([k,v])=>/^[a-z0-9]+$/.test(k)&&valid(v?.floor_gram)).map(([k,v])=>[k,v.floor_gram]));
    if(Object.keys(floors).length){state.floors=floors;state.floorDate=doc.date;state.floorChecked=now;if(valid(doc.rate?.usd)){state.history??={};state.history[doc.date]=doc.rate.usd}}
  }
  if(!state.dailyChecked||now-state.dailyChecked>6*3600000){
    try{
      const data=await get('https://api.coingecko.com/api/v3/coins/the-open-network/market_chart?vs_currency=usd&days=14&interval=daily');
      const daily=(data.prices||[]).filter(([t,p])=>Number.isSafeInteger(t)&&t%DAY===0&&t<=now&&valid(p));
      if(daily.length){state.daily??={};for(const [t,p] of daily)state.daily[new Date(t).toISOString().slice(0,10)]=p;state.dailyChecked=now}
    }catch{}
  }
  state.checked=now;await kv.put('quotes',JSON.stringify(state));
}
function addSale(state,a,after,until,seen){
      const t=Date.parse(a.created_at),p=Number(a.amount),name=a.nft?.name;
      if(!['buy','purchase'].includes(a.type)||!valid(p)||!Number.isFinite(t)||!a.nft?.id||typeof name!=='string'||!name.trim()||name.length>120||['__proto__','constructor','prototype'].includes(name))throw Error('Invalid sale');
      if(t<=cutoff||instant(a.created_at)<=instant(after))return;
      if(instant(a.created_at)>instant(until))throw Error('Invalid cursor');
      const key=JSON.stringify([a.nft.id,String(instant(a.created_at)),p]);if(seen.has(key)){state.duplicates=(state.duplicates||0)+1;return}seen.add(key);
      const d=Math.floor(t/DAY),days=state.days[name]??={},row=days[d]??=[d,0,0,0];
      const num=String(a.nft.external_collection_number??'');
      if(/^\d{1,9}$/.test(num)){
        const id=name.toLowerCase().replace(/[^a-z0-9]/g,'')+'-'+num;
        const attrs=(Array.isArray(a.nft.attributes)?a.nft.attributes:[]).filter(v=>['model','backdrop','symbol'].includes(v?.type)&&typeof v.value==='string').map(v=>({type:v.type,value:v.value.slice(0,80)}));
        state.samples??={};state.samples[id]={name,id,attrs};const ids=Object.keys(state.samples);if(ids.length>120)delete state.samples[ids[0]];
      }
      row[1]++;row[2]+=p;row[3]=Math.max(row[3],t);

}
// A completed descending overlap can recover outages beyond the live cursor window.
// Never merge a partial sweep: the next attempt may see some of the same pages.
async function recover(state,key){
  const gap=state.gaps.at(-1);
  if(!gap)return;
  const [after,until]=gap,events=[];
  for(let offset=0;offset<=700;offset+=20){
    if(offset)await new Promise(r=>setTimeout(r,1100));
    const url=new URL('https://portal-market.com/partners/market/actions/');
    url.search=new URLSearchParams({action_types:'buy',sort_by:'created_at desc',limit:'20',offset:String(offset)});
    const page=await get(url,{Authorization:'partners '+key});
    if(!Array.isArray(page.actions))return;
    if(page.actions.some(a=>!Number.isFinite(Date.parse(a.created_at))))return;
    events.push(...page.actions.filter(a=>instant(a.created_at)>instant(after)&&instant(a.created_at)<=instant(until)));
    if(page.actions.some(a=>instant(a.created_at)<=instant(after))){
      const seen=new Set(),temp={days:{}};
      for(const a of events)addSale(temp,a,after,until,seen);
      for(const [name,rows] of Object.entries(temp.days)){
        const dest=state.days[name]??={};
        for(const [d,row] of Object.entries(rows)){if(!dest[d])dest[d]=row;else{dest[d][1]+=row[1];dest[d][2]+=row[2];dest[d][3]=Math.max(dest[d][3],row[3])}}
      }
      state.gaps.pop();return;
    }
    if(page.actions.length<20)return;
  }
}
export async function refreshSales(env,now) {
  if(!env.PORTALS_API_KEY)throw Error('Missing credential');
  const kv=env.PUBLIC_CACHE,state=await kv.get('sales','json')||{cursor:new Date(cutoff).toISOString(),days:{},gaps:[]};
  let cursor=state.cursor;
  if(now-Date.parse(cursor)>14*60000){
    const restart=new Date(now-14*60000).toISOString();
    state.gaps.push([cursor,restart]);cursor=restart;
  }
  for(let i=0;i<8;i++){
    const url=new URL('https://portal-market.com/partners/market/actions/after');
    url.search=new URLSearchParams({after:cursor,action_types:'buy',limit:'100'});
    const page=await get(url,{Authorization:'partners '+env.PORTALS_API_KEY});
    const end=Date.parse(page.next);
    if(!Array.isArray(page.actions)||!Number.isFinite(end)||end<Date.parse(cursor)||end>now+60000)throw Error('Invalid cursor');
    const seen=new Set();
    for(const action of page.actions)addSale(state,action,cursor,page.next,seen);
    const previous=cursor;cursor=page.next;
    if(previous===cursor||!page.actions.length||end>now-10000)break;
  }
  if(state.gaps.length&&(!state.recoveryAt||now-state.recoveryAt>(now-Date.parse(state.gaps.at(-1)[1])>3600000?86400000:900000))){
    state.recoveryAt=now;try{await recover(state,env.PORTALS_API_KEY)}catch{}
  }
  state.cursor=cursor;state.updated=now;
  await kv.put('sales',JSON.stringify(state));
}
