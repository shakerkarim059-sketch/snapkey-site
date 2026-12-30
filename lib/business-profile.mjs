export function businessProfile(env=process.env) {
 const profile={name:env.SNAPKEY_BUSINESS_NAME||"",street:env.SNAPKEY_BUSINESS_STREET||"",city:env.SNAPKEY_BUSINESS_CITY||"",country:"Deutschland",email:env.SNAPKEY_BUSINESS_EMAIL||"",taxId:env.SNAPKEY_PUBLIC_TAX_ID||""};
 return {...profile,configured:!!(profile.name&&profile.street&&profile.city&&/^\S+@\S+\.\S+$/.test(profile.email)&&profile.taxId)};
}
