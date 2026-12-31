import {alertsEnabled} from "./order-alerts.mjs";
import {shippingCents} from "./snapkey-pricing.mjs";
import {businessProfile} from "./business-profile.mjs";
/** Fail closed for any action that can create a purchase or send a print order. */
export function paymentMode(env = process.env) {
  const mode = env.SNAPKEY_PAYMENT_MODE;
  const key = env.STRIPE_SECRET_KEY || "";
  if (mode === "test" && /^(sk|rk)_test_/.test(key)) return "test";
  if (mode === "live" && /^(sk|rk)_live_/.test(key)) return "live";
  return null;
}
export function commerceEnabled(env = process.env) {
  const mode=paymentMode(env);
  if(env.SNAPKEY_COMMERCE_ENABLED!=="true"||!mode)return false;
  return mode==="test"||(alertsEnabled(env)&&env.SNAPKEY_LEGAL_READY==="true"&&businessProfile(env).consumerContactConfigured&&env.SNAPKEY_WITHDRAWAL_ENABLED==="true"&&env.SNAPKEY_EMAIL_MODE==="live"&&!!env.RESEND_API_KEY&&!!env.SNAPKEY_DE_DELIVERY_TERMS&&env.SNAPKEY_DE_DELIVERY_TERMS===env.NEXT_PUBLIC_SNAPKEY_DELIVERY_TERMS&&!!env.NEXT_PUBLIC_SNAPKEY_SHIPPING_CENTS&&shippingCents(env.NEXT_PUBLIC_SNAPKEY_SHIPPING_CENTS)>0);
}
export function fulfillmentEnabled(env = process.env) {
  return commerceEnabled(env) && paymentMode(env) === "live" &&
    env.SNAPKEY_FULFILLMENT_ENABLED === "true";
}

export function photoCommerceEnabled(env=process.env){return commerceEnabled(env)&&(paymentMode(env)==="test"||env.SNAPKEY_PHOTO_ORDERS_ENABLED==="true");}
