"use client";
import {useState} from 'react';
import CardTemplatePicker from '../components/CardTemplatePicker';
import {DEFAULT_CARD_TEMPLATE} from '../../lib/snapkey-templates.mjs';
// A standalone, non-ordering view containing no access to event, customer or payment data.
export default function DesignPreview(){
 const [design,setDesign]=useState(DEFAULT_CARD_TEMPLATE);const [title,setTitle]=useState('Mara & Felix');const [date,setDate]=useState('');
 return <main style={{maxWidth:1000,margin:'32px auto',padding:'0 16px 48px',background:'#fff'}}><h1>Snapkey Design-Vorschau</h1><p>Unverbindlich ausprobieren. Es wird kein Album erstellt und keine Bestellung ausgelöst.</p><CardTemplatePicker selected={design} onSelect={setDesign} title={title} onTitle={setTitle} date={date} onDate={setDate}/></main>;
}
