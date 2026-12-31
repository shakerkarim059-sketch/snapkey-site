import art from './snapkey-template-art.json' with { type: 'json' };
export const CARD_TEMPLATES = [...art.filter(t=>t.collection==='Signature'),...art.filter(t=>t.collection==='Minimal')].map(({id,name,occasion,collection,photoSlot})=>({id,name,occasion,collection,photoSlot}));
export const CARD_TEMPLATE_OPTIONS = CARD_TEMPLATES.map(t=>({...t,id:`card:${t.id}`,templateId:t.id,text:t.occasion}));
export const DEFAULT_CARD_TEMPLATE='card:botanical-signature';
export function isCardTemplate(value){return CARD_TEMPLATE_OPTIONS.some(t=>t.id===value)}
export function cardTemplate(value){return CARD_TEMPLATE_OPTIONS.find(t=>t.id===value)||null}
export function safeDesignTitle(value){return Array.from(String(value||'').trim().replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ')).slice(0,60).join('')}
export function formatDesignDate(value){return /^\d{4}-\d{2}-\d{2}$/.test(String(value||''))?String(value).split('-').reverse().join('.'):''}
const xml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function renderCardTemplate(id,side,title,date=''){
 const t=art.find(t=>t.id===id); if(!t||!['front','back'].includes(side))return null;
 const name=safeDesignTitle(title)||'Dein Event';
 let names=name.split(/\s+(?:&|\+)\s+/);
 if(names.length===1){const words=name.split(' ');if(words.length>1){let at=Math.ceil(words.length/2);names=[words.slice(0,at).join(' '),words.slice(at).join(' ')]}else names=[name,'']}
 const hasJoin=/\s(?:&|\+)\s/.test(name);
 const second=names.slice(1).join(' & ');
 const replacements={'TITLE':name,'FIRST':names[0],'SECOND':second,'JOIN':hasJoin?'&':'','DATE':formatDesignDate(date)};
 // Only replace literal text placeholders in our own art; never insert markup.
 let out=t[side].replace(/&amp; @@SECOND@@/g,hasJoin&&second?'&amp; @@SECOND@@':'@@SECOND@@');
 out=out.replace(/(<text\b[^>]*>)([^<]*@@(?:TITLE|FIRST|SECOND)@@[^<]*)(<\/text>)/g,(_match,open,content,end)=>{
  const key=content.match(/@@(TITLE|FIRST|SECOND)@@/)[1];const value=replacements[key];
  const font=Number(open.match(/font-size="([\d.]+)"/)?.[1]||30);const x=Number(open.match(/ x="([\d.]+)"/)?.[1]||170);
  const width=x<100?265:240; const count=Array.from(value).length; const size=Math.max(9,Math.min(font,width/Math.max(1,count*.64)));
  return open.replace(/font-size="[\d.]+"/,`font-size="${size.toFixed(2)}"`)+content+end;
 });
 return out.replace(/@@(TITLE|FIRST|SECOND|JOIN|DATE)@@/g,(_match,key)=>xml(replacements[key]));
}
export function previewCardUrl(id,side,title,date=''){const svg=renderCardTemplate(id,side,title,date);return svg?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg):''}
export function templateOrderDescription(value,title,date=''){
 const t=cardTemplate(value); if(!t)return null;
 return [t.photoSlot?'Eigenes Design':'Karten-Vorlage',`${t.collection} / ${t.name} [${t.templateId}]`,`Aufdruck: ${safeDesignTitle(title)||'Dein Event'}`,formatDesignDate(date)?`Datum: ${formatDesignDate(date)}`:'Datum: nicht aufdrucken'].join(' | ');
}
