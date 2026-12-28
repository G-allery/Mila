import type {
  ExperienceSettings,
  Letter,
  SceneAudioConfig,
  SoundEffect,
  TextEntry,
  TextSection,
} from '../types/cms';

const NOW = new Date().toISOString();

export const TEXT_SECTION_META: { id: TextSection; label: string; description: string }[] = [
  { id: 'opening', label: 'Opening', description: 'Welcome screen and button that unlocks audio' },
  { id: 'bouquet', label: 'Bouquet', description: 'Captions while Mark kneels and presents the bouquet' },
  { id: 'gallery', label: 'Gallery', description: 'Gallery introduction and empty-state messages' },
  { id: 'pink_carpet', label: 'Pink Carpet', description: 'The big question, YES/NO buttons, NO replies & cat lines' },
  { id: 'yes', label: 'YES Scene', description: 'Celebration text after tapping YES' },
  { id: 'letter', label: 'Letter', description: 'Heading, decorative card label, signature & actions' },
  { id: 'final', label: 'Final Scene', description: 'New Year 2027 greeting over the fireworks' },
  { id: 'interface', label: 'Interface', description: 'Loading messages, rotate prompt, skip/replay & audio labels' },
];

export const DEFAULT_SETTINGS: ExperienceSettings = {
  id: 'default',
  partner_a_name: 'Mark',
  partner_b_name: 'Milly',
  new_year_number: '2027',
  experience_title: 'Mark & Milly — Stepping into 2027',
  music_enabled: true,
  autoplay_after_interaction: true,
  default_music_volume: 0.7,
  fade_in_duration_ms: 1800,
  fade_out_duration_ms: 1400,
  continue_music_between_scenes: true,
  play_music_in_opening: true,
  play_music_in_letter: true,
  play_music_in_final: true,
  skip_enabled: true,
  replay_enabled: true,
  final_scene_enabled: true,
  active_music_track_id: null,
  active_letter_id: 'default-letter-1',
  is_published: true,
  updated_at: NOW,
};

function makeText(
  key: string,
  section: TextSection,
  label: string,
  value: string,
  description: string,
  display_order: number,
  is_multiline = false
): TextEntry {
  return {
    key,
    section,
    label,
    description,
    published_value: value,
    draft_value: value,
    default_value: value,
    is_multiline,
    is_published: true,
    display_order,
    updated_at: NOW,
  };
}

