"use client";
import {useState,useRef} from "react";
import Link from "next/link";
function asText(r){return ["Snapkey – Eingangsbestätigung Widerruf","Vorgang: "+r.id,"Name: "+r.name,"E-Mail: "+r.email,"Vertrag bzw. Vertragsteil: "+r.reference,r.declaration,"Eingang: "+new Date(r.receivedAt).toLocaleString("de-DE",{timeZone:"Europe/Berlin",timeZoneName:"short"}),"Diese Bestätigung bestätigt den Eingang, nicht die rechtliche Bewertung."].join("\n")}
export default function WithdrawalPage(){
 const [name,setName]=useState(""),[email,setEmail]=useState(""),[reference,setReference]=useState(""),[pending,setPending]=useState(false),[error,setError]=useState(""),[result,setResult]=useState(null);
 const previous=useRef(null);
 async function submit(event){
  event.preventDefault();if(pending)return;
  setPending(true);setError("");
  const input={name,email,reference,confirm:true};
  if(!previous.current||JSON.stringify(previous.current.input)!==JSON.stringify(input))previous.current={id:crypto.randomUUID(),input};
  try{
   const response=await fetch("/api/withdrawal",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...input,id:previous.current.id})});
   const data=await response.json();if(!response.ok)throw Error(data.error||"Bitte erneut versuchen.");
   setResult(data);
  }catch(err){setError(err.message||"Bitte erneut versuchen.")}finally{setPending(false)}
 }
 function download(){const url=URL.createObjectURL(new Blob([asText(result.receipt)],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="Snapkey-Widerruf-"+result.receipt.id+".txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <main className="min-h-screen bg-stone-50 px-5 py-12 text-zinc-900"><div className="mx-auto max-w-xl rounded-2xl border bg-white p-6 sm:p-8">
 <h1 className="text-3xl font-semibold">Vertrag widerrufen</h1>
 {!result?<><p className="mt-4">Gib an, welchen Vertrag oder Vertragsteil du widerrufen möchtest. Ein Grund und ein Login sind nicht erforderlich.</p>
 <form onSubmit={submit} className="mt-6 grid gap-4">
 <label className="grid gap-1 font-medium">Name<input required autoComplete="name" maxLength={150} value={name} onChange={e=>setName(e.target.value)} className="rounded-lg border p-3"/></label>
 <label className="grid gap-1 font-medium">E-Mail für die Eingangsbestätigung<input required type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} className="rounded-lg border p-3"/></label>
 <label className="grid gap-1 font-medium">Vertrag oder Vertragsteil (z. B. Bestellnummer, Albumname und Bestelldatum)<textarea required maxLength={500} value={reference} onChange={e=>setReference(e.target.value)} className="rounded-lg border p-3" rows={3}/></label>
 <p>Hiermit widerrufe ich den angegebenen Vertrag bzw. Vertragsteil.</p>
 <button disabled={pending} className="rounded-xl bg-zinc-900 px-4 py-4 font-semibold text-white" type="submit">{pending?"Wird übermittelt…":"Widerruf bestätigen"}</button>
 </form></>:<div role="status" className="mt-5 grid gap-3"><h2 className="text-xl font-semibold">Dein Widerruf ist eingegangen.</h2><p>Vorgang: {result.receipt.id}</p><p>Eingang: {new Date(result.receipt.receivedAt).toLocaleString("de-DE",{timeZone:"Europe/Berlin",timeZoneName:"short"})}</p><p>Diese Bestätigung weist den Eingang nach, nicht die rechtliche Bewertung.</p><button onClick={download} className="rounded-xl border px-4 py-3">Eingangsbestätigung herunterladen</button>{result.confirmationSent?<p>Die Eingangsbestätigung wurde per E-Mail versendet.</p>:<p>Die Bestätigung per E-Mail konnte noch nicht bestätigt werden. Dein Widerruf ist gespeichert; du kannst die Bestätigung herunterladen.</p>}{result.deliveryPending&&<button disabled={pending} onClick={submit} className="rounded-xl border px-4 py-3">E-Mail-Bestätigung erneut versuchen</button>}</div>}
 {error&&<p role="alert" className="mt-3 text-red-700">{error}</p>}
 <p className="mt-8 text-sm"><Link href="/impressum" className="underline">Kontakt</Link> · <Link href="/datenschutz" className="underline">Datenschutz</Link> · <Link href="/" className="underline">Zur Startseite</Link></p>
 </div></main>
}
