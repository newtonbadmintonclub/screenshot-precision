-- Rehearsal of exact catalog-derived production events/bookings structure only.
-- No production rows, no external services, no persistent changes.
-- The original production function fingerprint gate remains in the production candidate.
begin;
create schema adm03c6_rehearsal;
create table adm03c6_rehearsal.events (
 id uuid default gen_random_uuid() not null,
 title text not null,
 event_type text default 'Fun Mabar'::text not null,
 starts_at timestamp with time zone not null,
 time_slots text not null,
 courts text[] default '{}'::text[] not null,
 venue text default 'Galaxy Badminton Arena'::text not null,
 address text default 'Jl. Simpang Sulfat Selatan No.5, Kota Malang'::text not null,
 maps_url text default 'https://maps.app.goo.gl/h9wgTx991t6qWHf39'::text not null,
 price integer not null,
 quota_max integer not null,
 base_filled integer default 0 not null,
 is_featured boolean default false not null,
 created_at timestamp with time zone default now() not null,
 image_url text,
 image_path text,
 constraint events_base_filled_check CHECK ((base_filled >= 0)),
 constraint events_pkey PRIMARY KEY (id),
 constraint events_price_check CHECK ((price >= 0)),
 constraint events_quota_max_check CHECK ((quota_max > 0))
);
create table adm03c6_rehearsal.bookings (
 id uuid default gen_random_uuid() not null,
 code text default ('NBC-'::text || upper(substr(md5(((random())::text || (clock_timestamp())::text)), 1, 6))) not null,
 event_id uuid not null,
 user_id uuid not null,
 player_name text not null,
 whatsapp text not null,
 level text not null,
 channel text default 'website'::text not null,
 payment_method text,
 status text not null,
 waitlist_position integer,
 amount integer default 0 not null,
 created_at timestamp with time zone default now() not null,
 updated_at timestamp with time zone default now() not null,
 payment_expires_at timestamp with time zone,
 xendit_qr_id text,
 qr_string text,
 paid_at timestamp with time zone,
 payment_proof_path text,
 payment_proof_uploaded_at timestamp with time zone,
 waitlist_offered_at timestamp with time zone,
 waitlist_offer_expires_at timestamp with time zone,
 payment_provider text,
 constraint booking_payment_provider_check CHECK ((((payment_method IS DISTINCT FROM 'qris'::text) AND (payment_provider IS NULL)) OR ((payment_method = 'qris'::text) AND (payment_provider IS NOT NULL) AND (payment_provider = ANY (ARRAY['gopay_manual'::text, 'xendit'::text])) AND ((payment_provider <> 'gopay_manual'::text) OR ((xendit_qr_id IS NULL) AND (qr_string IS NULL)))))),
 constraint bookings_code_key UNIQUE (code),
 constraint bookings_event_id_fkey FOREIGN KEY (event_id) REFERENCES adm03c6_rehearsal.events(id) ON DELETE CASCADE,
 constraint bookings_id_event_id_key UNIQUE (id, event_id),
 constraint bookings_payment_method_check CHECK ((payment_method = ANY (ARRAY['qris'::text, 'transfer'::text]))),
 constraint bookings_pkey PRIMARY KEY (id),
 constraint bookings_status_check CHECK ((status = ANY (ARRAY['awaiting_payment'::text, 'confirmed'::text, 'pending_verification'::text, 'waiting_list'::text, 'cancel_requested'::text, 'swap_requested'::text, 'cancelled'::text])))
);

