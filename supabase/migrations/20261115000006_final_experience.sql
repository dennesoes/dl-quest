create or replace function public.begin_diploma_email_delivery(_session_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  attempts integer;
  delivery_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted server access required' using errcode = '42501';
  end if;

  perform 1 from public.visitor_sessions
  where id = _session_id and completed_at is not null and expires_at > now()
  for update;
  if not found then
    raise exception 'Completed visitor session is unavailable' using errcode = 'P0002';
  end if;

  select count(*)::integer into attempts
  from public.email_delivery_logs
  where session_id = _session_id and attempted_at >= now() - interval '24 hours';
  if attempts >= 3 then return null; end if;

  insert into public.email_delivery_logs (session_id, delivery_status)
  values (_session_id, 'queued')
  returning id into delivery_id;
  return delivery_id;
end;
$$;

revoke all on function public.begin_diploma_email_delivery(uuid) from public, anon, authenticated;
grant execute on function public.begin_diploma_email_delivery(uuid) to service_role;
