-- Un lien était toujours refusé : PostgreSQL n'accepte pas de répétition au-delà de 255 dans une expression régulière.
-- La fonction est reprise à l'identique, avec la longueur vérifiée à part.
create or replace function public.valider_valeur(p_spec jsonb, p_val jsonb, p_nom text, p_espace uuid) returns void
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
    if genre <> 'string' or length(s) not between 10 and 2008 or s !~* '^https?://[^[:space:]<>"]+$' then perform public.refuser(format('« %s » doit être un lien http(s)', p_nom)); end if;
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
