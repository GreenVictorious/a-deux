-- À deux — fondations.
--
-- Principe : aucune table n'est modifiable directement. Toute écriture passe par quelques fonctions
-- qui vérifient l'identité, valident chaque champ, fusionnent, journalisent et numérotent.
-- Un jeton d'assistant (OAuth) porte un « client_id » : il ne voit aucune table, seulement les
-- fonctions assistant_*, qui filtrent types et champs.

create extension if not exists pgcrypto with schema extensions;

-- ───────────────────────────── Tables ─────────────────────────────

create table public.espaces (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(nom) between 1 and 120),
  seq bigint not null default 0,
  cree_le timestamptz not null default now()
);

create table public.membres (
  espace_id uuid not null references public.espaces on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  profil text not null check (profil in ('Rebecca', 'Laurent')),
  encre text not null default '#2B4A9B' check (encre ~ '^#[0-9A-Fa-f]{6}$'),
  vu_seq bigint not null default 0,
  rejoint_le timestamptz not null default now(),
  primary key (espace_id, user_id),
  unique (espace_id, profil),
  unique (user_id)
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  espace_id uuid not null references public.espaces on delete cascade,
  profil text not null check (profil in ('Rebecca', 'Laurent')),
  code_hash text not null unique,
  cree_par uuid references auth.users on delete set null,
  cree_le timestamptz not null default now(),
  expire_le timestamptz not null default now() + interval '7 days',
  utilise_le timestamptz
);

create table public.fiches (
  id uuid primary key,
  espace_id uuid not null references public.espaces on delete cascade,
  type text not null,
  data jsonb not null default '{}',
  version integer not null default 1,
  champs jsonb not null default '{}',          -- version à laquelle chaque champ a changé
  cree_par uuid references auth.users on delete set null,
  cree_le timestamptz not null default now(),
  modifie_par uuid references auth.users on delete set null,
  modifie_le timestamptz not null default now(),
  supprime_le timestamptz,
  seq bigint not null
);
create index fiches_sync on public.fiches (espace_id, seq);
create index fiches_type on public.fiches (espace_id, type) where supprime_le is null;

create table public.avis (
  id uuid primary key default gen_random_uuid(),
  espace_id uuid not null references public.espaces on delete cascade,
  sujet_id uuid not null,
  option text not null default '' check (length(option) <= 80),
  auteur uuid not null references auth.users on delete cascade,
  nature text not null check (nature in ('avis', 'accord')),
  valeur text check (valeur in ('adore', 'pourquoi_pas', 'sans_moi', 'oui')),
  commentaire text check (length(commentaire) <= 2000),
  groupe text check (length(groupe) <= 80),    -- non nul : avis caché jusqu'à la révélation du groupe
  fige jsonb,                                  -- valeurs décisives au moment de l'accord
  modifie_le timestamptz not null default now(),
  supprime_le timestamptz,
  seq bigint not null,
  unique (espace_id, sujet_id, option, auteur, nature)
);
create index avis_sync on public.avis (espace_id, seq);

create table public.devoilements (
  espace_id uuid not null references public.espaces on delete cascade,
  groupe text not null check (length(groupe) between 1 and 80),
  auteur uuid not null references auth.users on delete cascade,
  le timestamptz not null default now(),
  primary key (espace_id, groupe, auteur)
);

create table public.journal (
  id bigint generated always as identity primary key,
  espace_id uuid not null references public.espaces on delete cascade,
  seq bigint not null,
  lot uuid not null,
  fiche_id uuid not null,
  type text not null,
  action text not null check (action in ('creer', 'modifier', 'supprimer', 'restaurer')),
  version_apres integer not null,
  changements jsonb not null default '{}',
  auteur uuid references auth.users on delete set null,
  canal text not null,
  client text,
  le timestamptz not null default now(),
  annule_lot uuid
);
create index journal_sync on public.journal (espace_id, seq desc);
create index journal_lot on public.journal (lot);

create table public.operations (
  espace_id uuid not null references public.espaces on delete cascade,
  cle text not null check (length(cle) between 1 and 200),
  empreinte text,
  lot uuid not null,
  recu jsonb not null,
  auteur uuid references auth.users on delete set null,
  canal text not null,
  le timestamptz not null default now(),
  primary key (espace_id, cle)
);

create table public.propositions (
  id uuid primary key default gen_random_uuid(),
  espace_id uuid not null references public.espaces on delete cascade,
  cle text not null,
  contrat jsonb not null,
  auteur uuid not null references auth.users on delete cascade,
  client text,
  statut text not null default 'en_attente' check (statut in ('en_attente', 'acceptee', 'refusee')),
  cree_le timestamptz not null default now(),
  traite_par uuid references auth.users on delete set null,
  traite_le timestamptz,
  seq bigint not null,
  unique (espace_id, cle)
);

create table public.acces_assistants (
  id uuid primary key default gen_random_uuid(),
  espace_id uuid not null references public.espaces on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  client_id text not null,
  nom text not null check (length(nom) between 1 and 120),
  portee text not null check (portee in ('lecture', 'ecriture')),
  cree_le timestamptz not null default now(),
  revoque_le timestamptz,
  dernier_usage timestamptz,
  unique (user_id, client_id)
);

create table public.recherches (
  espace_id uuid not null references public.espaces on delete cascade,
  mois text not null,
  nombre integer not null default 0,
  primary key (espace_id, mois)
);

-- ───────────────────────────── Identité ─────────────────────────────

