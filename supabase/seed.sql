-- =============================================================================
-- MARK & MILLY — DEFAULT SEED DATA
-- Run AFTER schema.sql in Supabase SQL Editor.
-- =============================================================================

insert into public.experience_settings (id)
values ('default')
on conflict (id) do nothing;

insert into public.scene_audio_config (scene_id, scene_label, mode)
values
  ('opening', 'Opening', 'continue'),
  ('bouquet', 'The Bouquet', 'continue'),
  ('gallery', 'Memory Gallery', 'continue'),
  ('pink_carpet', 'The Pink Carpet', 'continue'),
  ('yes', 'Celebration (YES)', 'continue'),
  ('letter', 'The Letter', 'continue'),
  ('final', 'Fireworks Finale', 'continue')
on conflict (scene_id) do nothing;

insert into public.sound_effects (event_key, label, enabled, volume)
values
  ('bouquet', 'Bouquet Presentation', true, 0.55),
  ('button_click', 'Button Interactions', true, 0.40),
  ('yes_celebration', 'YES Celebration', true, 0.70),
  ('hearts', 'Heart Effects', true, 0.50),
  ('fireworks', 'Fireworks Bursts', true, 0.65)
on conflict (event_key) do nothing;

insert into public.text_entries (key, section, label, description, published_value, draft_value, default_value, is_multiline, display_order)
values
  -- Opening
  ('opening.main_message', 'opening', 'Main Message', 'First romantic line shown on the opening screen', 'Before the year begins...', 'Before the year begins...', 'Before the year begins...', false, 1),
  ('opening.secondary_message', 'opening', 'Secondary Message', 'Second line revealed right after the main message', 'I have something special for you.', 'I have something special for you.', 'I have something special for you.', false, 2),
  ('opening.button_label', 'opening', 'Opening Button', 'Button label that starts music and enters the 3D gallery', 'Step into 2027', 'Step into 2027', 'Step into 2027', false, 3),

  -- Bouquet
  ('bouquet.caption_1', 'bouquet', 'First Caption', 'Shown as Mark approaches Milly', 'I got you something...', 'I got you something...', 'I got you something...', false, 10),
  ('bouquet.caption_2', 'bouquet', 'Second Caption', 'Shown as Mark kneels with the bouquet', 'Just for you.', 'Just for you.', 'Just for you.', false, 11),
  ('bouquet.dialogue', 'bouquet', 'Additional Dialogue', 'Optional gentle line after Milly receives the bouquet', 'Every flower reminds me of the warmth you bring into my life.', 'Every flower reminds me of the warmth you bring into my life.', 'Every flower reminds me of the warmth you bring into my life.', true, 12),

  -- Gallery
  ('gallery.intro', 'gallery', 'Gallery Introduction', 'Shown briefly when Mark and Milly begin walking', 'Every frame holds a moment I never want to forget.', 'Every frame holds a moment I never want to forget.', 'Every frame holds a moment I never want to forget.', false, 20),
  ('gallery.empty_title', 'gallery', 'Empty Gallery Fallback Title', 'Displayed only if no photos are published yet', 'Our Gallery Awaits', 'Our Gallery Awaits', 'Our Gallery Awaits', false, 21),
  ('gallery.empty_caption', 'gallery', 'Empty Gallery Fallback Caption', 'Displayed only if no photos are published yet', 'Upload your favorite memories together in the admin dashboard.', 'Upload your favorite memories together in the admin dashboard.', 'Upload your favorite memories together in the admin dashboard.', false, 22),

  -- Pink Carpet
  ('pink_carpet.question', 'pink_carpet', 'Main Question', 'Displayed on the grand screen at the end of the gallery', 'Do you want me in your 2027? ❤️', 'Do you want me in your 2027? ❤️', 'Do you want me in your 2027? ❤️', false, 30),
  ('pink_carpet.yes_button', 'pink_carpet', 'YES Button', 'Affirmative button label', 'YES ❤️', 'YES ❤️', 'YES ❤️', false, 31),
  ('pink_carpet.no_button', 'pink_carpet', 'NO Button', 'Playful button label', 'NO', 'NO', 'NO', false, 32),
  ('pink_carpet.no_msg_1', 'pink_carpet', 'NO Reaction 1', 'First playful prompt after clicking NO', 'Wait... are you sure?', 'Wait... are you sure?', 'Wait... are you sure?', false, 33),
  ('pink_carpet.no_msg_2', 'pink_carpet', 'NO Reaction 2', 'Second playful prompt', 'Try again.', 'Try again.', 'Try again.', false, 34),
  ('pink_carpet.no_msg_3', 'pink_carpet', 'NO Reaction 3', 'Third playful prompt', 'Okay, now you''re just playing...', 'Okay, now you''re just playing...', 'Okay, now you''re just playing...', false, 35),
  ('pink_carpet.no_msg_4', 'pink_carpet', 'NO Reaction 4', 'Fourth playful prompt', 'Okay, last chance...', 'Okay, last chance...', 'Okay, last chance...', false, 36),
  ('pink_carpet.no_msg_5', 'pink_carpet', 'NO Reaction 5', 'Extra playful prompt', 'Even the cat knows the answer is YES!', 'Even the cat knows the answer is YES!', 'Even the cat knows the answer is YES!', false, 37),
  ('pink_carpet.cat_idle', 'pink_carpet', 'Cat Idle Message', 'Cute cat bubble before interaction', 'Mrrp... tap carefully!', 'Mrrp... tap carefully!', 'Mrrp... tap carefully!', false, 38),
  ('pink_carpet.cat_no_1', 'pink_carpet', 'Cat Reaction 1', 'Cat reaction on first NO', 'Wait... what?!', 'Wait... what?!', 'Wait... what?!', false, 39),
  ('pink_carpet.cat_no_2', 'pink_carpet', 'Cat Reaction 2', 'Cat reaction on second NO', '*judges softly*', '*judges softly*', '*judges softly*', false, 40),
  ('pink_carpet.cat_no_3', 'pink_carpet', 'Cat Reaction 3', 'Cat reaction on third NO', 'My paws are begging...', 'My paws are begging...', 'My paws are begging...', false, 41),
  ('pink_carpet.cat_no_4', 'pink_carpet', 'Cat Reaction 4', 'Cat reaction on fourth NO', 'Press the golden one!', 'Press the golden one!', 'Press the golden one!', false, 42),

  -- YES Scene
  ('yes.celebration_message', 'yes', 'Celebration Message', 'Displayed immediately after YES is tapped', 'I knew it. ❤️', 'I knew it. ❤️', 'I knew it. ❤️', false, 50),
  ('yes.transition_message', 'yes', 'Transition Message', 'Displayed as camera approaches the letter', 'Then let''s make another year worth remembering.', 'Then let''s make another year worth remembering.', 'Then let''s make another year worth remembering.', false, 51),
  ('yes.cat_celebrate', 'yes', 'Cat Celebration Message', 'Cat bubble after YES', 'Yay!! Best decision ever! 🎉', 'Yay!! Best decision ever! 🎉', 'Yay!! Best decision ever! 🎉', false, 52),

  -- Letter
  ('letter.heading', 'letter', 'Letter Heading', 'Default heading above the letter', 'To my favorite person', 'To my favorite person', 'To my favorite person', false, 60),
  ('letter.intro_text', 'letter', 'Decorative Card Text', 'Small card beside the screen', 'A letter for you', 'A letter for you', 'A letter for you', false, 61),
  ('letter.signature', 'letter', 'Default Signature', 'Handwritten-style closing signature', 'With love, Mark', 'With love, Mark', 'With love, Mark', false, 62),
  ('letter.continue_button', 'letter', 'Continue Button', 'Proceed from the letter to the fireworks finale', 'Watch the fireworks', 'Watch the fireworks', 'Watch the fireworks', false, 63),
  ('letter.replay_button', 'letter', 'Replay Letter Button', 'Replays the letter reveal animation', 'Replay letter', 'Replay letter', 'Replay letter', false, 64),

  -- Final Scene
  ('final.quote', 'final', 'Final Ending Sentence', 'Centered minimal sentence faded in over black at the end of the movie', 'Out of all the places in the universe, I''m glad our paths crossed.', 'Out of all the places in the universe, I''m glad our paths crossed.', 'Out of all the places in the universe, I''m glad our paths crossed.', true, 69),
  ('final.greeting', 'final', 'New Year Greeting', 'Optional headline (legacy)', 'Happy New Year 2027 ❤️', 'Happy New Year 2027 ❤️', 'Happy New Year 2027 ❤️', false, 70),
  ('final.secondary_message', 'final', 'Secondary Message', 'Emotional line beneath the greeting', 'Here''s to another year of memories, moments and us.', 'Here''s to another year of memories, moments and us.', 'Here''s to another year of memories, moments and us.', false, 71),
  ('final.closing_message', 'final', 'Closing Message', 'Subtle sign-off message', 'Forever grateful to step into every tomorrow beside you.', 'Forever grateful to step into every tomorrow beside you.', 'Forever grateful to step into every tomorrow beside you.', false, 72),

  -- Interface
  ('ui.loading_1', 'interface', 'Loading Message 1', 'Shown while initializing the 3D gallery', 'Preparing our gallery...', 'Preparing our gallery...', 'Preparing our gallery...', false, 80),
  ('ui.loading_2', 'interface', 'Loading Message 2', 'Shown while loading character models', 'Bringing Mark & Milly to life...', 'Bringing Mark & Milly to life...', 'Bringing Mark & Milly to life...', false, 81),
  ('ui.loading_3', 'interface', 'Loading Message 3', 'Shown while lighting the candles', 'Lighting the candles for 2027...', 'Lighting the candles for 2027...', 'Lighting the candles for 2027...', false, 82),
  ('ui.rotate_title', 'interface', 'Rotate Phone Title', 'Portrait mode prompt headline', 'Turn your phone sideways', 'Turn your phone sideways', 'Turn your phone sideways', false, 83),
  ('ui.rotate_subtitle', 'interface', 'Rotate Phone Subtitle', 'Portrait mode prompt description', 'This experience was crafted in cinema landscape just for you.', 'This experience was crafted in cinema landscape just for you.', 'This experience was crafted in cinema landscape just for you.', false, 84),
  ('ui.skip_button', 'interface', 'Skip Button', 'Subtle scene skip label', 'Continue', 'Continue', 'Continue', false, 85),
  ('ui.replay_button', 'interface', 'Replay Button', 'Restart experience from beginning', 'Replay from beginning', 'Replay from beginning', 'Replay from beginning', false, 86),
  ('ui.music_on', 'interface', 'Music Playing Label', 'Audio pill tooltip/aria label when unmuted', 'Sound on', 'Sound on', 'Sound on', false, 87),
  ('ui.music_off', 'interface', 'Music Muted Label', 'Audio pill tooltip/aria label when muted', 'Sound muted', 'Sound muted', 'Sound muted', false, 88),
  ('ui.error_asset', 'interface', 'Asset Error Message', 'Graceful fallback message if media fails to load', 'Some assets took a moment to load. Please tap to continue.', 'Some assets took a moment to load. Please tap to continue.', 'Some assets took a moment to load. Please tap to continue.', false, 89),
  ('social.title', 'interface', 'Social Link Title', 'Headline shown when sharing the link on WhatsApp / Instagram', 'Mark & Milly — Stepping into 2027', 'Mark & Milly — Stepping into 2027', 'Mark & Milly — Stepping into 2027', false, 90),
  ('social.description', 'interface', 'Social Link Description', 'Short description shown under the link preview image', 'Before the year begins... step into a private 3D New Year gallery crafted just for you.', 'Before the year begins... step into a private 3D New Year gallery crafted just for you.', 'Before the year begins... step into a private 3D New Year gallery crafted just for you.', true, 91),
  ('social.image_url', 'interface', 'Social Link Image URL', 'Preview image URL shown in WhatsApp / social cards (1200x630 recommended)', 'https://mila79.vercel.app/og-image.png', 'https://mila79.vercel.app/og-image.png', 'https://mila79.vercel.app/og-image.png', false, 92)
on conflict (key) do nothing;

insert into public.letters (title, intro_text, body_html, signature, is_published, is_active, display_order)
select
  'To my favorite person',
  'A letter for you',
  '<p>My dearest Milly,</p><p>As the last hours of the year quietly fade, I find myself looking back at every laugh, every quiet moment, and every small memory we shared. Somehow, you turned an ordinary year into something I will cherish forever.</p><p>I built this little gallery for us because you deserve a place that feels as warm, thoughtful, and unforgettable as you make every single day feel. Thank you for your kindness, your smile, and the way you light up every room you walk into.</p><p>As we step into 2027 together, I only have one wish: to keep choosing you, laughing with you, and creating a hundred more memories worth framing side by side.</p>',
  'With love, Mark',
  true,
  true,
  0
where not exists (select 1 from public.letters);
