export function evaluateAppetite(risk,profile){
 if(!risk||typeof risk!=='object'||typeof profile?.id!=='string'||!profile.id.trim()||typeof profile.version!=='string'||!profile.version.trim()||!Array.isArray(profile.allowedLines)||!profile.allowedLines.length||profile.allowedLines.some(x=>typeof x!=='string'||!x.trim())||!Number.isSafeInteger(profile.maxRevenueMinor)||profile.maxRevenueMinor<0||typeof profile.currency!=='string'||! /^[A-Z]{3}$/.test(profile.currency))throw new TypeError('Invalid appetite input');
 const findings=[];
 if(typeof risk.lineOfBusiness!=='string'||!risk.lineOfBusiness.trim())findings.push({reason:'missing_line'});
 else if(!profile.allowedLines.includes(risk.lineOfBusiness))findings.push({reason:'line_outside_appetite'});
 if(!Number.isSafeInteger(risk.revenueMinor)||risk.revenueMinor<0||risk.currency!==profile.currency)findings.push({reason:'unknown_comparable_revenue'});
 else if(risk.revenueMinor>profile.maxRevenueMinor)findings.push({reason:'revenue_outside_appetite'});
 return {schemaVersion:'1.0',profileId:profile.id,profileVersion:profile.version,outcome:findings.some(f=>f.reason.endsWith('outside_appetite'))?'outside_appetite':findings.length?'unknown':'candidate',findings,status:'needs_review'};
}