create function public.est_membre(p_espace uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (auth.jwt() ->> 'client_id') is null
     and exists (select 1 from public.membres m where m.espace_id = p_espace and m.user_id = auth.uid());
$$;

create function public.exiger_membre(p_espace uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.est_membre(p_espace) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

/* Un assistant n'agit que s'il a été autorisé dans l'app, et tant qu'il ne l'est pas moins. */
create function public.exiger_assistant(p_ecriture boolean) returns public.acces_assistants
language plpgsql security definer set search_path = '' as $$
declare a public.acces_assistants;
begin
  update public.acces_assistants x set dernier_usage = now()
   where x.user_id = auth.uid() and x.client_id = auth.jwt() ->> 'client_id' and x.revoque_le is null
     and exists (select 1 from public.membres m where m.espace_id = x.espace_id and m.user_id = x.user_id)
  returning x.* into a;
  if a.id is null then
    raise exception 'Cet assistant n’est pas autorisé dans le carnet' using errcode = '42501';
  end if;
  if p_ecriture and a.portee <> 'ecriture' then
    raise exception 'Cet assistant n’a qu’un accès en lecture' using errcode = '42501';
  end if;
  return a;
end $$;

-- ───────────────────────────── Validation ─────────────────────────────

create function public.refuser(p_message text) returns void
language plpgsql immutable set search_path = '' as $$
begin raise exception '%', p_message using errcode = 'AD422'; end $$;

create function public.valider_valeur(p_spec jsonb, p_val jsonb, p_nom text, p_espace uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  t text := p_spec ->> 't';
  genre text := jsonb_typeof(p_val);
  s text; n numeric; k text; v jsonb; maxi numeric;
begin
  if p_val is null or genre = 'null' then
    if (p_spec ->> 'requis')::boolean then perform public.refuser(format('« %s » est obligatoire', p_nom)); end if;
    return;
  end if;
  s := p_val #>> '{}';
  if t in ('texte', 'long') then
    maxi := coalesce((p_spec ->> 'max')::numeric, case t when 'texte' then 300 else 8000 end);
    if genre <> 'string' then perform public.refuser(format('« %s » doit être un texte', p_nom)); end if;
    if (p_spec ->> 'requis')::boolean and btrim(s) = '' then perform public.refuser(format('« %s » est obligatoire', p_nom)); end if;
    if length(s) > maxi then perform public.refuser(format('« %s » dépasse %s caractères', p_nom, maxi)); end if;
  elsif t = 'url' then
    if genre <> 'string' or s !~* '^https?://[^[:space:]<>"]{3,2000}$' then perform public.refuser(format('« %s » doit être un lien http(s)', p_nom)); end if;
  elsif t = 'couleur' then
    if genre <> 'string' or s !~ '^#[0-9A-Fa-f]{6}$' then perform public.refuser(format('« %s » doit être une couleur', p_nom)); end if;
  elsif t = 'date' then
    if genre <> 'string' or s !~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' or to_char(to_date(s, 'YYYY-MM-DD'), 'YYYY-MM-DD') <> s then
      perform public.refuser(format('« %s » doit être une date AAAA-MM-JJ', p_nom)); end if;
  elsif t = 'heure' then
    if genre <> 'string' or s !~ '^([01]\d|2[0-3]):[0-5]\d$' then perform public.refuser(format('« %s » doit être une heure HH:MM', p_nom)); end if;
  elsif t = 'bool' then
    if genre <> 'boolean' then perform public.refuser(format('« %s » doit valoir vrai ou faux', p_nom)); end if;
  elsif t in ('entier', 'centimes') then
    if genre <> 'number' then perform public.refuser(format('« %s » doit être un nombre', p_nom)); end if;
    n := s::numeric;
    maxi := coalesce((p_spec ->> 'max')::numeric, case t when 'centimes' then 1000000000 else 1000000 end);
    if n <> trunc(n) then perform public.refuser(format('« %s » doit être un nombre entier', p_nom)); end if;
    if n < coalesce((p_spec ->> 'min')::numeric, -maxi) or n > maxi then perform public.refuser(format('« %s » est hors limites', p_nom)); end if;
  elsif t = 'choix' then
    if genre <> 'string' or not (p_spec -> 'valeurs') ? s then perform public.refuser(format('« %s » : valeur inattendue', p_nom)); end if;
  elsif t = 'ref' then
    perform public.valider_ref(p_spec ->> 'vers', p_val, p_nom, p_espace);
  elsif t = 'refs' then
    if genre <> 'array' or jsonb_array_length(p_val) > 200 then perform public.refuser(format('« %s » doit être une liste', p_nom)); end if;
    for v in select * from jsonb_array_elements(p_val) loop perform public.valider_ref(p_spec ->> 'vers', v, p_nom, p_espace); end loop;
  elsif t = 'liste' then
    if genre <> 'array' or jsonb_array_length(p_val) > coalesce((p_spec ->> 'max')::int, 50) then perform public.refuser(format('« %s » doit être une liste', p_nom)); end if;
    for v in select * from jsonb_array_elements(p_val) loop
      if jsonb_typeof(v) <> 'string' or length(v #>> '{}') > 300 then perform public.refuser(format('« %s » doit contenir des textes', p_nom)); end if;
    end loop;
  elsif t = 'carte' then
    if genre <> 'object' then perform public.refuser(format('« %s » doit être un ensemble de valeurs', p_nom)); end if;
    if (select count(*) from jsonb_object_keys(p_val)) > 200 then perform public.refuser(format('« %s » contient trop de valeurs', p_nom)); end if;
    for k, v in select * from jsonb_each(p_val) loop
      if k !~ '^[A-Za-z0-9_-]{1,80}$' then perform public.refuser(format('« %s » : clé inattendue', p_nom)); end if;
      perform public.valider_valeur(p_spec -> 'de', v, p_nom, p_espace);
    end loop;
  elsif t = 'json' then
    if length(p_val::text) > coalesce((p_spec ->> 'max')::int, 20000) then perform public.refuser(format('« %s » est trop volumineux', p_nom)); end if;
  else
    perform public.refuser(format('« %s » : type inconnu', p_nom));
  end if;
end $$;

create function public.valider_ref(p_vers text, p_val jsonb, p_nom text, p_espace uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare s text := p_val #>> '{}';
begin
  if jsonb_typeof(p_val) <> 'string' or s !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    perform public.refuser(format('« %s » doit être l’identifiant d’une fiche', p_nom));
  end if;
  if not exists (select 1 from public.fiches f where f.id = s::uuid and f.espace_id = p_espace and (p_vers = '*' or f.type = p_vers)) then
    perform public.refuser(format('« %s » : fiche introuvable', p_nom));
  end if;
end $$;

/* Spécification d'un champ, y compris une entrée de carte : « presences.<id> ». */
create function public.spec_champ(p_type text, p_cle text) returns jsonb
language sql stable set search_path = '' as $$
  select case
    when position('.' in p_cle) = 0 then public.schema_fiches() -> p_type -> 'champs' -> p_cle
    when public.schema_fiches() -> p_type -> 'champs' -> split_part(p_cle, '.', 1) ->> 't' = 'carte'
     and substr(p_cle, position('.' in p_cle) + 1) ~ '^[A-Za-z0-9_-]{1,80}$'
      then (public.schema_fiches() -> p_type -> 'champs' -> split_part(p_cle, '.', 1) -> 'de')
           || jsonb_build_object('l', public.schema_fiches() -> p_type -> 'champs' -> split_part(p_cle, '.', 1) ->> 'l')
  end;
$$;

create function public.lire_champ(p_data jsonb, p_cle text) returns jsonb
language sql immutable set search_path = '' as $$
  select nullif(case when position('.' in p_cle) = 0 then p_data -> p_cle
    else p_data -> split_part(p_cle, '.', 1) -> substr(p_cle, position('.' in p_cle) + 1) end, 'null'::jsonb);
$$;

create function public.ecrire_champ(p_data jsonb, p_cle text, p_val jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare racine text := split_part(p_cle, '.', 1); sous text;
begin
  if position('.' in p_cle) = 0 then
    if p_val is null or p_val = 'null'::jsonb then return p_data - p_cle; end if;
    return p_data || jsonb_build_object(p_cle, p_val);
  end if;
  sous := substr(p_cle, position('.' in p_cle) + 1);
  if p_val is null or p_val = 'null'::jsonb then
    return p_data || jsonb_build_object(racine, coalesce(p_data -> racine, '{}') - sous);
  end if;
  return p_data || jsonb_build_object(racine, coalesce(p_data -> racine, '{}') || jsonb_build_object(sous, p_val));
end $$;

create function public.fiche_json(f public.fiches) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'type', f.type, 'data', f.data, 'version', f.version, 'cree_par', f.cree_par, 'cree_le', f.cree_le,
    'modifie_par', f.modifie_par, 'modifie_le', f.modifie_le, 'supprime_le', f.supprime_le, 'seq', f.seq);
$$;

-- ───────────────────────────── Écriture ─────────────────────────────

create function public.conflit(p_message text, p_conflits jsonb) returns void
language plpgsql immutable set search_path = '' as $$
begin raise exception '%', p_message using errcode = 'AD409', detail = p_conflits::text; end $$;

create function public.appliquer_operation(
  p_espace uuid, p_op jsonb, p_seq bigint, p_lot uuid, p_auteur uuid, p_canal text, p_client text, p_annule uuid default null
) returns public.fiches
language plpgsql security definer set search_path = '' as $$
declare
  f public.fiches; v_type text; v_id uuid; k text; v jsonb; spec jsonb; actuel jsonb;
  v_action text := p_op ->> 'action'; v_champs jsonb := coalesce(p_op -> 'champs', '{}'); v_changements jsonb := '{}'; v_conflits jsonb := '[]';
begin
  if coalesce(p_op ->> 'id', '') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then perform public.refuser('Identifiant de fiche invalide'); end if;
  if jsonb_typeof(v_champs) <> 'object' or length(v_champs::text) > 100000 then perform public.refuser('Champs invalides ou trop volumineux'); end if;
  v_id := (p_op ->> 'id')::uuid;

  if v_action = 'creer' then
    v_type := p_op ->> 'type';
    if v_type is null or not public.schema_fiches() ? v_type then perform public.refuser('Type de fiche inconnu'); end if;
    if exists (select 1 from public.fiches where id = v_id) then
      perform public.conflit('Cette fiche existe déjà', jsonb_build_array(jsonb_build_object('id', v_id, 'champ', null, 'motif', 'existe')));
    end if;
    if v_type = 'projet' and exists (select 1 from public.fiches where espace_id = p_espace and type = 'projet' and supprime_le is null) then
      perform public.refuser('Le carnet a déjà été ouvert par l’autre : vos réponses se reprennent dans les réglages');
    end if;
    select coalesce(jsonb_object_agg(key, value), '{}') into v_champs from jsonb_each(v_champs) where value <> 'null'::jsonb;
    for k, v in select * from jsonb_each(v_champs) loop
      spec := public.schema_fiches() -> v_type -> 'champs' -> k;
      if spec is null then perform public.refuser(format('Champ inconnu : %s', k)); end if;
      perform public.valider_valeur(spec, v, coalesce(spec ->> 'l', k), p_espace);
      v_changements := v_changements || jsonb_build_object(k, jsonb_build_object('apres', v));
    end loop;
    for k, spec in select * from jsonb_each(public.schema_fiches() -> v_type -> 'champs') loop
      if (spec ->> 'requis')::boolean and not v_champs ? k then perform public.refuser(format('« %s » est obligatoire', spec ->> 'l')); end if;
    end loop;
    insert into public.fiches (id, espace_id, type, data, version, champs, cree_par, modifie_par, seq)
    values (v_id, p_espace, v_type, v_champs, 1, coalesce((select jsonb_object_agg(x, 1) from jsonb_object_keys(v_champs) x), '{}'), p_auteur, p_auteur, p_seq)
    returning * into f;
  else
    select * into f from public.fiches where id = v_id and espace_id = p_espace for update;
    if f.id is null then
      perform public.conflit('Fiche introuvable', jsonb_build_array(jsonb_build_object('id', v_id, 'champ', null, 'motif', 'introuvable')));
    end if;

    if v_action = 'modifier' then
      if f.supprime_le is not null then
        perform public.conflit('Cette fiche a été supprimée', jsonb_build_array(jsonb_build_object('id', v_id, 'type', f.type, 'champ', null, 'motif', 'supprimee', 'version', f.version)));
      end if;
      if v_champs = '{}' then perform public.refuser('Rien à modifier'); end if;
      if (p_op ->> 'strict')::boolean and (p_op ->> 'base')::int is distinct from f.version then
        perform public.conflit('La fiche a changé depuis', jsonb_build_array(jsonb_build_object('id', v_id, 'type', f.type, 'champ', null, 'motif', 'version', 'version', f.version)));
      end if;
      for k, v in select * from jsonb_each(v_champs) loop
        spec := public.spec_champ(f.type, k);
        if spec is null then perform public.refuser(format('Champ inconnu : %s', k)); end if;
        if spec ->> 't' = 'carte' then perform public.refuser(format('« %s » se modifie valeur par valeur', spec ->> 'l')); end if;
        perform public.valider_valeur(spec, v, coalesce(spec ->> 'l', k), p_espace);
        actuel := public.lire_champ(f.data, k);
        if actuel is distinct from nullif(v, 'null'::jsonb) then
          -- Conflit seulement si CE champ a bougé depuis ce que la personne avait sous les yeux.
          if coalesce(p_op -> 'avant', '{}') ? k then
            if actuel is distinct from nullif(p_op -> 'avant' -> k, 'null'::jsonb) then
              v_conflits := v_conflits || jsonb_build_object('id', v_id, 'type', f.type, 'champ', k, 'motif', 'champ', 'actuel', actuel, 'propose', v, 'version', f.version);
            end if;
          elsif p_op ->> 'base' is null then
            perform public.refuser('Version de départ manquante');
          elsif coalesce((f.champs ->> k)::int, 0) > (p_op ->> 'base')::int then
            v_conflits := v_conflits || jsonb_build_object('id', v_id, 'type', f.type, 'champ', k, 'motif', 'champ', 'actuel', actuel, 'propose', v, 'version', f.version);
          end if;
          v_changements := v_changements || jsonb_build_object(k, jsonb_strip_nulls(jsonb_build_object('avant', actuel, 'apres', v)));
          f.data := public.ecrire_champ(f.data, k, v);
          f.champs := f.champs || jsonb_build_object(k, f.version + 1);
        end if;
      end loop;
      if v_conflits <> '[]' then perform public.conflit('Ce champ a été modifié entre-temps', v_conflits); end if;
      if v_changements = '{}' then return f; end if;
    elsif v_action = 'supprimer' then
      if f.supprime_le is not null then return f; end if;
      if (p_op ->> 'base')::int < f.version and f.modifie_par is distinct from p_auteur then
        perform public.conflit('La fiche a changé depuis', jsonb_build_array(jsonb_build_object('id', v_id, 'type', f.type, 'champ', null, 'motif', 'version', 'version', f.version)));
      end if;
      f.supprime_le := now();
    elsif v_action = 'restaurer' then
      if f.supprime_le is null then return f; end if;
      f.supprime_le := null;
    else
      perform public.refuser('Action inconnue');
    end if;

    update public.fiches x set data = f.data, champs = f.champs, supprime_le = f.supprime_le, version = x.version + 1,
      modifie_par = p_auteur, modifie_le = now(), seq = p_seq
    where x.id = f.id returning * into f;
  end if;

  insert into public.journal (espace_id, seq, lot, fiche_id, type, action, version_apres, changements, auteur, canal, client, annule_lot)
  values (p_espace, p_seq, p_lot, f.id, f.type, v_action, f.version, v_changements, p_auteur, p_canal, p_client, p_annule);
  return f;
end $$;

/* Applique des lots. Chaque lot est tout ou rien ; sa clé garantit une exécution unique. */
create function public.executer_lots(p_espace uuid, p_lots jsonb, p_canal text, p_auteur uuid, p_client text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  l jsonb; o jsonb; v_seq bigint; v_lot uuid; f public.fiches; v_fiches jsonb; v_recu jsonb; v_recus jsonb := '[]';
  v_empreinte text; v_ancien public.operations; v_detail text; v_message text;
begin
  if jsonb_typeof(p_lots) <> 'array' or jsonb_array_length(p_lots) > 200 then perform public.refuser('Trop d’opérations à la fois'); end if;
  -- Un seul écrivain à la fois par espace : les numéros de séquence suivent l'ordre réel.
  perform 1 from public.espaces where id = p_espace for update;

  for l in select * from jsonb_array_elements(p_lots) loop
    v_ancien := null;
    v_empreinte := case when l ? 'contrat' then md5((l -> 'contrat')::text) end;
    select * into v_ancien from public.operations where espace_id = p_espace and cle = l ->> 'cle';
    if v_ancien.cle is not null then
      v_recus := v_recus || case
        when v_ancien.empreinte is not distinct from v_empreinte
          then v_ancien.recu || jsonb_build_object('statut', 'deja_applique')
        else jsonb_build_object('cle', l ->> 'cle', 'statut', 'cle_reutilisee', 'message', 'Cet identifiant a déjà servi pour une demande différente') end;
      continue;
    end if;

    begin
      if coalesce(l ->> 'cle', '') = '' then perform public.refuser('Clé d’opération manquante'); end if;
      if jsonb_typeof(l -> 'operations') <> 'array' or jsonb_array_length(l -> 'operations') not between 1 and 600 then
        perform public.refuser('Lot vide ou trop volumineux');
      end if;
      update public.espaces set seq = seq + 1 where id = p_espace returning seq into v_seq;
      v_lot := gen_random_uuid();
      v_fiches := '{}';
      for o in select * from jsonb_array_elements(l -> 'operations') loop
        f := public.appliquer_operation(p_espace, o, v_seq, v_lot, p_auteur, p_canal, p_client);
        v_fiches := v_fiches || jsonb_build_object(f.id::text, public.fiche_json(f));
      end loop;
      if l ? 'proposition_id' then
        update public.propositions set statut = 'acceptee', traite_par = p_auteur, traite_le = now(), seq = v_seq
        where id = (l ->> 'proposition_id')::uuid and espace_id = p_espace and statut = 'en_attente';
        if not found then perform public.conflit('Cette proposition a déjà été traitée', '[]'); end if;
      end if;
      v_recu := jsonb_build_object('cle', l ->> 'cle', 'statut', 'applique', 'lot', v_lot, 'seq', v_seq,
        'fiches', (select coalesce(jsonb_agg(value), '[]') from jsonb_each(v_fiches)));
      insert into public.operations (espace_id, cle, empreinte, lot, recu, auteur, canal)
      values (p_espace, l ->> 'cle', v_empreinte, v_lot,
        v_recu || jsonb_build_object('fiches', (select coalesce(jsonb_agg(jsonb_build_object('id', value -> 'id', 'type', value -> 'type', 'version', value -> 'version')), '[]') from jsonb_each(v_fiches))),
        p_auteur, p_canal);
    exception
      when sqlstate 'AD409' then
        get stacked diagnostics v_detail = pg_exception_detail, v_message = message_text;
        v_recu := jsonb_build_object('cle', l ->> 'cle', 'statut', 'conflit', 'message', v_message, 'conflits', v_detail::jsonb);
      when sqlstate 'AD422' then
        get stacked diagnostics v_message = message_text;
        v_recu := jsonb_build_object('cle', l ->> 'cle', 'statut', 'refuse', 'message', v_message);
      when invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow or invalid_datetime_format then
        v_recu := jsonb_build_object('cle', l ->> 'cle', 'statut', 'refuse', 'message', 'Valeur illisible');
    end;
    v_recus := v_recus || v_recu;
  end loop;
  return v_recus;
end $$;

create function public.appliquer_lots(p_espace uuid, p_lots jsonb, p_canal text default 'app') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_auteur uuid := public.exiger_membre(p_espace);
begin
  if p_canal not in ('app', 'import', 'assistant_valide', 'restauration') then perform public.refuser('Canal inconnu'); end if;
  return public.executer_lots(p_espace, p_lots, p_canal, v_auteur, null);
end $$;

/* Annuler un lot sans jamais écraser un changement plus récent. */
create function public.executer_annulation(p_espace uuid, p_lot uuid, p_auteur uuid, p_canal text, p_client text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j public.journal; f public.fiches; k text; c jsonb; v_seq bigint; v_lot uuid := gen_random_uuid(); v_op jsonb; v_conflits jsonb := '[]'; v_fiches jsonb := '[]'; v_detail text; v_message text;
begin
  if exists (select 1 from public.journal where espace_id = p_espace and annule_lot = p_lot) then
    return jsonb_build_object('statut', 'deja_applique', 'message', 'Ce changement est déjà annulé');
  end if;
  begin
    update public.espaces set seq = seq + 1 where id = p_espace returning seq into v_seq;
    for j in select * from public.journal where espace_id = p_espace and lot = p_lot order by id desc loop
      select * into f from public.fiches where id = j.fiche_id and espace_id = p_espace for update;
      if j.action = 'creer' then
        if f.supprime_le is null and f.data is distinct from (select coalesce(jsonb_object_agg(x.key, x.value -> 'apres'), '{}') from jsonb_each(j.changements) x) then
          v_conflits := v_conflits || jsonb_build_object('id', f.id, 'type', f.type, 'champ', null, 'motif', 'version', 'version', f.version); continue;
        end if;
        v_op := jsonb_build_object('action', 'supprimer', 'id', f.id);
      elsif j.action = 'supprimer' then v_op := jsonb_build_object('action', 'restaurer', 'id', f.id);
      elsif j.action = 'restaurer' then v_op := jsonb_build_object('action', 'supprimer', 'id', f.id);
      else
        v_op := '{}';
        for k, c in select * from jsonb_each(j.changements) loop
          if public.lire_champ(f.data, k) is distinct from nullif(c -> 'apres', 'null'::jsonb) then
            v_conflits := v_conflits || jsonb_build_object('id', f.id, 'type', f.type, 'champ', k, 'motif', 'champ', 'actuel', public.lire_champ(f.data, k), 'propose', c -> 'avant', 'version', f.version);
          end if;
          v_op := v_op || jsonb_build_object(k, coalesce(c -> 'avant', 'null'::jsonb));
        end loop;
        v_op := jsonb_build_object('action', 'modifier', 'id', f.id, 'base', f.version, 'champs', v_op);
      end if;
      if v_conflits = '[]' then
        f := public.appliquer_operation(p_espace, v_op, v_seq, v_lot, p_auteur, p_canal, p_client, p_lot);
        v_fiches := v_fiches || public.fiche_json(f);
      end if;
    end loop;
    if v_conflits <> '[]' then perform public.conflit('Un changement plus récent serait écrasé', v_conflits); end if;
    if v_fiches = '[]' then perform public.refuser('Rien à annuler'); end if;
    return jsonb_build_object('statut', 'applique', 'lot', v_lot, 'seq', v_seq, 'fiches', v_fiches);
  exception
    when sqlstate 'AD409' then
      get stacked diagnostics v_detail = pg_exception_detail, v_message = message_text;
      return jsonb_build_object('statut', 'conflit', 'message', v_message, 'conflits', v_detail::jsonb);
    when sqlstate 'AD422' then
      get stacked diagnostics v_message = message_text;
      return jsonb_build_object('statut', 'refuse', 'message', v_message);
  end;
end $$;

create function public.annuler_lot(p_espace uuid, p_lot uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin return public.executer_annulation(p_espace, p_lot, public.exiger_membre(p_espace), 'app', null); end $$;

/* Pour l'aperçu d'un import : ces opérations ont-elles déjà été exécutées ? */
create function public.verifier_operations(p_espace uuid, p_operations jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_membre(p_espace);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', o ->> 'id',
      'etat', case when x.cle is null then 'nouvelle' when x.empreinte = md5(o::text) then 'deja_executee' else 'modifiee' end, 'recu', x.recu, 'le', x.le)), '[]')
    from jsonb_array_elements(p_operations) o
    left join public.operations x on x.espace_id = p_espace and x.cle = 'contrat:' || (o ->> 'id'));
end $$;

-- ───────────────────────────── Avis et accords ─────────────────────────────

create function public.groupe_devoile(p_espace uuid, p_groupe text) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) >= 2 from public.devoilements d where d.espace_id = p_espace and d.groupe = p_groupe;
$$;

/* L'auteur est toujours la personne connectée : personne ne vote pour l'autre. */
create function public.donner_avis(
  p_espace uuid, p_sujet uuid, p_nature text, p_valeur text, p_commentaire text default null, p_option text default '', p_groupe text default null, p_fige jsonb default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_auteur uuid := public.exiger_membre(p_espace); v_seq bigint;
begin
  if not exists (select 1 from public.fiches where id = p_sujet and espace_id = p_espace) then perform public.refuser('Fiche introuvable'); end if;
  if length(coalesce(p_fige, '{}')::text) > 20000 then perform public.refuser('Trop volumineux'); end if;
  update public.espaces set seq = seq + 1 where id = p_espace returning seq into v_seq;
  insert into public.avis as a (espace_id, sujet_id, option, auteur, nature, valeur, commentaire, groupe, fige, seq)
  values (p_espace, p_sujet, coalesce(p_option, ''), v_auteur, p_nature, p_valeur, nullif(btrim(p_commentaire), ''), nullif(p_groupe, ''), p_fige, v_seq)
  on conflict (espace_id, sujet_id, option, auteur, nature) do update
    set valeur = excluded.valeur, commentaire = excluded.commentaire, groupe = excluded.groupe, fige = excluded.fige,
        modifie_le = now(), supprime_le = null, seq = excluded.seq;
end $$;

create function public.retirer_avis(p_espace uuid, p_sujet uuid, p_nature text, p_option text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare v_auteur uuid := public.exiger_membre(p_espace); v_seq bigint;
begin
  update public.espaces set seq = seq + 1 where id = p_espace returning seq into v_seq;
  update public.avis set supprime_le = now(), modifie_le = now(), seq = v_seq
  where espace_id = p_espace and sujet_id = p_sujet and nature = p_nature and option = coalesce(p_option, '') and auteur = v_auteur;
end $$;

/* Chacun déclare avoir terminé ; les avis du groupe s'ouvrent quand les deux l'ont fait. */
create function public.devoiler(p_espace uuid, p_groupe text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_auteur uuid := public.exiger_membre(p_espace); v_seq bigint;
begin
  update public.espaces set seq = seq + 1 where id = p_espace returning seq into v_seq;
  insert into public.devoilements (espace_id, groupe, auteur) values (p_espace, p_groupe, v_auteur) on conflict do nothing;
  if public.groupe_devoile(p_espace, p_groupe) then
    update public.avis set seq = v_seq where espace_id = p_espace and groupe = p_groupe;
    return true;
  end if;
  return false;
end $$;

-- ───────────────────────────── Lecture ─────────────────────────────

create function public.synchroniser(p_espace uuid default null, p_depuis bigint default 0) returns jsonb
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
    'espace', jsonb_build_object('id', e.id, 'nom', e.nom, 'seq', e.seq),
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

create function public.marquer_vu(p_espace uuid, p_seq bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_moi uuid := public.exiger_membre(p_espace);
begin update public.membres set vu_seq = greatest(vu_seq, p_seq) where espace_id = p_espace and user_id = v_moi; end $$;

create function public.choisir_encre(p_espace uuid, p_encre text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_moi uuid := public.exiger_membre(p_espace);
begin
  update public.membres set encre = p_encre where espace_id = p_espace and user_id = v_moi;
  update public.espaces set seq = seq + 1 where id = p_espace;
end $$;

-- ───────────────────────────── Invitations ─────────────────────────────

create function public.hacher(p_code text) returns text
language sql immutable set search_path = '' as $$ select encode(extensions.digest(p_code, 'sha256'), 'hex'); $$;

/* Renvoie un code à usage unique, valable 7 jours. Seule son empreinte est conservée. */
create function public.creer_invitation(p_espace uuid, p_profil text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_moi uuid := public.exiger_membre(p_espace); v_code text := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
begin
  if p_profil not in ('Rebecca', 'Laurent') then perform public.refuser('Profil inconnu'); end if;
  update public.invitations set expire_le = now() where espace_id = p_espace and profil = p_profil and utilise_le is null;
  insert into public.invitations (espace_id, profil, code_hash, cree_par) values (p_espace, p_profil, public.hacher(v_code), v_moi);
  return v_code;
end $$;

/* Réservé au serveur : vérifie un code sans le consommer. */
create function public.lire_invitation(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', i.id, 'espace_id', i.espace_id, 'profil', i.profil, 'user_id', m.user_id)
  from public.invitations i left join public.membres m on m.espace_id = i.espace_id and m.profil = i.profil
  where i.code_hash = public.hacher(p_code) and i.utilise_le is null and i.expire_le > now();
$$;

create function public.consommer_invitation(p_code text, p_user uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare i public.invitations;
begin
  update public.invitations set utilise_le = now()
  where code_hash = public.hacher(p_code) and utilise_le is null and expire_le > now() returning * into i;
  if i.id is null then perform public.refuser('Invitation expirée ou déjà utilisée'); end if;
  insert into public.membres (espace_id, user_id, profil, encre)
  values (i.espace_id, p_user, i.profil, case i.profil when 'Rebecca' then '#C2452D' else '#2B4A9B' end)
  on conflict (espace_id, user_id) do nothing;
  update public.espaces set seq = seq + 1 where id = i.espace_id;
  return i.espace_id;
end $$;

/* Réservé au serveur : crée l'unique espace de cette installation. */
create function public.initialiser_espace(p_user uuid, p_profil text, p_nom text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform pg_advisory_xact_lock(4242);
  if exists (select 1 from public.espaces) then perform public.refuser('Le carnet existe déjà : demandez une invitation'); end if;
  insert into public.espaces (nom, seq) values (p_nom, 1) returning id into v_id;
  insert into public.membres (espace_id, user_id, profil, encre) values (v_id, p_user, p_profil, case p_profil when 'Rebecca' then '#C2452D' else '#2B4A9B' end);
  return v_id;
end $$;

create function public.installation_faite() returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.espaces); $$;

-- ───────────────────────────── Assistants ─────────────────────────────

create function public.autoriser_assistant(p_espace uuid, p_client_id text, p_nom text, p_portee text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_moi uuid := public.exiger_membre(p_espace);
begin
  insert into public.acces_assistants (espace_id, user_id, client_id, nom, portee) values (p_espace, v_moi, p_client_id, left(p_nom, 120), p_portee)
  on conflict (user_id, client_id) do update set portee = excluded.portee, nom = excluded.nom, revoque_le = null, cree_le = now();
  update public.espaces set seq = seq + 1 where id = p_espace;
end $$;

create function public.revoquer_assistant(p_espace uuid, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_moi uuid := public.exiger_membre(p_espace);
begin
  update public.acces_assistants set revoque_le = now() where id = p_id and espace_id = p_espace and user_id = v_moi;
  update public.espaces set seq = seq + 1 where id = p_espace;
end $$;

/* Une fiche telle qu'un assistant a le droit de la voir. */
create function public.fiche_pour_ia(f public.fiches) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'type', f.type, 'version', f.version, 'modifie_le', f.modifie_le, 'cree_le', f.cree_le,
    'cree_par', f.cree_par, 'modifie_par', f.modifie_par, 'supprime_le', f.supprime_le,
    'data', (select coalesce(jsonb_object_agg(k, v), '{}') from jsonb_each(f.data) d(k, v) where (public.schema_fiches() -> f.type -> 'ia' -> 'lire') ? k));
$$;

create function public.assistant_etat() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.acces_assistants := public.exiger_assistant(false);
begin
  return jsonb_build_object(
    'espace', (select jsonb_build_object('id', e.id, 'nom', e.nom, 'seq', e.seq) from public.espaces e where e.id = a.espace_id),
    'moi', a.user_id, 'portee', a.portee, 'client', a.nom,
    'membres', (select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'profil', m.profil)) from public.membres m where m.espace_id = a.espace_id),
    'fiches', (select coalesce(jsonb_agg(public.fiche_pour_ia(f)), '[]') from public.fiches f
               where f.espace_id = a.espace_id and f.supprime_le is null and jsonb_array_length(public.schema_fiches() -> f.type -> 'ia' -> 'lire') > 0),
    -- Uniquement les avis déjà visibles par les deux ; jamais les commentaires.
    'avis', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'sujet_id', v.sujet_id, 'option', v.option, 'auteur', v.auteur, 'nature', v.nature, 'valeur', v.valeur, 'fige', v.fige, 'modifie_le', v.modifie_le)), '[]')
             from public.avis v where v.espace_id = a.espace_id and v.supprime_le is null and (v.groupe is null or public.groupe_devoile(a.espace_id, v.groupe))),
    'propositions', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'cle', p.cle, 'statut', p.statut, 'contrat', p.contrat)), '[]') from public.propositions p where p.espace_id = a.espace_id and p.auteur = a.user_id)
  );
end $$;

/* Écriture directe, limitée aux créations et modifications réversibles prévues par le schéma. */
create function public.assistant_appliquer(p_lots jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.acces_assistants := public.exiger_assistant(true); o jsonb; k text; v jsonb; v_type text; ia jsonb;
begin
  if jsonb_typeof(p_lots) <> 'array' or jsonb_array_length(p_lots) > 20 then perform public.refuser('Vingt opérations au plus à la fois'); end if;
  for o in select x from jsonb_array_elements(p_lots) l, jsonb_array_elements(l -> 'operations') x loop
    v_type := case when o ->> 'action' = 'creer' then o ->> 'type' else (select f.type from public.fiches f where f.id = (o ->> 'id')::uuid and f.espace_id = a.espace_id) end;
    ia := public.schema_fiches() -> v_type -> 'ia';
    if ia is null or not (
      (o ->> 'action' = 'creer' and (ia ->> 'creer')::boolean)
      or (o ->> 'action' = 'modifier' and (o ->> 'strict')::boolean and not exists (
        select 1 from jsonb_object_keys(o -> 'champs') c where not (ia -> 'modifier') ? c))
    ) then
      raise exception 'Cette action demande une validation dans l’app' using errcode = '42501';
    end if;
    for k, v in select * from jsonb_each(o -> 'champs') loop
      if not (ia -> 'lire') ? k or coalesce(ia -> 'interdits' -> k, '[]') ? (v #>> '{}') then
        raise exception 'Le champ « % » demande une validation dans l’app', k using errcode = '42501';
      end if;
    end loop;
  end loop;
  return public.executer_lots(a.espace_id, (select jsonb_agg(l - 'proposition_id') from jsonb_array_elements(p_lots) l), 'assistant', a.user_id, a.nom);
end $$;

create function public.assistant_annuler(p_lot uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.acces_assistants := public.exiger_assistant(true);
begin
  if not exists (select 1 from public.journal where espace_id = a.espace_id and lot = p_lot and canal = 'assistant' and auteur = a.user_id and client = a.nom) then
    raise exception 'Un assistant ne peut annuler que ses propres ajouts' using errcode = '42501';
  end if;
  return public.executer_annulation(a.espace_id, p_lot, a.user_id, 'assistant', a.nom);
end $$;

/* Dépose des demandes sensibles : rien n'est appliqué, les deux verront l'avant et l'après dans l'app. */
create function public.assistant_proposer(p_operations jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.acces_assistants := public.exiger_assistant(true); o jsonb; v_seq bigint; p public.propositions; v_recus jsonb := '[]';
begin
  if jsonb_typeof(p_operations) <> 'array' or jsonb_array_length(p_operations) not between 1 and 50 or length(p_operations::text) > 100000 then perform public.refuser('Demande vide ou trop volumineuse'); end if;
  update public.espaces set seq = seq + 1 where id = a.espace_id returning seq into v_seq;
  for o in select * from jsonb_array_elements(p_operations) loop
    if coalesce(o ->> 'id', '') = '' then perform public.refuser('Identifiant d’opération manquant'); end if;
    select * into p from public.propositions where espace_id = a.espace_id and cle = o ->> 'id';
    if p.id is null then
      insert into public.propositions (espace_id, cle, contrat, auteur, client, seq) values (a.espace_id, o ->> 'id', o, a.user_id, a.nom, v_seq) returning * into p;
      v_recus := v_recus || jsonb_build_object('id', o ->> 'id', 'statut', 'en_attente', 'proposition_id', p.id);
    elsif p.contrat = o then
      v_recus := v_recus || jsonb_build_object('id', o ->> 'id', 'statut', p.statut, 'proposition_id', p.id, 'deja_transmise', true);
    else
      v_recus := v_recus || jsonb_build_object('id', o ->> 'id', 'statut', 'cle_reutilisee', 'message', 'Cet identifiant a déjà servi : en choisir un nouveau');
    end if;
  end loop;
  return v_recus;
end $$;

create function public.refuser_proposition(p_espace uuid, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_moi uuid := public.exiger_membre(p_espace); v_seq bigint;
begin
  update public.espaces set seq = seq + 1 where id = p_espace returning seq into v_seq;
  update public.propositions set statut = 'refusee', traite_par = v_moi, traite_le = now(), seq = v_seq where id = p_id and espace_id = p_espace and statut = 'en_attente';
end $$;

-- ───────────────────────────── Recherche web : plafond mensuel ─────────────────────────────

create function public.compter_recherche(p_espace uuid, p_plafond integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer; v_mois text := to_char(now() at time zone 'Europe/Paris', 'YYYY-MM');
begin
  perform public.exiger_membre(p_espace);
  insert into public.recherches as r (espace_id, mois, nombre) values (p_espace, v_mois, 1)
  on conflict (espace_id, mois) do update set nombre = r.nombre + 1 where r.nombre < p_plafond
  returning nombre into v_n;
  if v_n is null or v_n > p_plafond then perform public.refuser('Le plafond de recherches du mois est atteint'); end if;
  return v_n;
end $$;

-- ───────────────────────────── Politiques d'accès ─────────────────────────────

do $$
declare t text;
begin
  foreach t in array array['espaces','membres','invitations','fiches','avis','devoilements','journal','operations','propositions','acces_assistants','recherches'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

grant select on public.espaces, public.membres, public.fiches, public.avis, public.devoilements, public.journal, public.propositions to authenticated;

create policy lecture on public.espaces for select to authenticated using (public.est_membre(id));
create policy lecture on public.membres for select to authenticated using (public.est_membre(espace_id));
create policy lecture on public.fiches for select to authenticated using (public.est_membre(espace_id));
create policy lecture on public.devoilements for select to authenticated using (public.est_membre(espace_id));
create policy lecture on public.journal for select to authenticated using (public.est_membre(espace_id));
create policy lecture on public.propositions for select to authenticated using (public.est_membre(espace_id));
create policy lecture on public.avis for select to authenticated using (
  public.est_membre(espace_id) and (auteur = (select auth.uid()) or groupe is null or public.groupe_devoile(espace_id, groupe))
);

-- Les fonctions sont fermées par défaut, puis ouvertes une à une.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prokind = 'f'
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

grant execute on function
  public.est_membre(uuid), public.groupe_devoile(uuid, text), public.synchroniser(uuid, bigint), public.appliquer_lots(uuid, jsonb, text), public.annuler_lot(uuid, uuid),
  public.verifier_operations(uuid, jsonb), public.donner_avis(uuid, uuid, text, text, text, text, text, jsonb), public.retirer_avis(uuid, uuid, text, text),
  public.devoiler(uuid, text), public.marquer_vu(uuid, bigint), public.choisir_encre(uuid, text), public.creer_invitation(uuid, text),
  public.autoriser_assistant(uuid, text, text, text), public.revoquer_assistant(uuid, uuid), public.refuser_proposition(uuid, uuid), public.compter_recherche(uuid, integer),
  public.assistant_etat(), public.assistant_appliquer(jsonb), public.assistant_annuler(uuid), public.assistant_proposer(jsonb)
to authenticated;
grant execute on function
  public.lire_invitation(text), public.consommer_invitation(text, uuid), public.initialiser_espace(uuid, text, text), public.installation_faite()
to service_role;

-- ───────────────────────────── Synchronisation et fichiers ─────────────────────────────

-- Seul le compteur de l'espace circule en temps réel ; l'app vient ensuite chercher ce qui a changé.
alter publication supabase_realtime add table public.espaces;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 20971520, array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf','text/plain','text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do nothing;

create function public.espace_du_fichier(p_nom text) returns uuid
language sql immutable set search_path = '' as $$
  select case when split_part(p_nom, '/', 1) ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then split_part(p_nom, '/', 1)::uuid end;
$$;
grant execute on function public.espace_du_fichier(text) to authenticated;

create policy "carnet lecture" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and public.est_membre(public.espace_du_fichier(name)));
create policy "carnet ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.est_membre(public.espace_du_fichier(name)));
create policy "carnet suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and public.est_membre(public.espace_du_fichier(name)));
