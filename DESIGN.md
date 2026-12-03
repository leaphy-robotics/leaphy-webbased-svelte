# Design system: Leaphy EasyBloqs

This file sets the visual and verbal rules for every interface in this project: application screens, marketing pages, emails, docs, slides and anything else with a UI. Follow it over your own defaults. When something isn't covered here, choose the option that fits the direction below, never the most common one.

## 1. Direction: Friendly classroom

Warm, rounded and clear. Feels like a well-run classroom, not a toy. Commit to it fully: a half-applied direction looks worse than none.

Best for: Educational software for teachers and students.

Signature moves:
- Rounded, highly legible type at generous sizes
- Chunky buttons with a solid bottom shadow, like a pressable key
- Real product screens framed as friendly cards
- A few hand-drawn accents (stars, underlines), never clutter
- High contrast and big tap targets: teachers use it on a projector and kids on school laptops and Chromebooks

## 2. Never use

Hard rules on every surface. If you notice one in your output, remove it.
- Inter, Roboto, Arial or system fonts as the main typeface
- Purple-to-blue gradients, especially on white
- A centred hero with headline, subline and two buttons
- Rows of three identical feature cards with icons
- Glassmorphism, frosted panels and glowing blurred blobs
- Emoji or generic line icons as decoration
- Every section with the same height, padding and layout
- Soft drop shadows and big rounded corners on everything
- Buzzword copy: seamless, unlock, supercharge, revolutionise
- 3D blobs, stock illustrations and fake dashboard screenshots
- Fake logo walls, invented testimonials and made-up stats
- Dark mode with neon accents as the default

## 3. Typography

- Display: **Lexend**, weight 700
- Body and UI: **Lexend**, 400 (500–600 for labels and emphasis)
- Load from Google Fonts with `font-display: swap` and a sensible fallback stack.
- Scale ratio 1.54 (bold). Tokens from an 18px marketing body and a 15px app body:

| Token | Marketing | App UI | Use |
|---|---|---|---|
| --text-sm | 15px | 13px | Captions, helper text, table meta |
| --text-body | 18px | 15px | Body copy, table cells, inputs |
| --text-lead | 28px | 23px | Lead text, card titles |
| --text-h2 | 66px | 36px | Section and page headings |
| --text-display | clamp(66px, 10.8vw, 156px) | 55px | Hero headline / dashboard title |

- Display: line-height 0.95–1.05, letter-spacing -0.035em, `text-wrap: balance`.
- Body: line-height 1.5–1.6, at most 68 characters per line. App UI: line-height 1.4.
- Marketing pages keep the contrast dramatic: the hero headline is about 9× the body size on desktop. App screens stay calmer but still use the display face for page titles.

## 4. Colour

```css
:root {
  --bg: #f1f1f1;
  --ink: #1f3642;
  --dominant: #06778f;
  --accent: #32a5a9;
  --muted: color-mix(in srgb, var(--ink) 65%, var(--bg));
  --line: color-mix(in srgb, var(--ink) 18%, var(--bg));
  --surface: color-mix(in srgb, var(--ink) 4%, var(--bg));
}
```

- `--dominant` carries the brand: primary buttons, active navigation, large colour bands, hero art.
- `--accent` is rare, under 5% of any screen: one highlight per view (a key number, a link underline, a mark).
- Cards, dialogs and panels sit on white (`#ffffff`) above the `--bg` page. Text is `--ink` on `--bg`; text on `--dominant` is white. Keep contrast at 4.5:1 or more.
- In app UI, add status colours (success, warning, danger, info) derived to sit with this palette; never let them outshout `--dominant`.
- Flat colour fields only; no gradients beyond what Texture allows.

## 5. Space, shape and density

- Density: Airy: lots of space and few elements per screen.
- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128px. Gaps between related items 24–32px.
- App UI: table rows about 44px, inputs and buttons 40px high, 36px in the header and dense toolbars. Keep components compact so the header fits every label and the logo on a laptop screen.
- Marketing: section padding about 160px desktop / 80px mobile.
- Corners: Pill-shaped buttons and 20–24px radius on images and frames. Base radius token: 12px (pills for buttons, 20–24px for large surfaces).
- Borders: 1px `--line` hairlines to separate; avoid soft drop shadows unless the direction calls for hard ones.
- Nested corners: radii are set by the content and grow outward. When a rounded element sits inside a rounded container (a selected tab in a segmented control, a button in a toolbar, an image in a card), the inner element keeps the base radius and the container's radius is inner radius + padding + border width. Example: a 6px selected item in a track with 3px padding and a 1px border gives the track a 10px radius. Never give both the same radius, and never shrink the inner one to fit the outer. An inner radius of 0 keeps the outer at 0.

