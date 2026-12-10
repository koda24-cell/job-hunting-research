/* Portable browser profile storage; caller must authenticate/authorize the subject before opening it. */
(function(root){
'use strict';
function makeStore(storage,app,legacy){
 if(!/^[a-z0-9-]{1,50}$/.test(app))throw Error('Invalid app namespace');
 const prefix=app+':profiles:v1:';
 const guest='guest';
 function account(project,id){
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(project)||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)))throw Error('Invalid account scope');
  return 'account:'+project+'|'+id.toLowerCase();
 }
 function keys(scope){
  if(scope!==guest&&!/^account:https:\/\/[a-z0-9-]+\.supabase\.co\|[0-9a-f-]{36}$/.test(scope))throw Error('Invalid profile');
  const p=prefix+encodeURIComponent(scope);
  return {data:p+':data',meta:p+':meta',recovery:p+':recovery'};
 }
 function read(k){return storage.getItem(k)}
 function migrate(scope,validate){
  if(!legacy||scope===guest)return false;
  const dest=keys(scope);if(read(dest.data)!==null)return false;
  const raw=read(legacy.data),metaRaw=read(legacy.meta);if(!raw||!metaRaw)return false;
  const meta=JSON.parse(metaRaw);if(meta?.owner!==scope.slice(8))return false;
  validate(JSON.parse(raw));
  // Preserve originals; write matching data first. If metadata fails, next sync asks instead of overwriting.
  storage.setItem(dest.data,raw);
  storage.setItem(dest.meta,metaRaw);
  // Old recovery copies are deliberately not attributed automatically: their owner is not recorded.
  return true;
 }
 function guestSnapshot(validate){const raw=read(keys(guest).data);return raw?validate(JSON.parse(raw)):null}
 function unboundLegacy(validate){
  if(!legacy)return null;
  const raw=read(legacy.data),meta=read(legacy.meta);
  if(!raw||meta)return null;
  return validate(JSON.parse(raw));
 }
 return {guest,account,keys,migrate,guestSnapshot,unboundLegacy,read};
}
root.ProfileStorage={makeStore};
})(typeof module==='object'&&module.exports?module.exports:globalThis);
