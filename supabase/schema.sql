-- Track survei foto udara: skema database Supabase.
-- Jalankan sekali di Supabase → SQL Editor → New query → tempel seluruh isi file ini → Run.
-- Aman dijalankan ulang.

create table if not exists public.tsv_projects (
  id          text primary key,
  data        jsonb not null,              -- nama, klien, tim, jumlah titik/grid
  updated_at  timestamptz not null default now()
);

create table if not exists public.tsv_geo (
  project_id  text primary key references public.tsv_projects(id) on delete cascade,
  geo         jsonb not null               -- titik CP/BM/CORS, grid, AOI, baseline dari KML
);

create table if not exists public.tsv_tasks (
  project_id  text not null references public.tsv_projects(id) on delete cascade,
  id          text not null,               -- tanggal_jenis_target, mis. 2026-12-11_pasang_CP03
  data        jsonb not null,              -- tanggal, jenis, target, personel, status, catatan
  updated_at  timestamptz not null default now(),
  primary key (project_id, id)
);
create index if not exists tsv_tasks_date on public.tsv_tasks (project_id, ((data->>'date')));

create table if not exists public.tsv_login (
  ip        text primary key,
  n         int not null default 0,
  reset_at  timestamptz not null
);

-- RLS aktif tanpa policy: anon/publishable key TIDAK bisa membaca atau menulis.
-- Hanya server Vercel (secret / service_role key) yang mengakses tabel ini.
alter table public.tsv_projects enable row level security;
alter table public.tsv_geo      enable row level security;
alter table public.tsv_tasks    enable row level security;
alter table public.tsv_login    enable row level security;

-- Penghitung percobaan login per IP (maks. 10 per 15 menit).
create or replace function public.tsv_login_hit(p_ip text) returns int
language sql security definer set search_path = public as $$
  insert into public.tsv_login (ip, n, reset_at) values (p_ip, 1, now() + interval '15 minutes')
  on conflict (ip) do update set
    n        = case when public.tsv_login.reset_at < now() then 1 else public.tsv_login.n + 1 end,
    reset_at = case when public.tsv_login.reset_at < now() then now() + interval '15 minutes' else public.tsv_login.reset_at end
  returning n;
$$;
revoke all on function public.tsv_login_hit(text) from public, anon, authenticated;
grant execute on function public.tsv_login_hit(text) to service_role;
