import test from 'node:test';
import assert from 'node:assert/strict';
import {refreshSales,cutoff} from './live.mjs';

test('a repeated action counts once, including a replayed cursor boundary',async()=>{
  const now=Date.now(),at=new Date(now-3000).toISOString(),later=new Date(now-1500).toISOString();
  const sale={type:'purchase',created_at:at,amount:'4.25',nft:{id:'fixture',name:'Collection'}};
  const state=new Map(),kv={get:async k=>JSON.parse(state.get(k)||'null'),put:async(k,v)=>state.set(k,v)};
  const original=globalThis.fetch;
  try{
    let next=at;
    globalThis.fetch=async()=>Response.json({actions:[sale,sale],next});
    const env={PUBLIC_CACHE:kv,PORTALS_API_KEY:'local-test'};
    await refreshSales(env,now);next=later;await refreshSales(env,now);
    const s=await kv.get('sales');assert.deepEqual(Object.values(s.days.Collection)[0].slice(1,3),[1,4.25]);
    assert.equal(Date.parse(s.gaps[0][0]),cutoff);
    const prior=state.get('sales');globalThis.fetch=async()=>new Response(null,{status:503});
    await assert.rejects(refreshSales(env,now));assert.equal(state.get('sales'),prior);
  }finally{globalThis.fetch=original}
});
