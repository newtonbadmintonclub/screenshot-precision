GRANT INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT UPDATE ON public.orders TO authenticated;

create policy "Admins create products"
on public.products
for insert
to authenticated
with check ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins update products"
on public.products
for update
to authenticated
using ((select public.has_role((select auth.uid()), 'admin')))
with check ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins delete products"
on public.products
for delete
to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins update orders"
on public.orders
for update
to authenticated
using ((select public.has_role((select auth.uid()), 'admin')))
with check ((select public.has_role((select auth.uid()), 'admin')));