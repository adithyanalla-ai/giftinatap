import { ASSETS } from "@/lib/assets";
import { thumbnailFor } from "@/lib/catalog/thumbnails";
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
  { id: "proposal", label: "Proposals", asset: "occasionProposal", line: "Ask the big question, gently." },
  { id: "wedding", label: "Wedding", asset: "occasionWedding", line: "Invitations as graceful as the day." },
  { id: "love", label: "Love", asset: "occasionLove", line: "Words that deserve more than a message." },
  { id: "anniversary", label: "Anniversary", asset: "occasionAnniversary", line: "Another chapter, kept close." },
  { id: "friendship", label: "Friendship", asset: "occasionFriendship", line: "For the one who always shows up." },
  { id: "apology", label: "Apology", asset: "occasionApology", line: "Say sorry softly, with no pressure." },
  { id: "memories", label: "Memories", asset: "occasionMemories", line: "Photos and little moments, kept close." },
  { id: "festival", label: "Festivals", asset: "occasionFestival", line: "Light, colour and togetherness." },
];

const TZ_FIELD: FieldDef = { key: "extras.timezone", label: "Event timezone", kind: "select", options: TIMEZONES, help: "The countdown and calendar file use this timezone, wherever your guests are." };
const V25 = /^(ceremony|memory|couple|friends|wedding-detail|panorama|bg-|floral)/;
/** sampleKey is a V2.5 asset name (public/assets/v25) or a legacy /samples name. Sample art is shown in sample mode only. */
const photo = (id: string, caption: string, sampleKey?: string) => ({ id, caption, ...(sampleKey ? { sampleSrc: V25.test(sampleKey) ? `/assets/v25/${sampleKey}.webp` : `/samples/${sampleKey}.webp` } : {}) });


const DATES: FieldDef = { key: "extras.photoDates", label: "Photo dates", kind: "textarea", max: 300, help: "One line per photo, in the same order as the photos (for example: Mar 2024)." };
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

const RAW: Omit<TemplateMeta, "thumbnail">[] = [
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
        photo("p1", "Candles, cake and our loudest laughs", "friends-birthday"),
        photo("p2", "Midnight chai that turned into a four hour chat", "friends-best"),
        photo("p3", "The day we got completely lost and loved it", "friends-group"),
        photo("p4", "Your face when you saw the gift", "friends-surprise"),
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
        max: 700,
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
        photo("p1", "The question", "memory-proposal"),
        photo("p2", "Engagement day", "couple-engagement"),
        photo("p3", "A walk before the wedding", "couple-prewedding"),
        photo("p4", "Small details, big promises", "wedding-detail"),
      ],
    }),
  },
  {
    id: "sacred-beginnings",
    features: ["Ceremony schedule","Venue details","Family introduction"],
    previewShots: 5,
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
    photoSlots: 4,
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
        max: 900,
        help: "One line per ceremony: when — ceremony — optional description. Haldi, Mehendi, Sangeet, Muhurtham and Feast get illustrative artwork; anything else gets a neutral card.",
      },
      { key: "extras.mapsUrl", label: "Directions link (optional)", kind: "url", max: 300, help: "A Google Maps (or similar) link. The View directions button only appears when this is set." },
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
          "Dec 3, 6:00 PM — Haldi and Mehendi — Turmeric, henna and laughter with the closest family\nDec 4, 7:00 PM — Sangeet evening — Songs, dance and blessings under the lanterns\nDec 5, 7:41 AM — Muhurtham — The sacred vows, at the auspicious hour\nDec 5, 1:00 PM — Wedding feast — A traditional banquet shared with everyone we love",
      },
      photos: [
        photo("p1", "Engagement portrait", "couple-engagement"),
        photo("p2", "Under the pillars", "couple-prewedding"),
        photo("p3", "The ring, the hands, the promise", "wedding-detail"),
        { id: "venue", caption: "The venue" },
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
    photoSlots: 3,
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
      photos: [
        photo("p1", "Last year's candles", "friends-birthday"),
        photo("p2", "Rhea and her people", "friends-group"),
        photo("p3", "A little surprise is coming", "friends-surprise"),
      ],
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
    occasions: ["love", "anniversary", "memories"],
    blurb: "A moonlit romantic experience with lantern messages, a personal letter and a final surprise.",
    keywords: ["romantic", "anniversary", "love", "lantern", "letter", "proposal"],
    cover: "/assets/world-romantic.webp",
    coverAlt: "A moonlit lavender hillside with floating lanterns",
    coverFit: "cover",
    coverBg: "#2A2140",
    photoSlots: 5,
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
        photo("p1", "Where it all began", "memory-first-date"),
        photo("p2", "Our first adventure", "memory-road-trip"),
        photo("p3", "The little moments", "memory-rain-walk"),
        photo("p4", "My favourite place is with you", "memory-sunset"),
        photo("p5", "The moment everything changed", "memory-proposal"),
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
    occasions: ["friendship", "anniversary", "memories"],
    blurb: "A scrapbook of photographs, memory cards and hidden notes, finished with a handwritten letter.",
    keywords: ["scrapbook", "memories", "friendship", "photos", "letter", "family"],
    cover: "/assets/world-memory.webp",
    coverAlt: "An open scrapbook with instant photo frames and a pink envelope",
    coverFit: "cover",
    coverBg: "#EFD9E6",
    photoSlots: 4,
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
        photo("p1", "College canteen, every single day", "friends-best"),
        photo("p2", "The road trip with the broken playlist", "friends-group"),
        photo("p3", "Birthday night, candles and chaos", "friends-birthday"),
        photo("p4", "The gift you did not see coming", "friends-surprise"),
      ],
    }),
  },
];

