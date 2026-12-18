import { ASSETS } from "@/lib/assets";
import { TIMEZONES } from "@/lib/format";
import type {
  AccentId,
  FieldDef,
  GiftContent,
  OccasionId,
  TemplateId,
  TemplateMeta,
} from "./types";

export const ACCENTS: Record<AccentId, { label: string; main: string; soft: string }> = {
  plum: { label: "Royal Plum", main: "#6B3657", soft: "#F6D9E3" },
  lavender: { label: "Lavender", main: "#6A59A6", soft: "#DCD3F5" },
  peach: { label: "Soft Peach", main: "#B85536", soft: "#FFD9CB" },
  gold: { label: "Champagne", main: "#8A6A1E", soft: "#F2DFB6" },
  rose: { label: "Rose", main: "#A43D66", soft: "#F6D9E3" },
};

export const OCCASIONS: {
  id: OccasionId;
  label: string;
  asset: keyof typeof ASSETS;
  line: string;
}[] = [
  { id: "birthday", label: "Birthday", asset: "occasionBirthday", line: "Candles, wishes and a day to remember." },
  { id: "wedding", label: "Wedding", asset: "occasionWedding", line: "Invitations as graceful as the day." },
  { id: "love", label: "Love", asset: "occasionLove", line: "Words that deserve more than a message." },
  { id: "anniversary", label: "Anniversary", asset: "occasionAnniversary", line: "Another chapter, kept close." },
  { id: "friendship", label: "Friendship", asset: "occasionFriendship", line: "For the one who always shows up." },
  { id: "festival", label: "Festivals", asset: "occasionFestival", line: "Light, colour and togetherness." },
];

const TZ_FIELD: FieldDef = { key: "extras.timezone", label: "Event timezone", kind: "select", options: TIMEZONES, help: "The countdown and calendar file use this timezone, wherever your guests are." };
const photo = (id: string, caption: string, sampleSrc?: string) => ({ id, caption, ...(sampleSrc ? { sampleSrc: `/samples/${sampleSrc}.webp` } : {}) });


const COMMON_MESSAGE: FieldDef = {
  key: "message",
  label: "Personal message",
  kind: "textarea",
  max: 600,
  required: true,
};
const RECIPIENT: FieldDef = { key: "recipientName", label: "Recipient name", kind: "text", max: 40, required: true };
const SENDER: FieldDef = { key: "senderName", label: "Your name", kind: "text", max: 40, required: true };

const base = (over: Partial<GiftContent>): GiftContent => ({
  recipientName: "",
  senderName: "",
  occasion: "",
  eventDate: "",
  eventTime: "",
  location: "",
  message: "",
  accent: "plum",
  musicUrl: "",
  extras: {},
  photos: [],
  ...over,
});

