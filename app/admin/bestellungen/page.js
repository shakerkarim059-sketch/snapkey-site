"use client";
import {useEffect,useState} from "react";
const labels={snapkey:"Snapkey-Produkte",photo:"Fotoabzüge",extension:"Albumverlängerung"};
export default function OrderTasks(){
 const [orders,setOrders]=useState([]),[count,setCount]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function reload(){
  try{const res=await fetch("/api/admin-order-alerts",{cache:"no-store"}),data=await res.json();if(!res.ok)throw Error(data.error);setOrders(data.orders);setCount(data.count);setError("");}catch(e){setError(e.message);}
 }
 useEffect(()=>{reload()},[]);
 async function complete(order){
  if(busy||!window.confirm("Diese Bestellung wirklich als erledigt markieren? Die Erinnerung endet dann."))return;
  setBusy(true);setError("");
  try{const res=await fetch("/api/admin-order-alerts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:order.order_kind,id:order.order_id,done:true})});const data=await res.json();if(!res.ok)throw Error(data.error);await reload();}catch(e){setError(e.message)}finally{setBusy(false)}
 }
 return <main style={{maxWidth:800,margin:"auto",padding:24}}><a href="/admin">← Admin</a><h1>Offene Bestellungen {count!==null&&"("+count+")"}</h1>
 <p>Neue bezahlte Bestellungen erscheinen hier. Solange sie offen sind, erhältst du tägliche Erinnerungen. Der Status ändert keine Zahlung und löst keine Bestellung beim Lieferanten aus.</p>
 {error&&<p role="alert">{error}</p>}{count===null&&!error&&<p>Wird geladen …</p>}{count===0&&<p>Alles erledigt.</p>}
 {orders.map(order=><article key={order.order_kind+order.order_id} style={{padding:16,border:"1px solid #ddd",borderRadius:8,margin:"12px 0"}}><strong>{labels[order.order_kind]} · {(order.amount_cents/100).toLocaleString("de-DE",{style:"currency",currency:"EUR"})}</strong><p>Bestellnummer: {order.order_id}</p><p>{new Date(order.created_at).toLocaleString("de-DE")} · {order.admin_alert_sent_at?"Benachrichtigt":"Meldung ausstehend"}</p><p><a href={order.order_kind==="snapkey"?"/admin/designs":"/admin"}>Bestellung bearbeiten</a></p><button disabled={busy} onClick={()=>complete(order)}>Als erledigt markieren</button></article>)}
 {count>orders.length&&<p>Weitere offene Einträge werden nach Erledigung der ersten angezeigt.</p>}</main>
}
