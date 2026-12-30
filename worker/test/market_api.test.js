import {test} from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {makeEnv, mockNetwork, NOW, OWNER} from "./helpers.js";
import {forUser, kvSet, kvSetJson} from "../src/db.js";
import {filters, matches, onCallback, onFilterAction, describe} from "../src/watch.js";
import {miniApp} from "../src/miniapp.js";
import {telegramMarketIngest} from "../src/telegram_market.js";
import worker from "../src/index.js";

const name = "Plush Pepe";
const base = {name,market:"telegram",min:"100",max:"500",fromNo:"727",toNo:"727"};
const setup = () => {
  const env = makeEnv({TELEGRAM_MARKET_SECRET:"mock",CATALOG:{
    collections:[name,"Pet Snake","Chill Flame"],models:{[name]:["Gold"]},allBackdrops:["Black"],symbols:{[name]:["Star"]}}});
  mockNetwork();
  return env;
};
function request(env,uid,change,at=NOW,path="/api/watch"){
  const p = new URLSearchParams({auth_date:String(Math.floor(at/1000)),user:JSON.stringify({id:uid})});
  const key=createHmac("sha256","WebAppData").update(env.TELEGRAM_BOT_TOKEN).digest();
  p.set("hash",createHmac("sha256",key).update([...p.entries()].map(([k,v])=>k+"="+v).join("\n")).digest("hex"));
  return new Request("https://worker.example"+path, {headers:{"x-init-data":p.toString()},method:change?"POST":"GET",body:JSON.stringify(change)});
}
const read=async(env,uid=OWNER,now=NOW)=> (await miniApp(request(env,uid,undefined,now),env,now)).json();
const write=async(env,uid,change)=>miniApp(request(env,uid,change),env,NOW);
const collect=async(env,rows,t=NOW)=>(await telegramMarketIngest(new Request("https://worker.example/api/telegram-market",{
  method:"POST",headers:{authorization:"Bearer mock"},body:JSON.stringify(rows)}),env,t)).json();

