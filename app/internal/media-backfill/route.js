import {createClient} from '@supabase/supabase-js';
import {getAccess} from '../../../lib/access-control.mjs';
import {parseBackfillScope,mayBackfill,runBackfill} from '../../../lib/photo-preview-backfill.mjs';
import {isPreviewable,validPreviewPath,ensurePhotoPreview,thumbnailsEnabled} from '../../../lib/photo-preview.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=120;
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'};
function text(message,status=400){return new Response(message,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})}
function context(req){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL||'', scope=parseBackfillScope(process.env.SNAPKEY_BACKFILL_SCOPE,url);
  if(!scope||!thumbnailsEnabled()||!process.env.SUPABASE_SERVICE_ROLE_KEY)return null;
  if(!mayBackfill(getAccess(req),scope,process.env.VERCEL_ENV))return null;
  return {scope,db:createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})};
}
function show(r){const disabled=r.missing===0||r.failed>0;return new Response(`<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Snapkey sichere Vorschau-Konvertierung</title><style>body{font:18px system-ui;margin:32px;max-width:560px;color:#183025}button{padding:14px 20px;font:inherit;background:#173c30;color:#fff;border:0;border-radius:10px}button:disabled{opacity:.5}p{line-height:1.55}</style><h1>Private Foto-Vorschauen</h1><p>Nur ausdrücklich freigegebene, geschützte Alben. Originaldateien bleiben unverändert.</p><p>Bestand: <strong>${r.known}</strong><br>Vorschauen vorhanden: <strong>${r.existing}</strong><br>Fehlende Vorschauen: <strong>${r.missing}</strong><br>In dieser Runde erstellt: <strong>${r.created}</strong><br>Fehler: <strong>${r.failed}</strong></p><p>${r.failed?'Angehalten: Bitte Fehler vor einem weiteren Lauf prüfen.':r.missing===0?'Fertig.':'Pro Runde werden höchstens '+r.batchLimit+' private Vorschaubilder erzeugt.'}</p><form method="post"><input type="hidden" name="action" value="backfill"><button ${disabled?'disabled':''}>Nächste Runde erstellen</button></form><p><a href="/internal/media-backfill">Nur Bestand prüfen</a></p></html>`,{headers,status:r.failed?500:200});}
const helpers={isPreviewable,validPreviewPath,ensurePhotoPreview};
export async function GET(req){
 const c=context(req);if(!c)return text('Nicht freigeschaltet oder nicht autorisiert.',403);
 try{return show(await runBackfill(c.db,c.scope,helpers))}catch{return text('Bestandsprüfung fehlgeschlagen. Keine Änderungen durchgeführt.',409)}
}
export async function POST(req){
 const c=context(req);if(!c)return text('Nicht freigeschaltet oder nicht autorisiert.',403);
 if(req.headers.get('origin')!==new URL(req.url).origin||!(req.headers.get('content-type')||'').startsWith('application/x-www-form-urlencoded'))return text('Ungültige Anfrage.',403);
 try{const form=await req.formData();if(form.get('action')!=='backfill')return text('Ungültige Anfrage.',400);return show(await runBackfill(c.db,c.scope,helpers,true))}catch{return text('Bestandsprüfung fehlgeschlagen; gestoppt.',409)}
}
