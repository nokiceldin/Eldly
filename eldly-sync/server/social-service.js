import {weeklyGoalSummary,rankWeeklyGoals} from '../shared/weekly-ranking.js';
import {profileBadges} from '../shared/badges.js';
import {ledgerWeeks} from '../shared/coin-ledger.js';
import {effectiveData} from '../shared/effective-goals.js';
import {celebrationCoins} from './celebration-coins.js';
import {trackingStreak} from '../shared/streak.js';
import {avatarPreset} from '../shared/avatar-options.js';
import {readFileSync} from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import {inflateRecords,achievedGoals,legacyGoals,defaults} from './coin-config.js';
const schema=readFileSync(new URL('./social-schema.sql',import.meta.url),'utf8');
const pushSchema=readFileSync(new URL('./push-schema.sql',import.meta.url),'utf8');
const actions=readFileSync(new URL('./social-actions.sql',import.meta.url),'utf8');
const retention=readFileSync(new URL('./task-retention.sql',import.meta.url),'utf8');
const summarySchema=readFileSync(new URL('./social-summary.sql',import.meta.url),'utf8');
export const socialMigration=`DO $migration$ BEGIN PERFORM pg_advisory_xact_lock(782630); EXECUTE $schema$${schema}\n${pushSchema}$schema$; EXECUTE $actions$${actions}\n${retention}\n${summarySchema}$actions$; END $migration$;`;
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function dayAt(timezone,now=new Date()){
 return new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
function addDay(day,days){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
function monday(day){const d=new Date(day+'T12:00:00Z');return addDay(day,-((d.getUTCDay()+6)%7));}
function streak(profile,now){if(!profile?.timezone||!profile.last_visit)return 0;const today=dayAt(profile.timezone,now);return profile.last_visit&&profile.last_visit>=addDay(today,-1)&&profile.last_visit<=today?profile.streak:0;}
export function createSocialService(sql,{now=()=>new Date()}={}){
 let ready;
 const ensure=()=>ready||(ready=sql.query(socialMigration).catch(e=>{ready=undefined;throw e;}));
 const run=async(actor,action,p)=>sql.query('select myspace_social_action($1::uuid,$2,$3::jsonb) as data',[actor,action,JSON.stringify(p)]);
 async function cachedSummary(id, kind, day, compute) {
  const [snapshot] = await sql.query(
   'select * from myspace_social_summary($1::uuid,$2,$3)', [id,kind,day]
  );
  if (!snapshot) return compute({},null,false);
  if (snapshot.hit) return snapshot.summary;
  const data = inflateRecords(snapshot.records)['checkly-data-v1'] || {};
  const summary = await compute(data,snapshot.policy,snapshot.owner === true);
  await sql.query(`insert into myspace_social_summaries(user_id,kind,source_version,summary)
   values($1,$2,$3,$4::jsonb)
   on conflict(user_id,kind) do update set source_version=excluded.source_version,summary=excluded.summary
   where myspace_social_summaries.source_version is distinct from excluded.source_version`,
   [id,kind,snapshot.source_version,JSON.stringify(summary)]);
  return summary;
 }
 const giftOffer=id=>cachedSummary(id,'gift','',celebrationCoins);
 async function policy(id){await ensure();return (await sql.query('select starts_on::text,legacy,periods,revision from myspace_coin_controls where user_id=$1',[id]))[0]||null;}
 async function milestones(id){
  await ensure();
  const [profile]=await sql.query('select timezone from myspace_profiles where user_id=$1',[id]);
  if(!profile)return;
  const day=dayAt(profile.timezone,now()),from=monday(day),previous=addDay(from,-7);
  await cachedSummary(id,'milestones',day,async(data,control)=>{
   const tracking=trackingStreak(data.mapping,day);
   await run(id,'track_streak',{...tracking,day});
   const events=[...achievedGoals(effectiveData(data,from,control),from,day).map(goal=>`${from}:${goal}`),...(data.mapping&&(data.mapping.startedOn||'2026-10-15')<=previous?achievedGoals(effectiveData(data,previous,control),previous,addDay(from,-1),true).map(goal=>`${previous}:${goal}`):[])];
   // Friends receive only generic milestones. Goal names stay in the owner’s private inbox.
   if(events.length){const ownGoals=Object.fromEntries(events.map(event=>{const goal=event.slice(11),legacy=legacyGoals.find(g=>g[0]===goal);return [event,data.mapping?.habits?.find(h=>h.id===goal)?.label||(legacy?defaults.find(d=>d[0]===legacy[1])?.[1]||'Weekly goal':'Weekly goal')];}));await run(id,'goal_events',{events,ownGoals});}
   const weeks=ledgerWeeks(data,day,control),earned=weeks.reduce((total,week)=>total+week.total,0),goals=weeks.reduce((total,week)=>total+week.goalsMet.length,0),purchases=(data.rewardPurchases||[]).filter(p=>!p.refunded).length;
   const badges=profileBadges(tracking.longest,earned,goals,purchases).filter(badge=>badge.id!=='welcome').map(({id,name,level})=>({id,name,level}));
   await run(id,'badge_events',{badges});
   return null;
  });
 }
 async function gifts(id){await ensure();return Number((await sql.query('select coalesce(sum(amount),0) as total from myspace_celebration_coins where recipient=$1',[id]))[0]?.total||0);}
 async function giftWeek(id){const profile=(await sql.query('select timezone from myspace_profiles where user_id=$1',[id]))[0];return monday(dayAt(profile?.timezone||'UTC',now()));}
 async function dashboard(user){
  await ensure();
  await milestones(user.id);
  const [friends,bestRequests,pairs,notifications,profiles,control]=await Promise.all([
   sql.query(`select f.id,f.status,f.requested_by,u.id as user_id,u.username,p.avatar_preset,p.timezone,p.last_visit::text,p.streak,p.longest from myspace_friends f join myspace_users u on u.id=case when f.a=$1 then f.b else f.a end left join myspace_profiles p on p.user_id=u.id where $1 in(f.a,f.b) and f.status in('pending','accepted') and u.active order by u.username`,[user.id]),
   sql.query(`select r.id,r.requester,r.recipient,u.username from myspace_best_requests r join myspace_users u on u.id=case when r.requester=$1 then r.recipient else r.requester end where $1 in(r.requester,r.recipient) and r.status='pending' order by r.created_at`,[user.id]),
   sql.query(`select q.id,q.starts_on::text,u.id as user_id,u.username from myspace_best_members m join myspace_best_pairs q on q.id=m.pair_id join myspace_users u on u.id=case when q.a=$1 then q.b else q.a end where m.user_id=$1 and q.ended_at is null`,[user.id]),
   sql.query(`select n.id,n.kind,n.milestone,n.gift_amount,g.amount as sent_gift_amount,n.rule_changes,n.celebrated,n.read_at,n.created_at,u.username,p.avatar from myspace_notifications n join myspace_users u on u.id=n.actor left join myspace_profiles p on p.user_id=u.id left join myspace_celebration_coins g on g.notification_id=n.id and g.sender=$1 where n.recipient=$1 order by n.created_at desc,n.id desc limit 100`,[user.id]),
   sql.query('select avatar_preset,avatar_changed_at,avatar_intro_seen_at,timezone,last_visit::text,streak,longest from myspace_profiles where user_id=$1',[user.id]),
   policy(user.id)
  ]);
  const week=await giftWeek(user.id),used=await sql.query('select recipient from myspace_celebration_coins where sender=$1 and week=$2',[user.id,week]);
  const offers=new Map();
  const gifted=new Set(used.map(g=>g.recipient));
  for(const n of notifications.filter(n=>['goal','badge'].includes(n.kind)&&!n.celebrated&&friends.some(f=>f.username===n.username&&f.status==='accepted'&&!gifted.has(f.user_id)))){if(!offers.has(n.username)){const friend=friends.find(f=>f.username===n.username);offers.set(n.username,await giftOffer(friend.user_id));}}
  const rankingDay=dayAt(profiles[0]?.timezone||'UTC',now()),rankingFrom=monday(rankingDay);
  const participants=[{userId:user.id,username:user.username,avatar_preset:profiles[0]?.avatar_preset},...friends.filter(f=>f.status==='accepted').map(f=>({...f,userId:f.user_id}))];
  const ranking=rankWeeklyGoals(await Promise.all(participants.map(async person=>{
   const summary=await cachedSummary(person.userId,'ranking',rankingDay,
    (data,personPolicy)=>weeklyGoalSummary(data,rankingFrom,rankingDay,personPolicy));
   return {userId:person.userId,username:person.username,avatar:avatarPreset(person.avatar_preset||'original').style,...summary};
  })));
  return {weeklyRanking:{from:rankingFrom,to:addDay(rankingFrom,6),participants:ranking},bestFriendRules:null,giftBalance:await gifts(user.id),giftedFriends:[...gifted],profile:{homeName:user.app_metadata?.home_name||null,id:user.id,username:user.username,avatarId:profiles[0]?.avatar_preset||'original',avatarIntroEligible:!!profiles[0]&&profiles[0].avatar_preset==='original'&&!profiles[0].avatar_changed_at&&!profiles[0].avatar_intro_seen_at,avatar:avatarPreset(profiles[0]?.avatar_preset).style,streak:streak(profiles[0],now()),longest:profiles[0]?.longest||0,timezone:profiles[0]?.timezone||null},friends:friends.map(f=>({id:f.id,userId:f.user_id,username:f.username,avatar:avatarPreset(f.avatar_preset||'original').style,status:f.status,incoming:f.requested_by!==user.id,streak:streak(f,now())})),bestRequests:bestRequests.map(r=>({id:r.id,username:r.username,incoming:r.recipient===user.id})),bestFriend:pairs[0]?{id:pairs[0].id,userId:pairs[0].user_id,username:pairs[0].username,startsOn:pairs[0].starts_on}:null,proposals:[],notifications:notifications.map(n=>({id:n.id,kind:n.kind,milestone:n.milestone,ruleChanges:n.rule_changes||[],giftAmount:Number(n.gift_amount||0),sentGiftAmount:Number(n.sent_gift_amount||0),giftOffer:offers.get(n.username)||null,celebrated:n.celebrated,read:!!n.read_at,createdAt:n.created_at,username:n.username,avatar:avatarPreset(n.avatar_preset||'original').style})),coinPolicy:control};
 }
 async function mutate(user,body,ip){
  const action=body.action;
  if(['set_friend_rules','propose_rules','review_rules'].includes(action))throw Error('SOCIAL: Friend coin control has been removed. Set your own coins in tracker settings.');
  await ensure();
  const allowed=['friend_request','friend_accept','friend_decline','friend_cancel','friend_remove','best_request','best_accept','best_decline','best_cancel','best_leave','visit','celebrate','notifications_read','save_avatar','claim_avatar_intro'];
  if(!allowed.includes(action))throw Error('SOCIAL: Unknown action.');
  const p={};
  if(['friend_request','best_request'].includes(action)){
   const key=createHash('sha256').update(`social|${user.id}|${ip}`).digest('hex');
   const r=await sql.query(`insert into myspace_login_attempts(attempt_key) values($1) on conflict(attempt_key) do update set attempts=case when myspace_login_attempts.window_start<now()-interval '15 minutes' then 1 else myspace_login_attempts.attempts+1 end,window_start=case when myspace_login_attempts.window_start<now()-interval '15 minutes' then now() else myspace_login_attempts.window_start end returning attempts`,[key]);
   if(r[0].attempts>30)throw Error('SOCIAL: Too many requests. Try again in 15 minutes.');
  }
  if(action==='save_avatar'){try{if(typeof body.avatarId!=='string')throw Error('Choose one of the available portraits.');p.avatarId=avatarPreset(body.avatarId).id;}catch(e){throw Error('SOCIAL: '+e.message);}}
  if(action==='friend_request'){if(typeof body.username!=='string'||!/^[a-z0-9_]{3,32}$/.test(body.username.trim().toLowerCase()))throw Error('SOCIAL: Enter a valid username.');p.username=body.username;p.id=randomUUID();}
  else if(action==='best_request'){if(!uuid(body.userId))throw Error('SOCIAL: Choose a friend.');p.userId=body.userId;p.id=randomUUID();}
  else if(!['best_leave','visit','notifications_read','save_avatar','claim_avatar_intro'].includes(action)){if(!uuid(body.id))throw Error('SOCIAL: Choose an available request.');p.id=body.id;}
  if(action==='visit'){
   const r=await sql.query('select timezone,last_visit,timezone_locked from myspace_profiles where user_id=$1',[user.id]);
   p.timezone=(r[0]?.timezone_locked?r[0].timezone:body.timezone)||r[0]?.timezone||'UTC';
   try{p.day=dayAt(p.timezone,now());}catch{throw Error('SOCIAL: Choose a valid time zone.');}
  }
  if(action==='celebrate'){
   p.newId=randomUUID();
   if(body.withCoins===true){
    const n=(await sql.query("select actor,kind,celebrated from myspace_notifications where id=$1 and recipient=$2",[p.id,user.id]))[0];
    if(!n||!['goal','badge'].includes(n.kind)||n.celebrated)throw Error('SOCIAL: Only an uncelebrated goal or badge can receive coins.');
    p.giftAmount=await giftOffer(n.actor);
    if(!p.giftAmount)throw Error('SOCIAL: This friend has no active reward. Send congratulations instead.');
    if(body.expectedGiftAmount!==undefined&&body.expectedGiftAmount!==p.giftAmount)throw Error('SOCIAL: Their next reward changed. Check the refreshed gift amount and try again.');
    p.week=await giftWeek(user.id);
   }
  }
  if(action==='notifications_read')await milestones(user.id);
  const result=await run(user.id,action,p);
  const state=await dashboard(user);
  return action==='claim_avatar_intro'?{...state,avatarIntroClaimed:result[0]?.data?.avatarIntroClaimed===true}:state;
 }
 return {ensure,policy,milestones,dashboard,mutate,gifts};
}
