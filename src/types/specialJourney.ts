export interface StarReason {
  id: string;
  text: string;
}

export interface TimelineEvent {
  id: string;
  date: string;
  title: string;
  description: string;
}

export interface ChatThread {
  id: string;
  title: string;
  subtitle: string;
}

export interface JourneyMessage {
  id: string;
  chat_id: string;
  sender_side: 'one' | 'two';
  sender_name: string;
  body: string;
  created_at: string;
}

export interface SpecialJourneyConfig {
  id: string;
  enabled: boolean;
  // 1. Keypad gate ("اكتب الرمز / اليوم اللي بدينا فيه")
  gate_title: string;
  gate_subtitle: string;
  gate_code: string; // e.g. "582024" (DMYYYY)
  gate_hint: string;
  // 2. Celestial live counter ("بدايتنا")
  counter_title: string;
  counter_subtitle: string;
  start_date: string; // ISO date YYYY-MM-DD (default "2024-08-05")
  // 3. Interactive heart constellation ("تدري؟") — 12 reasons makes the cleanest heart!
  stars_title: string;
  stars_subtitle: string;
  star_reasons: StarReason[];
  // 4. Timeline ("اهم التواريخ بتاعتنا")
  timeline_title: string;
  timeline_subtitle: string;
  timeline_events: TimelineEvent[];
  // 5. Multiple separate chat threads ("رسايلنا")
  messages_title: string;
  messages_subtitle: string;
  sender_one_name: string; // e.g. "Mark"
  sender_two_name: string; // e.g. "Milly"
  chat_threads: ChatThread[];
  // 6. Surprise gift box ("مفاجأة صغيرة")
  gift_title: string;
  gift_subtitle: string;
  gift_photo_url: string | null;
  gift_photo_path: string | null;
  gift_caption: string;
  final_button_label: string;
  updated_at: string;
}

export interface SpecialJourneyBundle {
  config: SpecialJourneyConfig;
  messages: JourneyMessage[];
}

export const DEFAULT_CHAT_THREADS = (): ChatThread[] => [
  { id: 'general', title: 'أول كلامنا', subtitle: 'البداية الحلوة' },
  { id: 'nights', title: 'كلام الليل', subtitle: 'رسايل قبل النوم' },
  { id: 'notes', title: 'رسايل جديدة', subtitle: 'اكتبيلي هنا أي حاجة' },
];

export const DEFAULT_SPECIAL_JOURNEY_CONFIG = (): SpecialJourneyConfig => ({
  id: 'default',
  enabled: true,
  gate_title: 'اكتب الرمز',
  gate_subtitle: 'اليوم اللي بدينا فيه',
  gate_code: '582024',
  gate_hint: 'تلميح: أول يوم بدأت فيه قصتنا (يوم شهر سنة)',
  counter_title: 'بدايتنا',
  counter_subtitle: 'كل قمر وكل سنة معاكي هي أحلى هدية',
  start_date: '2024-08-05',
  stars_title: 'تدري؟',
  stars_subtitle: 'اضغطي على كل نجمة عشان يرسموا قلبنا سوا ✨',
  // 12 stars trace the crispest, most unmistakable symmetrical heart!
  star_reasons: [
    { id: 'r1', text: 'ضحكتك اللي بتغير مودي في ثانية' },
    { id: 'r2', text: 'حنيتك وطريقة اهتمامك بأدق التفاصيل' },
    { id: 'r3', text: 'الأمان اللي بحسه وأنا جنبك' },
    { id: 'r4', text: 'إنك دايماً بتشجعيني أكون أحسن' },
    { id: 'r5', text: 'عشوائيتك وهزارنا اللي مبيخلصش' },
    { id: 'r6', text: 'إن كل مكان بيكون أحلى لما تكوني فيه' },
    { id: 'r7', text: 'صوتك اللي بيريح بالي دايماً' },
    { id: 'r8', text: 'إنك بتفهميني من غير ما أتكلم' },
    { id: 'r9', text: 'تفاصيلك الصغيرة اللي بحفظها كلها' },
    { id: 'r10', text: 'طريقتك وإنتي بتحكيلي يومك' },
    { id: 'r11', text: 'وعدك ووقوفك دايماً في ضهري' },
    { id: 'r12', text: 'إنك اختياري الأول والأخير كل يوم ❤️' },
  ],
  timeline_title: 'اهم التواريخ بتاعتنا',
  timeline_subtitle: 'كل محطة جمعتنا كانت تستاهل نعيشها مرتين',
  timeline_events: [
    {
      id: 't1',
      date: '5 / 8 / 2024',
      title: 'أول بداية لينا',
      description: 'اليوم اللي اتغيرت فيه حياتي للأحلى.',
    },
    {
      id: 't2',
      date: '2025',
      title: 'أول سنة سوا',
      description: 'سنة مليانة ذكريات وضحك ولحظات متتنسيش.',
    },
    {
      id: 't3',
      date: '2027',
      title: 'بداية سنة جديدة معاكي',
      description: 'ولسه الأجمل جاي طول ما إحنا إيد بإيد.',
    },
  ],
  messages_title: 'رسايلنا',
  messages_subtitle: 'اختاري الشات اللي عايزة تشوفيه 💌',
  sender_one_name: 'Mark',
  sender_two_name: 'Milly',
  chat_threads: DEFAULT_CHAT_THREADS(),
  gift_title: 'مفاجأة صغيرة',
  gift_subtitle: 'اضغطي على الهدية عشان تفتحيها 🎁',
  gift_photo_url: null,
  gift_photo_path: null,
  gift_caption: 'من أول يوم لحد النهاردة، وإنتي أحلى صدفة وأجمل نعمة في حياتي ❤️',
  final_button_label: 'افتحي الرسالة 💌',
  updated_at: new Date().toISOString(),
});
