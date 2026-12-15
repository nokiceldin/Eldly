-- Apply once to existing Supabase account deployments. Safe to run again.
begin;
create table if not exists public.eldinos_presentation_claims (
 user_id uuid not null references public.eldinos_accounts(user_id) on delete cascade,
 presentation_key text not null,
 claimed_at timestamptz not null default now(),
 primary key(user_id,presentation_key)
);
alter table public.eldinos_presentation_claims enable row level security;
revoke all on public.eldinos_presentation_claims from public,anon,authenticated;
create or replace function public.eldinos_account_claim_presentation(presentation_key text) returns boolean
language plpgsql security definer set search_path='' as $$
declare account uuid:=public.eldinos_current_account(); inserted integer;
begin
 if presentation_key is null or presentation_key !~ '^(streak|week|month|year):[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
  raise exception 'Invalid presentation key' using errcode='22023';
 end if;
 -- A migrated recap dismissal also counts as already presented.
 if exists(select 1 from public.eldinos_account_records r where r.user_id=account and r.record_key::jsonb=jsonb_build_array('checkly-data-v1','recapSeen',presentation_key) and not r.deleted and r.value='{"node":"value","value":true}'::jsonb) then return false; end if;
 insert into public.eldinos_presentation_claims(user_id,presentation_key) values(account,presentation_key) on conflict do nothing;
 get diagnostics inserted=row_count;
 return inserted=1;
end;$$;
revoke all on function public.eldinos_account_claim_presentation(text) from public,anon,authenticated;
grant execute on function public.eldinos_account_claim_presentation(text) to authenticated;
commit;
