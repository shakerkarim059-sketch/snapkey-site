import {businessProfile} from "../../lib/business-profile.mjs";
import Link from "next/link";
export const dynamic="force-dynamic";
export default function Impressum() {
 const b=businessProfile();
 return <main className="min-h-screen bg-stone-50 px-6 py-12"><div className="mx-auto max-w-2xl">
 <h1 className="text-3xl font-semibold mb-6">Impressum</h1>
 <p className="text-zinc-700 leading-7">Angaben gemäß § 5 DDG</p>
 {b.configured?<div className="mt-4 text-zinc-700 leading-7"><p>{b.name}</p><p>{b.street}</p><p>{b.city}</p><p>{b.country}</p><p>E-Mail: <a href={"mailto:"+b.email}>{b.email}</a></p>{b.phoneConfigured&&<p>Telefon: <a href={b.phoneHref}>{b.phone}</a></p>}<p>Wirtschafts- oder Umsatzsteuer-Identifikationsnummer: {b.taxId}</p></div>:<p className="mt-4">Die Anbieterangaben sind noch nicht vollständig hinterlegt.</p>}
 <p className="mt-6"><Link href="/datenschutz">Datenschutzerklärung</Link> · <Link href="/widerruf">Vertrag widerrufen</Link></p>
 </div></main>;
}
