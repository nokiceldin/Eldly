import {PGlite} from '@electric-sql/pglite';
import {beforeAll,afterAll,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {hash,compare} from 'bcryptjs';
import {createAccountHandler} from './account-service.js';
let db,handler;
const owner='11111111-1111-4111-8111-111111111111',friend='22222222-2222-4222-8222-222222222222';
async function call(action,{method='POST',body={},cookie='',origin='https://app.test',ip='127.0.0.1'}={}){
 const req={method,query:{action},body,headers:{host:'app.test',origin,cookie,'x-forwarded-for':ip}};
 const result={statusCode:0,headers:{},body:null,setHeader(k,v){this.headers[k]=v;},status(n){this.statusCode=n;return this;},json(v){this.body=v;return this;}};
 await handler(req,result);return result;
}
beforeAll(async()=>{
 db=new PGlite();await db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
 handler=createAccountHandler({query:async(q,p)=>(await db.query(q,p)).rows});
 for(const [id,name,legacy] of [[owner,'owner',true],[friend,'friend',false]]){
  await db.query('insert into myspace_users values($1,$2,$3,$4,true)',[id,name,await hash('testing-password',4),JSON.stringify({legacy_owner:legacy})]);
  await db.query('insert into eldinos_accounts(user_id,username,legacy_owner) values($1,$2,$3)',[id,name,legacy]);
  await db.query('select myspace_account_initialize($1,$2)',[id,JSON.stringify([{record_key:'[]',value:{node:'object'}},{record_key:'["checkly-data-v1"]',value:{node:'object'}},{record_key:'["checkly-data-v1","private"]',value:{node:'value',value:name}}])]);
 }
},20000);
afterAll(async()=>{await db?.close();});
it('limits journal reads and writes to the owner',async()=>{
 const key='["checkly-data-v1","journal"]';
 await db.query('select myspace_account_apply($1,$2::jsonb)',[friend,JSON.stringify([{record_key:key,value:{node:'object'}}])]);
 for(const [username,id,allowed] of [['friend',friend,false],['owner',owner,true]]){
  const login=await call('login',{body:{email:username,password:'testing-password'}});
  const cookie=login.headers['Set-Cookie'].split(';')[0];
  const rpc=(name,args)=>call('rpc',{cookie,body:{name,args}});
  const change={record_key:key,value:{node:'list',order:[]}};
  expect((await rpc('eldinos_account_apply',{changes:[change]})).statusCode).toBe(200);
  const {records}=(await rpc('eldinos_account_pull',{after_revision:0})).body.data;
  expect(records.some(row=>row.record_key===key)).toBe(allowed);
  const [stored]=(await db.query('select value from eldinos_account_records where user_id=$1 and record_key=$2',[id,key])).rows;
  expect(stored.value.node).toBe(allowed?'list':'object');
 }
});
it('limits packing reads and writes to the owner',async()=>{
 const key='["packly-v1"]';
 await db.query('select myspace_account_apply($1,$2::jsonb)',[friend,JSON.stringify([{record_key:key,value:{node:'object'}}])]);
 for(const [username,id,allowed] of [['friend',friend,false],['owner',owner,true]]){
  const login=await call('login',{body:{email:username,password:'testing-password'}});
  const cookie=login.headers['Set-Cookie'].split(';')[0];
  const rpc=(name,args)=>call('rpc',{cookie,body:{name,args}});
  const change={record_key:key,value:{node:'list',order:[]}};
  expect((await rpc('eldinos_account_apply',{changes:[change]})).statusCode).toBe(200);
  const {records}=(await rpc('eldinos_account_pull',{after_revision:0})).body.data;
  expect(records.some(row=>row.record_key===key)).toBe(allowed);
  const [stored]=(await db.query('select value from eldinos_account_records where user_id=$1 and record_key=$2',[id,key])).rows;
  expect(stored.value.node).toBe(allowed?'list':'object');
 }
});
it('hard deletes expired finished tasks and orders a fresh sync snapshot while preserving overdue work',async()=>{
 const account=await call('register',{body:{username:'retention_test',password:'retention-test-password',avatarId:'cedar'}});
 const cookie=account.headers['Set-Cookie'].split(';')[0];
 const rpc=(name,args)=>call('rpc',{cookie,body:{name,args}});
 const [{week}]=(await db.query("select date_trunc('week',now() at time zone 'UTC')::date::text as week")).rows;
 const record=(path,value)=>({record_key:JSON.stringify(path),value});
 const check=['checkly-data-v1'],tasks=[...check,'tasks'];
 const node=value=>({node:'value',value});
 const rows=[
  record([],{node:'object'}),record(check,{node:'object'}),
  record(tasks,{node:'list',order:['finished','unfinished','future']}),
  ...['finished','unfinished','future'].flatMap(id=>[
   record([...tasks,id],{node:'object'}),
   record([...tasks,id,'scheduled'],node(id==='future'?week:'2001-01-01')),
  ]),
  record([...tasks,'finished','completed'],node('2001-01-01')),
  record(['packly-v1'],{node:'object'}),
 ];
 expect((await rpc('eldinos_account_initialize',{records:rows})).statusCode).toBe(200);
 const before=(await rpc('eldinos_account_pull',{after_revision:0})).body.data;
 expect(before.records.some(row=>JSON.parse(row.record_key)[0]==='packly-v1')).toBe(false);
 expect((await rpc('eldinos_account_apply',{base_revision:before.revision,changes:[record([...check,'taskHistoryFrom'],node(week))]})).statusCode).toBe(200);
 const after=(await rpc('eldinos_account_pull',{after_revision:before.revision})).body.data;
 expect(after.reset).toBe(true);
 expect(after.records.find(row=>row.record_key===JSON.stringify(tasks)).value.order).toEqual(['unfinished','future']);
 expect(after.records.some(row=>JSON.parse(row.record_key)[2]==='finished')).toBe(false);
 expect((await rpc('eldinos_account_apply',{base_revision:before.revision,changes:[]})).statusCode).toBe(409);
});
it('signs in with private secure cookies and separates the accounts even when a caller supplies another user ID',async()=>{
 const login=await call('login',{body:{email:'friend@accounts.eldinos.invalid',password:'testing-password'}});
 expect(login.statusCode).toBe(200);expect(login.headers['Set-Cookie']).toContain('HttpOnly; Secure; SameSite=Lax');expect(login.body.user).not.toHaveProperty('password_hash');
 const cookie=login.headers['Set-Cookie'].split(';')[0];
 const pull=await call('rpc',{cookie,body:{name:'eldinos_account_pull',args:{after_revision:0,user_id:owner}}});
 expect(pull.statusCode).toBe(200);expect(JSON.stringify(pull.body)).toContain('friend');expect(JSON.stringify(pull.body)).not.toContain('owner');
 const second=await call('login',{body:{email:'friend@accounts.eldinos.invalid',password:'testing-password'}});
 await call('logout',{cookie});expect((await call('session',{method:'GET',cookie})).body.user).toBeNull();
 expect((await call('session',{method:'GET',cookie:second.headers['Set-Cookie'].split(';')[0]})).body.user.id).toBe(friend);
});
it('rejects unauthenticated requests, cross-site writes and incorrect passwords',async()=>{
 expect((await call('rpc',{body:{name:'eldinos_account_pull'}})).statusCode).toBe(401);
 expect((await call('login',{origin:'https://evil.test'})).statusCode).toBe(403);
 const wrong=await call('login',{body:{email:'owner@accounts.eldinos.invalid',password:'wrong'}});expect(wrong.statusCode).toBe(400);expect(wrong.body.code).toBe('invalid_credentials');
});
it('adds and removes data atomically within only the signed-in account',async()=>{
 const login=await call('login',{body:{email:'owner@accounts.eldinos.invalid',password:'testing-password'}});const cookie=login.headers['Set-Cookie'].split(';')[0];
 const key='["checkly-data-v1","qa"]';
 const rpc=changes=>call('rpc',{cookie,body:{name:'eldinos_account_apply',args:{changes}}});
 expect((await rpc([{record_key:key,value:{node:'value',value:'temporary'}}])).statusCode).toBe(200);
 expect((await db.query('select value from eldinos_account_records where user_id=$1 and record_key=$2',[owner,key])).rows[0].value.value).toBe('temporary');
 expect((await rpc([{record_key:key,deleted:true}])).statusCode).toBe(200);
 expect((await db.query('select deleted from eldinos_account_records where user_id=$1 and record_key=$2',[owner,key])).rows[0].deleted).toBe(true);
 const before=(await db.query('select revision from eldinos_account_state where user_id=$1',[owner])).rows[0].revision;
 expect((await rpc([{record_key:'["other-account"]',value:{node:'value',value:1}}])).statusCode).toBe(400);
 expect((await db.query('select revision from eldinos_account_state where user_id=$1',[owner])).rows[0].revision).toBe(before);
 expect((await db.query('select * from eldinos_account_records where user_id=$1 and record_key=$2',[friend,key])).rows).toHaveLength(0);
});
it('registers a normalized non-owner account, persists only a password hash and resumes saved data after a fresh login',async()=>{
 const body={username:'  New_Friend  ',password:'my-friend-password',avatarId:'cedar',legacy_owner:true,app_metadata:{legacy_owner:true},user_id:owner};
 expect((await call('register',{body:{...body,avatarId:'custom'}})).statusCode).toBe(400);
 const registered=await call('register',{body});
 expect(registered.statusCode).toBe(201);
 expect(registered.body.user.app_metadata).toEqual({username:'new_friend',legacy_owner:false});
 expect(registered.body.user).not.toHaveProperty('password_hash');
 expect((await db.query('select avatar_preset from myspace_profiles where user_id=$1',[registered.body.user.id])).rows[0].avatar_preset).toBe(body.avatarId||'original');
 const id=registered.body.user.id,cookie=registered.headers['Set-Cookie'].split(';')[0];
 const stored=(await db.query('select * from myspace_users where id=$1',[id])).rows[0];
 expect(stored.password_hash).not.toBe(body.password);expect(await compare(body.password,stored.password_hash)).toBe(true);
 expect(registered.headers['Set-Cookie']).toContain('HttpOnly; Secure; SameSite=Lax');
 expect((await call('session',{method:'GET',cookie})).body.user.id).toBe(id);
 const rpc=(cookie,name,args)=>call('rpc',{cookie,body:{name,args}});
 expect((await rpc(cookie,'eldinos_account_pull',{after_revision:0})).body.data).toEqual({initialized:false,revision:0,records:[],coinPolicy:null,giftBalance:0});
 const records=[{record_key:'[]',value:{node:'object'}},{record_key:'["checkly-data-v1"]',value:{node:'object'}}];
 expect((await rpc(cookie,'eldinos_account_initialize',{records})).statusCode).toBe(200);
 const record={record_key:'["checkly-data-v1","my-task"]',value:{node:'value',value:'Friend task'}};
 expect((await rpc(cookie,'eldinos_account_apply',{changes:[record],user_id:owner})).statusCode).toBe(200);
 await call('logout',{cookie});
 const login=await call('login',{body:{email:'NEW_FRIEND@accounts.eldinos.invalid',password:body.password}});
 expect(login.statusCode).toBe(200);expect(login.body.user.id).toBe(id);
 const reopened=await rpc(login.headers['Set-Cookie'].split(';')[0],'eldinos_account_pull',{after_revision:0});
 expect(reopened.body.data.records).toContainEqual({...record,deleted:false});
 expect((await db.query('select * from eldinos_account_records where user_id=$1 and record_key=$2',[owner,record.record_key])).rows).toHaveLength(0);
});
it('rejects taken usernames case-insensitively without creating partial accounts or replacing a password',async()=>{
 const counts=async()=> (await db.query('select (select count(*) from myspace_users) as users,(select count(*) from eldinos_accounts) as accounts,(select count(*) from myspace_sessions) as sessions')).rows[0];
 const before=await counts();
 const result=await call('register',{body:{username:' OWNER ',password:'different-password'}});
 expect(result.statusCode).toBe(409);expect(result.body.code).toBe('username_taken');expect(result.headers['Set-Cookie']).toBeUndefined();
 expect(await counts()).toEqual(before);
 expect((await call('login',{body:{email:'owner',password:'testing-password'}})).statusCode).toBe(200);
});
it('rejects invalid registration input, cross-site writes and non-POST registration',async()=>{
 for(const body of [{username:'ab',password:'long-password'},{username:'bad@name',password:'long-password'},{username:'valid_name',password:'short'},{username:'valid_name',password:'a'.repeat(73)},{username:'valid_name',password:'🙂'.repeat(19)},{username:'valid_name',password:12345678}]){
  expect((await call('register',{body})).statusCode).toBe(400);
 }
 expect((await call('register',{origin:'https://evil.test',body:{username:'cross_site',password:'long-password'}})).statusCode).toBe(403);
 expect((await call('register',{method:'GET'})).statusCode).not.toBe(201);
 expect((await db.query("select * from myspace_users where username in ('valid_name','cross_site')")).rows).toHaveLength(0);
});
it('rolls back registration if workspace creation fails',async()=>{
 await db.exec("alter table eldinos_accounts add constraint test_registration_failure check(username <> 'rollback_friend')");
 try{
  const result=await call('register',{body:{username:'rollback_friend',password:'long-password'}});
  expect(result.statusCode).toBe(400);expect(result.headers['Set-Cookie']).toBeUndefined();
  expect((await db.query("select * from myspace_users where username='rollback_friend'")).rows).toHaveLength(0);
 }finally{await db.exec('alter table eldinos_accounts drop constraint test_registration_failure');}
});
it('limits registration attempts across usernames without adding a user verification step',async()=>{
 const ip='192.0.2.10';
 await db.query("insert into myspace_login_attempts(attempt_key,attempts) values(encode(sha256('register|192.0.2.10'::bytea),'hex'),15)");
 const result=await call('register',{ip,body:{username:'limited_friend',password:'long-password'}});
 expect(result.statusCode).toBe(429);expect(result.body.code).toBe('registration_rate_limit');
 expect((await db.query("select * from myspace_users where username='limited_friend'")).rows).toHaveLength(0);
});
it('protects social endpoints with the existing session and origin checks and ignores forged identities',async()=>{
 expect((await call('social',{method:'GET'})).statusCode).toBe(401);
 expect((await call('social',{origin:'https://evil.test',body:{action:'visit'}})).statusCode).toBe(403);
 const login=await call('login',{body:{email:'friend',password:'testing-password'}}),cookie=login.headers['Set-Cookie'].split(';')[0];
 const visit=await call('social',{cookie,body:{action:'visit',timezone:'UTC',user_id:owner,streak:1000,day:'2099-01-01'}});
 expect(visit.statusCode).toBe(200);expect(visit.body.profile).toMatchObject({id:friend,username:'friend',streak:0});
 const forged=await call('social',{cookie,body:{action:'save_avatar',userId:owner,avatarId:'cedar'}});
 expect(forged.statusCode).toBe(200);expect(forged.body.profile.id).toBe(friend);expect((await db.query('select avatar from myspace_profiles where user_id=$1',[owner])).rows).toEqual([]);
 expect((await call('social',{cookie,body:{action:'goal_events',events:['fake']}})).statusCode).toBe(400);
});

it('requires authentication and same-origin requests for notification settings',async()=>{
 expect((await call('push',{method:'GET'})).statusCode).toBe(401);
 expect((await call('push',{origin:'https://evil.test',body:{action:'subscribe'}})).statusCode).toBe(403);
 const login=await call('login',{body:{email:'friend',password:'testing-password'}}),cookie=login.headers['Set-Cookie'].split(';')[0];
 const result=await call('push',{method:'GET',cookie});expect(result.statusCode).toBe(200);expect(result.body).toMatchObject({enabled:false,available:false,publicKey:null});
 expect((await call('push',{cookie,body:{action:'unsubscribe',userId:owner}})).statusCode).toBe(200);
 expect((await call('push',{cookie,body:{action:'invented'}})).statusCode).toBe(400);
});
it('buys rewards only for the cookie account, ignores forged prices, and makes repeat requests idempotent',async()=>{
 const {flatten}=await import('../src/sync/records');const {empty,localDay}=await import('../src/engine');const day=localDay();
 const signup=await call('register',{body:{username:'reward_buyer',password:'test-password-2026',avatarId:'original'}});const cookie=signup.headers['Set-Cookie'].split(';')[0];
 const data={...empty(),mapping:{version:1,startedOn:day,habits:[{id:'h',label:'Reading',kind:'check',color:'blue',xp:{amount:10,basis:'entry'}}],entries:{[day]:{h:{kind:'check'}}}},rewards:[{id:'r',title:'Shoes',cost:10}]};
 const records=Object.entries(flatten({'checkly-data-v1':data})).map(([record_key,value])=>({record_key,value}));expect((await call('rpc',{cookie,body:{name:'eldinos_account_initialize',args:{records}}})).statusCode).toBe(200);
 expect((await call('rewards',{body:{action:'buy',rewardId:'r'}})).statusCode).toBe(401);expect((await call('rewards',{cookie,origin:'https://evil.test',body:{action:'buy',rewardId:'r'}})).statusCode).toBe(403);
 const body={action:'buy',rewardId:'r',userId:owner,cost:1,balance:999999};const first=await call('rewards',{cookie,body}),second=await call('rewards',{cookie,body});expect(first.statusCode).toBe(200);expect(first.body.receipt.cost).toBe(10);expect(second.body.receipt.id).toBe(first.body.receipt.id);
 const ownerReceipts=(await db.query('select * from eldinos_account_records where user_id=$1 and record_key like $2',[owner,'%rewardPurchases%'])).rows;expect(ownerReceipts).toHaveLength(0);
});
it('edits only the signed-in home name and changes a password without touching account data',async()=>{
 const created=await call('register',{body:{username:'profile_test',password:'before-password'}}),cookie=created.headers['Set-Cookie'].split(';')[0],id=created.body.user.id;
 const second=await call('login',{body:{email:'profile_test',password:'before-password'}}),otherCookie=second.headers['Set-Cookie'].split(';')[0];
 await call('rpc',{cookie,body:{name:'eldinos_account_initialize',args:{records:[{record_key:'[]',value:{node:'object'}},{record_key:'["checkly-data-v1"]',value:{node:'object'}},{record_key:'["checkly-data-v1","private"]',value:{node:'value',value:'keep me'}}]}}});
 expect((await call('profile',{method:'GET',cookie})).body.user).not.toHaveProperty('password_hash');
 expect((await call('profile',{cookie,body:{action:'rename',name:'   '}})).statusCode).toBe(400);
 const renamed=await call('profile',{cookie,body:{action:'rename',name:'My home',userId:owner}});expect(renamed.body.user.id).toBe(id);expect(renamed.body.user.app_metadata.home_name).toBe('My home');
 expect((await db.query('select app_metadata from myspace_users where id=$1',[owner])).rows[0].app_metadata.home_name).toBeUndefined();
 expect((await call('profile',{cookie,body:{action:'password',currentPassword:'wrong',newPassword:'after-password'}})).statusCode).toBe(400);
 expect((await call('profile',{cookie,body:{action:'password',currentPassword:'before-password',newPassword:'after-password'}})).statusCode).toBe(200);
 expect((await call('session',{method:'GET',cookie})).body.user.id).toBe(id);expect((await call('session',{method:'GET',cookie:otherCookie})).body.user).toBeNull();
 expect((await call('login',{body:{email:'profile_test',password:'before-password'}})).statusCode).toBe(400);
 expect((await call('login',{body:{email:'profile_test',password:'after-password'}})).statusCode).toBe(200);
 const saved=await call('rpc',{cookie,body:{name:'eldinos_account_pull',args:{after_revision:0}}});expect(JSON.stringify(saved.body)).toContain('keep me');
});
it('scopes diagnostics to the account and exposes aggregate usage only to the verified owner',async()=>{
 for(const [username,isOwner] of [['owner',true],['friend',false]]){const login=await call('login',{body:{email:username,password:'testing-password'}}),cookie=login.headers['Set-Cookie'].split(';')[0];const result=await call('diagnostics',{method:'GET',cookie});expect(result.statusCode).toBe(200);expect(result.body.healthy).toBe(true);expect(result.body.records).toBeGreaterThan(0);expect(!!result.body.platform).toBe(isOwner);expect(JSON.stringify(result.body)).not.toContain('password');}
 expect((await call('diagnostics',{method:'GET'})).statusCode).toBe(401);
});

it('atomically claims each automatic popup once per account across devices',async()=>{
 const first=await call('login',{body:{email:'friend',password:'testing-password'}});
 const second=await call('login',{body:{email:'friend',password:'testing-password'}});
 const other=await call('login',{body:{email:'owner',password:'testing-password'}});
 const claim=(login,key)=>call('rpc',{cookie:login.headers['Set-Cookie'].split(';')[0],body:{name:'eldly_shared_claim_presentation',args:{presentation_key:key}}});
 for(const key of ['streak:2026-12-14','week:2026-12-07','month:2026-11-01','year:2025-01-01']){
  const results=await Promise.all([claim(first,key),claim(second,key)]);
  expect(results.map(r=>r.statusCode)).toEqual([200,200]);
  expect(results.map(r=>r.body.data).sort()).toEqual([false,true]);
  expect((await claim(first,key)).body.data).toBe(false);
  expect((await claim(other,key)).body.data).toBe(true);
 }
 expect((await claim(first,'streak:2026-12-15')).body.data).toBe(true);
 expect((await claim(first,'unbounded-key')).statusCode).toBe(400);
 expect((await call('rpc',{body:{name:'eldly_shared_claim_presentation',args:{presentation_key:'streak:2026-12-14'}}})).statusCode).toBe(401);
});
it('respects recap receipts saved by older clients',async()=>{
 const key='week:2026-10-12';
 await db.query('select myspace_account_apply($1,$2::jsonb)',[friend,JSON.stringify([{record_key:JSON.stringify(['checkly-data-v1','recapSeen',key]),value:{node:'value',value:true}}])]);
 const login=await call('login',{body:{email:'friend',password:'testing-password'}});
 const result=await call('rpc',{cookie:login.headers['Set-Cookie'].split(';')[0],body:{name:'eldly_shared_claim_presentation',args:{presentation_key:key}}});
 expect(result.statusCode).toBe(200);expect(result.body.data).toBe(false);
});
