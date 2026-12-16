import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {setAccountScope} from './accountScope';
import {readTrackingView,rememberTrackingView} from './trackingView';
beforeEach(()=>{
 const values=new Map<string,string>();
 vi.stubGlobal('localStorage',{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value)});
 setAccountScope('guest');
});
afterEach(()=>{vi.unstubAllGlobals();setAccountScope(null as unknown as string);});
it('starts weekly and remembers each selection across later visits',()=>{
 expect(readTrackingView()).toBe('weekly');
 rememberTrackingView('daily');expect(readTrackingView()).toBe('daily');
 rememberTrackingView('monthly');expect(readTrackingView()).toBe('monthly');
 rememberTrackingView('weekly');expect(readTrackingView()).toBe('weekly');
});
it('keeps different accounts and guest preferences separate',()=>{
 rememberTrackingView('daily');setAccountScope('alice');expect(readTrackingView()).toBe('weekly');
 rememberTrackingView('daily');setAccountScope('bob');expect(readTrackingView()).toBe('weekly');
 setAccountScope('alice');expect(readTrackingView()).toBe('daily');
 setAccountScope('guest');expect(readTrackingView()).toBe('daily');
});
it('falls back safely if storage is unavailable or contains an unknown view',()=>{
 localStorage.setItem('eldinos:guest:track-view-v2','unknown');expect(readTrackingView()).toBe('weekly');
 vi.stubGlobal('localStorage',{getItem:()=>{throw Error('blocked');},setItem:()=>{throw Error('full');}});
 expect(readTrackingView()).toBe('weekly');expect(()=>rememberTrackingView('daily')).not.toThrow();
});
