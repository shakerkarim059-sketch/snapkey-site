// Canonical prices in integer euro cents; used by every Snapkey order surface.
export const EVENT_FEE_CENTS=2900;
export const SNAPKEY_TYPES=Object.freeze({
 basic:Object.freeze({name:"Snapkey Mini",price:190}),
 standard:Object.freeze({name:"Snapkey Card",price:290}),
 premium:Object.freeze({name:"Snapkey Wood",price:790})
});
export function shippingCents(raw=process.env.NEXT_PUBLIC_SNAPKEY_SHIPPING_CENTS){
 if(raw===undefined||raw==="")return 0; // synthetic tests, not approved for live sales
 return /^\d+$/.test(String(raw))&&Number(raw)<=100000?Number(raw):null;
}
export function snapkeyPrice(type,quantity,shipping=shippingCents()) {
 if(!Number.isSafeInteger(shipping)||shipping<0||!Object.hasOwn(SNAPKEY_TYPES,type)||!Number.isInteger(quantity)||quantity<1||quantity>10000)return null;
 const unit=SNAPKEY_TYPES[type].price;
 const subtotal=EVENT_FEE_CENTS+unit*quantity;
 return {unit,subtotal,shipping,total:subtotal+shipping};
}
export function euro(cents){return (cents/100).toLocaleString("de-DE",{minimumFractionDigits:2,maximumFractionDigits:2})+" €"}

// A cart contains at most one line per NFC product. Prices are server-owned.
export function snapkeyCartPrice(quantities,shipping=shippingCents()) {
 if(!Number.isSafeInteger(shipping)||shipping<0||!quantities||typeof quantities!=="object"||Array.isArray(quantities))return null;
 if(Object.keys(quantities).some(key=>!Object.hasOwn(SNAPKEY_TYPES,key)))return null;
 const items=[];
 for(const [keyType,product] of Object.entries(SNAPKEY_TYPES)){
  const quantity=Object.hasOwn(quantities,keyType)?quantities[keyType]:0;
  if(!Number.isSafeInteger(quantity)||quantity<0||quantity>10000)return null;
  if(quantity)items.push({keyType,quantity,unitPrice:product.price});
 }
 const quantity=items.reduce((sum,item)=>sum+item.quantity,0);
 if(quantity<1||quantity>10000)return null;
 const subtotal=EVENT_FEE_CENTS+items.reduce((sum,item)=>sum+item.unitPrice*item.quantity,0);
 // Maintain existing columns for legacy consumers; cart_items is authoritative.
 const primary=items.find(item=>item.keyType==="standard")||items[0];
 return {items,quantity,primary,subtotal,shipping,total:subtotal+shipping};
}
export function snapkeyOrderItems(order){
 if(order?.cart_items==null){
  const keyType=order?.key_type,quantity=Number(order?.quantity),unitPrice=Number(order?.unit_price);
  return Object.hasOwn(SNAPKEY_TYPES,keyType)&&Number.isSafeInteger(quantity)&&quantity>0&&quantity<=10000&&Number.isSafeInteger(unitPrice)&&unitPrice>=0?[{keyType,quantity,unitPrice}]:[];
 }
 const items=order.cart_items;
 if(!Array.isArray(items)||items.length<1||items.length>3)return [];
 const seen=new Set();let quantity=0;
 for(const item of items){
  if(!item||!Object.hasOwn(SNAPKEY_TYPES,item.keyType)||seen.has(item.keyType)||!Number.isSafeInteger(item.quantity)||item.quantity<1||!Number.isSafeInteger(item.unitPrice)||item.unitPrice<=0)return [];
  seen.add(item.keyType);quantity+=item.quantity;
 }
 if(quantity!==Number(order.quantity)||quantity>10000)return [];
 return items;
}
export function storedSnapkeyQuote(order){
 const items=snapkeyOrderItems(order);
 if(!items.length)return null;
 const quote=snapkeyCartPrice(Object.fromEntries(items.map(item=>[item.keyType,item.quantity])),Number(order.shipping_cents||0));
 if(!quote||quote.total!==Number(order.total_price)||items.some(item=>item.unitPrice!==SNAPKEY_TYPES[item.keyType].price))return null;
 if(order.key_type!==quote.primary.keyType||Number(order.unit_price)!==quote.primary.unitPrice)return null;
 return quote;
}
export function snapkeyCheckoutLineItems(quote,{designVariant,deliveryTerms}={}){
 const line=(name,unit_amount,quantity,description)=>({quantity,price_data:{currency:"eur",product_data:{name,...(description?{description}:{})},unit_amount}});
 const lines=[line("Eventseite Aktivierung",EVENT_FEE_CENTS,1,"30 Tage ab Eventende bzw. späterer bezahlter Freischaltung inklusive. Eine freiwillige Verlängerung kostet 4,99 € je 30 Tage; kein Abo.")];
 for(const item of quote.items)lines.push(line(SNAPKEY_TYPES[item.keyType].name,item.unitPrice,item.quantity,item.keyType==="standard"&&designVariant?`Variante: ${designVariant}`:"NFC + QR-Code für dasselbe Event"));
 if(quote.shipping>0)lines.push(line("Versand innerhalb Deutschlands",quote.shipping,1,deliveryTerms||"Versand"));
 return lines;
}

// MOQ is a commercial requirement, not a price. Never change an existing
// paid/pending order when suppliers change their terms. Only new carts use it.
export function snapkeyMinimums(raw={
 basic:process.env.NEXT_PUBLIC_SNAPKEY_MINI_MIN_QUANTITY,
 standard:process.env.NEXT_PUBLIC_SNAPKEY_CARD_MIN_QUANTITY,
 premium:process.env.NEXT_PUBLIC_SNAPKEY_WOOD_MIN_QUANTITY,
}){
 const fallback={basic:1,standard:25,premium:1};
 const minimums={}, confirmed={};
 for(const key of Object.keys(SNAPKEY_TYPES)){
  const value=String(raw[key]??'');
  confirmed[key]=/^\d+$/.test(value)&&Number(value)>=1&&Number(value)<=10000;
  minimums[key]=confirmed[key]?Number(value):fallback[key];
 }
 return {minimums,confirmed,configured:Object.values(confirmed).every(Boolean)};
}
export function cartMinimumViolations(quote,minimums){
 return (quote?.items||[]).filter(item=>item.quantity<minimums[item.keyType]).map(item=>({keyType:item.keyType,minimum:minimums[item.keyType]}));
}
