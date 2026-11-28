insert into public.admin_profiles (user_id, display_name)
select id, 'Local administrator'
from auth.users
where email = 'dennisvansoest@delocht.nl'
on conflict (user_id) do update set display_name = excluded.display_name;

insert into public.admin_roles (user_id, role)
select id, 'owner'
from auth.users
where email = 'dennisvansoest@delocht.nl'
on conflict (user_id) do update set role = excluded.role;