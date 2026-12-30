"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
export default function AdminWithdrawals(){
 const [rows,setRows]=useState(null),[error,setError]=useState("");
 useEffect(()=>{fetch("/api/admin-withdrawals",{cache:"no-store"}).then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error);setRows(data.requests)}).catch(e=>setError(e.message))},[]);
 return <main className="min-h-screen bg-stone-50 px-5 py-10"><div className="mx-auto max-w-3xl"><Link href="/admin" className="underline">Zur Admin-Übersicht</Link><h1 className="text-3xl font-semibold my-5">Widerrufe prüfen</h1><p className="mb-5">Eingegangene Erklärungen müssen vor einer Erstattung oder Vertragsänderung individuell geprüft werden. Keine automatische Rückzahlung.</p>{error&&<p role="alert">{error}</p>}{rows===null?<p>Lädt…</p>:rows.length===0?<p>Keine Widerrufe eingegangen.</p>:rows.map(r=><article key={r.id} className="bg-white border rounded-xl p-4 mb-4"><h2 className="font-semibold">{r.customer_name}</h2><p>{r.customer_email}</p><p>{r.contract_reference}</p><p>{r.declaration}</p><p>{new Date(r.received_at).toLocaleString("de-DE",{timeZone:"Europe/Berlin"})} · {r.id}</p><p>E-Mail an Kunde: {r.confirmation_sent_at?"versendet":"ausstehend"} · Benachrichtigung: {r.owner_notified_at?"versendet":"ausstehend"}</p></article>)}</div></main>
}
