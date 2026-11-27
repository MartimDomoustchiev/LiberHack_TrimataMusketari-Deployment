-- Anonymous mode was dropped from Settings: "visible to employers" is the one privacy switch.
-- Nobody can turn the old flag off any more, so everyone is set back to "not anonymous".
-- (The column stays; the code that reads it simply never sees a true value.) Safe to run again.
update public.profiles set is_anonymous = false where is_anonymous;
