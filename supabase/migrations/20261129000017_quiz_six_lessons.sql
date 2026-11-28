-- Quiz game: six lessons per career-path step (was three). Lesson numbers up to 12 leave room to grow.
alter table public.quiz_lessons drop constraint if exists quiz_lessons_lesson_no_check;
alter table public.quiz_lessons add constraint quiz_lessons_lesson_no_check check (lesson_no between 1 and 12);
