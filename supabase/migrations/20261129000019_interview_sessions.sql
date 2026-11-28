create table if not exists public.interview_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  chapter_id uuid not null references public.path_chapters (id) on delete cascade,
  lang text not null check (lang in ('bg', 'en')),
  transcript jsonb not null check (jsonb_typeof(transcript) = 'array'),
  question_count integer not null check (question_count between 1 and 12),
  revision integer generated always as (jsonb_array_length(transcript)) stored,
  status text not null default 'active' check (status in ('active', 'finished')),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (revision between 2 * question_count - 1 and 2 * question_count)
);

create unique index if not exists interview_sessions_one_active
  on public.interview_sessions (user_id, chapter_id) where status = 'active';
create index if not exists interview_sessions_chapter_idx on public.interview_sessions (chapter_id);
create index if not exists interview_sessions_user_idx on public.interview_sessions (user_id);

alter table public.interview_sessions enable row level security;
drop policy if exists interview_sessions_select_own on public.interview_sessions;
create policy interview_sessions_select_own on public.interview_sessions
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.interview_sessions from public, anon, authenticated;
grant select on public.interview_sessions to authenticated;
grant all on public.interview_sessions to service_role;

alter table public.chapter_interviews add column if not exists improvements jsonb not null default '[]';

-- Each new result can award a skill once, even when a response is interrupted or retried.
create unique index if not exists skill_evidence_interview_result_skill
  on public.skill_evidence (user_id, ref_id, skill)
  where evidence_source = 'interview' and ref_id like 'chapter-interview:%';

-- Serialize opening with finishing for this chapter. The app checks steps before requesting a question.
create or replace function public.open_interview_session(
  p_user_id uuid, p_chapter_id uuid, p_lang text, p_question text
)
returns uuid language plpgsql set search_path = '' as $$
declare
  session_id uuid;
begin
  perform 1 from public.path_chapters c join public.paths p on p.id = c.path_id
    where c.id = p_chapter_id and c.user_id = p_user_id and p.user_id = p_user_id
      and (c.test_out or (
        select count(*) > 0 and bool_and(s.done) from public.path_steps s
        where s.path_id = c.path_id and s.chapter_id = c.id
      ))
    for update of c;
  if not found then
    return null;
  end if;

  if exists (
    select 1 from public.chapter_interviews
    where user_id = p_user_id and chapter_id = p_chapter_id
      and (passed or created_at > clock_timestamp() - interval '12 hours')
  ) then
    return null;
  end if;

  select id into session_id from public.interview_sessions
    where user_id = p_user_id and chapter_id = p_chapter_id and status = 'active';
  if found then
    return session_id;
  end if;

  insert into public.interview_sessions (user_id, chapter_id, lang, transcript, question_count)
    values (
      p_user_id, p_chapter_id, p_lang,
      jsonb_build_array(jsonb_build_object('role', 'interviewer', 'content', p_question)), 1
    )
    returning id into session_id;
  return session_id;
end;
$$;

-- Publish exactly one result for a completed version, copying the transcript directly from its session.
create or replace function public.finish_interview_session(
  p_user_id uuid, p_chapter_id uuid, p_session_id uuid, p_revision integer,
  p_scores jsonb, p_improvements jsonb, p_verdict text
)
returns boolean language plpgsql set search_path = '' as $$
declare
  saved_transcript jsonb;
begin
  perform 1 from public.path_chapters c join public.paths p on p.id = c.path_id
    where c.id = p_chapter_id and c.user_id = p_user_id and p.user_id = p_user_id
      and (c.test_out or (
        select count(*) > 0 and bool_and(s.done) from public.path_steps s
        where s.path_id = c.path_id and s.chapter_id = c.id
      ))
    for update of c;
  if not found then
    return false;
  end if;

  update public.interview_sessions
    set status = 'finished', updated_at = clock_timestamp()
    where id = p_session_id and user_id = p_user_id and chapter_id = p_chapter_id
      and status = 'active' and revision = p_revision and question_count >= 8
      and revision = 2 * question_count
    returning transcript into saved_transcript;
  if not found then
    return false;
  end if;

  insert into public.chapter_interviews (id, user_id, chapter_id, transcript,
      scores, improvements, verdict, passed, created_at)
    values (p_session_id, p_user_id, p_chapter_id, saved_transcript,
      p_scores, p_improvements, p_verdict, p_verdict = 'passed', clock_timestamp());
  return true;
end;
$$;

revoke all on function public.open_interview_session(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.open_interview_session(uuid, uuid, text, text) to service_role;
revoke all on function public.finish_interview_session(uuid, uuid, uuid, integer, jsonb, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.finish_interview_session(uuid, uuid, uuid, integer, jsonb, jsonb, text)
  to service_role;

notify pgrst, 'reload schema';
