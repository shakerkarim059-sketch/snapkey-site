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
