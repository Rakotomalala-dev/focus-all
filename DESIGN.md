---
version: alpha
name: Focus
description: Design system for the Focus task and project management application. Slate-blue palette with red accent, Outfit typeface, light/dark themes.
colors:
  primary: "#D70535"
  navy: "#2B2F42"
  slate: "#8D9AAF"
  mist: "#f7f8fa"
  red: "#ED2448"
  red-deep: "#D70535"
  red-dark: "#D81B42"
  red-soft: "#FCE7EC"
  red-night: "#4A202D"
  ink: "#2B2F42"
  slate-text: "#596579"
  slate-muted: "#8D9AAF"
  white: "#FFFFFF"
  night: "#1c1d1f"
  night-soft: "#0e0f10"
  night-raised: "#202227"
  mist-deep: "#EEF1F7"
  danger: "#D70535"
  danger-soft: "#FF718D"
  success: "#15803D"
  success-soft: "#4ADE80"
  warning: "#B45309"
  warning-soft: "#FBBF24"
  urgent-soft: "#FF718D"
  bg-canvas: "#f7f8fa"
  bg-surface: "#FFFFFF"
  bg-surface-alt: "#EEF1F7"
  bg-accent-soft: "#FCE7EC"
  text-primary: "#2B2F42"
  text-muted: "#596579"
  text-on-accent: "#FFFFFF"
  text-link: "#D70535"
  accent: "#D70535"
  accent-alt: "#8D9AAF"
  state-success: "#15803D"
  state-danger: "#D70535"
  state-warning: "#B45309"
  border: "rgba(43, 47, 66, 0.12)"
typography:
  display:
    fontFamily: Outfit
    fontSize: 36px
    fontWeight: 700
    lineHeight: 52px
    letterSpacing: -1.2px
  title:
    fontFamily: Outfit
    fontSize: 20px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.4px
  body:
    fontFamily: Outfit
    fontSize: 16px
    fontWeight: 400
    lineHeight: 23px
  muted:
    fontFamily: Outfit
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
  xs:
    fontFamily: Outfit
    fontSize: 12px
    fontWeight: 400
    lineHeight: 17px
  sm:
    fontFamily: Outfit
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
  md:
    fontFamily: Outfit
    fontSize: 16px
    fontWeight: 400
    lineHeight: 23px
  lg:
    fontFamily: Outfit
    fontSize: 20px
    fontWeight: 400
    lineHeight: 28px
  xl:
    fontFamily: Outfit
    fontSize: 28px
    fontWeight: 400
    lineHeight: 40px
rounded:
  sm: 6px
  md: 12px
  lg: 20px
  xl: 30px
  pill: 999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  3xl: 48px
  4xl: 64px
---

# Focus Design System

## Overview

Focus is a task and project management application. The visual language is built on a slate-blue palette with a single red accent for primary actions and critical highlights. Typography uses the Outfit typeface across all text. The system supports both light and dark themes, following the device color scheme by default. Surfaces use generous border radii and soft shadows to create an approachable, calm interface.

## Colors

The palette is rooted in high-contrast neutrals (navy ink on mist) with a single red accent for interaction.

- **Navy (#2B2F42):** Primary text and dark surfaces. Maximum readability against light backgrounds.
- **Slate (#8D9AAF):** Secondary text, borders, and muted elements. Used for metadata and captions.
- **Mist (#f7f8fa):** Light canvas background. Softer than pure white.
- **Red (#ED2448):** Brand accent. Used for the logo and primary brand elements.
- **Red Deep (#D70535):** Primary action color. Used for buttons, links, and critical highlights. Darker variant ensures AA contrast (5.05:1 on white).
- **Red Dark (#D81B42):** Dark-mode primary action. Lighter shade for contrast on dark surfaces.
- **White (#FFFFFF):** Surface background for cards and elevated content.
- **Night (#1c1d1f):** Dark-mode canvas background.
- **Danger (#D70535):** Destructive actions and error states.
- **Success (#15803D):** Positive states and confirmations.
- **Warning (#B45309):** Cautionary states.

### Themes

| Token | Light | Dark |
|-------|-------|------|
| bg-canvas | #f7f8fa | #1c1d1f |
| bg-surface | #FFFFFF | #0e0f10 |
| bg-surface-alt | #EEF1F7 | #202227 |
| text-primary | #2B2F42 | #F5F6FA |
| text-muted | #596579 | #B5BECC |
| text-link | #D70535 | #FF718D |
| accent | #D70535 | #D81B42 |
| border | rgba(43, 47, 66, 0.12) | rgba(255, 255, 255, 0.10) |
| state-success | #15803D | #4ADE80 |
| state-danger | #D70535 | #FF718D |
| state-warning | #B45309 | #FBBF24 |

## Typography

The typography uses a single typeface, Outfit, for both display and body text. Four semantic tones define the hierarchy: display, title, body, and muted. A six-step size scale (xs through display) provides granular control.

- **Display:** Outfit Bold at 36px. Used for hero headings and large metrics.
- **Title:** Outfit Bold at 20px. Section and card headings.
- **Body:** Outfit Regular at 16px. Default reading text.
- **Muted:** Outfit Regular at 14px. Secondary information and captions.

## Layout

Spacing follows a 4px base scale with eight steps (xs through 4xl). Screen padding is 24px (xl). Card internal padding is 16px (lg). Generous gaps (16-24px) between sections. Components are housed in cards with rounded corners to create visual containment.

## Elevation & Depth

Four elevation levels provide subtle depth. Shadows use the navy color at low opacity (6-14%) to maintain warmth.

- **None:** No shadow. Flat surfaces.
- **Small:** 2px offset, 10px blur. Cards and basic surfaces.
- **Medium:** 8px offset, 20px blur. Elevated cards and dropdowns.
- **Large:** 18px offset, 36px blur. Modals and overlays.

On web, shadows are applied via `boxShadow` CSS. On native, React Native shadow props are used.

## Shapes

Border radii range from 6px (small elements) to 30px (large containers). Pills use 999px. The default card radius is 20px (lg). Buttons and inputs use 12px (md).

## Components

### Card

White surface with 20px border radius, 1px border, and small shadow. Internal padding of 16px by default (can be disabled for lists and tables). All content blocks use this component for consistency.

### AppText

Four tones (display, title, body, muted) with predefined font size, weight, and color. No ad-hoc text styling. Letter spacing is negative for display and title tones.

### Screen

ScrollView with canvas background color and 24px padding. The foundation for every screen. No screen needs a literal color value.

### FocusThemeProvider

Provides theme context (LIGHT, DARK, SYSTEM). Defaults to system preference. All components consume theme via `useFocusTheme()`.

## Do's and Don'ts

- **Do** use `packages/design-tokens` for all colors, spacing, radii, and typography. Never use hex literals in components.
- **Do** use the `Card` component for all content surfaces. Do not create ad-hoc containers.
- **Do** use `AppText` with one of the four tones. Do not apply custom font styles.
- **Do** use `Screen` as the root component for every screen.
- **Don't** use more than four text tones. Hierarchy comes from size and weight, not decoration.
- **Don't** use pure black (#000000) or pure white (#FFFFFF) for text. Use navy or slate tokens.
- **Don't** create new color tokens without adding them to `packages/design-tokens/src/tokens.ts`.
- **Don't** use `any` in TypeScript. Use `unknown` with Zod validation.
- **Don't** use inline styles with literal values. Use theme tokens.