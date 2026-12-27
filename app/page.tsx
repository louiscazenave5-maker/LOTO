'use client'
import {useEffect,useState} from 'react'
import {Ticket,Grid2X2,Trophy,Shuffle,RotateCcw,UserRound,Phone,Star,Check,LockKeyhole,Hash,Search} from 'lucide-react'
const range=(n:number)=>Array.from({length:n},(_,i)=>i+1)
const empty=():number[][]=>[[],[]]
const num=(n:number)=>'#'+String(n).padStart(3,'0')
function random(){
 return [50,12].map((n,i)=>{
 const pool=range(n),a=[]
 while(a.length<(i?2:5)){
 const x=crypto.getRandomValues(new Uint32Array(1))[0]
 if(x<Math.floor(4294967296/pool.length)*pool.length)a.push(pool.splice(x%pool.length,1)[0])
 }
 return a.sort((a,b)=>a-b)
 })
}
function Balls({p}:{p:number[][]}){return <div className="balls">{p.map((a,i)=>range(i?2:5).map(j=><b className={(i?'star ':'')+(a[j-1]?'on':'')} key={i+'-'+j}>{a[j-1]||'·'}</b>))}</div>}
export default function Home(){
 const [tab,T]=useState(0),[p,P]=useState(empty),[name,N]=useState(''),[phone,F]=useState(''),[data,D]=useState<any>(null),[busy,B]=useState(false),[msg,M]=useState(''),[query,Q]=useState(''),[history,H]=useState(0),[confirm,C]=useState(false)
 const [password,setPassword]=useState('')
 async function session(action:string){
  B(true);M('')
  try{
   const r=await fetch('/api/loto',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,password})})
   if(r.status===401){M('Mot de passe incorrect.');return}
   if(r.status===503){M('Configure DATABASE_URL et LTD_PASSWORD (16 caractères minimum) dans Vercel, puis redéploie.');return}
   if(!r.ok)throw Error()
   setPassword('')
   if(action==='logout'){location.reload();return}
   await refresh()
  }catch{M('Connexion impossible. Vérifie la configuration PostgreSQL.')}finally{B(false)}
 }
 async function refresh(){
 const r=await fetch('/api/loto',{cache:'no-store'})
 if(r.status===401){D(null);return}
 if(r.status===503){M('Configure DATABASE_URL et LTD_PASSWORD (16 caractères minimum) dans Vercel, puis redéploie.');return}
 if(!r.ok)throw Error()
 D(await r.json())
 }
 useEffect(()=>{refresh().catch(()=>M('Connexion impossible. Recharge la page.'))},[])
 const draws=data?.draws||[],round=(draws[0]?.round||0)+1, tickets=data?.tickets||[],active=tickets.filter((t:any)=>t.round===round),draw=tab===2,complete=p[0].length===5&&p[1].length===2
 function change(i:number){if(i===tab||busy)return;T(i);P(empty());Q('');M('');C(false);H(0);refresh().catch(()=>M('Actualisation impossible.'))}
 function pick(i:number,x:number){M('');P(prev=>prev.map((a,k)=>i!==k?a:a.includes(x)?a.filter(y=>y!==x):a.length<(i?2:5)?[...a,x].sort((a,b)=>a-b):a))}
 async function save(){
 if(busy||!data||!complete)return
 if(draw&&!confirm){C(true);return}
 B(true);M('')
 try{
 const r=await fetch('/api/loto',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,phone,id:crypto.randomUUID(),round,picks:p,action:draw?'draw':'add'})})
 C(false)
 if(r.status===401){D(null);M("Session expirée. Reconnecte-toi.");return}
 if(r.ok){P(empty());N('');F('');if(draw){H(round);T(3)}else M('Grille enregistrée pour '+name.trim()+' !')}
 else M('Opération refusée. Vérifie le tirage en cours.')
 await refresh()
 }catch{M('Connexion interrompue. Vérifie les grilles et résultats avant de réessayer.')}finally{B(false)}
 }
 const result=draws.find((d:any)=>d.round===history)||draws[0],winning=result&&JSON.parse(result.picks)
 const rows=tickets.filter((t:any)=>t.round===(tab===1?round:result?.round)).map((t:any)=>{
 const a=JSON.parse(t.picks),hits=a.map((v:number[],i:number)=>v.filter(x=>winning?.[i].includes(x)).length)
 return {...t,a,hits,score:hits[0]*3+hits[1]}
 }).sort((a:any,b:any)=>tab===1?0:b.score-a.score)
 const winners=rows.filter((t:any)=>t.score===17)
 if(!data)return <main style={{maxWidth:440,paddingTop:'12vh'}}><article><strong><em>LTD</em> LOTO</strong><h2 style={{marginTop:26}}>Espace employés</h2><form onSubmit={e=>{e.preventDefault();session('login')}}><label>Mot de passe LTD<div className="input"><LockKeyhole/><input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></div></label>{msg&&<p role="status">{msg}</p>}<button disabled={busy} className="save">Se connecter</button></form></article></main>
 return <><header><nav><strong><em>LTD</em> LOTO</strong>{['Nouvelle grille','Grilles','Tirage','Résultats'].map((l,i)=>{const Icon=[Grid2X2,Ticket,Shuffle,Trophy][i];return <button key={i} className={tab===i?'current':''} onClick={()=>change(i)}><Icon/>{l}</button>})}</nav></header>
 <main><section className="banner"><div><small>LTD GASOLINE &nbsp; / &nbsp; LITTLE SEOUL</small><h1>Tirage {num(round)}</h1><div className="meta"><span>● &nbsp;Inscriptions ouvertes</span><Ticket/>{active.length} grille{active.length===1?'':'s'}</div></div>
 <div className="art" aria-hidden>{range(26).map(i=><i key={i} style={{left:(i*37%100)+'%',top:(i*29%100)+'%',transform:'rotate('+i*43+'deg)'}}/>)}<b>23</b><b>7</b><b>14</b><u>★</u><u>★</u></div></section>
 {msg&&<p role="status">{msg}</p>}
 {tab===0||draw?<div className="layout"><article>
 <div className="line"><h2>{draw?'Combinaison gagnante':'Compose ta grille'}</h2><div className="line"><button className="flash" onClick={()=>{P(random());M('')}}><Shuffle/>{draw?'Aléatoire':'Flash'}</button><button className="reset" title="Effacer la sélection" onClick={()=>P(empty())}><RotateCcw/></button></div></div>
 {[0,1].map(i=><div key={i} className={'part p'+i}><h3>{i?<Star/>:<Hash/>}Choisis {i?'2 étoiles':'5 numéros'}<span>{p[i].length} / {i?2:5}</span></h3><div className="grid">{range(i?12:50).map(x=><button key={x} className={i?'star':''} aria-label={(i?'Étoile ':'Numéro ')+x} aria-pressed={p[i].includes(x)} onClick={()=>pick(i,x)}>{x}</button>)}</div></div>)}
 </article><aside><h2>{draw?<Trophy/>:<Ticket/>}{draw?'Valider le tirage':'Ton ticket'}</h2>
 {!draw?<><label>Nom du joueur RP<div className="input"><UserRound/><input maxLength={60} value={name} onChange={e=>N(e.target.value)} placeholder="Prénom Nom"/></div></label><label>Téléphone RP<div className="input"><Phone/><input type="tel" autoComplete="off" maxLength={26} placeholder="555-0123" value={phone} onChange={e=>F(e.target.value.replace(/[^0-9+(). -]/g,''))}/></div></label></>:<p>{active.length? 'Saisis les boules tirées ou utilise le tirage aléatoire. La validation clôture les inscriptions.':'Enregistre au moins une grille pour lancer le tirage.'}</p>}
 <div className="tear"/><h4>{draw?'Numéros gagnants':'Ta sélection'}</h4><Balls p={p}/>
 <button className="save" disabled={busy||!complete||!data||(draw?!active.length:(!name.trim()||!/[0-9]/.test(phone)))} onClick={save}><Check/>{busy?'Enregistrement…':draw?'Clôturer le tirage':'Enregistrer la grille'}</button>
 <div className="barcode"/><small>LTD • LITTLE SEOUL • {num(round)}</small></aside></div>:
 <article><div className="line"><h2>{tab===1?'Grilles enregistrées':'Résultats'}</h2>{tab===3&&result&&<select value={result.round} onChange={e=>H(+e.target.value)}>{draws.map((d:any)=><option key={d.round} value={d.round}>Tirage {num(d.round)} · {new Date(d.created).toLocaleDateString('fr-FR')}</option>)}</select>}</div>
 {tab===3&&result&&<section className="result"><Balls p={winning}/><h3><Trophy/>{winners.length?'Jackpot • '+winners.map((t:any)=>(t.name+' ('+(t.phone||'sans numéro')+')')).join(', '):'Aucun gagnant du jackpot'}</h3>5 numéros et 2 étoiles pour remporter le jackpot.</section>}
 {!rows.length?<p>{tab===1?'Aucune grille enregistrée pour ce tirage.':'Aucun tirage terminé.'}</p>:<><div className="input"><Search/><input placeholder="Nom ou téléphone RP" value={query} onChange={e=>Q(e.target.value)}/></div>
 {rows.filter((t:any)=>t.name.toLowerCase().includes(query.toLowerCase())||(/\d/.test(query)&&(t.phone||'').replace(/\D/g,'').includes(query.replace(/\D/g,'')))).map((t:any)=><div className="row" key={t.id}><div><b>{t.name}</b><div style={{marginTop:5}}>{t.phone}</div><small>Ticket {t.id.slice(0,8).toUpperCase()}</small></div><Balls p={t.a}/>{tab===3&&<b>{t.score===17?'🏆 Jackpot':t.hits[0]+' / 5 + '+t.hits[1]+' / 2 ★'}</b>}</div>)}</>}</article>}
 <footer><LockKeyhole/> Espace LTD • Little Seoul <button disabled={busy} onClick={()=>session("logout")}>Déconnexion</button></footer></main>
 {confirm&&<div className="overlay"><article role="dialog"><h2>Clôturer le tirage {num(round)} ?</h2><Balls p={p}/><p>Ce résultat sera définitif. Le prochain tirage ouvrira automatiquement.</p><button className="save" disabled={busy} onClick={save}>Confirmer le résultat</button><button className="reset" disabled={busy} onClick={()=>C(false)}>Annuler</button></article></div>}</>
}
