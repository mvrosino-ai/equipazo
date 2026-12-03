-- Comunidad de Equipazo (opcional). Pegar en Supabase > SQL Editor y ejecutar.
create table if not exists teams (
  id bigint generated always as identity primary key,
  created_at timestamptz default now(),
  name text not null check (char_length(name) <= 80),
  sport text not null check (sport in ('futbol','basket')),
  gender text default 'M',
  mode text, scope text, author text check (char_length(author) <= 40),
  code text not null check (char_length(code) <= 4000),
  likes int default 0,
  hidden boolean default false  -- moderación: true = oculto
);
create table if not exists suggestions (
  id bigint generated always as identity primary key,
  created_at timestamptz default now(),
  kind text not null,            -- 'player' | 'club' | 'fix'
  payload jsonb not null,
  status text default 'pending'  -- pending | approved | rejected
);
alter table teams enable row level security;
alter table suggestions enable row level security;
create policy "leer equipos visibles" on teams for select using (hidden = false);
create policy "publicar equipos" on teams for insert with check (likes = 0 and hidden = false);
create policy "enviar sugerencias" on suggestions for insert with check (status = 'pending');
create or replace function like_team(team_id bigint) returns void language sql security definer as
$$ update teams set likes = likes + 1 where id = team_id and hidden = false $$;
grant execute on function like_team(bigint) to anon;
