-- Staging only: read-only hints for a future GoPay notification bridge.
-- A local notification is NOT authoritative merchant evidence.
begin;
create function public.admin_suggest_gopay_matches(
  _gross_idr integer, _notice_at timestamptz, _transaction_id text default null
) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare
  actor uuid:=auth.uid();
  ref text:=nullif(upper(btrim(_transaction_id)),'');
  matches jsonb;
  n integer;
begin
  if actor is null or public.has_role(actor,'admin'::public.app_role) is not true then
    raise exception 'Akses Admin diperlukan' using errcode='42501';
  end if;
  if _gross_idr is null or _gross_idr<=0 or _notice_at is null
    or _notice_at>now()+interval '2 minutes' or _notice_at<now()-interval '24 hours'
    or (ref is not null and ref !~ '^[A-Z0-9][A-Z0-9._/-]{5,127}$') then
    raise exception 'Nominal, waktu notifikasi, atau referensi tidak valid' using errcode='22023';
  end if;
  if ref is not null and (
    exists(select 1 from public.newton_gopay_receipts r where r.transaction_id=ref)
    or exists(select 1 from public.newton_gopay_exceptions e where e.transaction_id=ref)
  ) then
    return jsonb_build_object('state','reference_already_recorded','candidateCount',0,'candidates','[]'::jsonb,'requiresMerchantReview',true);
  end if;
  -- Window is deliberately broad: notification delivery can be delayed.
  -- Include open claims even without uploaded proof to avoid false uniqueness.
  with candidates as (
    select b.id,b.code,b.status,b.created_at,b.payment_expires_at,
      (b.payment_proof_path is not null and b.payment_proof_uploaded_at is not null) as proof_submitted
    from public.bookings b
    where b.user_id is not null and b.user_id<>actor
      and b.payment_provider='gopay_manual' and b.payment_method='qris'
      and b.xendit_qr_id is null and b.qr_string is null and b.paid_at is null
      and b.status in ('awaiting_payment','pending_verification')
      and b.amount=_gross_idr and b.created_at<=_notice_at+interval '2 minutes'
      and b.payment_expires_at>=_notice_at-interval '30 minutes'
  ), preview as (
    select * from candidates order by created_at,id limit 20
  )
  select (select count(*) from candidates),
    coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at,p.id) from preview p),'[]'::jsonb)
  into n,matches;
  return jsonb_build_object('state',case when n=0 then 'unmatched' when n=1 then 'candidate_requires_review' else 'ambiguous' end,
    'candidateCount',n,'candidates',matches,'requiresMerchantReview',true);
end $$;
revoke all on function public.admin_suggest_gopay_matches(integer,timestamptz,text) from public,anon,authenticated;
grant execute on function public.admin_suggest_gopay_matches(integer,timestamptz,text) to authenticated;
commit;
