-- ============================================================
-- HánLộ (汉路) — Schema Supabase (100% Free Tier Friendly)
-- Dán toàn bộ nội dung file này vào Supabase SQL Editor và bấm RUN
-- ============================================================

create extension if not exists "pgcrypto";

-- 1. Kho tài liệu HSK (PDF, DOCX, TXT/MD, Audio MP3 metadata)
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  file_name text not null,
  level text not null check (level in ('HSK1', 'HSK2', 'HSK3', 'HSK4', 'OTHER')),
  category text not null check (category in ('textbook', 'workbook', 'writing', 'audio_textbook', 'audio_workbook', 'other')),
  file_type text not null,
  file_size bigint default 0,
  page_count integer,
  storage_path text,
  public_url text,
  lesson_number integer,
  extracted_text text,
  status text not null default 'ready' check (status in ('ready', 'processing', 'error')),
  created_at timestamptz not null default now()
);

-- 2. Bài học theo lộ trình HSK1 - HSK4
create table if not exists public.lessons (
  id text primary key,
  level text not null check (level in ('HSK1', 'HSK2', 'HSK3', 'HSK4')),
  lesson_number integer not null,
  title text not null,
  chinese_title text not null default '',
  summary text not null default '',
  source_pages text,
  textbook_audio_url text,
  workbook_audio_url text,
  writing_pdf_url text,
  dialogue jsonb not null default '[]'::jsonb,
  grammar jsonb not null default '[]'::jsonb,
  exercises jsonb not null default '[]'::jsonb,
  progress jsonb not null default '{"textbook":false,"audio":false,"workbook":false,"writing":false}'::jsonb,
  last_quiz_score integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Từ vựng & lịch ôn tập Flashcard SRS (thuật toán SM-2)
create table if not exists public.vocabulary (
  id text primary key,
  lesson_id text not null references public.lessons(id) on delete cascade,
  level text not null check (level in ('HSK1', 'HSK2', 'HSK3', 'HSK4')),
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
  status text not null default 'new' check (status in ('new', 'learning', 'mastered'))
);

-- 4. Nhật ký học hàng ngày (Streak & thống kê)
create table if not exists public.study_logs (
  studied_date date primary key,
  cards_reviewed integer not null default 0,
  lessons_completed integer not null default 0,
  minutes_spent integer not null default 0,
  updated_at timestamptz not null default now()
);

-- 5. Tạo Storage Bucket 'materials' (Free 1GB — dư cho HSK1 & HSK2)
insert into storage.buckets (id, name, public)
values ('materials', 'materials', true)
on conflict (id) do nothing;

-- Chỉ mục tăng tốc truy vấn
create index if not exists idx_lessons_level_num on public.lessons(level, lesson_number);
create index if not exists idx_vocab_lesson on public.vocabulary(lesson_id);
create index if not exists idx_vocab_next_review on public.vocabulary(next_review_at);
create index if not exists idx_documents_level on public.documents(level, category);

-- ============================================================
-- LƯU Ý BẢO MẬT (Chế độ tự học cá nhân):
-- Khuyến nghị chỉ gọi Supabase qua Next.js API Route có xác thực,
-- hoặc bật RLS + tạo policy cho tài khoản Supabase Auth của riêng bạn.
-- Ví dụ mở nhanh để tự dùng cá nhân khi chưa bật Auth:
--   alter table public.lessons disable row level security;
--   alter table public.vocabulary disable row level security;
--   alter table public.documents disable row level security;
--   alter table public.study_logs disable row level security;
-- ============================================================
