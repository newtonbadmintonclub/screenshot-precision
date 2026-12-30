-- Run on staging only; no persistent bookings or config changes.
begin;
do $$ declare ev uuid; p uuid; b public.bookings; begin
  select id into p from auth.users where not public.has_role(id,'admin') limit 1;
  insert into public.events(title,starts_at,time_slots,price,quota_max)
    select 'Uji mode QRIS',now()+interval '3 days',time_slots,20000,12 from public.events limit 1 returning id into ev;
  perform set_config('request.jwt.claim.sub',p::text,true);
  update public.newton_qris_config set mode='disabled';
  begin
    perform public.book_event(ev,'Pemain Uji','0800000000','Beginner','qris');
    raise exception 'Should reject new QRIS';
  exception when others then if sqlerrm not like 'QRIS belum aktif%' then raise; end if; end;
  b:=public.book_event(ev,'Pemain Uji','0800000000','Beginner','transfer');
  if b.payment_provider is not null or b.status<>'pending_verification' then raise exception 'transfer broken'; end if;
end $$;
select 'disabled gate and transfer passed' as result;
rollback;
