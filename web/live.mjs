const DAY = 86400000;
export const cutoff = 1796697626241;
const floorsUrl = 'https://atlannn.github.io/telegram-gifts-floor-price/api/v1/latest.json';
const coinpaprika='https://api.coinpaprika.com/v1/tickers/ton-toncoin';
const spotUrl = 'https://api.coingecko.com/api/v3/simple/price?ids=the-open-network&vs_currencies=usd&include_last_updated_at=true';
const micros = iso => {
  const ms=Date.parse(iso);
  if(!Number.isFinite(ms))return NaN;
  const fraction=String(iso).match(/\.(\d+)/)?.[1]||'';
  return ms*1000+Number(fraction.padEnd(6,'0').slice(3,6));
};
const valid = n => Number.isFinite(n) && n > 0;
async function get(url, headers) {
  const response = await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(10000)});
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
  state.checked=now;await kv.put('quotes',JSON.stringify(state));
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
    for(const a of page.actions){
      const t=Date.parse(a.created_at),p=Number(a.amount),name=a.nft?.name;
      if(!['buy','purchase'].includes(a.type)||!valid(p)||!Number.isFinite(t)||!a.nft?.id||typeof name!=='string'||!name.trim()||name.length>120||['__proto__','constructor','prototype'].includes(name))throw Error('Invalid sale');
      if(t<=cutoff||micros(a.created_at)<=micros(cursor))continue;
      if(micros(a.created_at)>micros(page.next))throw Error('Invalid cursor');
      const key=JSON.stringify([a.nft.id,micros(a.created_at),p]);if(seen.has(key))continue;seen.add(key);
      const d=Math.floor(t/DAY),days=state.days[name]??={},row=days[d]??=[d,0,0,0];
      row[1]++;row[2]+=p;row[3]=Math.max(row[3],t);
    }
    const previous=cursor;cursor=page.next;
    if(previous===cursor||!page.actions.length||end>now-10000)break;
  }
  state.cursor=cursor;state.updated=now;
  await kv.put('sales',JSON.stringify(state));
}
