-- Reasons on an exercise in a workout ("focused on form", "light day", ...). An exercise with a
-- reason still counts toward volume but is left out of growth and never used as the
-- "last time" baseline. Visible to the crew; only the owner can set or change them.
-- Run once in Supabase > SQL Editor.
create table if not exists public.exercise_reasons (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  workout_id   uuid not null references public.workouts (id) on delete cascade,
  exercise_key text not null,   -- exercise name, trimmed and lowercased
  reason       text not null,
  note         text,
  created_at   timestamptz not null default now(),
  unique (workout_id, exercise_key)
);

alter table public.exercise_reasons enable row level security;

create policy "exercise_reasons: signed-in users can view" on public.exercise_reasons
  for select to authenticated using (true);
create policy "exercise_reasons: owner can insert" on public.exercise_reasons
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = auth.uid())
  );
create policy "exercise_reasons: owner can update" on public.exercise_reasons
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "exercise_reasons: owner can delete" on public.exercise_reasons
  for delete to authenticated using (user_id = auth.uid());
