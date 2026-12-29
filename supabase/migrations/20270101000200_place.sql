-- L'app ne doit jamais dépasser la formule gratuite (1 Go de fichiers) : elle s'arrête d'elle-même avant.

create function public.place_utilisee() returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint from storage.objects o where o.bucket_id = 'documents' and (auth.jwt() ->> 'client_id') is null; -- rien pour les assistants
$$;
create function public.place_restante() returns boolean
language sql stable security definer set search_path = '' as $$ select public.place_utilisee() < 900000000 $$;
revoke all on function public.place_utilisee(), public.place_restante() from public, anon;
grant execute on function public.place_utilisee(), public.place_restante() to authenticated;

drop policy "carnet ajout" on storage.objects;
create policy "carnet ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.est_membre(public.espace_du_fichier(name)) and (select public.place_restante()));
