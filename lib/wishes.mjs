export const DEADLINE = new Date("2026-12-25T00:00:00+05:30").getTime();
export const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{
  "content-type":"application/json; charset=utf-8","cache-control":"no-store, private",
  "x-content-type-options":"nosniff","referrer-policy":"no-referrer"
}});
const PREFIX="wish-";
const PAGE_SIZE=30;

async function publicState(store,url,now) {
  const {blobs}=await store.list({prefix:PREFIX});
  const count=blobs.length;
  const revealed=now>=DEADLINE;
  const state={count,revealed,serverTime:now,deadline:DEADLINE};
  // Before midnight no wish payload is read or sent, only the number of keys.
  if(!revealed) return state;
  const known=url.searchParams.has("known")?Number(url.searchParams.get("known")):-1;
  if(!url.searchParams.has("page")&&known===count) return state;
  const page=Math.max(0,Math.floor(Number(url.searchParams.get("page"))||0));
  const ordered=blobs.map(b=>b.key).sort();
  const pageKeys=ordered.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE);
  const wishes=[];
  // Small parallel batches keep responses bounded; the frontend loads every page.
  for(let i=0;i<pageKeys.length;i+=6){
    const batch=await Promise.all(pageKeys.slice(i,i+6).map(key=>store.get(key,{type:"json",consistency:"strong"})));
    wishes.push(...batch.filter(Boolean));
  }
  return {...state,wishes,nextPage:(page+1)*PAGE_SIZE<count?page+1:null};
}

export async function handleWishes(req,store,clock=Date.now){
 const url=new URL(req.url);
 if(req.method!=="GET"&&req.method!=="POST")return json({error:"Method not allowed"},405);
 try{
   if(req.method==="GET")return json(await publicState(store,url,clock()));
   if(req.headers.get("origin")&&req.headers.get("origin")!==url.origin)return json({error:"Invalid origin"},403);
   if(!req.headers.get("content-type")?.startsWith("application/json"))return json({error:"Expected JSON"},415);
   if(Number(req.headers.get("content-length")||0)>100000)return json({error:"Photo is too large"},413);
   const raw=await req.text();if(raw.length>100000)return json({error:"Photo is too large"},413);
   let p;try{p=JSON.parse(raw)}catch{return json({error:"Invalid message"},400)}
   if(!p||typeof p!=="object")return json({error:"Invalid message"},400);
   const id=typeof p.id==="string"?p.id:"",name=typeof p.name==="string"?p.name.trim():"",message=typeof p.message==="string"?p.message.trim():"",avatar=typeof p.avatar==="string"?p.avatar:"";
   if(!/^[a-zA-Z0-9-]{10,80}$/.test(id)||!name||name.length>40||!message||message.length>500)return json({error:"Please enter a valid name and wish."},400);
   if(p.consent!==true)return json({error:"Please confirm that your wish and optional photo can be revealed at midnight."},400);
   if(avatar&&(avatar.length>80000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(avatar)))return json({error:"Invalid avatar"},400);
   // One private blob per idempotent submission, with no shared JSON overwrite race.
   await store.setJSON(PREFIX+id,{id,name,message,avatar,createdAt:new Date(clock()).toISOString()},{onlyIfNew:true});
   return json(await publicState(store,url,clock()),201);
 }catch(error){console.error("Wish API error:",error?.message);return json({error:"The shared tree is temporarily unavailable. Please try again."},503)}
}
