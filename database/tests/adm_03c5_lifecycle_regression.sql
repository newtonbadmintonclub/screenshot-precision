-- Staging only; synthetic payment records are rolled back.
begin;
do $test$
declare
 owner_id uuid := (select user_id from newton_admin_access.owner_account);
 players uuid[] := array(select id from auth.users where email_confirmed_at is not null and not public.has_role(id,'admin'::public.app_role) order by id limit 4);
 e uuid; a uuid; b uuid; c uuid; w uuid; h uuid; ex uuid; t timestamptz:=now(); expiry timestamptz; p text; result jsonb; ref text:='UAT-'||gen_random_uuid()::text; i int;
begin
 if cardinality(players)<>4 or public.get_newton_qris_mode()<>'simulation' then raise exception 'Staging prerequisites';end if;
 insert into public.events(title,starts_at,time_slots,price,quota_max) values('[ADM03C5] lifecycle rollback',t+interval '2 days','19-21',20000,3) returning id into e;
 for i in 1..4 loop
   perform set_config('request.jwt.claim.sub',players[i]::text,true);
   perform public.book_event(e,'Pemain Uji','0800000000','Beginner',case when i=2 then 'transfer' else 'qris' end);
 end loop;
 select id into a from public.bookings where event_id=e and user_id=players[1];
 select id into b from public.bookings where event_id=e and user_id=players[2];
 select id,payment_expires_at into c,expiry from public.bookings where event_id=e and user_id=players[3];
 select id into w from public.bookings where event_id=e and user_id=players[4] and status='waiting_list';
 if w is null then raise exception 'Waiting list missing';end if;
 foreach h in array array[a,c] loop
   perform set_config('request.jwt.claim.sub',(select user_id::text from public.bookings where id=h),true);
   p:=auth.uid()::text||'/'||h::text||'/synthetic.png';
   insert into storage.objects(bucket_id,name,owner_id) values('booking-payment-proofs',p,auth.uid()::text);
   perform public.submit_booking_transfer_proof(h,p);
 end loop;
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 perform public.admin_verify_gopay(a,ref,20000,date_trunc('minute',t),true);
 update public.bookings set status='confirmed',paid_at=t where id=b;
 begin perform public.manage_event_lifecycle(e,'soft_delete',null);raise exception 'UNEXPECTED';exception when others then if sqlerrm not like 'Batalkan jadwal%' then raise;end if;end;
 result:=public.cancel_event(e,'Simulasi UAT tanpa pembayaran nyata');
 if (result->>'cancelled_bookings')::int<>4 or (result->>'refund_requests')::int<>2 or (result->>'refund_total')::int<>40000 or (result->>'manual_review')::int<>1 or (result->>'notifications')::int<>4 then raise exception 'Cancellation mismatch %',result;end if;
 if (select count(*) from public.bookings where event_id=e and status='cancelled' and waitlist_offer_expires_at is null)<>4 or (select count(*) from public.refund_requests where booking_id in(a,b) and status='pending_review')<>2 or exists(select 1 from public.refund_requests where booking_id in(c,w)) or not exists(select 1 from public.bookings where id=c and paid_at is null and payment_expires_at=expiry and payment_proof_path is not null) or not exists(select 1 from public.newton_gopay_receipts where booking_id=a) or public.promote_waitlist_for_event(e)<>0 then raise exception 'Cancellation invariant';end if;
 begin perform public.cancel_event(e,'Replay');raise exception 'UNEXPECTED';exception when others then if sqlerrm not like 'Hanya jadwal aktif%' then raise;end if;end;
 begin perform public.admin_verify_gopay(c,ref||'-NO',20000,t,true);raise exception 'UNEXPECTED';exception when others then if sqlerrm not like 'Booking tidak%' then raise;end if;end;
 ex:=public.admin_record_gopay_exception(c,ref||'-LATE',20000,t,'Transaksi sintetis terlambat',true);
 if not exists(select 1 from public.newton_gopay_exceptions where id=ex and category='late_or_cancelled' and status='pending_review') or not exists(select 1 from public.bookings where id=c and status='cancelled' and paid_at is null) then raise exception 'Late payment revived booking';end if;
 begin perform public.admin_record_gopay_exception(c,ref,20000,t,'Replay sintetis',true);raise exception 'UNEXPECTED';exception when others then if sqlerrm not like 'Transaksi atau%' then raise;end if;end;
 begin update public.events set price=1 where id=e;raise exception 'UNEXPECTED';exception when others then if sqlerrm not like 'Jadwal tidak aktif%' then raise;end if;end;
 perform public.manage_event_lifecycle(e,'archive',null);
 perform public.manage_event_lifecycle(e,'unarchive',null);
 perform public.manage_event_lifecycle(e,'soft_delete',null);
 perform public.manage_event_lifecycle(e,'restore',null);
 if not exists(select 1 from public.events where id=e and status='cancelled' and deleted_at is null) then raise exception 'Restore revived cancelled schedule';end if;
 perform set_config('request.jwt.claim.sub',players[4]::text,true);
 begin perform public.book_event(e,'Pemain Uji','0800000000','Beginner','qris');raise exception 'UNEXPECTED';exception when others then if sqlerrm not like 'Jadwal mabar sudah tidak aktif%' then raise;end if;end;
 begin perform public.accept_waitlist_offer(w,'qris');raise exception 'UNEXPECTED';exception when others then if sqlerrm not like 'Jadwal mabar sudah tidak aktif%' then raise;end if;end;
end $test$;
rollback;
select 'PASS: final lifecycle, booking, waiting list, refund, late QRIS, replay, immutable closed event (rolled back)' result;