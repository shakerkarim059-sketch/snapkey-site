"use client";
import {useState} from 'react';
import {CARD_TEMPLATE_OPTIONS,cardTemplate,previewCardUrl} from '../../lib/snapkey-templates.mjs';
import styles from './CardTemplatePicker.module.css';
export default function CardTemplatePicker({selected,onSelect,title,onTitle,date,onDate}){
 const selection=cardTemplate(selected);
 const [filter,setFilter]=useState('Alle');
 const [side,setSide]=useState('front');
 const shown=filter==='Alle'?CARD_TEMPLATE_OPTIONS:CARD_TEMPLATE_OPTIONS.filter(t=>t.collection===filter);
 return <div className={styles.picker}>
  <div className={styles.heading}><h3>Dein Design, deine Erinnerungen</h3><p>20 echte Kartenvorlagen. Wähle eine Stilrichtung und sieh deinen eigenen Aufdruck sofort.</p></div>
  <div className={styles.controls}><label>Aufdruck <input value={title} onChange={e=>onTitle(e.target.value.slice(0,60))} placeholder="z. B. Mara & Felix" maxLength={60}/></label><label>Datum (optional)<input type="date" value={date||''} onChange={e=>onDate(e.target.value)}/></label></div>
  <div className={styles.filters} aria-label="Kollektion">{['Alle','Signature','Minimal'].map(f=><button type="button" key={f} onClick={()=>setFilter(f)} aria-pressed={f===filter}>{f}</button>)}</div>
  <p className={styles.swipeHint}>Nach rechts wischen, um alle Designs zu sehen ({shown.length}).</p>
  <div className={styles.grid} aria-label="Kartendesigns">{shown.map(t=><button type="button" key={t.id} className={styles.tile} aria-pressed={selected===t.id} onClick={()=>{onSelect(t.id);setSide('front')}}>
   <img alt={`Kartendesign ${t.name}`} src={previewCardUrl(t.templateId,'front',title,date)} loading="lazy" width="170" height="270"/>
   <strong>{t.name}</strong><small>{t.occasion}</small>
  </button>)}</div>
  {selection&&<div className={styles.preview}>
   <div><h4>{selection.name}</h4><p>Deine persönliche Gestaltung in der Vorschau.</p><div className={styles.filters} aria-label="Kartenseite"><button type="button" aria-pressed={side==='front'} onClick={()=>setSide('front')}>Vorderseite</button><button type="button" aria-pressed={side==='back'} onClick={()=>setSide('back')}>Rückseite</button></div><p className={styles.hint}>{selection.photoSlot?'Das KI-generierte Paarfoto ist nur ein Beispiel und wird nicht auf deine Karte gedruckt. Über „Bildvorschlag hochladen“ kannst du uns dein eigenes Foto privat zur Gestaltung übermitteln. ':''}Der QR-Code wird für dein tatsächliches Album erstellt. Dies ist eine Gestaltungsvorschau, noch keine Druckfreigabe.</p></div>
   <img className={styles.big} alt={`${side==='front'?'Vorderseite':'Rückseite'} ${selection.name}`} src={previewCardUrl(selection.templateId,side,title,date)} width="340" height="540"/>
  </div>}
 </div>
}