insert into adm03c6_rehearsal.events(id,title,starts_at,time_slots,price,quota_max) values('11111111-1111-4111-8111-111111111111','UAT structure',now()+interval '2 days','19-21',1000,4);
insert into adm03c6_rehearsal.bookings(event_id,user_id,player_name,whatsapp,level,status,payment_method,payment_provider,amount,paid_at) values
('11111111-1111-4111-8111-111111111111',gen_random_uuid(),'Synthetic A','0800000000','Beginner','confirmed','qris','gopay_manual',1000,now()),
('11111111-1111-4111-8111-111111111111',gen_random_uuid(),'Synthetic B','0800000000','Beginner','cancelled','qris','gopay_manual',1000,null),
('11111111-1111-4111-8111-111111111111',gen_random_uuid(),'Synthetic C','0800000000','Beginner','pending_verification','transfer',null,1000,null),
('11111111-1111-4111-8111-111111111111',gen_random_uuid(),'Synthetic D','0800000000','Beginner','waiting_list',null,null,0,null);
create table adm03c6_rehearsal.before_bookings as select * from adm03c6_rehearsal.bookings;
create table adm03c6_rehearsal.before_events as select * from adm03c6_rehearsal.events;
do $preflight$
declare n integer; fk text;
begin
 select count(*) into n from information_schema.columns where table_schema='adm03c6_rehearsal' and table_name='events' and column_name in ('status','updated_at','deleted_at','deleted_by','cancelled_at','cancelled_by','cancellation_reason','archived_at','archived_by','completed_at','previous_status');
 if n=0 then
  -- Production RPC fingerprints are verified separately by read-only preflight.
  alter table adm03c6_rehearsal.events add column status text default 'active'::text not null,
   add column updated_at timestamp with time zone default now() not null,
   add column deleted_at timestamp with time zone,
   add column deleted_by uuid,
   add column cancelled_at timestamp with time zone,
   add column cancelled_by uuid,
   add column cancellation_reason text,
   add column archived_at timestamp with time zone,
   add column archived_by uuid,
   add column completed_at timestamp with time zone,
   add column previous_status text;
  alter table adm03c6_rehearsal.events add constraint events_lifecycle_status_check check(status in ('active','completed','cancelled','archived'));
 elsif n=11 then
  if not exists(select 1 from pg_constraint where conrelid='adm03c6_rehearsal.events'::regclass and conname='events_lifecycle_status_check' and convalidated) then raise exception 'Existing lifecycle constraint missing'; end if;
 else raise exception 'Partial lifecycle schema: stop'; end if;
 select confdeltype::text into fk from pg_constraint where conrelid='adm03c6_rehearsal.bookings'::regclass and conname='bookings_event_id_fkey' and confrelid='adm03c6_rehearsal.events'::regclass;
 if fk='c' then
  alter table adm03c6_rehearsal.bookings drop constraint bookings_event_id_fkey;
  alter table adm03c6_rehearsal.bookings add constraint bookings_event_id_fkey foreign key(event_id) references adm03c6_rehearsal.events(id) on delete restrict;
 elsif fk is distinct from 'r' then raise exception 'Unexpected booking FK: stop'; end if;
end $preflight$;
do $$begin
 if (select count(*) from information_schema.columns where table_schema='adm03c6_rehearsal' and table_name='events')<>27 then raise exception 'Unexpected event columns';end if;
 if (select status from adm03c6_rehearsal.events)<>'active' then raise exception 'Default lifecycle status';end if;
 if exists(select * from adm03c6_rehearsal.bookings except select * from adm03c6_rehearsal.before_bookings) or exists(select * from adm03c6_rehearsal.before_bookings except select * from adm03c6_rehearsal.bookings) then raise exception 'Booking data changed';end if;
 if (select to_jsonb(b) from adm03c6_rehearsal.before_events b) is distinct from (select to_jsonb(e)-array['status','updated_at','deleted_at','deleted_by','cancelled_at','cancelled_by','cancellation_reason','archived_at','archived_by','completed_at','previous_status'] from adm03c6_rehearsal.events e) then raise exception 'Existing event data changed';end if;
 begin delete from adm03c6_rehearsal.events;raise exception 'UNEXPECTED';exception when foreign_key_violation then null;end;
 if (select confdeltype from pg_constraint where conrelid='adm03c6_rehearsal.bookings'::regclass and conname='bookings_event_id_fkey')<>'r' then raise exception 'FK not restrict';end if;
end $$;
rollback;
select 'PASS: production-like structural zero-column/CASCADE branch, booking history preserved, RESTRICT' as result;