test("authenticated Mini App writes share chat storage, preserve unrelated preferences and survive chat edits",async()=>{
  const env=setup();
  const first=await read(env);
  const added=await worker.fetch(request(env,OWNER,{action:"add",filter:{...base,model:"Gold",plan_until:9999999999999,uid:45},revision:first.revision},Date.now()),env);
  assert.equal(added.status,200);
  const [f]=await filters(env);
  assert.equal(f.plan_until,undefined);
  assert.equal(f.uid,undefined);
  assert.match(describe(f),/#727/);
  const {revision}=await added.json();
  await onFilterAction(env,"f:edit:"+f.id);
  await onCallback(env,"wf:save");
  assert.deepEqual((await filters(env))[0],f);
  await onFilterAction(env,"f:pause:"+f.id);
  assert.equal((await write(env,OWNER,{action:"delete",id:f.id,revision})).status,409);
  const paused=await read(env);
  assert.equal(paused.filters[0].paused,true);
  await kvSet(env,"tz","3");
  const active=await (await write(env,OWNER,{action:"pause",paused:false,id:f.id,revision:paused.revision})).json();
  assert.equal(active.filters[0].paused,false);
  const edited=await (await write(env,OWNER,{action:"edit",id:f.id,filter:{...base,max:333},revision:active.revision})).json();
  assert.equal(edited.filters[0].max,"333");
  assert.equal((await write(env,OWNER,{action:"delete",id:f.id,revision:edited.revision})).status,200);
  assert.deepEqual(await filters(env),[]);
});

test("watch endpoint enforces signed user identity, ownership, FREE limits and valid ranges",async()=>{
  const env=setup();
  await kvSet(env,"limits","1");
  await kvSet(forUser(env,888),"active","1");
  const unsigned=await worker.fetch(new Request("https://worker.example/api/watch",{method:"POST",body:"{}"}),env);
  assert.equal(unsigned.status,401);
  const {revision}=await read(env,888);
  const add=filter=>write(env,888,{uid:OWNER,action:"add",revision,filter});
  for(const filter of [{...base,name:"??"},{...base,min:501},{...base,toNo:726},{...base,max:200.1},{...base,discount:100},{...base,model:"??"}])
    assert.equal((await add(filter)).status,400);
  for(const filter of [{...base,discount:20},{...base,model:"Gold"},{...base,pattern:"same"}])assert.equal((await add(filter)).status,403);
  const saved=await (await add(base)).json();
  assert.equal(saved.filters.length,1);
  assert.deepEqual(await filters(env),[]);
  assert.equal((await write(env,888,{action:"add",revision:saved.revision,filter:base})).status,400);
  const next=await (await write(env,888,{action:"add",revision:saved.revision,filter:{...base,name:"Pet Snake"}})).json();
  assert.equal((await write(env,888,{action:"add",revision:next.revision,filter:{...base,name:"Chill Flame"}})).status,403);
  assert.equal((await miniApp(request(env,888,undefined,NOW,"/api/deal/options"),env,NOW)).status,403);
});

test("exact, range and digit filters reject missing numbers and respect Star pricing",()=>{
  const ev={market:"telegram",price:100,name,number:727};
  assert.ok(matches(ev,base));
  assert.ok(matches({...ev,price:500},base));
  for (const delta of [{price:99},{price:501},{number:728},{number:""},{market:"fragment"}])assert.ok(!matches({...ev,...delta},base));
  assert.ok(matches(ev,{...base,pattern:"mirror"}));
  assert.ok(!matches(ev,{...base,pattern:"same"}));
  assert.ok(matches({...ev,number:777},{name,market:"telegram",pattern:"same"}));
  assert.ok(!matches(ev,{name,market:"any",min:"2"}));
});

test("collector follows enabled exact targets, keeps targeted lookups private and hides stale snapshots",async()=>{
  const env=setup();
  await kvSetJson(env,"watch_filters",[{...base,id:"x"}]);
  const res=await collect(env,{action:"collections",featured:true});
  assert.deepEqual(res.exact[name],["727"]);
  assert.ok(res.featured.includes(name));
  const result=await collect(env,{action:"snapshot",collection:name,rows:[
    {slug:"PlushPepe-727",collection:name,stars:300,targeted:true},
    {slug:"PlushPepe-728",collection:name,stars:500}]});
  assert.equal(result.sent,0);
  assert.deepEqual((await read(env)).lots.map(x=>x.slug),["PlushPepe-728"]);
  assert.equal((await read(env,OWNER,NOW+31*60e3)).lots.length,0);
  await kvSet(env,"active","0");
  assert.deepEqual((await collect(env,{action:"collections"})).collections,[]);
});

test("a new user and a new collection get independent baselines, including empty snapshots",async()=>{
  const env=setup();
  const f={id:"a",name,market:"telegram"};
  const other={...f,id:"b",name:"Chill Flame"};
  await kvSetJson(env,"watch_filters",[f,other]);
  const batch=(collection,n)=>({action:"snapshot",collection,rows:n?[{slug:collection.replaceAll(" ","")+"-"+n,collection,stars:500}]:[]});
  assert.equal((await collect(env,batch(name,1))).sent,0);
  assert.equal((await collect(env,batch(other.name,2))).sent,0);
  await kvSetJson(forUser(env,888),"watch_filters",[f,other]);
  assert.equal((await collect(env,batch(name,3),NOW+5000)).sent,1);
  await collect(env,batch(other.name,null),NOW+7000);
  assert.equal((await collect(env,batch(other.name,4),NOW+9000)).sent,2);
  assert.equal((await collect(env,batch(other.name,4),NOW+10000)).sent,0);
});

test("Portals free-plan refusal pauses polling without suppressing Telegram or exposing stale floors",async()=>{
  const {scan}=await import("../src/scan.js");
  const env=setup();
  const original=globalThis.fetch;
  let calls=0;
  globalThis.fetch=async (url,init)=>{
    if(!String(url).startsWith("https://portal-market.com/partners"))return original(url,init);
    calls++;
    assert.equal(init.redirect,"error");
    return Response.json({code:"PARTNER_FREE_PLAN_CONDITIONS"},{status:403});
  };
  await kvSetJson(env,"floors",{map:{plushpepe:75}});
  for(const time of [NOW,NOW+60000]){
    const result=await scan(env,time);
    assert.equal(result.portalsPaused,true);
    assert.equal(result.error,null);
  }
  assert.equal(calls,1);
  const state=await read(env);
  assert.equal(state.portals,false);
  const cols=await (await miniApp(request(env,OWNER,undefined,NOW,"/api/collections"),env,NOW)).json();
  assert.equal(cols.collections.find(c=>c.name===name).floor,null);
  const add=market=>write(env,OWNER,{action:"add",revision:state.revision,filter:{...base,market}});
  assert.equal((await add("portals")).status,400);
  assert.equal((await add("telegram")).status,200);
  assert.deepEqual((await collect(env,{action:"collections"})).collections,[name]);
  mockNetwork();
  assert.equal((await scan(env,NOW+16*60e3)).error,null);
  assert.equal((await read(env)).portals,true);
});

test("cold start without a Portals key learns Telegram collections and traits",async()=>{
  const env=setup();
  delete env.PORTALS_API_KEY;
  env.CATALOG={collections:[]};
  const {scan}=await import("../src/scan.js");
  assert.equal((await scan(env,NOW)).portalsPaused,true);
  await collect(env,{action:"collections",catalog:["Toy Bear",name]});
  assert.ok((await read(env)).names.includes("Toy Bear"));
  await collect(env,{action:"snapshot",collection:name,rows:[{slug:"PlushPepe-123",collection:name,stars:50,model:"Gold"}]});
  const traits=await (await miniApp(request(env,OWNER,undefined,NOW,"/api/watch?traits=Plush%20Pepe"),env,NOW)).json();
  assert.ok(traits.model.includes("Gold"));
});

test("Mini App pages restrict resource access and unauthenticated writes fail", async()=>{
  const env=setup();
  for(const path of ["/app","/tariff","/deal"]){
    const res=await worker.fetch(new Request("https://example.org"+path),env);
    assert.match(res.headers.get("content-security-policy"),/object-src 'none'/);
    assert.equal(res.headers.get("referrer-policy"),"no-referrer");
  }
  for(const path of ["/api/watch","/api/nft/add","/api/nft/wipe"]){
    const res=await worker.fetch(new Request("https://example.org"+path,{method:"POST",body:"{}"}),env);
    assert.equal(res.status,401);
  }
});

test("Telegram discount works without Portals, ignores stale, targeted and recent-only prices",async()=>{
  const env=setup();
  delete env.PORTALS_API_KEY;
  const net=mockNetwork();
  const collection="Pet Snake";
  const revision=(await read(env)).revision;
  const add=discount=>write(env,OWNER,{action:"add",revision,filter:{market:"telegram",name:collection,discount}});
  for(const d of [0,100,-1,1.5,true,"invalid"])assert.equal((await add(d)).status,400);
  assert.equal((await add("20")).status,200);
  assert.deepEqual((await collect(env,{action:"collections"})).discounts,[collection]);
  const lot=(id,stars)=>({collection,slug:"PetSnake-"+id,stars,floor_sample:true});
  let t=NOW;
  const send=async(...rows)=>(await collect(env,{action:"snapshot",collection,rows},t+=60000)).sent;
  assert.equal(await send(lot(1,500),lot(2,700)),0);
  assert.equal(await send(lot(3,401),lot(1,500)),0);
  assert.equal(await send(lot(4,100)),0);
  assert.equal(await send(lot(5,300),lot(6,300)),0);
  assert.equal(await send(lot(7,300),{...lot(8,900),floor_sample:false}),0);
  assert.equal(await send(lot(9,300),{...lot(10,900),targeted:true}),0);
  assert.equal(await send(lot(1,500),lot(11,400)),1);
  assert.equal(await send(lot(1,500),lot(11,400)),0);
  const card=net.sent().at(-1).payload.text;
  assert.match(card,/20%/);assert.match(card,/500 ⭐/);assert.match(card,/400 ⭐/);
  assert.doesNotMatch(card,/Portals|GRAM/);
});

test("chat editor saves a custom Stars discount, keeps other markets separate",async()=>{
  const {onText,telegramFilter}=await import("../src/watch.js");
  const env=setup();
  await kvSetJson(env,"watch_draft",{market:"telegram",name:"Pet Snake"});
  assert.match((await onCallback(env,"wf:disc"))[0],/процент/);
  await onCallback(env,"wf:percent");
  await onText(env,"17%",Date.now());
  await onCallback(env,"wf:save");
  const [f]=await filters(env);
  assert.equal(f.discount,17);
  assert.ok(telegramFilter(f));
  assert.ok(!telegramFilter({...f,market:"any"}));
  assert.ok(matches({market:"telegram",name:f.name,price:83,otherFloor:100},f));
  assert.ok(!matches({market:"telegram",name:f.name,price:84,otherFloor:100},f));
});
