import {Pool} from 'pg'
import {NextRequest,NextResponse} from 'next/server'
import {createHmac, timingSafeEqual, createHash} from 'node:crypto'
export const runtime='nodejs'
let pool:Pool|undefined
let initialized=false
function equal(a:string,b:string){
 const hash=(s:string)=>createHash('sha256').update(s).digest()
 return timingSafeEqual(hash(a),hash(b))
}
function reply(status:number,body:object={}){
 return NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
}
function valid(a:number[],n:number,m:number){
 return Array.isArray(a)&&a.length===n&&new Set(a).size===n&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=m)
}
async function handle(req:NextRequest){
 const secret=process.env.LTD_PASSWORD
 const connectionString=process.env.DATABASE_URL
 if(!secret||secret.length<16||!connectionString)return reply(503)
 const post=req.method==='POST'
 if(post&&req.headers.get('content-type')!=='application/json')return reply(400)
 const body=post?await req.json().catch(()=>null):{}
 if(!body)return reply(400)
 const sign=(exp:string)=>createHmac('sha256',secret).update('ltd:'+exp).digest('hex')
 if(body.action==='logout'){
  const r=reply(200);r.cookies.delete('ltd');return r
 }
 if(body.action==='login'){
  if(typeof body.password!=='string'||!equal(body.password,secret))return reply(401)
  const exp=String(Date.now()+28800000)
  const r=reply(200)
  r.cookies.set('ltd',exp+'.'+sign(exp),{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',maxAge:28800,path:'/'})
  return r
 }
 const [exp,mac]=(req.cookies.get('ltd')?.value||'').split('.')
 if(!mac||!(Number(exp)>Date.now())||!equal(mac,sign(exp)))return reply(401)
 const {action,picks,name,phone,round,id}=body
 if(post){
  if(!['add','draw'].includes(action)||!Number.isSafeInteger(round)||!Array.isArray(picks)||picks.length!==2||!valid(picks[0],5,50)||!valid(picks[1],2,12))return reply(400)
  if(action==='add'&&(!/^[0-9+(). -]{1,26}$/.test(phone)||typeof phone!=='string'||!/[0-9]/.test(phone)||typeof name!=='string'||!name.trim()||name.length>60||typeof id!=='string'||id.length!==36))return reply(400)
 }
 pool??=new Pool({connectionString,max:3,connectionTimeoutMillis:10000,idleTimeoutMillis:5000})
 const client=await pool.connect()
 try{
  await client.query('BEGIN')
  if(!initialized||post)await client.query('SELECT pg_advisory_xact_lock(30157883)')
  if(!initialized){
   await client.query('CREATE TABLE IF NOT EXISTS ltd_draws(round integer PRIMARY KEY,picks text NOT NULL,created bigint NOT NULL)')
   await client.query('CREATE TABLE IF NOT EXISTS ltd_tickets(id text PRIMARY KEY,round integer NOT NULL,name text NOT NULL,phone text NOT NULL,picks text NOT NULL,created bigint NOT NULL)')
  }
  let response
  if(!post){
   const {rows}=await client.query(`SELECT
    COALESCE((SELECT json_agg(t ORDER BY created DESC) FROM ltd_tickets t),'[]') AS tickets,
    COALESCE((SELECT json_agg(d ORDER BY round DESC) FROM ltd_draws d),'[]') AS draws`)
   response=reply(200,rows[0])
  }else{
   const {rows}=await client.query('SELECT COALESCE(MAX(round),0)+1 AS current_round FROM ltd_draws')
   if(round!==rows[0].current_round)response=reply(409)
   else{
    const result=action==='draw'
     ?await client.query('INSERT INTO ltd_draws SELECT $1::integer,$2::text,$3::bigint WHERE EXISTS (SELECT 1 FROM ltd_tickets WHERE round=$1)',[round,JSON.stringify(picks),Date.now()])
     :await client.query('INSERT INTO ltd_tickets VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',[id,round,name.trim(),phone.trim(),JSON.stringify(picks),Date.now()])
    response=reply(result.rowCount?201:409)
   }
  }
  await client.query('COMMIT')
  initialized=true
  return response
 }catch(err){
  await client.query('ROLLBACK').catch(()=>{})
  throw err
 }finally{client.release()}
}
async function route(req:NextRequest){
 try{return await handle(req)}catch{return reply(500)}
}
export {route as GET,route as POST}
