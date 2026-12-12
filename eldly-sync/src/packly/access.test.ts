import {afterEach,expect,it} from 'vitest';
import {canUsePacking,setAccountScope} from '../accountScope';
afterEach(()=>setAccountScope('guest'));
it('requires an authenticated owner profile, excluding guests and similarly named accounts',()=>{
 expect(canUsePacking()).toBe(false);
 setAccountScope('owner',true);expect(canUsePacking()).toBe(true);
 setAccountScope('friend',false,'nokiceldin');expect(canUsePacking()).toBe(false);
 setAccountScope('guest');expect(canUsePacking()).toBe(false);
});