export const DEFAULT_TEXT_ENTRIES: TextEntry[] = [
  // Opening
  makeText('opening.main_message', 'opening', 'Main Message', 'Before the year begins...', 'First romantic line shown on the opening screen', 1),
  makeText('opening.secondary_message', 'opening', 'Secondary Message', 'I have something special for you.', 'Second line revealed right after the main message', 2),
  makeText('opening.button_label', 'opening', 'Opening Button', 'Step into 2027', 'Button label that starts music and enters the 3D gallery', 3),

  // Bouquet
  makeText('bouquet.caption_1', 'bouquet', 'First Caption', 'I got you something...', 'Shown as Mark approaches Milly', 10),
  makeText('bouquet.caption_2', 'bouquet', 'Second Caption', 'Just for you.', 'Shown as Mark kneels with the bouquet', 11),
  makeText('bouquet.dialogue', 'bouquet', 'Additional Dialogue', 'Every flower reminds me of the warmth you bring into my life.', 'Gentle line after Milly receives the bouquet', 12, true),

  // Gallery
  makeText('gallery.intro', 'gallery', 'Gallery Introduction', 'Every frame holds a moment I never want to forget.', 'Shown briefly when Mark and Milly begin walking', 20),
  makeText('gallery.empty_title', 'gallery', 'Empty Gallery Title', 'Our Gallery Awaits', 'Displayed only if no photos are published yet', 21),
  makeText('gallery.empty_caption', 'gallery', 'Empty Gallery Caption', 'Upload your favorite memories together in the admin dashboard.', 'Displayed only if no photos are published yet', 22),

  // Pink Carpet
  makeText('pink_carpet.question', 'pink_carpet', 'Main Question', 'Do you want me in your 2027? ❤️', 'Displayed on the grand screen at the end of the gallery', 30),
  makeText('pink_carpet.yes_button', 'pink_carpet', 'YES Button', 'YES ❤️', 'Affirmative button label', 31),
  makeText('pink_carpet.no_button', 'pink_carpet', 'NO Button', 'NO', 'Playful button label', 32),
  makeText('pink_carpet.no_msg_1', 'pink_carpet', 'NO Reaction 1', 'Wait... are you sure?', 'First playful prompt after clicking NO', 33),
  makeText('pink_carpet.no_msg_2', 'pink_carpet', 'NO Reaction 2', 'Try again.', 'Second playful prompt', 34),
  makeText('pink_carpet.no_msg_3', 'pink_carpet', 'NO Reaction 3', "Okay, now you're just playing...", 'Third playful prompt', 35),
  makeText('pink_carpet.no_msg_4', 'pink_carpet', 'NO Reaction 4', 'Okay, last chance...', 'Fourth playful prompt', 36),
  makeText('pink_carpet.no_msg_5', 'pink_carpet', 'NO Reaction 5', 'Even the cat knows the answer is YES!', 'Extra playful prompt', 37),
  makeText('pink_carpet.cat_idle', 'pink_carpet', 'Cat Idle Message', 'Mrrp... tap carefully!', 'Cute cat bubble before interaction', 38),
  makeText('pink_carpet.cat_no_1', 'pink_carpet', 'Cat Reaction 1', 'Wait... what?!', 'Cat reaction on first NO', 39),
  makeText('pink_carpet.cat_no_2', 'pink_carpet', 'Cat Reaction 2', '*judges softly*', 'Cat reaction on second NO', 40),
  makeText('pink_carpet.cat_no_3', 'pink_carpet', 'Cat Reaction 3', 'My paws are begging...', 'Cat reaction on third NO', 41),
  makeText('pink_carpet.cat_no_4', 'pink_carpet', 'Cat Reaction 4', 'Press the golden one!', 'Cat reaction on fourth NO', 42),

  // YES Scene
  makeText('yes.celebration_message', 'yes', 'Celebration Message', 'I knew it. ❤️', 'Displayed immediately after YES is tapped', 50),
  makeText('yes.transition_message', 'yes', 'Transition Message', "Then let's make another year worth remembering.", 'Displayed as camera approaches the letter', 51),
  makeText('yes.cat_celebrate', 'yes', 'Cat Celebration Message', 'Yay!! Best decision ever! 🎉', 'Cat bubble after YES', 52),

  // Letter
  makeText('letter.heading', 'letter', 'Letter Heading', 'To my favorite person', 'Default heading above the letter', 60),
  makeText('letter.intro_text', 'letter', 'Decorative Card Text', 'A letter for you', 'Small decorative card beside the screen', 61),
  makeText('letter.signature', 'letter', 'Default Signature', 'With love, Mark', 'Handwritten-style closing signature', 62),
  makeText('letter.continue_button', 'letter', 'Continue Button', 'Watch the fireworks', 'Proceed from the letter to the fireworks finale', 63),
  makeText('letter.replay_button', 'letter', 'Replay Letter Button', 'Replay letter', 'Replays the letter reveal animation', 64),

  // Final Scene
  makeText('final.quote', 'final', 'Final Ending Sentence', 'Out of all the places in the universe, I\'m glad our paths crossed.', 'Centered minimal sentence faded in over black at the end of the movie', 69, true),
  makeText('final.greeting', 'final', 'New Year Greeting', 'Happy New Year 2027 ❤️', 'Optional headline (legacy)', 70),
  makeText('final.secondary_message', 'final', 'Secondary Message', "Here's to another year of memories, moments and us.", 'Emotional line beneath the greeting', 71),
  makeText('final.closing_message', 'final', 'Closing Message', 'Forever grateful to step into every tomorrow beside you.', 'Subtle sign-off message', 72),

  // Interface
  makeText('ui.loading_1', 'interface', 'Loading Message 1', 'Preparing our gallery...', 'Shown while initializing the 3D gallery', 80),
  makeText('ui.loading_2', 'interface', 'Loading Message 2', 'Bringing Mark & Milly to life...', 'Shown while loading character models', 81),
  makeText('ui.loading_3', 'interface', 'Loading Message 3', 'Lighting the candles for 2027...', 'Shown while lighting the candles', 82),
  makeText('ui.rotate_title', 'interface', 'Rotate Phone Title', 'Turn your phone sideways', 'Portrait mode prompt headline', 83),
  makeText('ui.rotate_subtitle', 'interface', 'Rotate Phone Subtitle', 'This experience was crafted in cinema landscape just for you.', 'Portrait mode prompt description', 84),
  makeText('ui.skip_button', 'interface', 'Skip Button', 'Continue', 'Subtle scene skip label', 85),
  makeText('ui.replay_button', 'interface', 'Replay Button', 'Replay from beginning', 'Restart experience from beginning', 86),
  makeText('ui.music_on', 'interface', 'Music Playing Label', 'Sound on', 'Audio control label when unmuted', 87),
  makeText('ui.music_off', 'interface', 'Music Muted Label', 'Sound muted', 'Audio control label when muted', 88),
  makeText('ui.error_asset', 'interface', 'Asset Error Message', 'Some assets took a moment to load. Please tap to continue.', 'Graceful fallback message if media fails to load', 89),
  makeText('social.title', 'interface', 'Social Link Title', 'Mark & Milly — Stepping into 2027', 'Headline shown when sharing the link on WhatsApp / Instagram', 90),
  makeText('social.description', 'interface', 'Social Link Description', 'Before the year begins... step into a private 3D New Year gallery crafted just for you.', 'Short description shown under the link preview image', 91, true),
  makeText('social.image_url', 'interface', 'Social Link Image URL', 'https://mila79.vercel.app/og-image.png', 'Preview image URL shown in WhatsApp / social cards (1200×630 recommended)', 92),
];

