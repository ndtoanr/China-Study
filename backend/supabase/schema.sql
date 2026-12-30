-- ============================================================
-- HánLộ (汉路) — Schema Supabase (100% Miễn phí - 24/7 Cloud)
-- Dán toàn bộ nội dung file này vào Supabase SQL Editor và bấm RUN
-- ============================================================

create extension if not exists "pgcrypto";

-- 1. Kho tài liệu HSK
create table if not exists public.documents (
  id text primary key,
  title text not null,
  file_name text not null,
  level text not null,
  category text not null,
  file_type text not null,
  file_size bigint default 0,
  page_count integer,
  lesson_number integer,
  file_path text,
  public_url text,
  extracted_text text,
  status text not null default 'ready',
  created_at timestamptz not null default now()
);

-- 2. Bài học theo lộ trình HSK1 - HSK4
create table if not exists public.lessons (
  id text primary key,
  level text not null,
  lesson_number integer not null,
  title text not null,
  chinese_title text not null default '',
  summary text not null default '',
  source_pages text,
  textbook_audio_url text,
  textbook_audio_name text,
  workbook_audio_url text,
  workbook_audio_name text,
  writing_pdf_url text,
  dialogue jsonb not null default '[]'::jsonb,
  grammar jsonb not null default '[]'::jsonb,
  exercises jsonb not null default '[]'::jsonb,
  progress jsonb not null default '{"textbook":false,"audio":false,"workbook":false,"writing":false}'::jsonb,
  last_quiz_score integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Từ vựng & lịch ôn tập Flashcard SRS
create table if not exists public.vocabulary (
  id text primary key,
  lesson_id text not null references public.lessons(id) on delete cascade,
  level text not null,
  hanzi text not null,
  pinyin text not null,
  meaning_vi text not null,
  pos text default '',
  example_hanzi text default '',
  example_pinyin text default '',
  example_vi text default '',
  srs_ease double precision not null default 2.5,
  srs_interval integer not null default 0,
  srs_reps integer not null default 0,
  next_review_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  status text not null default 'new'
);

-- 4. Nhật ký học hàng ngày
create table if not exists public.study_logs (
  studied_date date primary key,
  cards_reviewed integer not null default 0,
  lessons_completed integer not null default 0,
  minutes_spent integer not null default 0,
  updated_at timestamptz not null default now()
);

-- 5. Cài đặt học tập
create table if not exists public.settings (
  key text primary key,
  value text not null
);

-- 6. Tạo Storage Bucket 'materials' (Free 1GB)
insert into storage.buckets (id, name, public)
values ('materials', 'materials', true)
on conflict (id) do nothing;

create index if not exists idx_lessons_level_num on public.lessons(level, lesson_number);
create index if not exists idx_vocab_lesson on public.vocabulary(lesson_id);
create index if not exists idx_vocab_next_review on public.vocabulary(next_review_at);
create index if not exists idx_documents_level on public.documents(level, category);

-- Cấp quyền đầy đủ cho API (service_role / authenticated / anon)
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
alter table public.documents disable row level security;
alter table public.lessons disable row level security;
alter table public.vocabulary disable row level security;
alter table public.study_logs disable row level security;
alter table public.settings disable row level security;