export const TEMPLATES: TemplateMeta[] = [
  {
    id: "birthday-wonderland",
    features: ["Gift unwrapping","Balloon wishes","Memory gallery"],
    previewShots: 4,
    slug: "birthday-wonderland",
    name: "Birthday Wonderland",
    occasion: "birthday",
    occasionLabel: "Birthday",
    occasions: ["birthday"],
    blurb: "A pastel gift to unwrap, balloons to pop and a memory gallery that ends on a heartfelt note.",
    keywords: ["birthday", "balloons", "cake", "surprise", "gallery"],
    cover: "/assets/world-birthday.webp",
    coverAlt: "A floating pastel birthday celebration with cake, gifts and balloons",
    coverFit: "cover",
    coverBg: "#F4D8E6",
    photoSlots: 4,
    supportsAccent: true,
    supportsMusic: true,
    fields: [
      RECIPIENT,
      SENDER,
      { key: "extras.age", label: "Turning", kind: "text", max: 3, placeholder: "e.g. 25", help: "Leave empty to hide the number." },
      { key: "eventDate", label: "Birthday date", kind: "date" },
      { key: "extras.wish1", label: "Wish one", kind: "text", max: 120 },
      { key: "extras.wish2", label: "Wish two", kind: "text", max: 120 },
      { key: "extras.wish3", label: "Wish three", kind: "text", max: 120 },
      { key: "extras.wish4", label: "Wish four (optional)", kind: "text", max: 120 },
      { key: "extras.wish5", label: "Wish five (optional)", kind: "text", max: 120 },
      { key: "extras.giftNote", label: "Hidden gift message", kind: "text", max: 160, help: "Revealed when they open the little gift near the end." },
      COMMON_MESSAGE,
    ],
    sample: base({
      recipientName: "Meera",
      senderName: "Aarav",
      occasion: "Birthday",
      eventDate: "2027-05-18",
      message:
        "Another year of you means another year of the best laughs, the worst jokes and the kindest heart I know. I hope today feels as bright as you make every ordinary day.",
      extras: {
        age: "25",
        wish1: "May your year be full of unplanned adventures.",
        wish2: "May every worry fold itself up and disappear.",
        wish3: "May you always be surrounded by people who adore you.",
        wish4: "May the coming year be gentler and kinder to you than the last.",
        wish5: "May every candle you blow out carry a wish that comes true.",
        giftNote: "You were the best gift I ever got. Happy birthday.",
      },
      photos: [
        photo("p1", "The sunrise trek we nearly overslept", "balloons"),
        photo("p2", "Your terrible dance moves, immortalised", "cake-table"),
        photo("p3", "Midnight chai that turned into a four hour chat", "frames"),
        photo("p4", "The day we got completely lost and loved it", "scrapbook-spread"),
      ],
    }),
  },
  {
    id: "royal-vows",
    features: ["Wax-seal invitation","Live countdown","Event schedule","RSVP"],
    previewShots: 4,
    slug: "royal-vows",
    name: "The Royal Vows",
    occasion: "wedding",
    occasionLabel: "Wedding",
    occasions: ["wedding"],
    blurb: "An elegant wedding invitation with a countdown, schedule, venue, gallery and RSVP.",
    keywords: ["wedding", "invitation", "rsvp", "countdown", "elegant"],
    cover: "/assets/occasion-wedding.webp",
    coverAlt: "Two gold wedding rings on a satin cushion",
    coverFit: "contain",
    coverBg: "#F7E6D8",
    photoSlots: 4,
    supportsAccent: true,
    supportsMusic: true,
    fields: [
      { key: "extras.partner1", label: "First partner", kind: "text", max: 40, required: true },
      { key: "extras.partner2", label: "Second partner", kind: "text", max: 40, required: true },
      { key: "senderName", label: "Invitation from", kind: "text", max: 60, placeholder: "e.g. Together with their families" },
      { key: "eventDate", label: "Wedding date", kind: "date", required: true },
      { key: "eventTime", label: "Ceremony time", kind: "time" },
      TZ_FIELD,
      { key: "location", label: "Venue name", kind: "text", max: 80, required: true },
      { key: "extras.venueAddress", label: "Venue address", kind: "text", max: 140 },
      {
        key: "extras.schedule",
        label: "Schedule",
        kind: "textarea",
        max: 400,
        help: "One line per event, written as: time — event",
      },
      COMMON_MESSAGE,
    ],
    sample: base({
      recipientName: "Our guests",
      senderName: "Together with their families",
      occasion: "Wedding",
      eventDate: "2027-11-20",
      eventTime: "17:00",
      location: "The Garden Pavilion",
      message:
        "With full hearts we invite you to celebrate the beginning of our forever. Your presence will make our day complete.",
      extras: {
        timezone: "Asia/Kolkata",
        partner1: "Ira",
        partner2: "Rohan",
        venueAddress: "12 Lakeview Road, Sample City",
        schedule:
          "4:00 PM — Guests arrive\n5:00 PM — Ceremony\n6:30 PM — Cocktails and portraits\n8:00 PM — Dinner and dancing",
      },
      photos: [
        photo("p1", "Where it began", "wedding-hall"),
        photo("p2", "The question", "wedding-lamps"),
        photo("p3", "Our favourite place", "moon-hill"),
        photo("p4", "Us, always", "lanterns"),
      ],
    }),
  },
  {
    id: "sacred-beginnings",
    features: ["Ceremony schedule","Venue details","Family introduction"],
    previewShots: 4,
    slug: "sacred-beginnings",
    name: "Sacred Beginnings",
    occasion: "wedding",
    occasionLabel: "Engagement or wedding",
    occasions: ["wedding"],
    blurb: "A traditional-inspired Indian invitation with ceremonies, family details and venue information.",
    keywords: ["indian", "traditional", "engagement", "wedding", "ceremony", "telugu"],
    cover: "/assets/world-wedding.webp",
    coverAlt: "A golden Indian wedding pavilion at sunset with flowers and lanterns",
    coverFit: "cover",
    coverBg: "#F2D9B8",
    photoSlots: 3,
    supportsAccent: true,
    supportsMusic: true,
    fields: [
      { key: "extras.partner1", label: "Bride", kind: "text", max: 40, required: true },
      { key: "extras.partner2", label: "Groom", kind: "text", max: 40, required: true },
      { key: "occasion", label: "Occasion", kind: "text", max: 40, placeholder: "Engagement, Wedding…" },
      { key: "extras.scriptTitle", label: "Ceremonial heading (optional)", kind: "text", max: 60, help: "Any language or script you prefer. Leave empty to hide." },
      { key: "extras.diyaMessage", label: "Message when the diya is lit", kind: "text", max: 140 },
      { key: "extras.blessing", label: "Closing blessing", kind: "text", max: 140 },
      { key: "extras.family1", label: "Bride's family line", kind: "text", max: 120 },
      { key: "extras.family2", label: "Groom's family line", kind: "text", max: 120 },
      { key: "eventDate", label: "Main ceremony date", kind: "date", required: true },
      { key: "eventTime", label: "Muhurtham time", kind: "time" },
      TZ_FIELD,
      { key: "location", label: "Venue name", kind: "text", max: 80, required: true },
      { key: "extras.venueAddress", label: "Venue address", kind: "text", max: 140 },
      {
        key: "extras.schedule",
        label: "Ceremony schedule",
        kind: "textarea",
        max: 500,
        help: "One line per ceremony, written as: day or time — ceremony",
      },
      COMMON_MESSAGE,
    ],
    sample: base({
      recipientName: "Beloved family and friends",
      occasion: "Wedding",
      eventDate: "2027-12-05",
      eventTime: "07:41",
      location: "Sri Kalyana Mandapam",
      message:
        "With the blessings of our elders and the grace of the divine, we joyfully invite you to bless the union of our children. Your presence and good wishes will be our greatest gift.",
      extras: {
        timezone: "Asia/Kolkata",
        partner1: "Ananya",
        partner2: "Karthik",
        family1: "Daughter of Mr. and Mrs. Venkat Rao",
        family2: "Son of Mr. and Mrs. Suresh Kumar",
        venueAddress: "Temple Road, Sample City",
        scriptTitle: "శుభ వివాహ ఆహ్వానం",
        diyaMessage: "With this light, we begin. Thank you for being part of it.",
        blessing: "Your presence and blessings are our greatest gift.",
        schedule:
          "Dec 3, 6:00 PM — Haldi and Mehendi\nDec 4, 7:00 PM — Sangeet evening\nDec 5, 7:41 AM — Muhurtham\nDec 5, 1:00 PM — Wedding feast",
      },
      photos: [
        photo("p1", "The families meet", "wedding-hall"),
        photo("p2", "Preparations begin", "wedding-lamps"),
        photo("p3", "Our favourite place", "moon-hill"),
      ],
    }),
  },
  {
    id: "secret-celebration",
    features: ["Tap to reveal","Live countdown","Confetti"],
    previewShots: 5,
    slug: "secret-celebration",
    name: "The Secret Celebration",
    occasion: "birthday",
    occasionLabel: "Surprise party",
    occasions: ["birthday"],
    blurb: "A tap-to-reveal surprise party invitation with a countdown, a secret message and confetti.",
    keywords: ["surprise", "party", "invitation", "countdown", "secret"],
    cover: "/assets/occasion-friendship.webp",
    coverAlt: "Two plush bunnies cuddling together",
    coverFit: "contain",
    coverBg: "#E7DEF8",
    photoSlots: 0,
    supportsAccent: true,
    supportsMusic: false,
    fields: [
      { key: "recipientName", label: "Guest invited", kind: "text", max: 40, required: true },
      { key: "extras.honoree", label: "Surprise is for", kind: "text", max: 40, required: true },
      { key: "senderName", label: "Hosted by", kind: "text", max: 40, required: true },
      { key: "eventDate", label: "Party date", kind: "date", required: true },
      { key: "eventTime", label: "Party time", kind: "time", required: true },
      TZ_FIELD,
      { key: "location", label: "Location", kind: "text", max: 120, required: true },
      { key: "extras.dressCode", label: "Dress code or note", kind: "text", max: 80 },
      COMMON_MESSAGE,
    ],
    sample: base({
      recipientName: "Kabir",
      senderName: "Naina",
      occasion: "Surprise party",
      eventDate: "2027-07-10",
      eventTime: "19:30",
      location: "The Rooftop Terrace, 4 Garden Lane",
      message:
        "Shhh. Rhea thinks she is just coming over for a quiet dinner. Please arrive by 7:15 PM so we can all be hiding when she walks in. Don't tell a soul.",
      extras: {
        timezone: "Asia/Kolkata", honoree: "Rhea", dressCode: "Pastel and party ready" },
    }),
  },
  {
    id: "under-the-stars",
    features: ["Lantern messages","Personal letter","Final surprise"],
    previewShots: 4,
    slug: "under-the-stars",
    name: "Under the Stars",
    occasion: "love",
    occasionLabel: "Romantic or anniversary",
    occasions: ["love", "anniversary"],
    blurb: "A moonlit romantic experience with lantern messages, a personal letter and a final surprise.",
    keywords: ["romantic", "anniversary", "love", "lantern", "letter", "proposal"],
    cover: "/assets/world-romantic.webp",
    coverAlt: "A moonlit lavender hillside with floating lanterns",
    coverFit: "cover",
    coverBg: "#2A2140",
    photoSlots: 3,
    supportsAccent: false,
    supportsMusic: true,
    fields: [
      RECIPIENT,
      SENDER,
      { key: "eventDate", label: "The day it began", kind: "date", help: "Used to count the days since." },
      { key: "extras.lantern1", label: "Lantern one", kind: "text", max: 140 },
      { key: "extras.lantern2", label: "Lantern two", kind: "text", max: 140 },
      { key: "extras.lantern3", label: "Lantern three", kind: "text", max: 140 },
      { key: "extras.memory1", label: "Memory one", kind: "text", max: 140 },
      { key: "extras.memory2", label: "Memory two", kind: "text", max: 140 },
      { key: "extras.memory3", label: "Memory three", kind: "text", max: 140 },
      { key: "extras.finalLine", label: "Final surprise line", kind: "text", max: 120 },
      { ...COMMON_MESSAGE, label: "Your letter", max: 800 },
    ],
    sample: base({
      recipientName: "Sana",
      senderName: "Dev",
      occasion: "Anniversary",
      eventDate: "2021-02-14",
      message:
        "I have tried to say this in a hundred ways and every message felt too small. So I built you a little sky instead. You make ordinary evenings feel like something worth keeping. Thank you for every quiet moment, every loud laugh and every day since we began.",
      extras: {
        lantern1: "You are my favourite person to come home to.",
        lantern2: "I still remember what you wore the first time we talked.",
        lantern3: "Wherever we go next, I want you beside me.",
        memory1: "The rainy evening we shared one umbrella",
        memory2: "The first song we both knew every word to",
        memory3: "The night we stayed out watching the stars",
        finalLine: "Will you keep making memories with me?",
      },
      photos: [
        photo("p1", "That rainy evening", "moon-hill"),
        photo("p2", "Our song", "lanterns"),
        photo("p3", "Under the stars", "wedding-lamps"),
      ],
    }),
  },
  {
    id: "little-memories",
    features: ["Tap-to-flip photos","Hidden notes","Handwritten letter"],
    previewShots: 4,
    slug: "little-memories",
    name: "Our Little Memories",
    occasion: "friendship",
    occasionLabel: "Friendship or memories",
    occasions: ["friendship", "anniversary"],
    blurb: "A scrapbook of photographs, memory cards and hidden notes, finished with a handwritten letter.",
    keywords: ["scrapbook", "memories", "friendship", "photos", "letter", "family"],
    cover: "/assets/world-memory.webp",
    coverAlt: "An open scrapbook with instant photo frames and a pink envelope",
    coverFit: "cover",
    coverBg: "#EFD9E6",
    photoSlots: 6,
    supportsAccent: true,
    supportsMusic: true,
    fields: [
      RECIPIENT,
      SENDER,
      { key: "extras.note1", label: "Hidden note one", kind: "text", max: 140 },
      { key: "extras.note2", label: "Hidden note two", kind: "text", max: 140 },
      { key: "extras.note3", label: "Hidden note three", kind: "text", max: 140 },
      { key: "extras.timeline", label: "Timeline", kind: "textarea", max: 400, help: "One line per moment, written as: year — what happened" },
      { key: "extras.closing", label: "Closing line", kind: "text", max: 120 },
      { ...COMMON_MESSAGE, label: "Your letter", max: 800 },
    ],
    sample: base({
      recipientName: "Ishaan",
      senderName: "Tara",
      occasion: "Friendship",
      message:
        "I was flipping through old photos the other day and realised how many of my favourite memories have you in them. Thank you for being the friend who turns every small thing into a story. Here is a little scrapbook so none of it gets lost.",
      extras: {
        note1: "You still owe me a rematch at carrom.",
        note2: "I saved every silly voice note you ever sent.",
        note3: "Whenever things get hard, call me. I will be there.",
        timeline: "2019 — Met in the college canteen\n2021 — The road trip with the broken playlist\n2023 — Our first monsoon walk\n2025 — Still here, still laughing",
        closing: "Here's to the next hundred little moments.",
      },
      photos: [
        photo("p1", "College canteen, every single day", "scrapbook-spread"),
        photo("p2", "The road trip with the broken playlist", "frames"),
        photo("p3", "That monsoon walk", "moon-hill"),
        photo("p4", "Festival night", "lanterns"),
        photo("p5", "Study group that never studied", "cake-table"),
        photo("p6", "Just us, being us", "balloons"),
      ],
    }),
  },
];

