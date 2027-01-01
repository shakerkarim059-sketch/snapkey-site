begin;
-- Preserve the original four identifiers and allow the additional occasion-specific question IDs.
alter table public.album_video_messages drop constraint if exists album_video_messages_prompt_check;
alter table public.album_video_messages add constraint album_video_messages_prompt_check check(prompt in ('advice','wish','memory','free','birthday_wish','birthday_memory','birthday_advice','open','family_memory','family_tradition','family_message','child_wish','child_advice','child_memory','holiday_memory','holiday_fun','holiday_tip','anniversary_memory','anniversary_wish','anniversary_advice','company_memory','company_thanks','company_future','review_memory','review_lesson','review_future','event_memory','event_wish'));
commit;