## 6. Layout principles (every surface)

- **Size follows importance.** Rank the content before you lay it out. The most important thing on a screen gets the most space, size and contrast; secondary things share space; minor things become a line in a list or move behind a link. Equal-sized boxes are a sign you skipped this step.
- Prefer deliberate asymmetry and a clear focal point over evenly spaced grids.
- Vary rhythm: neighbouring sections or panels should not repeat the same composition.
- Content max width 1240px; colour bands may run edge to edge. Body text max 68 characters.
- The app needs Web Serial/WebUSB, so it targets desktop and laptop browsers; phones are not supported. The smallest width to design for is 768px: there nothing scrolls sideways, targets are 44px or more, and the most important item still comes first.

## 7. Application UI

- Navigation: the app header is a `--dominant` colour band with white text and the white Leaphy logo; the rest of the navigation is quiet. Page titles use the display face.
- Tables: left-align text, right-align numbers with tabular figures; hairline row dividers instead of zebra stripes or boxes; a sticky header on long tables.
- Forms: one column, labels above fields, helper text in `--muted`, errors in plain words next to the field.
- Buttons: one primary (`--dominant`) per view; secondary as outline or text buttons.
- Every list, table and dashboard has designed empty, loading and error states, written in the voice below.
- Show real data from the product when designing screens; never placeholder dashboards.
- Motion in app UI is functional only: 150–200ms transitions for state changes. The marketing motion in section 9 never applies here.

## 8. Marketing pages

- Hero composition: **Asymmetric split**. Uneven two-column hero (about 5:4) with the art running off the edge of the page.
- Hero picture: A real screen from the product (a lesson, an assignment, a class overview) on a chunky tablet frame, with pressable answer keys and one or two hand-drawn accents such as a star or a circled answer.
- Default features pattern: **Bento tiles**. Features as a mosaic of tiles of different sizes: one large tile in the dominant colour, a wide one, and smaller tinted ones, plus a statement tile in ink. Treat this as a starting point, not a template.
- Before laying out a page, study the product (code, routes, docs, existing UI, README) and rank its features by how much they matter to the target user. Then allocate space by rank:
  - The one or two features that define the product get their own large sections, with a real screenshot or demo.
  - Important supporting features share a section, in tiles or rows of different sizes.
  - Minor features and table-stakes items (exports, integrations, settings) become a compact list or a single line.
- Give each section its own composition and height; never repeat a layout in consecutive sections.
- Only use proof (logos, quotes, numbers) that actually exists for this product. Otherwise leave a clearly marked TODO.

## 9. Texture and motion

- Texture: None. Flat colour fields only.
- Load motion: One load sequence: hero elements fade up 24px in turn, about 95ms apart, 700ms each, ease-out.
- Motion expressivity: **Theatrical (4 of 4)**. Everything in Expressive, plus one ambient loop in the hero and one scroll-linked set piece that demonstrates the product. A showpiece, still in service of the content.
- Motion character for Friendly classroom: Friendly and encouraging: pops, small bounces and hand-drawn strokes, like a good sticker. Keep it readable on a projector and never distract from a lesson: one moving thing per screen.

Motion vocabulary at this level (marketing pages only):
- Hero picture: Cards pop in with a small bounce; the star and underline draw themselves by hand.
- Sections: each reveals once as it scrolls into view (a short version of the load motion). Never re-animate on scroll back up.
- Headline: Words pop in with a small bounce; the key word gets a hand-drawn underline.
- Features: enter one by one in reading order with the same signature move, 80–140ms apart.
- Hover and press: Chunky buttons press down onto their bottom shadow, like a key.
- Ambient loop (one only, hero only): The star gives a small wiggle every few seconds.
- Scroll set piece (one only): Checkmarks draw and progress fills as each step of the product's real workflow scrolls in.

