import {test} from 'node:test';
import assert from 'node:assert/strict';
import {snapkeyCartPrice,storedSnapkeyQuote,snapkeyOrderItems,snapkeyCheckoutLineItems,snapkeyPrice} from './snapkey-pricing.mjs';
import {paymentReceiptText} from './payment-receipt.mjs';
const quantities={basic:50,standard:10,premium:7}, shipping=595;
const quote=snapkeyCartPrice(quantities,shipping);
const order={id:'synthetic',key_type:'standard',quantity:67,unit_price:290,total_price:21425,shipping_cents:shipping,cart_items:quote.items};
test('50 mini, 10 cards and 7 wood: one album and one shipment',()=>{
 assert.equal(quote.quantity,67);assert.equal(quote.subtotal,20830);assert.equal(quote.total,21425);assert.equal(quote.items.length,3);assert.equal(quote.primary.keyType,'standard');
 const lines=snapkeyCheckoutLineItems(quote,{designVariant:'Botanical',deliveryTerms:'Test'});
 assert.equal(lines.length,5);assert.deepEqual(lines.map(l=>l.quantity),[1,50,10,7,1]);assert.equal(lines.reduce((sum,l)=>sum+l.quantity*l.price_data.unit_amount,0),quote.total);assert.equal(lines.filter(l=>l.price_data.product_data.description==='Variante: Botanical').length,1);
});
test('only selected variants appear and no invalid quantities',()=>{
 for(const q of [{},{basic:0},{basic:-1},{basic:1.5},{basic:'1'},{basic:1,alien:1},{basic:5001,standard:5000},null,[],{constructor:1},{basic:Infinity}])assert.equal(snapkeyCartPrice(q,shipping),null);
 const mini=snapkeyCartPrice({basic:3},shipping);assert.equal(mini.total,snapkeyPrice('basic',3,shipping).total);assert.equal(mini.items.length,1);
 assert.equal(snapkeyCartPrice({standard:10000},shipping).quantity,10000);assert.equal(snapkeyCartPrice(quantities,-1),null);
});
test('stored order revalidated before payment and legacy order compatible',()=>{
 assert.deepEqual(storedSnapkeyQuote(order),quote);
 for(const bad of [{...order,total_price:1},{...order,quantity:68},{...order,key_type:'basic'},{...order,unit_price:1},{...order,cart_items:[...quote.items,{...quote.items[0]}]},{...order,cart_items:quote.items.map(i=>({...i,unitPrice:1}))},{...order,cart_items:[]},{...order,cart_items:{}}])assert.equal(storedSnapkeyQuote(bad),null);
 const old={key_type:'premium',quantity:7,unit_price:790,total_price:9025,shipping_cents:595};assert.equal(storedSnapkeyQuote(old).items.length,1);assert.equal(snapkeyOrderItems(old)[0].keyType,'premium');
});
test('receipt lists each product, one album and one shipment',()=>{
 const receipt=paymentReceiptText({kind:'snapkey',order,amount:quote.total,provider:{name:'Synthetic',street:'Test',city:'Test',country:'DE',email:'test@example.invalid'},appURL:'https://example.invalid'});
 for(const line of ['Eventseite: 29,00 €','Snapkey Mini × 50 – 95,00 €','Snapkey Card × 10 – 29,00 €','Snapkey Wood × 7 – 55,30 €','Versand: 5,95 €','Gesamtbetrag bezahlt: 214,25 €'])assert.ok(receipt.includes(line),line);
 assert.equal(receipt.match(/Eventseite:/g).length,1);assert.equal(receipt.match(/Versand:/g).length,1);
});

import {snapkeyMinimums,cartMinimumViolations} from './snapkey-pricing.mjs';
test('supplier-specific minimums: zero allowed, positive below minimum rejected, absent config blocks live NFC',()=>{
 const defaults=snapkeyMinimums({});assert.equal(defaults.minimums.standard,25);assert.equal(defaults.configured,false);assert.deepEqual(cartMinimumViolations(quote,defaults.minimums),[{keyType:'standard',minimum:25}]);
 const configured=snapkeyMinimums({basic:'50',standard:'25',premium:'7'});assert.equal(configured.configured,true);assert.equal(cartMinimumViolations(snapkeyCartPrice({basic:50,standard:25,premium:7},595),configured.minimums).length,0);
 assert.equal(cartMinimumViolations(snapkeyCartPrice({basic:50,standard:0,premium:0},595),configured.minimums).length,0);
 assert.equal(snapkeyMinimums({basic:'-2',standard:'25',premium:'1'}).configured,false);
});
