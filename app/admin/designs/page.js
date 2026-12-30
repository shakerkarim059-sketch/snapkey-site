"use client";
import {useEffect,useState} from "react";
export default function DesignReferences(){
 const [orders,setOrders]=useState([]),[status,setStatus]=useState("Designs werden geladen …");
 useEffect(()=>{fetch("/api/admin-snapkey-designs",{cache:"no-store"}).then(async response=>{
   const data=await response.json();if(!response.ok)throw Error(data.error);
   setOrders(data.orders);setStatus(data.orders.length?"":"Keine bezahlten Bestellungen mit Referenzbild vorhanden.");
 }).catch(error=>setStatus(error.message))},[]);
 return <main style={{maxWidth:900,padding:"24px",margin:"auto"}}><a href="/admin">← Admin</a><h1>Private Design-Referenzen</h1><p>{status}</p>
 {orders.map(order=><article key={order.id} style={{padding:16,border:"1px solid #ddd",marginBottom:12,borderRadius:8}}>
 <strong>{order.design_variant}</strong><p>{order.quantity} × {order.key_type} · {new Date(order.created_at).toLocaleDateString("de-DE")}</p>
 <p>Bestellnummer: {order.id}</p><a href={"/api/admin-snapkey-designs?id="+encodeURIComponent(order.id)}>Referenzbild herunterladen</a></article>)}</main>;
}