- **Animate the product, not decoration.** Motion subjects come from the real product (see PRODUCT-BRIEF.md): the hero picture and any set piece should show the core action of the top-ranked feature, such as data arriving, a document assembling, a task being ticked off. Use the vocabulary above as the style; take the subject from the content. Never add motion to an element just because it is there.
- More expressive means more of this direction's character, not more effects: never mix in moves from other styles, and never use generic fade-and-slide on everything.
- **Scope.** Everything in this section is for marketing pages only: landing, launch, pricing and campaign pages. Application UI (dashboards, tables, forms, settings, onboarding inside the app) never gets load sequences, scroll reveals, kinetic type or loops, whatever the level. It uses only short functional transitions (150–200ms) for state changes: opening, closing, selecting, saving. Never animate data people need to read or act on.
- Content is readable within 1 second of load. Build it as progressive enhancement: without JavaScript every element is visible in its final state.
- Animate only `transform`, `opacity`, `clip-path` and SVG strokes. No scroll-jacking, no smooth-scroll libraries, nothing that delays a click.
- Never let animations create horizontal scrollbars: put `overflow-x: clip` on the page wrapper or animating section (not `overflow-x: hidden`, which breaks `position: sticky` and scroll-linked animations) so slides, rotations and overshoots never widen the viewport.
- Scroll reveals play once. At most one ambient loop per page, and it pauses when off-screen.
- Prefer CSS animations, transitions and IntersectionObserver. A motion library is fine for the scroll set piece if CSS (or `animation-timeline: view()` with a fallback) cannot do it.
- Turn all of it off under `prefers-reduced-motion` (show the final state immediately).

## 10. Photography and custom graphics

### Photography

Amount: **None**. No photography. Type, colour, layout and the custom graphics in this section carry the page.

### Custom graphics

Amount: **Graphics-led (4 of 4), about 10 or more custom graphics on a landing page.** Illustration carries the page: device mockups showing the real product, people, scenes, spot graphics and a small set of recurring ornaments. Every section has a graphic, and each one is drawn for this page.

Drawing style for Friendly classroom: Friendly, rounded flat illustration with a confident dark outline, like a good sticker or a picture book: clear at a glance, never babyish.

What to draw at this level:
- Hero picture: A real screen from the product (a lesson, an assignment, a class overview) on a chunky tablet frame, with pressable answer keys and one or two hand-drawn accents such as a star or a circled answer.
- Feature spot graphics: Rounded outlined objects of the feature (a checklist, a pencil, a gold star) on a soft colour tile.
- People: Diverse teachers and students in simple rounded shapes with friendly faces, doing the real activity (teaching, raising a hand, working on a tablet).
- Devices: Tablets, laptops and a classroom screen with rounded frames, showing real lesson screens from the product.
- Ornaments: Hand-drawn stars, underlines, arrows and doodles, used sparingly.

- **Draw this product, not generic scenes.** Every graphic shows something real from the product or its users (see PRODUCT-BRIEF.md): its actual objects, screens, people and situations. A graphic that would fit any other product is wrong.
- One style across the page: same stroke weight, corner radius, palette and level of detail in every graphic. Use only the colours in section 4.
- Build graphics as inline SVG or CSS in the project, with a `viewBox` and `aria-hidden` when decorative (or a real `alt` when they carry meaning). No stock illustration packs, no 3D blobs, no AI-generated images unless the user supplies them.
- **Never crop a graphic by accident.** Design each one to fit its frame at 1440 and 768px: keep the important parts inside a safe area, let only backgrounds and edge elements run off, and never use `preserveAspectRatio="slice"` or `object-fit: cover` on artwork whose edges matter. Check this in the screenshots.
- Graphics never sit behind or across text, and never push the most important content below the fold.
- Application UI gets no decorative graphics: at most a small illustration in an empty state, drawn in this style.

### Icons

- Pack: **Font Awesome**, from `@fortawesome/react-fontawesome` with `@fortawesome/free-solid-svg-icons`. Use only this pack; never mix in icons from another set or emoji.
- Amount: **Icon-rich (4 of 4).** Icons are part of the visual language: every navigation item, stat, metadata line and section label has one, and toolbars are dense with them. Still never decoration: each icon names something.
- Style: the solid style, sized to the text next to it (16px beside body and UI text, 20px in navigation, 24px at most outside empty states), aligned to the text's centre line, in `currentColor` so they follow the text colour.
- An icon must name something. Pick the most literal one for the meaning, and use the same icon for the same thing everywhere.
- **Icons may replace text** for common, well-known actions (edit, delete, copy, close, search, settings, more) in toolbars, table rows and dense UI. Every icon-only control has an `aria-label` that says what it does ("Delete invoice", not "Trash"), and a tooltip that shows the same words on hover and keyboard focus. Primary actions, navigation and anything unusual keep a visible text label.
- Decorative icons get `aria-hidden="true"`. An icon that carries meaning on its own (a status, a warning) has text for screen readers too, such as an `aria-label` or visually hidden text.
- No rows of three icon-topped feature cards, no icons in circles as decoration, and no icon on every heading just because there is room.

