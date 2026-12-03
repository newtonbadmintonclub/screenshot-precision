-- Only confirmed bookings may receive attendance records.
create or replace function public.ensure_confirmed_booking_for_attendance()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  if not exists (
    select 1 from public.bookings b
    where b.id = new.booking_id
      and b.event_id = new.event_id
      and b.status = 'confirmed'
  ) then
    raise exception 'Presensi hanya dapat diberikan kepada peserta dengan booking terkonfirmasi.';
  end if;
  return new;
end;
$function$;

create trigger event_attendance_require_confirmed_booking
before insert or update of booking_id, event_id, status
on public.event_attendance
for each row execute function public.ensure_confirmed_booking_for_attendance();