const v3 = (over: Partial<TemplateMeta> & Pick<TemplateMeta, "id" | "name" | "occasion" | "occasionLabel" | "occasions" | "blurb" | "features" | "keywords" | "cover" | "coverAlt" | "coverBg" | "photoSlots" | "fields" | "sample">): Omit<TemplateMeta, "thumbnail"> => ({
  slug: over.id, previewShots: 4, coverFit: "contain", supportsAccent: true, supportsMusic: true, ...over,
});

RAW.push(
  v3({
    id: "will-you-be-mine", name: "Will You Be Mine?", occasion: "proposal", occasionLabel: "Proposals", occasions: ["proposal", "love"],
    blurb: "A sealed letter, a bouquet, a polaroid trail and a flying kiss lead up to your question. Both answers get a kind reply.",
    features: ["Sealed letter", "Bouquet with petals", "Layered polaroids", "Flying kiss", "Yes and Not yet"],
    keywords: ["proposal", "ask", "love", "girlfriend", "boyfriend", "question", "bear", "panda"],
    cover: "/assets/v3/proposal-4.webp", coverAlt: "The bear kneels with a ring box in front of the panda", coverBg: "#F6D9E3", photoSlots: 4,
    fields: [
      RECIPIENT, SENDER,
      { key: "extras.greeting", label: "Line on the sealed letter", kind: "text", max: 80 },
      { ...COMMON_MESSAGE, label: "Message with the bouquet" },
      { key: "extras.kissLine", label: "Speech bubble (flying kiss)", kind: "text", max: 60 },
      { key: "extras.kissMessage", label: "Flying-kiss message", kind: "textarea", max: 220 },
      { key: "extras.question", label: "Your question", kind: "text", max: 100, help: "Shown large. Both Yes and Not yet are always offered." },
      { key: "extras.questionHint", label: "Gentle line under the question", kind: "text", max: 100 },
      { key: "extras.yesMessage", label: "Reply to Yes", kind: "textarea", max: 220 },
      { key: "extras.notYetMessage", label: "Reply to Not yet", kind: "textarea", max: 260, help: "Kind and pressure-free works best." },
      { key: "extras.finalLetter", label: "Closing letter", kind: "textarea", max: 700 },
      DATES,
    ],
    sample: base({
      recipientName: "Anika", senderName: "Rohan", occasion: "Proposal",
      message: "I wanted to say this somewhere that felt like us: small, a little silly, and full of flowers. You make ordinary days feel like a story I'm lucky to be in.",
      extras: {
        greeting: "I made you something.", photoDates: "Feb 2023\nJul 2023\nDec 2023\nMay 2024",
        kissLine: "This one is for you.", kissMessage: "Every day with you feels a little more like home.",
        question: "Will you be mine?", questionHint: "Take all the time you need.",
        yesMessage: "Best moment of my year. I'm so glad it's you.",
        notYetMessage: "Thank you for being honest with me. Whatever you decide, you matter to me, and there is no hurry.",
        finalLetter: "Whatever happens next, thank you for reading this far. It meant a great deal to me to make this for you.",
      },
      photos: [photo("p1", "Our first coffee", "memory-first-date"), photo("p2", "Rain walk", "memory-rain-walk"), photo("p3", "Road trip", "memory-road-trip"), photo("p4", "That sunset", "memory-sunset")],
    }),
  }),
  v3({
    id: "my-favourite-human", name: "My Favourite Human", occasion: "love", occasionLabel: "Love", occasions: ["love", "anniversary"],
    blurb: "A love story in page turns: reasons to find, a bouquet surprise, a virtual hug and a handwritten letter.",
    features: ["Page-turn chapters", "Hearts to find", "Bouquet surprise", "Virtual hug"],
    keywords: ["partner", "love", "anniversary", "reasons", "hug", "letter", "bear", "panda"],
    cover: "/assets/v3/hug-6.webp", coverAlt: "The bear and panda hug with hearts above", coverBg: "#E7D3EE", photoSlots: 4,
    fields: [
      RECIPIENT, SENDER,
      { key: "extras.title", label: "Opening title", kind: "text", max: 70 },
      { key: "extras.greeting", label: "Greeting bubble", kind: "text", max: 60 },
      { key: "extras.reasons", label: "Reasons I love you", kind: "textarea", max: 1200, help: "One reason per line. 1 to 24 hearts will appear, depending on how many lines you write." },
      { key: "extras.bouquetNote", label: "Note with the bouquet", kind: "text", max: 120 },
      { ...COMMON_MESSAGE, label: "Your letter", max: 800 },
      DATES,
    ],
    sample: base({
      recipientName: "Anika", senderName: "Rohan", occasion: "Love",
      message: "Thank you for the quiet mornings, the loud laughs and every time you chose us. I'd choose you again in every version of this story.",
      extras: {
        title: "This one is for Anika", greeting: "Hi, my favourite human!",
        reasons: "You laugh with your whole face.\nYou remember the tiny things.\nYou make home feel like a person.\nYou sing off-key and don't care.\nYou are kind when nobody's watching.\nYou always save me the last bite.",
        bouquetNote: "Flowers fade. This feeling won't.", photoDates: "Feb 2023\nJul 2023\nDec 2023\nMay 2024",
      },
      photos: [photo("p1", "Where it began", "couple-engagement"), photo("p2", "Golden hour", "couple-prewedding"), photo("p3", "Rain walk", "memory-rain-walk"), photo("p4", "Sunset again", "memory-sunset")],
    }),
  }),
  v3({
    id: "partners-in-crime", name: "Partners in Crime", occasion: "friendship", occasionLabel: "Friendship", occasions: ["friendship", "memories"],
    blurb: "High fives, shared snacks, a selfie, inside jokes to uncover and a gift swap for your best friend.",
    features: ["High-five intro", "Snack scene", "Selfie moment", "Inside jokes", "Gift exchange"],
    keywords: ["friend", "best friend", "bff", "jokes", "snacks", "selfie", "bear", "panda"],
    cover: "/assets/v3/highfive-3.webp", coverAlt: "The bear and panda high five", coverBg: "#FFE3D3", photoSlots: 4,
    fields: [
      RECIPIENT, SENDER,
      { key: "extras.title", label: "Opening title", kind: "text", max: 70 },
      { key: "extras.greeting", label: "Greeting bubble", kind: "text", max: 50 },
      { key: "extras.intro", label: "Funny intro line", kind: "text", max: 140 },
      { key: "extras.snackLines", label: "Snack-time one-liners", kind: "textarea", max: 400, help: "One per line, up to 6. They appear as you pass the bowl." },
      { key: "extras.jokes", label: "Inside jokes", kind: "textarea", max: 900, help: "One per line: the setup | the punchline. The punchline is revealed on tap." },
      { key: "extras.giftNote", label: "Gift-swap message", kind: "text", max: 140 },
      { ...COMMON_MESSAGE, label: "Best-friend letter", max: 800 },
      DATES,
    ],
    sample: base({
      recipientName: "Ishaan", senderName: "Tara", occasion: "Friendship",
      message: "You're the person I text first and the one who answers at 2 a.m. about nothing. Thanks for being my favourite kind of chaos.",
      extras: {
        title: "Ishaan, we need to talk", greeting: "Oi, partner!", intro: "About how ridiculous (and wonderful) we are together.",
        snackLines: "Your half is smaller. Sorry.\nThat's the last samosa. Don't look at me.\nShared snacks taste better. That's science.",
        jokes: "The Great Carrom Incident | You still owe me a rematch.\nWhat did we say about maps? | Never trust them. Ever.\nCode word: mango | Means we're leaving the party. Now.\nThe 2 a.m. voice note | Still saved. Still iconic.",
        giftNote: "The real gift is that you exist. (Cheesy, but true.)", photoDates: "2019\n2021\n2023\n2025",
      },
      photos: [photo("p1", "Canteen regulars", "friends-best"), photo("p2", "Road trip chaos", "friends-group"), photo("p3", "Birthday night", "friends-birthday"), photo("p4", "The gift face", "friends-surprise")],
    }),
  }),
  v3({
    id: "sorry-my-favourite-person", name: "Sorry, My Favourite Person", occasion: "apology", occasionLabel: "Apology", occasions: ["apology"],
    blurb: "A quiet, gentle apology with soft light and no pressure. It ends by telling them they don't owe you an answer.",
    features: ["Calm, slow scenes", "Explanation without excuses", "Flowers offered, nothing asked", "Sincere letter"],
    keywords: ["sorry", "apology", "forgive", "make up", "mistake", "quiet", "bear"],
    cover: "/assets/v3/wait-1.webp", coverAlt: "The bear holds a pink heart, hoping", coverBg: "#EFE9FB", photoSlots: 3, supportsMusic: true,
    fields: [
      RECIPIENT, SENDER,
      { key: "extras.title", label: "Opening line", kind: "text", max: 60 },
      { key: "extras.apology", label: "Apology", kind: "textarea", max: 300 },
      { key: "extras.explanation", label: "What happened (optional)", kind: "textarea", max: 600, help: "Leave empty to skip this scene. Explain, don't excuse." },
      { key: "extras.offering", label: "Line with the flowers", kind: "text", max: 120 },
      { ...COMMON_MESSAGE, label: "Your letter", max: 800 },
      { key: "extras.closing", label: "Closing line", kind: "text", max: 140, help: "We suggest leaving the default: it keeps the gift free of pressure." },
      DATES,
    ],
    sample: base({
      recipientName: "Meera", senderName: "Aarav", occasion: "Apology",
      message: "I've been thinking about what I said and how it must have felt. I'm sorry for the words, and for not listening. I'm working on being someone who does.",
      extras: {
        title: "I'm sorry", apology: "I hurt you, and I'm truly sorry. You deserve better than how I acted.",
        explanation: "I was stressed and I took it out on you. That's not fair, and it isn't who I want to be with you.",
        offering: "These are just to say I'm thinking of you.", closing: "Take all the time you need. You don't owe me an answer.", photoDates: "2022\n2023\n2024",
      },
      photos: [photo("p1", "That rainy walk", "memory-rain-walk"), photo("p2", "Sunsets with you", "memory-sunset"), photo("p3", "The first date", "memory-first-date")],
    }),
  }),
  v3({
    id: "reasons-youre-special", name: "Reasons You're Special", occasion: "love", occasionLabel: "Love", occasions: ["love", "friendship", "memories"],
    blurb: "Open a gift, then find every floating heart. As many reasons as you like, each with a hidden message.",
    features: ["Gift opening", "Hearts with hidden messages", "Progress as you find them", "Character surprise"],
    keywords: ["reasons", "special", "hearts", "love", "appreciation", "thank you", "encouragement"],
    cover: "/assets/v3/gifts-7.webp", coverAlt: "The bear and panda hold gifts and jump for joy", coverBg: "#E8D9F3", photoSlots: 4,
    fields: [
      RECIPIENT, SENDER,
      { key: "extras.title", label: "Opening title", kind: "text", max: 70 },
      { key: "extras.reasons", label: "Reasons", kind: "textarea", max: 1600, help: "One per line. Write 1 to 24; the page adapts to short and long lists." },
      { key: "extras.reasonsTitle", label: "Heading above the hearts", kind: "text", max: 60 },
      { key: "extras.surpriseLine", label: "Line when every heart is found", kind: "text", max: 120 },
      { ...COMMON_MESSAGE, label: "Final letter", max: 800 },
      DATES,
    ],
    sample: base({
      recipientName: "Kavya", senderName: "Dev", occasion: "Appreciation",
      message: "I could write a hundred more, but I wanted you to find these yourself. Please read them on the days you forget.",
      extras: {
        title: "Reasons you're special", reasonsTitle: "Find every one",
        reasons: "You listen like it matters.\nYou make people feel safe.\nYour laugh is contagious.\nYou show up, every time.\nYou're braver than you think.\nYou see the best in people.\nYou make plain days feel bright.\nYou are simply, wonderfully you.",
        surpriseLine: "You found them all. There are a hundred more.", photoDates: "2022\n2023\n2024\n2025",
      },
      photos: [photo("p1", "That day", "friends-best"), photo("p2", "Us", "friends-group"), photo("p3", "Cake and chaos", "friends-birthday"), photo("p4", "Surprise!", "friends-surprise")],
    }),
  }),
  v3({
    id: "little-birthday-surprise", name: "Little Birthday Surprise", occasion: "birthday", occasionLabel: "Birthday", occasions: ["birthday"],
    blurb: "Three little gifts, wishes to collect, a photo wall and a candle to blow out, with a surprise guest at the door.",
    features: ["Surprise entrance", "Three gifts to open", "Wishes to collect", "Candle and confetti"],
    keywords: ["birthday", "surprise", "candle", "wishes", "gifts", "confetti", "bear", "panda"],
    cover: "/assets/v3/gifts-3.webp", coverAlt: "The bear and panda exchange wrapped gifts", coverBg: "#FFE9CE", photoSlots: 4,
    fields: [
      RECIPIENT, SENDER,
      { key: "extras.age", label: "Turning (optional)", kind: "text", max: 3 },
      { key: "extras.title", label: "Opening title", kind: "text", max: 70 },
      { key: "extras.gift1Title", label: "Gift 1 title", kind: "text", max: 40 }, { key: "extras.gift1", label: "Gift 1 message", kind: "text", max: 140 },
      { key: "extras.gift2Title", label: "Gift 2 title", kind: "text", max: 40 }, { key: "extras.gift2", label: "Gift 2 message", kind: "text", max: 140 },
      { key: "extras.gift3Title", label: "Gift 3 title", kind: "text", max: 40 }, { key: "extras.gift3", label: "Gift 3 message", kind: "text", max: 140 },
      { key: "extras.wishes", label: "Birthday wishes", kind: "textarea", max: 1200, help: "One per line, up to 12." },
      { key: "extras.wishMade", label: "Line after the candle", kind: "text", max: 120 },
      { ...COMMON_MESSAGE, label: "Final letter", max: 800 },
      DATES,
    ],
    sample: base({
      recipientName: "Meera", senderName: "Aarav", occasion: "Birthday", eventDate: "2027-05-18",
      message: "Another year of you means another year of the best laughs and the worst jokes. I hope today is as bright as you make every ordinary day.",
      extras: {
        age: "25", title: "Happy birthday, Meera!",
        gift1Title: "A promise", gift1: "One night of anything-you-want, on me.", gift2Title: "A memory", gift2: "The first time you laughed at my joke. Best day.", gift3Title: "A wish", gift3: "May this year be gentle with you.",
        wishes: "May your year be full of unplanned adventures.\nMay every worry fold itself up and disappear.\nMay you be surrounded by people who adore you.\nMay every candle carry a wish that comes true.",
        wishMade: "Wish made. May every part of it come true.", photoDates: "Jan\nMar\nJun\nSep",
      },
      photos: [photo("p1", "Cake and chaos", "friends-birthday"), photo("p2", "Chai at midnight", "friends-best"), photo("p3", "The gang", "friends-group"), photo("p4", "Your surprised face", "friends-surprise")],
    }),
  }),
);

export const TEMPLATES: TemplateMeta[] = RAW.map((t) => ({ ...t, thumbnail: thumbnailFor(t.id) }));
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

/**
 * Studio only: bring back the labelled demonstration artwork for slots the customer has not filled
 * (unless they removed it). It is never persisted and never part of a published or recipient view.
 */
export function restoreSamples(meta: TemplateMeta, c: GiftContent): GiftContent {
  const art = new Map(meta.sample.photos.map((p) => [p.id, p.sampleSrc] as const));
  return {
    ...c,
    photos: c.photos.map((p) => {
      const s = art.get(p.id);
      if (!s) return p;
      return { ...p, sampleSrc: s, src: p.src ?? (p.noSample ? undefined : s) };
    }),
  };
}

/** Festival designs are not part of the first collection; these suit festive gatherings best. */
export const FESTIVAL_FALLBACK: TemplateId[] = ["sacred-beginnings", "secret-celebration"];

export function templatesFor(occasion: OccasionId | "all"): TemplateMeta[] {
  if (occasion === "all") return TEMPLATES;
  return TEMPLATES.filter((t) => t.occasions.includes(occasion));
}
