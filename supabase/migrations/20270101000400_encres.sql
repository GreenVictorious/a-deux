-- L'encre proposée à Rebecca devient le rouge baie du thème. Une couleur choisie autrement n'est pas touchée.
do $$ declare f record;
begin
  for f in select p.oid from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc like '%#C2452D%' loop
    execute replace(pg_catalog.pg_get_functiondef(f.oid), '#C2452D', '#B3243F');
  end loop;
end $$;
update public.membres set encre = '#B3243F' where upper(encre) = '#C2452D';
