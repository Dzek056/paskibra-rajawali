-- Tambahkan hak akses Sekretaris dan Bendahara berdasarkan role akun.
begin;

create or replace function public.is_organization_secretary()
returns boolean
language sql stable security definer set search_path=public
as $$
 select exists(
  select 1 from public.profiles p
  where p.id=auth.uid() and p.status='approved'
   and (
    lower(trim(coalesce(p.role,'')))='sekretaris'
    or lower(trim(coalesce(p.organization_position_title,''))) in ('sekretaris','sekertaris')
   )
 );
$$;

create or replace function public.is_organization_treasurer()
returns boolean
language sql stable security definer set search_path=public
as $$
 select exists(
  select 1 from public.profiles p
  where p.id=auth.uid() and p.status='approved'
   and (
    lower(trim(coalesce(p.role,'')))='bendahara'
    or lower(trim(coalesce(p.organization_position_title,''))) like 'bendahara%'
   )
 );
$$;

grant execute on function public.is_organization_secretary() to authenticated;
grant execute on function public.is_organization_treasurer() to authenticated;

commit;
