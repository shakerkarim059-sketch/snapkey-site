"use client";
import {SNAPKEY_TYPES} from "../../../lib/snapkey-pricing.mjs";
import {useEffect,useState} from "react";
export default function DesignReferences(){
 const [orders,setOrders]=useState([]),[status,setStatus]=useState("Designs werden geladen …"),[copied,setCopied]=useState(null);
 useEffect(()=>{fetch("/api/admin-snapkey-designs",{cache:"no-store"}).then(async response=>{
   const data=await response.json();if(!response.ok)throw Error(data.error);
   setOrders(data.orders);setStatus(data.orders.length?"":"Keine bezahlten Snapkey-Bestellungen vorhanden.");
 }).catch(error=>setStatus(error.message))},[]);
 return <main style={{maxWidth:900,padding:"24px",margin:"auto"}}><a href="/admin">← Admin</a><h1>Snapkey-Produktion &amp; private Design-Referenzen</h1>
 <p>Für NFC und QR-Code immer dieselbe Event-Adresse verwenden. Zugangscodes werden nicht an den Hersteller übermittelt. Für die Druckfreigabe bitte Größe, Kontrast, Antennenposition und Lesbarkeit am Muster prüfen.</p><p>{status}</p>
 {orders.map(order=><article key={order.id} style={{padding:16,border:"1px solid #ddd",marginBottom:12,borderRadius:8}}>
 <strong>{order.design_variant||"Snapkey"}</strong><p>{(order.items||[]).map(i=>`${i.quantity} × ${SNAPKEY_TYPES[i.keyType]?.name||i.keyType}`).join(" · ")||`${order.quantity} × ${order.key_type}`} · {new Date(order.created_at).toLocaleDateString("de-DE")}</p>
 <p>Bestellnummer: {order.id}</p>
 {order.nfcUrl&&<><label htmlFor={"nfc-"+order.id}>URL für QR und NFC ({order.quantity} Stück)</label>
 <input id={"nfc-"+order.id} readOnly value={order.nfcUrl} style={{width:"100%",boxSizing:"border-box",margin:"8px 0",fontSize:"16px"}}/>
 <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(order.nfcUrl);setCopied(order.id)}catch{setCopied(null)}}}>{copied===order.id?"Kopiert":"NFC-Link kopieren"}</button>
 <p><a href={"/api/admin-snapkey-designs?id="+encodeURIComponent(order.id)+"&format=qr"}>QR-Code als SVG herunterladen</a></p>
 {order.hasCardBack&&<p><a href={"/api/admin-snapkey-designs?id="+encodeURIComponent(order.id)+"&format=card-back"}>Kartenrückseite mit echtem QR-Code (Druckprüfung)</a></p>}</>}
 {order.hasReference&&<p><a href={"/api/admin-snapkey-designs?id="+encodeURIComponent(order.id)}>Privates Referenzbild herunterladen</a></p>}
 </article>)}</main>;
}