## 11. Voice and copy

Voice: **Warm and playful**. Friendly and concrete, with the occasional joke.

- Talk like a helpful friend: "you" and "we", contractions, concrete details.
- Light humour is welcome, never at the user's expense.
- Encourage without gushing.
- Write all copy yourself, from what the product actually does. Read the code, docs and existing UI first; use the product's own names for things.
- Never invent testimonials, customer logos, ratings or statistics.
- Banned words: seamless, unlock, supercharge, revolutionise, game-changer, all-in-one, effortless, next-level, elevate

Examples of the voice (illustrations of tone only; write the real copy for this product):

| Where | Write like this | Not like this |
|---|---|---|
| Headline | Your class list, sorted before the bell. | Streamline your classroom management. |
| Button | Add your first lesson | Submit |
| Empty state | Nothing here yet. Add a lesson and it'll show up right here. | No records found. |
| Error | We couldn't save that. Check your connection and try again; your work is still here. | Error 500. |

## 12. UX essentials (the things agents forget)

These apply to every screen and page. Check each one before calling a task done.

**Consistent spacing**
- Take every margin, padding and gap from the spacing scale in section 5. No one-off values like 13px or 22px.
- The same relationship always gets the same gap: label to field, card padding, gap between cards, heading to body. Pick these once (related items 24–32px) and reuse them on every screen.
- Space shows grouping: items that belong together sit closer to each other than to anything else. Don't add a border or box when more space would do the job.
- Align to a shared edge. Content inside cards, tables and forms lines up with the headings above it.

**Accessibility**
- Use semantic elements first: `<button>` for actions, `<a>` for navigation, `<label for>` on every input, real headings in order (one `h1`, no skipped levels), `<nav>`, `<main>`, lists for lists.
- Every icon-only button and link has an `aria-label` that says what it does ("Delete invoice", not "Trash icon"). Decorative icons get `aria-hidden="true"`.
- Never rely on colour alone: pair status colours with an icon or text, and mark errors with words.
- Dynamic changes are announced: toasts and inline status messages use `role="status"` (or `role="alert"` for errors), loading regions get `aria-busy="true"`.
- Dialogs trap focus, close on Escape, return focus to what opened them, and have an accessible name. Everything works with the keyboard alone, with a visible focus ring.
- Toggles, tabs and disclosures expose their state (`aria-pressed`, `aria-selected`, `aria-expanded`).

**Button and action states**
- Every button has designed hover, focus, active and disabled states.
- When an action is in progress (submitting a form, saving, deleting), the button shows it: a spinner or progress label ("Saving…"), it is disabled to block double submits, and its width doesn't jump.
- Every action gives feedback when it finishes: a success message, an updated view, or an inline confirmation. Nothing happens silently.
- Destructive actions ask for confirmation or offer undo, and say exactly what will be lost.
- Slow loads (over ~300ms) show a skeleton or spinner shaped like the content that is coming, not a blank screen.

**Error handling**
- Validate forms on submit and on blur, not on every keystroke. Show each error next to its field in plain words that say how to fix it ("Enter a date after today", not "Invalid input"), link the message with `aria-describedby`, and move focus to the first invalid field.
- Keep what the user typed when something fails. Never clear a form on error.
- Errors that aren't tied to a field (network failure, server error, permission denied) appear as an inline banner or toast that says what happened, what it means for the user, and what to do next, with a retry button where retrying could work.
- Never show raw error codes, stack traces or "Something went wrong" alone.
- Use modal popups only for errors that block everything; everything else stays inline so the user keeps their context.

