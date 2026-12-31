export function businessProfile(env=process.env) {
 const field=(value)=>typeof value==="string"?value.trim():"";
 const profile={name:field(env.SNAPKEY_BUSINESS_NAME),street:field(env.SNAPKEY_BUSINESS_STREET),city:field(env.SNAPKEY_BUSINESS_CITY),country:"Deutschland",email:field(env.SNAPKEY_BUSINESS_EMAIL),taxId:field(env.SNAPKEY_PUBLIC_TAX_ID),phone:field(env.SNAPKEY_BUSINESS_PHONE)};
 const configured=!!(profile.name&&profile.street&&profile.city&&/^\S+@\S+\.\S+$/.test(profile.email)&&profile.taxId);
 const digits=profile.phone.replace(/\D/g,"");
 const phoneConfigured=/^\+?[\d\s()/-]+$/.test(profile.phone)&&digits.length>=7&&digits.length<=15;
 return {...profile,configured,phoneConfigured,consumerContactConfigured:configured&&phoneConfigured,phoneHref:phoneConfigured?`tel:${profile.phone.startsWith("+")?"+":""}${digits}`:""};
}
