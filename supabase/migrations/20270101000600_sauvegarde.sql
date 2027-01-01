-- La date de la dernière copie de secours, commune aux deux comptes : le rappel s'arrête dès que l'un des deux l'a faite.

alter table public.espaces add column sauvegarde_le timestamptz;

create function public.marquer_sauvegarde(p_espace uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_membre(p_espace);
  update public.espaces set sauvegarde_le = now(), seq = seq + 1 where id = p_espace;
end $$;
revoke all on function public.marquer_sauvegarde(uuid) from public, anon;
grant execute on function public.marquer_sauvegarde(uuid) to authenticated;

-- Inchangée, sauf la date de copie ajoutée à l'espace.
create or replace function public.synchroniser(p_espace uuid default null, p_depuis bigint default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_moi uuid := auth.uid(); v_espace uuid := p_espace; e public.espaces;
begin
  if v_espace is null then select espace_id into v_espace from public.membres where user_id = v_moi; end if;
  if v_espace is null then
    if v_moi is null or (auth.jwt() ->> 'client_id') is not null then raise exception 'Accès refusé' using errcode = '42501'; end if;
    return jsonb_build_object('espace', null);
  end if;
  perform public.exiger_membre(v_espace);
  select * into e from public.espaces where id = v_espace;
  return jsonb_build_object(
    'espace', jsonb_build_object('id', e.id, 'nom', e.nom, 'seq', e.seq, 'sauvegarde_le', e.sauvegarde_le),
    'membres', (select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'profil', m.profil, 'encre', m.encre, 'vu_seq', m.vu_seq)) from public.membres m where m.espace_id = v_espace),
    'fiches', (select coalesce(jsonb_agg(public.fiche_json(f)), '[]') from public.fiches f where f.espace_id = v_espace and f.seq > p_depuis and (p_depuis > 0 or f.supprime_le is null)),
    'avis', (select coalesce(jsonb_agg(to_jsonb(a) - 'espace_id'), '[]') from public.avis a where a.espace_id = v_espace and a.seq > p_depuis
             and (a.auteur = v_moi or a.groupe is null or public.groupe_devoile(v_espace, a.groupe))),
    'votes_caches', (select coalesce(jsonb_agg(jsonb_build_object('sujet_id', a.sujet_id, 'option', a.option, 'auteur', a.auteur, 'groupe', a.groupe)), '[]') from public.avis a
             where a.espace_id = v_espace and a.auteur <> v_moi and a.supprime_le is null and a.groupe is not null and not public.groupe_devoile(v_espace, a.groupe)),
    'devoilements', (select coalesce(jsonb_agg(jsonb_build_object('groupe', d.groupe, 'auteur', d.auteur, 'le', d.le)), '[]') from public.devoilements d where d.espace_id = v_espace),
    'journal', (select coalesce(jsonb_agg(to_jsonb(x) - 'espace_id' order by x.id), '[]') from (select * from public.journal j where j.espace_id = v_espace and j.seq > p_depuis order by j.id desc limit 300) x),
    'propositions', (select coalesce(jsonb_agg(to_jsonb(p) - 'espace_id' - 'seq'), '[]') from public.propositions p where p.espace_id = v_espace and (p.statut = 'en_attente' or p.traite_le > now() - interval '30 days')),
    'acces', (select coalesce(jsonb_agg(to_jsonb(a) - 'espace_id'), '[]') from public.acces_assistants a where a.espace_id = v_espace and a.user_id = v_moi)
  );
end $$;
