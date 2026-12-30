const GB=1_000_000_000;
const count=value=>{const n=Number(value);if(!Number.isSafeInteger(n)||n<0)throw Error("Invalid storage data");return n;};
export function storageSummary(row,env=process.env){
 if(!row||Object.values(row).some(v=>v==null))throw Error("Invalid storage data");
 const totalBytes=count(row.total_bytes),unknownSizeCount=count(row.unknown_size_count);
 const budgetGb=Number(env.SNAPKEY_STORAGE_BUDGET_GB||0);
 const budgetBytes=Number.isFinite(budgetGb)&&budgetGb>0&&budgetGb<=10000?budgetGb*GB:null;
 const usagePercent=budgetBytes?Math.round(totalBytes/budgetBytes*1000)/10:null;
 return {totalBytes,budgetBytes,usagePercent,unknownSizeCount,
  objectCount:count(row.object_count),photoObjects:count(row.photo_objects),photoBytes:count(row.photo_bytes),designObjects:count(row.design_objects),
  heldAlbums:count(row.held_albums),cleanupWaiting:count(row.cleanup_waiting),purgedAlbums:count(row.purged_albums),
  status:unknownSizeCount?"incomplete":usagePercent==null?"not-configured":usagePercent>=85?"critical":usagePercent>=70?"warning":"ok"
 };
}
