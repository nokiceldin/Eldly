import { isGuest, scopeEpoch, scopedKey } from './accountScope';
import { supabase } from './sync/client';

/** An atomic server claim prevents two devices from presenting the same popup. */
export async function claimPresentation(key:string):Promise<boolean> {
  const storageKey=scopedKey('presented:'+key), epoch=scopeEpoch();
  if(localStorage.getItem(storageKey)==='1')return false;
  if(!isGuest()) {
    const {data,error}=await supabase.rpc('eldly_shared_claim_presentation',{presentation_key:key});
    if(epoch!==scopeEpoch())return false;
    if(error)throw new Error(error.message);
    if(data!==true){localStorage.setItem(storageKey,'1');return false;}
  }
  localStorage.setItem(storageKey,'1');
  return true;
}
