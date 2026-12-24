import test from "node:test";
import assert from "node:assert/strict";
import {handleWishes,DEADLINE} from "../lib/wishes.mjs";
test("private wishes before midnight; unlimited count; idempotent retry; paginated reveal",async()=>{
 const map=new Map();let reads=0,now=DEADLINE-1000;
 const store={
   list:async()=>({blobs:[...map.keys()].map(key=>({key}))}),
   get:async(key)=>{reads++;return map.get(key)},
   setJSON:async(key,value,opt)=>{if(!opt.onlyIfNew||!map.has(key))map.set(key,value)}
 };
 const request=async(method,body,query="")=>handleWishes(new Request("https://example.netlify.app/api/wishes"+query,{method,headers:{"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})}),store,()=>now);
 for(let i=0;i<35;i++){
   const r=await request("POST",{id:"member-test-"+i,name:"Member "+i,message:"Secret wish",consent:true});
   const b=await r.json();assert.equal(r.status,201);assert.equal(b.count,i+1);assert.equal(b.revealed,false);assert.equal("wishes" in b,false);
 }
 assert.equal(reads,0);
 const dup=await (await request("POST",{id:"member-test-0",name:"Member 0",message:"Secret wish",consent:true})).json();
 assert.equal(dup.count,35);
 now=DEADLINE;
 const p1=await (await request("GET")).json();assert.equal(p1.revealed,true);assert.equal(p1.wishes.length,30);assert.equal(p1.nextPage,1);
 const p2=await (await request("GET",null,"?page=1")).json();assert.equal(p2.wishes.length,5);assert.equal(p2.nextPage,null);
 const cached=await (await request("GET",null,"?known=35")).json();assert.equal("wishes" in cached,false);assert.equal(reads,35);
});
