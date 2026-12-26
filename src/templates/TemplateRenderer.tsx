"use client";

import dynamic from "next/dynamic";
import { StoryRibbon } from "@/components/scroll";
import { PersonalMedia } from "@/components/media/PersonalMedia";
import type { GiftContent, TemplateId } from "@/lib/templates/types";

const load = {
  "birthday-wonderland": dynamic(() => import("./BirthdayWonderland").then((m) => m.BirthdayWonderland)),
  "royal-vows": dynamic(() => import("./RoyalVows").then((m) => m.RoyalVows)),
  "sacred-beginnings": dynamic(() => import("./SacredBeginnings").then((m) => m.SacredBeginnings)),
  "secret-celebration": dynamic(() => import("./SecretCelebration").then((m) => m.SecretCelebration)),
  "under-the-stars": dynamic(() => import("./UnderTheStars").then((m) => m.UnderTheStars)),
  "little-memories": dynamic(() => import("./LittleMemories").then((m) => m.LittleMemories)),
  "will-you-be-mine": dynamic(() => import("./WillYouBeMine").then((m) => m.WillYouBeMine)),
  "my-favourite-human": dynamic(() => import("./MyFavouriteHuman").then((m) => m.MyFavouriteHuman)),
  "partners-in-crime": dynamic(() => import("./PartnersInCrime").then((m) => m.PartnersInCrime)),
  "sorry-my-favourite-person": dynamic(() => import("./SorryMyFavouritePerson").then((m) => m.SorryMyFavouritePerson)),
  "reasons-youre-special": dynamic(() => import("./ReasonsYoureSpecial").then((m) => m.ReasonsYoureSpecial)),
  "little-birthday-surprise": dynamic(() => import("./LittleBirthdaySurprise").then((m) => m.LittleBirthdaySurprise)),
} as const;

/**
 * One renderer for every source of content: sample data, customer drafts and
 * (later) published gifts. Changing `content` is all that differs.
 */
export function TemplateRenderer({ templateId, content }: { templateId: TemplateId; content: GiftContent }) {
  const Comp = load[templateId];
  return (
    <>
      <StoryRibbon />
      <Comp content={content} />
      <PersonalMedia templateId={templateId} content={content} />
    </>
  );
}