export const TEMPLATE_IDS = TEMPLATES.map((t) => t.id) as TemplateId[];

export function getTemplate(idOrSlug: string): TemplateMeta | undefined {
  return TEMPLATES.find((t) => t.id === idOrSlug || t.slug === idOrSlug);
}

/** Read a possibly nested field (`extras.key`). */
export function readField(content: GiftContent, key: string): string {
  if (key.startsWith("extras.")) return content.extras[key.slice(7)] ?? "";
  const v = (content as unknown as Record<string, unknown>)[key];
  return typeof v === "string" ? v : "";
}

export function writeField(content: GiftContent, key: string, value: string): GiftContent {
  if (key.startsWith("extras.")) {
    return { ...content, extras: { ...content.extras, [key.slice(7)]: value } };
  }
  return { ...content, [key]: value } as GiftContent;
}

export function cloneSample(meta: TemplateMeta): GiftContent {
  return JSON.parse(JSON.stringify(meta.sample)) as GiftContent;
}

/** Sample mode only: show the clearly-labelled demonstration artwork in photo slots. */
export function withSamplePhotos(c: GiftContent): GiftContent {
  return { ...c, photos: c.photos.map((p) => (p.sampleSrc ? { ...p, src: p.sampleSrc } : p)) };
}

/** Festival designs are not part of the first collection; these suit festive gatherings best. */
export const FESTIVAL_FALLBACK: TemplateId[] = ["sacred-beginnings", "secret-celebration"];

export function templatesFor(occasion: OccasionId | "all"): TemplateMeta[] {
  if (occasion === "all") return TEMPLATES;
  return TEMPLATES.filter((t) => t.occasions.includes(occasion));
}
