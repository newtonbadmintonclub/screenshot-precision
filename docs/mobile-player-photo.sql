insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('player-photos','player-photos',false,2097152,array['image/jpeg','image/png']);
create policy "Read own player photo" on storage.objects for select to authenticated
using (bucket_id='player-photos' and name=auth.uid()::text||'/avatar');
create policy "Create own player photo" on storage.objects for insert to authenticated
with check (bucket_id='player-photos' and name=auth.uid()::text||'/avatar');
create policy "Replace own player photo" on storage.objects for update to authenticated
using (bucket_id='player-photos' and name=auth.uid()::text||'/avatar')
with check (bucket_id='player-photos' and name=auth.uid()::text||'/avatar');