**Cleaning up crowded layouts**
- After building a screen, review it as a whole: what can be removed, merged, shortened or moved behind a click? Cut until each element earns its place.
- Condense information: one clear number beats a sentence describing it; a short label beats a paragraph; group related fields and stats instead of listing them separately.
- On dashboards and overviews, show rather than tell: use a chart, sparkline, progress bar, status dot or badge instead of a text description of the same data, so people can scan the whole screen at a glance. Put the details one click away.
- Limit each view to one primary task and a handful of key figures. If a screen needs scrolling to get the overview, it's showing too much.
- Repeated helper text, redundant headings and labels that repeat the obvious are clutter: remove them.

## 13. How to work (automatic, on every UI task)

Follow this on every UI, styling or copy task, whether or not the request mentions it. The user should never have to ask for a critique, a review or a polish pass: they are part of the task.

**Before building**
- Read the code you are about to change, and reuse existing tokens and components. If the project has no design tokens yet, create them first: CSS variables for colour, type, spacing and radius, the matching theme config, and font loading.
- Component library: if the project uses one (for example shadcn/ui, with a `components.json` and `components/ui`), restyle it before the screens that use it. Map the tokens onto its variables (for shadcn: `--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--input`, `--ring`, `--destructive`, `--radius`; note that shadcn's `--accent` is a hover surface, not this file's `--accent`). Then change the component variants themselves (radius, borders, shadows, focus rings, sizes, a loading state on buttons) to match sections 3 to 5 and 12. Don't add another UI library.
- After changing shared components or tokens, search the app for hard-coded colours, font sizes, spacing and one-off styles, and replace them with tokens and components so every screen matches.
- Marketing pages: if `PRODUCT-BRIEF.md` doesn't exist, write it first: who the product is for and the job they hire it for, every feature ranked by how much it matters (hero, large section, shared section or list item), the real proof that exists (TODO where it doesn't), and the product's own words. Use the ranking to allocate space (section 8).
- A new hero: build three options as separate pages (app/explore/a/page.tsx, b, c): A is Asymmetric split, B is Full-bleed headline, C is the boldest version of Friendly classroom you can justify. Screenshot them at 1440px and ask the user to pick before building the rest.
- Big jobs (a whole app, many screens): list the screens in order of importance with a one-line plan for each, and get a go-ahead before changing them. Then work through them one by one.
- Picking a hero and approving a big plan are the only points where you stop and wait. Everything else, including the review below, happens without asking.
- Keep behaviour and data the same when restyling. Only change what the request covers.

**After every change: review and polish**

Never call a UI task done without looking at it.

1. Make sure the dev server is running (`npm run dev`), then open each page you changed (from http://localhost:3000) with Claude in Chrome.
2. Read the console and fix any errors.
3. Resize the window to 1440 and 768 pixels wide and take a screenshot at each width.
4. Critique the screenshots against this file. List everything that looks templated or generic, and check that size follows importance. Be harsh.
5. Go through the "Never use" list item by item, then section 12: spacing, labels, button states, error states and crowding.
6. Polish: tab through the page (visible focus everywhere), submit forms empty and with bad input, check that the fonts load and nothing scrolls sideways at 768px, and check motion with `prefers-reduced-motion` on.
7. Fix the worst problems, reload and repeat. Do 3 rounds before reporting back.

**Reporting back**
- Show the final screenshots and a short list of what changed. Mention any TODOs left (missing proof, missing data).

## Definition of done

- [ ] Fonts, colours, spacing and radius match sections 3 to 5
- [ ] Nothing from the "Never use" list appears
- [ ] The most important content has the most space; nothing is equal-weighted by default
- [ ] Empty, loading and error states exist where data can be missing
- [ ] Spacing comes only from the scale, and the same relationships use the same gaps everywhere
- [ ] Icon-only controls have aria-labels, inputs have labels, and the page works by keyboard alone
- [ ] Buttons show loading and disabled states while an action runs, and every action gives feedback
- [ ] Errors explain what happened and how to fix it, next to the field or in a banner, without losing input
- [ ] Crowded screens are condensed; dashboards use charts and indicators instead of descriptive text
- [ ] Copy follows the voice and is written from the real product
- [ ] No console errors and no sideways scrolling at 768px
- [ ] Icons come from one pack at the amount in section 10, and every icon-only control has an aria-label
- [ ] Custom graphics match section 10: the right amount, drawn in the direction's style, about this product, and never cropped at any width
- [ ] Motion matches section 9 on marketing pages; app screens only have functional transitions, and everything is off under reduced motion
- [ ] Screenshots reviewed in Claude in Chrome
