import html from './index.html';
import app from './app.js.txt';
import snapshot from './market.json';
import historical from './history-usd.json';
import images from './art.json';
import {refreshQuotes,refreshSales} from './live.mjs';

const routes=new Map([
  ['/', ['text/html',html]],['/app.js',['text/javascript',app]],
  ['/market.json',['application/json',JSON.stringify(snapshot)]],
  ['/reference.json',['application/json',JSON.stringify({historical,images})]],
]);
export class PreviewClock {
  constructor(ctx,env){this.ctx=ctx;this.env=env}
  async fetch(){
    await this.ctx.blockConcurrencyWhile(async()=>{
      const revision='samples-v1';
      if(await this.ctx.storage.get('revision')!==revision||await this.ctx.storage.getAlarm()===null){
        await this.ctx.storage.setAlarm(Date.now()+1000);await this.ctx.storage.put('revision',revision);
      }
    });
    return new Response(null,{status:204});
  }
  async alarm(){
    try{
      await Promise.allSettled([refreshQuotes(this.env.PUBLIC_CACHE,Date.now()),refreshSales(this.env,Date.now()).catch(async e=>{
        const msg=String(e?.message||'unavailable');
        await this.env.PUBLIC_CACHE.put('feed-health',JSON.stringify({at:Date.now(),error:/^Upstream [0-9]{3}$|^Invalid (sale|cursor)$|^Missing credential$/.test(msg)?msg:'Network error'}));
      })]);
    }finally{await this.ctx.storage.setAlarm(Date.now()+180000)}
  }
}
export default {
  async fetch(request,env,ctx){
    if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
    const url=new URL(request.url);
    let route=routes.get(url.pathname);
    if(url.pathname.startsWith('/collection/')){
      const slug=url.pathname.slice(12),name=Object.keys(snapshot).find(n=>n.toLowerCase().replace(/[^a-z0-9]/g,'')===slug);
      if(name){const safe=name.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
        const image='https://cdn.changes.tg/gifts/models/'+encodeURIComponent(name.replaceAll('’',"'"))+'/png/'+encodeURIComponent(images[name])+'.png';
        route=['text/html',html.replace('</title>','</title><meta property="og:type" content="website"><meta property="og:title" content="'+safe+' · NFT Tracker"><meta property="og:description" content="История цен, продажи и характеристики коллекции Telegram Gifts"><meta property="og:image" content="'+image+'"><meta property="og:url" content="'+url.origin+url.pathname+'"><link rel="canonical" href="'+url.origin+url.pathname+'">')];}}
    
    if(url.pathname==='/live.json'){
      const key=new Request(url.origin+'/live.json');
      const cached=await caches.default.match(key);
      if(cached)return request.method==='HEAD'?new Response(null,cached):cached;
      ctx.waitUntil(env.CLOCK.get(env.CLOCK.idFromName('market')).fetch('https://clock/start'));
      const [sales,quotes,health]=await Promise.all(['sales','quotes','feed-health'].map(k=>env.PUBLIC_CACHE.get(k,'json')));
      const publicQuotes=quotes?{spot:quotes.spot,floors:quotes.floors,floorDate:quotes.floorDate,history:quotes.history,daily:quotes.daily}:null;
      const response=Response.json({samples:sales?.samples||{},duplicates:sales?.duplicates||0,health,days:sales?.days||{},updated:sales?.updated||null,through:sales?.cursor||null,gaps:sales?.gaps||[],quotes:publicQuotes||{}},{headers:{'Cache-Control':'public,max-age=60','X-Content-Type-Options':'nosniff'}});
      ctx.waitUntil(caches.default.put(key,response.clone()));
      return request.method==='HEAD'?new Response(null,response):response;
    }
    if(!route)return new Response(null,{status:404});
    return new Response(request.method==='HEAD'?null:route[1],{headers:{
      'Content-Type':route[0]+'; charset=utf-8','Cache-Control':url.pathname==='/'?'no-cache':'public,max-age=120',
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src https://cdn.changes.tg https://nft.fragment.com; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"
    }});
  }
};
