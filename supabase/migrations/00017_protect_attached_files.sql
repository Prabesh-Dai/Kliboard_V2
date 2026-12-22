create schema if not exists private;
grant usage on schema private to anon, authenticated;

-- security definer: the caller's RLS hides private file records, which would make those files look unattached
create or replace function private.is_attached_file(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.files
    where storage_path = object_name
      or storage_path || '.thumb' = object_name
  );
$$;

revoke execute on function private.is_attached_file(text) from public;
grant execute on function private.is_attached_file(text) to anon, authenticated;

-- restrictive: applies on top of whichever policies grant delete
create policy "Attached files are only deleted by the server"
  on storage.objects
  as restrictive
  for delete
  using (bucket_id <> 'space-files' or not private.is_attached_file(name));