export const DEFAULT_LETTERS: Letter[] = [
  {
    id: 'default-letter-1',
    title: 'To my favorite person',
    intro_text: 'A letter for you',
    body_html:
      '<p>My dearest Milly,</p><p>As the last hours of the year quietly fade, I find myself looking back at every laugh, every quiet moment, and every small memory we shared. Somehow, you turned an ordinary year into something I will cherish forever.</p><p>I built this little gallery for us because you deserve a place that feels as warm, thoughtful, and unforgettable as you make every single day feel. Thank you for your kindness, your smile, and the way you light up every room you walk into.</p><p>As we step into 2027 together, I only have one wish: to keep choosing you, laughing with you, and creating a hundred more memories worth framing side by side.</p>',
    signature: 'With love, Mark',
    is_published: true,
    is_active: true,
    display_order: 0,
    created_at: NOW,
    updated_at: NOW,
  },
];

export const DEFAULT_SCENE_AUDIO: SceneAudioConfig[] = [
  { scene_id: 'opening', scene_label: 'Opening', mode: 'continue', track_id: null, volume_override: null, updated_at: NOW },
  { scene_id: 'bouquet', scene_label: 'The Bouquet', mode: 'continue', track_id: null, volume_override: null, updated_at: NOW },
  { scene_id: 'gallery', scene_label: 'Memory Gallery', mode: 'continue', track_id: null, volume_override: null, updated_at: NOW },
  { scene_id: 'pink_carpet', scene_label: 'The Pink Carpet', mode: 'continue', track_id: null, volume_override: null, updated_at: NOW },
  { scene_id: 'yes', scene_label: 'Celebration (YES)', mode: 'continue', track_id: null, volume_override: null, updated_at: NOW },
  { scene_id: 'letter', scene_label: 'The Letter', mode: 'continue', track_id: null, volume_override: null, updated_at: NOW },
  { scene_id: 'final', scene_label: 'Fireworks Finale', mode: 'continue', track_id: null, volume_override: null, updated_at: NOW },
];

export const DEFAULT_SOUND_EFFECTS: SoundEffect[] = [
  { event_key: 'bouquet', label: 'Bouquet Presentation', storage_path: null, public_url: null, mime_type: null, file_size_bytes: null, enabled: true, volume: 0.55, updated_at: NOW },
  { event_key: 'button_click', label: 'Button Interactions', storage_path: null, public_url: null, mime_type: null, file_size_bytes: null, enabled: true, volume: 0.4, updated_at: NOW },
  { event_key: 'yes_celebration', label: 'YES Celebration', storage_path: null, public_url: null, mime_type: null, file_size_bytes: null, enabled: true, volume: 0.7, updated_at: NOW },
  { event_key: 'hearts', label: 'Heart Effects', storage_path: null, public_url: null, mime_type: null, file_size_bytes: null, enabled: true, volume: 0.5, updated_at: NOW },
  { event_key: 'fireworks', label: 'Fireworks Bursts', storage_path: null, public_url: null, mime_type: null, file_size_bytes: null, enabled: true, volume: 0.65, updated_at: NOW },
];

export function buildTextMap(entries: TextEntry[], useDraft: boolean): Record<string, string> {
  const map: Record<string, string> = {};
  for (const e of DEFAULT_TEXT_ENTRIES) {
    map[e.key] = e.default_value;
  }
  for (const e of entries) {
    map[e.key] = useDraft ? (e.draft_value ?? e.published_value ?? e.default_value) : (e.published_value ?? e.default_value);
  }
  return map;
}
