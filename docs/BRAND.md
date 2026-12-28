# Brand — AxeThex Weddings

> Defines how the product should look, sound and feel. For what it does, see [SPEC.md](SPEC.md).

## 1. Brand idea

- **Parent:** AxeThex
- **Product:** AxeThex Weddings, at `weddings.axethex.com`
- **Tagline:** Traditions remembered. Celebrations perfected.
- **Promise:** From the first wedding decision to the final ceremony, a knowledgeable guide for every family, every culture and every celebration.

AI can suggest traditions from any culture, but it isn't an expert in all of them. Wherever the promise appears, say nearby that suggestions come from AI and that the family has the last word.

**The story:** families have moved away from their ancestral towns, and may no longer have an elder to guide them. AxeThex Weddings helps them rediscover, understand, organise and celebrate their traditions. It is not another checklist or vendor-booking application.

## 2. Personality

- **Warm:** it welcomes the whole family, not only the couple.
- **Respectful:** traditions belong to the people who practise them.
- **Humble:** it knows a lot, and says when it isn't sure.
- **Reassuring:** a large, emotional event becomes a series of clear steps.
- **Celebratory:** joyful, without being loud.
- **Inclusive:** suitable for every budget, age, ability and family structure.

Avoid stereotypes, assumed gender roles, luxury-only imagery, exoticising language and excessive emojis.

## 3. Visual direction

Weddings should be recognisable at once as a sibling of AxeThex Trips: bright, friendly and rounded, with generous whitespace, clear hierarchy, expressive illustrations and subtle motion.

### Shared palette

These values match the design tokens in the Trips application, apart from Canvas and Border, which are warmer here. Keep the same token names, so that components can move between the products.

| Token | Value | Usage |
| --- | --- | --- |
| Electric | `#0B84FF` | Brand blue, for artwork and accents |
| Primary | `#0A6AD6` | Main actions: a deeper blue that is readable with white text |
| Primary dark | `#0754AD` | Links and hover/active states |
| Coral | `#FF6B6B` | Celebration accents |
| Coral dark | `#C9333C` | Coral words on light backgrounds |
| Sunshine | `#FFC83D` | Festive highlights, and main actions on dark backgrounds |
| Mint | `#34D399` | Positive progress and success |
| Violet | `#6D4CE8` | Avatars only |
| Ink | `#0B1E4B` | Primary text and dark backgrounds |
| Muted | `#5A6785` | Secondary text |
| Surface | `#FFFFFF` | Cards |
| Canvas | `#FFF8EC` | Page background: ivory, where Trips has a pale blue |
| Border | `#EFE0C8` | Dividers and outlines |

Trips measured these against the WCAG 2.2 AA minimum of 4.5:1 for normal text:

- **Electric** is too light behind white text (3.65:1). Use Primary (5.19:1).
- **Coral, Sunshine and Mint** are too light for text on Surface or Canvas. Use them as fills with Ink text.

### Wedding accents

The Trips colours above do all the work of the interface. These accents add the wedding feeling around it: in illustrations, invitation designs, ceremony headers, borders and celebratory moments.

| Token | Value | Usage | Text |
| --- | --- | --- | --- |
| Marigold | `#F59322` | Garlands, borders and festive fills | Ink on top (6.98:1). Never as text on a light background |
| Rose | `#B83260` | Petals, ceremony headers and accents | White on top (5.73:1), or as text on Surface or Ivory |
| Leaf | `#2F7A4D` | Leaves and garlands | White on top (5.23:1), or as text on Surface or Ivory |
| Maroon | `#6E1A37` | Page headers and footers | White on top |
| Ivory | `#FFF8EC` | Page background, invitation paper and labels | Ink (15.28:1), Muted (5.36:1) or Primary dark (6.90:1) on top |

- Buttons, links, focus and status always use the shared palette, so the two products work the same way.
- The page is Ivory and cards are white, so that forms and lists stay easy to read.
- Marigold, Rose and Leaf each have a soft version for backgrounds behind Ink text.
- Use one or two accents on a screen. Guest lists, tasks and forms stay as plain as they are in Trips.
- Draw the mood with marigold garlands, petals, lamps and fabric borders. Don't use a tradition's ritual objects as general decoration.
- Colours carry different meanings in different traditions, so a family can change its invitation's colours.

### Typography

The fonts are the same as in Trips.

- **Headings and buttons:** Nunito, extra bold or black.
- **Body text:** Poppins.
- **Short accents:** Caveat Brush, for a few words at a time. It may also write the couple's names on an invitation in Latin letters. Never use it for instructions, dates, guests' names or RSVP controls.
- **Hindi and other Devanagari text:** Poppins for both headings and body, because Nunito and Caveat Brush have no Devanagari letters. Fall back to Noto Sans Devanagari.
- Choose and test a font before adding any other script.
- Devanagari needs more line height than Latin text. Check matras and conjuncts at every size, and in every invitation design.

### Icons, shape and imagery

- **Stickers** are colourful with an Ink outline, for topics. **Line icons** are for controls. Words beside them must say the same.
- **Cards** have medium-to-large rounded corners. **Buttons** are rounded, with clear labels and visible focus.
- **Photographs** are licensed, and show varied regions, ages, abilities, budgets and families.
- **Ceremony illustrations** of a particular ritual are checked by someone who practises the tradition. Otherwise use general wedding artwork. A wrong object or gesture is a cultural error, not a style choice.
- **AI imagery** is never presented as a real venue, ceremony or family.
- Do not use sacred symbols or deities as decoration. A family may choose to put them on its own invitation.

## 4. Voice

Write like a thoughtful family organiser.

**Good examples:**

- “Let's shape a celebration that feels like your family.”
- “Which traditions would you like to include?”
- “This ceremony has several regional variations. Which one feels familiar?”
- “We're not sure how your family does this. Who might know?”
- “This is an AI suggestion. Change anything that doesn't feel right.”
- “Would you like to ask an elder to review this?”
- “Your invitation is ready for your review.”

**Avoid:**

- “Every Bihari family must do this.”
- “Your auspicious date is guaranteed.”
- “You forgot an important ritual.”
- Any wording that calls a practice correct, pure, backward or incomplete.
- Saying that a guest has received or read a message. We only know that the organiser shared it.

Use the family's own word and spelling for a ceremony. Explain a term the first time it appears.

## 5. UX principles

1. **Make the next step obvious.**
2. **Ask only what the next useful suggestion needs,** and say why you are asking.
3. **Let families include, change or skip** any tradition, without a warning.
4. **Show why a ceremony is suggested and what is uncertain,** beside the suggestion.
5. **Keep roles editable and confirmed by the family.**
6. **Keep guest data private by default.**
7. **Preview and confirm before anything is sent.**
8. **Make AI output editable and clearly labelled.** Placeholders look like friendly questions, not errors.
9. **Design for older relatives.** Use large text and targets, one question at a time, and no jargon. Reviewing a ceremony must not need an account.
10. **Treat Hindi and other languages as equals,** not as an afterthought to English.

## 6. Naming

- **Core areas in the pilot:** Traditions, Calendar, People, Preparations, Invitations and Guests.
- **Later areas:** Budget, Wedding Day and Keepsakes.
- **AI assistant:** Wedding Guide. This is a working name; validate it before a public launch.

## 7. Guardrails

- Do not imply endorsement by a religious body, temple, priest or community organisation.
- Do not describe the product as an authority on any culture or religion.
- Do not use a family's names, photographs or customs in marketing without written permission.
- Do not imitate another wedding product's branding or interface.
