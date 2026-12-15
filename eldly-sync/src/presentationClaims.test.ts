import { beforeEach,afterEach,it,expect,vi } from 'vitest';
import { setAccountScope } from './accountScope';
import { supabase } from './sync/client';
import { claimPresentation } from './presentationClaims';
let values:Map<string,string>;
beforeEach(()=>{
 values=new Map();
 vi.stubGlobal('localStorage',{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value)});
 setAccountScope('account-a');
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();setAccountScope('guest');});
it('shows a daily streak or recap only on the first device to claim it',async()=>{
 const receipts=new Set<string>();
 const rpc=vi.spyOn(supabase,'rpc').mockImplementation(async(_name,args)=>{
  const key=(args as {presentation_key:string}).presentation_key;
  const won=!receipts.has(key);receipts.add(key);return {data:won};
 });
 for(const key of ['streak:2026-12-14','week:2026-12-07','month:2026-11-01','year:2025-01-01']){
  expect(await claimPresentation(key)).toBe(true);
  expect(await claimPresentation(key)).toBe(false);
  values.clear();
  expect(await claimPresentation(key)).toBe(false);
 }
 expect(rpc).toHaveBeenCalledTimes(8);
});
it('suppresses offline account popups and retries after connectivity returns',async()=>{
 const rpc=vi.spyOn(supabase,'rpc').mockResolvedValueOnce({error:{message:'Offline'}}).mockResolvedValueOnce({data:true});
 await expect(claimPresentation('streak:2026-12-14')).rejects.toThrow('Offline');
 expect(await claimPresentation('streak:2026-12-14')).toBe(true);
 expect(rpc).toHaveBeenCalledTimes(2);
});
it('does not apply an in-flight account claim to another account',async()=>{
 let finish!:(value:{data:boolean})=>void;
 vi.spyOn(supabase,'rpc').mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
 const pending=claimPresentation('streak:2026-12-14');
 setAccountScope('account-b');finish({data:true});
 expect(await pending).toBe(false);expect(values.size).toBe(0);
});
it('keeps guest popups local',async()=>{
 const rpc=vi.spyOn(supabase,'rpc');setAccountScope('guest');
 expect(await claimPresentation('week:2026-12-07')).toBe(true);
 expect(await claimPresentation('week:2026-12-07')).toBe(false);
 expect(rpc).not.toHaveBeenCalled();
});
