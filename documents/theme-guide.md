# Theme guide

中文说明见 [theme-guide.zh-CN.md](theme-guide.zh-CN.md).

This is the current contract for Smile Patrol's light and dark web UI. CSS is the executable source of truth; this guide explains ownership and intended use. The [archived design reviews](https://github.com/BluewaterAlnilamII/hhwx/blob/ed8b72a21c25986c5becf50daad5c3b402c7cd74/design-qa.md) record earlier iterations.

## Configuration and ownership

The locale [layout](../src/app/[locale]/layout.tsx) imports `globals.css` and selects `data-visual-theme="smile-patrol"`. `globals.css` imports Tailwind and `visual-theme/index.css`; the latter imports recipes before Smile Patrol. Light/dark mode follows the browser's `prefers-color-scheme`. There is no separate application theme toggle or JavaScript palette.

| Layer | Edit here | Responsibility |
| --- | --- | --- |
| Fixed palette and seed assignments | [smile-patrol.css](../src/app/visual-theme/smile-patrol.css) | Nine HHW accent colors, neutral/functional inputs and theme effects |
| Shared semantic defaults | [recipes.css](../src/app/visual-theme/recipes.css) | Theme-independent role relationships and paired action colors |
| Current theme and scheme values | [smile-patrol.css](../src/app/visual-theme/smile-patrol.css) | Base values followed by light/dark media overrides; dark native controls use `color-scheme: dark` |
| Shared appearance | [globals.css](../src/app/globals.css) | `hhwx-*` classes consuming roles; components retain their dimensions and layout |

Components use `--theme-color-*`, `--theme-shadow-*` and shared appearance classes. They must not read `--theme-seed-*` or private `--smile-patrol-*` inputs. Do not add local site-color literals or `dark:` overrides to compensate for a missing role. Introduce a role only when an existing role cannot express a real responsibility.

The shared appearance classes are in Tailwind's `components` layer. Utilities can override that layer: remove competing local background, foreground, border or shadow utilities when a shared class owns them. Use explicit color hints such as `outline-[color:var(--theme-color-selection-subtle-ring)]` when Tailwind could confuse a color with a width.

## Default content width

Use the Bandori event score tracker as the width reference for new general content pages. Center the content in the space available beside the site navigation, fill that space up to `max-w-6xl` (72rem), and inherit the responsive horizontal padding from `SectionSidebarShell`. At the same viewport width and sidebar state, the outer content edges should line up when navigating between pages. Page-specific columns and panel padding belong inside those edges. Focused forms can use a narrower measure.

## Palette responsibilities

Smile Patrol paints its page canvas in a fixed viewport layer, not with `background-attachment: fixed`. The layer uses the large viewport height so document growth and mobile browser chrome changes do not resize the pattern; the existing fixed logo decorations stay above it.

The nine HHW accent seeds are fixed. Neutrals and functional success/warning/danger inputs are separate; they are not additional HHW brand seeds. Seed use is judged by purpose, not equal area or frequency.

| Fixed HHW seed | Light use | Dark use |
| --- | --- | --- |
| `#FFEE22` bright yellow | Sunny canvas band mix | Kept in the palette; no forced bright-yellow fill |
| `#FF9922` orange | Header, loading indicator, diagonal mix | Loading indicator |
| `#44DDFF` sky blue | 15% of the derived operation fill | Operation text/icons, outlines, selected tabs and keyboard focus |
| `#AA33CC` purple | Decoration slot B | Lightened decoration slot B |
| `#006699` blue | Information and operation ink/outlines, 85% of operation fill, profile banner, scrollbar, decoration C | Profile banner; lightened information ink, decoration C and silver canvas mix |
| `#F5A4CD` pink | Reserved; not used for ordinary text | Page headings |
| `#F9E065` soft yellow | Canvas bands and navigation | Restrained current-navigation accent |
| `#EF392B` red | Page headings and derived rest-day text | Lightened rest-day text |
| `#F35E38` red-orange | Toolbar icon and decoration A | Lightened toolbar icon and decoration A |

Information uses HHW blue `#006699` in light mode and a 50% mix of HHW blue and white in dark mode. Light operation text/outlines also use `#006699`; operation fills mix 15% sky blue with 85% HHW blue (approximately `#0A78A8`). Information and operation roles remain separate even where values match. Dark operations use `#44DDFF` for text/outlines and `#0070A0` for solid fills with inverse ink. These are two treatments of the same operation category, not two additional semantic categories. Status ink may brighten independently of solid fills. Pink is a heading accent, not an error color.

## Current role pairs

Values below are the current configuration, not literals to copy into components. Mixed colors are rounded to their nearest hex value for reference.

| Role / surface | Light | Dark |
| --- | --- | --- |
| Canvas base | `#FAF8F4`, sunny yellow bands | `#121C26`, ink-blue bands and silver-blue lines |
| Panel | `#FCFCFC` | `#1C2936` |
| Control | `#FFFFFF` | `#283947` |
| Floating surface | `#FCFCFC` | `#304250` |
| Chart plot / axis | `#FFFFFF` / `#FFFEF4` | Both `#192532` |
| Body / muted text | `#0F172A` / `#475569` | `#E9F0F5` / `#A9BDCA` |
| Page heading | `#EF392B` | `#F5A4CD` |
| Information ink and passive progress fill | `#006699` | Approximately `#80B3CC` |
| Operation text / outline | `#006699` | `#44DDFF` |
| Quiet selection background / text | Information tint / `#006699` | Information tint / `#44DDFF` |
| Strong selection and solid blue operation | Approximately `#0A78A8` / `#FFFEF4` | `#0070A0` / `#E9F0F5` |
| Interactive seek / volume fill | Same as solid blue operation | Same as solid blue operation |
| Custom range track / thumb edge | `#E5E9EC` / white | `#08111A` / white |
| Solid success action | `#008348` / `#FFFEF4` | `#008348` / `#FFFFFF` |
| Solid danger action | `#E0002F` / `#FFFEF4` | `#E0002F` / `#FFFFFF` |
| Primary action | Same blue fill and inverse ink as solid blue operation | Same blue fill and inverse ink as solid blue operation |
| Selected tab and standard focus | Operation blue | Sky blue |

The legacy `--theme-seed-surface: #FFFEF4` still supplies light chart-axis and other base recipes. Independent inverse ink also uses that value in light mode. Neither is the content-panel source. `--smile-patrol-content-surface` owns light panel/floating content; the dark panel currently inherits the dark surface role. `--theme-seed-shell-canvas: #FFEA2F` is a legacy input still used by light toolbar icon hover; the actual canvas has its own explicit role. Do not mass-replace these values to change panels.

## Typography and information hierarchy

Ordinary pages and dialogs share the site’s `--font-sans` definition. The font list specifies Segoe UI, PingFang SC and Microsoft YaHei, followed by the browser’s generic `sans-serif` fallback. Latin text and digits prefer Segoe UI, with size and weight determined by the text’s role. On Windows, event dates and ranking numbers can resolve to Segoe UI Semibold. Japanese song titles and Traditional Chinese event names use the same list. The browser selects an installed face with the required glyph for each character. Shared Han characters can take Simplified Chinese regional glyph forms, and a single line can use multiple faces. [Base typography](../src/app/globals.css)

Choose the existing component for the reader's task. The original profile tabs, collection headings and settings rows are the references for navigation, content groups and setting descriptions. The prominent title in the event switcher identifies the selected event and follows the tracker. Desktop layouts can place options side by side for comparison. On phones, long descriptions wrap. Sizes below assume the default root size. [Heading](../src/components/Heading.tsx) · [SectionTabs](../src/components/SectionTabs.tsx) · [Switch settings](../src/components/Switch.tsx)

| Role | Size / weight | Use |
| --- | --- | --- |
| Page title | 24px, 30px on wider screens / 700 | Primary title on song details and player lookup pages |
| Peer sections | 20px / 900 | Overview and rewards in event information |
| Subsection | 17px / 700 | Ranking chart titles, event bonus, added songs, profile favorite collections, and groups within card settings |
| Main event tabs | Inactive 600, selected 700 | Score Tracking and Event Information use 16px while expanded and shrink to 14px on desktop or 13px on phones. Both states retain their weight as the bar collapses. Microsoft YaHei on Windows can render both weights with the same bold Chinese glyphs, so the selected text color and underline identify the current tab |
| In-page navigation | 14px / 500, current item 600 | Profile and calculator tabs, and the event, song and monthly ranking tabs |
| Settings group title | 14px / 600 | Profile home display and linked account settings |
| Setting description | 14px / 400, 20px line height | Profile settings rows and owned-card checkbox descriptions use this text on phones and desktop. Paired card options share their first text baseline. When a rarity selector wraps, align it with the start of its description. |
| Secondary state | 12px / 400, muted | Public visibility beside a setting. Saved feedback uses the feedback component's 12px / 600 |
| Field name | 14px / 600, 20px line height, muted foreground | Event detail and bonus labels, calculator parameter names, summary labels, result metric names and `SwitchSetting` captions share `DetailFieldLabel`. Place a switch after its caption. For a read-only text value such as a settlement condition, use `DetailRow` to align the caption with the first line of the value even when it wraps. |
| Selector label | Desktop 14px / 600, phone 13px / 500, muted foreground | Event, tier, challenge song and month selectors share `hhwx-picker-label`. Align the label with the start of its options |
| Form value and compact choice | Input 14px / 400, compact choice 13px / 600 | Projection, comparison legend and alignment buttons share `hhwx-compact-choice` with the calculator's live type and skill level choices. Selection keeps the same weight |

Dates, scores and percentages use the family and weight of their field. For values compared across rows or updated in place, use `tabular-nums` to request fixed-width digits. Use monospace where characters need to line up, such as raw JSON in an import field or simulator timing. The retro site landing page and in-game artwork retain their own typography.

HTML heading levels express the reading order. Choose the visual role for the content's position on that page. Ranking charts, event bonus, added songs and favorite collections use the same subsection role. Event bonus uses a plain title with whitespace between fields. Event detail values use 14px semibold text in the default foreground, distinct in color from the field labels. Both pages use the same detail row while the reading order determines the number and placement of columns. Typed parameter values use a 20px line height and compact choices use a 16px line height. The prominent event selector retains its own hierarchy. [Detail rows](../src/components/DetailLayout.tsx) · [Parameter controls](../src/components/bandori/BandoriParameterControls.tsx)

## Component rules and exceptions

Make the interface understandable through layout, hierarchy, grouping, and familiar controls. Omit decorative slogans, redundant explanations, and secondary labels. If removing them makes a flow unclear, redesign the affected composition instead of adding explanatory filler. Keep necessary action names, validation, domain information, and accessible labels.

| Purpose | Use |
| --- | --- |
| Page panel | `hhwx-panel`; nested content uses the panel background with its own geometry |
| Song Meta table | Compact and full tables share `hhwx-meta-table` and `table-*` roles: a quiet header, alternating visible rows, subtle separators, and row feedback on hover-capable input or visible keyboard focus. Smile Patrol uses restrained cool-blue fills in light mode and lifted blue surfaces in dark mode. Header labels are smaller and lighter than song titles; numeric cells and their headers stay centered. |
| Neutral button/input | `hhwx-control`, including selected and disabled states where applicable |
| Solid blue operation | `hhwx-action-accent`, or the matching `action-accent-background` / `foreground` pair in custom controls |
| Quiet operation, link or reply/expand button | `action-secondary-*`; neutral or lightly tinted surface, operation text and border |
| Content-title link in compact song cards and Song Meta tables | `hhwx-title-link` uses default text color, an underline on hover, and an underline plus the standard outline on visible keyboard focus. Compact and catalog Meta titles share this appearance; group headings retain their own color role. |
| Bandori difficulty badges | Cards, details and Meta use the shared `hhwx-bandori-difficulty` appearance: solid blue / green / yellow / red / magenta for EASY / NORMAL / HARD / EXPERT / SPECIAL, with the existing `rounded-lg` (8 px) corners shared by song play/pause buttons. Meta badges are 22 px on narrow layouts and 24 px on wide layouts. The fills slightly soften the game's color identities while retaining distinct hues and solid color. Green and yellow use dark ink; the other fills use white. These domain colors stay fixed in both schemes. Missing charts retain a pale neutral cross. Other games keep their own presentation. |
| Solid success or danger action | Matching `action-success-*` or `action-danger-*` background/foreground pair; hover keeps the same fill unless separately configured |
| Quiet destructive action | Existing `action-destructive-*` roles; these use a quiet surface, distinct from solid danger feedback |
| Floating menu, help, tooltip or dialog | `hhwx-floating-surface`, or matching floating roles when geometry is specialized |
| Short informational notice | `NoticeDialog` places the title in a warm, diagonally striped band. In English the title is “Did you know?”, the body begins with “You know, ” and the button reads “Oh really...？”. In Simplified Chinese the title is “你知道吗”, the body begins with “其实” and the button reads “是吗……”. Callers supply only the text following the opening phrase, capitalized as it would appear mid-sentence. Reserve the circled information icon for contextual help triggers. |
| Chat message canvas and own bubbles | `chat-background` and paired `chat-own-background` / `chat-own-foreground`; others use control fill and default text. Smile Patrol mixes cyan into the control fill for own bubbles, inheriting the active light/dark roles. |
| Explicit chat mentions | `chat-mention-background` / `chat-mention-foreground` provide the same blue treatment in drafts and sent text. `chat-mentioned-background` / `chat-mentioned-accent` mark the whole message from another account mentioning the viewer, independently of read state. Smile Patrol uses soft yellow, with a warm dark surface; these are attention roles, not warning statuses. |
| Chat mention notification | A compact floating surface emerges below the dialog header. Only the sender uses `chat-mention-foreground`; the suffix uses normal text and the time uses muted text. `--theme-shadow-chat-mention-card` supplies the lower edge and shallow elevation. Entry/retraction respect reduced motion, while consecutive mentions keep the same card position. |
| Chat message feedback | `chat-row-hover` marks fine-pointer hover and the target of an open message menu/reaction picker; `chat-row-locate` briefly emphasizes a navigation target without an outline. Mentioned rows use `chat-mentioned-hover` / `chat-mentioned-locate` to retain warm yellow. Normal backdrops extend 3 px above and below the row content; mentioned rows keep their original bounds and gaps. The same row defines the message context-menu/long-press hit area, while independent controls own their gestures. An independent fading layer reveals the current hover/menu/base state underneath. Button press scaling is scoped to chat and disabled with reduced motion; keyboard focus indicators stay intact. |
| Selection / focus | Their respective roles; these are separate responsibilities even when colors match |
| Passive progress, such as event completion | `progress-*` information roles |
| Draggable seek and volume | `action-accent-background` for fill/accent, matching the play button; custom tracks use `range-track-background` |

Never use status **text** or **border** roles, or a progress fill, as the background behind inverse button text. A status dot can legitimately use status ink; a labeled solid button requires a complete pair. For example:

```tsx
className="bg-[var(--theme-color-action-success-background)] text-[var(--theme-color-action-success-foreground)]"
```

Ordinary form controls show keyboard focus in `--theme-color-focus-ring` along the inside of the visible edge. Selection styling remains independent of focus. The remaining `focus-ring-on-dark` / information-on-dark recipe serves the colored toolbar; fixed blue profile banners and media overlays may retain their contrasting inverse focus treatment. These surface-specific exceptions do not select the application color scheme. The remaining muted-on-dark alias serves chart ink.

Keep compact ranking-button dimensions, rings and spacing; do not add a checkmark slot. Native dropdowns retain neutral surfaces and do not inherit a blue selected-container fill. Geometry does not change with color scheme.

Apply these roles to secondary states too: operation hover uses action roles, selected options/tabs use selection/tab roles, and informational notices and unread dots keep information roles. Image-loading and unavailable-image placeholders use `control-background-muted` with `text-muted`; they are UI feedback, not domain artwork. Do not reduce muted tooltip text opacity without checking its composited contrast on the floating surface.

Keep the existing white custom range-thumb edges in both schemes. Native volume controls retain their native geometry; their accent follows the solid operation fill. Do not make draggable media progress inherit passive event-progress colors.

Band colors, card artwork, chart-series identities, game pieces and fixed media-overlay ink belong to their content domains. The remaining local `dark:` utilities cover chart-series red/blue text; they are not examples for ordinary site controls. Preserve the actual logo silhouette when changing its decorative treatment. Stamp sound badges use the complete official `icon_voice_stamp` PNG at the artwork's bottom right, at 24% of the rendered artwork width, without a CSS disc, ring, or recoloring. Artwork and badge share one coordinate plane sized to the image or animation aspect ratio, then scale together to fit the available space; button padding and layout letterboxing are outside that plane. Pickers and comment/reward views show it whenever `voiceUrl` exists, including changed-stamp sound effects; chat playback retains its normal-voiced-stamp condition.

The shared stamp picker keeps four image columns at every width. Below `sm`, categories form one horizontal strip below the stamp grid; at `sm` and above, they form a left sidebar. Server selection stays at the top at every width. All and Favorites stay fixed while the eight band icons and Other scroll independently of the stamp grid. Favorite stars occupy the top right: always visible on mobile/touch and for saved stamps, otherwise revealed by hover or keyboard focus. The visible disc is 20 px with a 14 px star, while its hit area stays 32 px on mobile and 28 px on desktop. Saved stars and the Favorites category icon use a solid yellow `stamp-favorite` role in both color schemes. Category glyphs are 20 px and band artwork is 24 px inside adjacent 40 px buttons. A 2 px divider separates All/Favorites from the scrollable categories, horizontal on desktop and vertical on mobile. Selecting a star never selects or sends the stamp; there is no context-menu or long-press action. Favorites are browser-local, shared across comment/chat pickers, shown in catalog order (ascending ID, normal before changed for the same ID), and distinguish region, ID and normal/changed kind. Reopening or editing favorites reads the latest browser storage so stale tabs do not overwrite each other; failed writes retain local edits until a later successful edit persists them. Region, category, category-strip offsets and the current category's stamp anchors persist for the current browser-tab session, including close/reopen and reloads. Switching categories discards saved grid positions so the new category starts at the top, including when returning to a previously visited category; missing catalog entries do not delete favorites. The picker uses the existing band icons and character groups without new backend metadata.

Calendar bars retain band identity, white labels and no added colored outlines. Dark mode shades the existing bar through `--theme-color-calendar-event-shade`; light mode leaves it transparent. Plain white text on some bright light-mode bands remains an accepted contrast limitation, not a blanket accessibility pass.

## Home-screen icons

The [web app manifest](../src/app/manifest.ts) supplies the fixed yellow installation colors and the home-screen icon list for both locales. The browser tab uses the transparent emblem. Home-screen icons reverse the emblem’s original colors, placing the white artwork on a solid gold (`#F4B600`) background. The Android maskable variant has extra padding for launcher cropping.

Run `node scripts/build-home-screen-icons.mjs` to regenerate the Apple touch icon and Android PNGs from `public/favicon/smile-patrol-logo-white.png`. The white artwork is derived from `src/app/icon.png` by `scripts/build-smile-patrol-logo.mjs`. When changing the Apple artwork, update the icon URL version in `src/app/[locale]/layout.tsx` so browsers can fetch the new image.

## Browser history and scroll position

For each entry point, describe what the user should see immediately after activating it and what they should see after pressing browser Back once. Decide where the screen should settle and whether the action adds a history entry separately. The following rules define the intended behavior across the site.

**Opening another page.** Opening a profile from the song catalog shows the cover and avatar. Opening a card from favorites shows the beginning of the card detail. Each visit adds one history entry. Keep the opening content in view while avatars, images or favorites finish loading, until the visitor starts scrolling. If a link names a specific comment or public collection, show that target with clearance for the sticky toolbar. Opening a shared link directly follows the same rule, with Back following the visitor's actual history.

**Revisiting a page.** Browser Back and Forward restore the content and position of that particular visit. For example, someone who loaded more songs and opened a profile should find the same song when they go back. Restore the filters, order and previously displayed rows first. Once the row exists, return it to its former position on screen. If the viewport width or images change the layout, prioritize the item the person was reading. If it has disappeared, show a surviving neighbor or the start of its section. Stop adjusting once the user scrolls. A named link such as “Song catalog” leads to that destination. Browser Back follows the actual path taken.

On the notifications page, Back reopens the previous column and puts the notification the visitor opened back in view. New notifications can move it onto a later page, so use its identity to find it again. Switching columns keeps the current address and history entry.

In a game profile’s owned cards, restore the search, sort order and number of cards shown before positioning the grid on the card the visitor was reading. Profile items also retain the reading position. Leaving Character bonuses and pressing Back returns to the same character. A fresh visit opens Area items. Filtering, showing more cards and switching item sections keep the current address and history entry.

**Expanding or editing on the current page.** All, Edit, Done and Collapse operate on the current profile section. The entire profile visit occupies one history entry throughout. Done returns to whichever view was open before editing. Keep the item being read in place when expanding. For example, expanding below the tenth song leaves it in place as more songs appear below. If collapsing hides the current row, retain a visible neighbor or the section heading. Closing a menu or dialog restores focus to its trigger and keeps the background in place. Choosing All gives the full collection a shareable address on the current history entry. Collapse clears the collection fragment. Edit and Done keep the address the visitor was reading. An explicit profile reload resets collections to previews as specified in the [profile design](public-profile-design-plan.md).

**Switching tabs, filtering or sorting.** Decide from what each tab lets the visitor do. Tracking and information are two views of the same event. Switching keeps the current history entry and remembers each panel's reading position, preserving the document position while their shared heading is visible. Changing event or server clears the offsets as described under “Event tracker chart interaction” below. Song Meta has its own inputs and calculations and can be opened as a tool in its own right. Entering it from the song list adds one entry so Back returns to that list. Adjusting filters, order or calculation parameters and loading more items update the current entry. Keep the active control in place while typing. A new result set starts with its first item. When the visitor views the results, start at that opening. Appending more rows keeps the current row in view.

Check a complete journey. Open a profile from partway down the catalog and verify that its cover is visible. Expand a collection, edit it, choose Done, then open a card. The first Back should show that card in the expanded collection. The second should show the original catalog item. Mouse, touch and keyboard activation of the same control follow the same history and scrolling rules.

## Swipeable tabs and reduced motion

During a drag, move the selection indicator and content through the same fraction of the distance between tabs. On release, continue from that position and use a shorter settling time for a shorter remaining distance. A second swipe starts from the panel most visible when the finger begins moving, even if the previous slide finished while the finger was resting on the screen. Use the same slide timing for taps. Clip moving content to the panel viewport so switching tabs keeps the page width and any visible shared header stable.

Tapping a nonadjacent tab slides directly between the two panels over one viewport width. Mount only the destination content needed for the transition. The indicator moves directly to the selected label.

When reduced motion is enabled, the panel and its selection indicator stay still while the finger moves. On release, a swipe that meets the usual threshold selects the new tab immediately. A short or cancelled swipe preserves the current tab and reading position.

The event tracker and public profile share [`getTabSlideTiming`](../src/lib/bind-tab-swipe.ts). Reuse it for new swipeable tab panels. Segmented controls that only change a filter use their own selection feedback.

## Opening menus

For a small menu anchored to a button or pointer location, use [`hhwx-anchored-menu`](../src/app/visual-theme/recipes.css). On every open, fade in from the edge nearest the trigger, moving 5px and scaling from 97% to 100% over 180ms with ease-out. Set `data-side="top"` when the menu opens above the trigger so the movement follows its placement. The profile cover options and desktop favorite-song actions both use this style.

Native `details` closes immediately. Components that keep the popup mounted during dismissal fade out over 90ms.

Close an anchored menu as soon as the page or a container holding its trigger scrolls. This applies to the profile cover options and to desktop song actions opened with More or a right-click. Scrolling inside the menu keeps it open.

Mobile action sheets, such as the favorite-song menu, slide in and rest 8px from the bottom with broad corners (32–42px) and safe-area clearance for their controls. Lock background scrolling while open. A tap activates the touched action. A vertical drag can start anywhere on the sheet, including on an action. On an upward pull, keep the bottom edge fixed. Move the top and all content up together, leaving the extra space below the last action. Travel continues with increasing resistance for the full gesture. On release the sheet moves slightly past its resting position and settles back. A downward pull of 56px dismisses it. When content overflows, let it scroll within the sheet first. With reduced motion, menus open and close immediately and sheets skip the stretch and animated return.

In an action sheet with a cover image, leave more room above the artwork than beside it so its top corner clears the curve of the sheet. The favorite-song header sits 24px below the top border and 16px inside each side border.

An action sheet's position and backdrop use the same opening progress. Halfway open, the backdrop has half its full opacity. Opening, dragging, settling and dismissal all follow that relationship. Pulling an already open sheet upward keeps the backdrop at full strength.

## Event tracker chart interaction

The main Score Tracking and Event Information tabs share the panel surface. The active tab uses its text color and underline. The event selector has a red frame that gains one pixel on the inside on hover. The three prediction controls use the neutral control surface, white in light mode, with enabled labels and dots in their series colors. Left and right comparison alignment share the same segmented control used for calculator choices.

Hovering an enabled inactive tab darkens its text and shows a neutral gray indicator (`--theme-color-tab-indicator-hover`). Its shape and width match the selection indicator. The two main event tabs leave a 4px gap between their full-width underlines. Ranking tabs use a rounded frame. Profile and team builder subsections underline the entire button, including its horizontal padding, with a 4px gap between buttons. The hover indicator and label color change as soon as the pointer enters or leaves. Activating an event tab immediately clears the preview, even while the pointer stays over it. The blue selection indicator then slides to the destination. A tap selects directly, and reduced motion places the indicator immediately.

The tracking and information tabs retain separate content-scroll offsets during the current page visit. The heading above the tabs is shared: switching while it is visible keeps the current document position, even when the destination has a saved offset. Once the tab bar is fully sticky, switching keeps it sticky; returning to a tab last viewed above the bar starts at its content opening, never brings the heading back into view. Otherwise, returning restores the saved content offset; changing event or server clears both offsets. This does not persist across reloads. The incoming panel previews its target position during the horizontal transition, and committing the tab restores document scrolling without a smooth vertical animation. Comments remain outside the tabs.

Below 1280 CSS pixels, a single-finger horizontal swipe can start on the tab bar or noninteractive panel content. Vertical gestures retain normal page scrolling. A zoomed page keeps native horizontal panning. Charts, inputs, links/buttons, the planner, and nested horizontal scrollers keep their own gestures; they do not initiate tab switching. Short or cancelled swipes return to the current tab without changing its scroll position, and do not suppress a subsequent independent touch or mouse click. Clicking and keyboard selection use the same position restoration, including reduced motion.

A compact, left-aligned chart heading identifies the server, event number or month, ranking mode, and tier/TOP10 before the score summary. Song-specific charts also identify the song number. Omit full event names; allow wrapping at narrow widths or larger text settings instead of truncating identifiers. An initial overview failure keeps the server controls and an empty, disabled event selector in the existing heading layout; one failure state replaces the event name and dates below. Disable dependent selection actions, and keep an available banner from its independent asset index. Downstream modules wait for a valid overview. An initial score failure replaces the summary and chart. Event information has one failure state for its required dependencies.

Failed chart requests do not show the successful-empty message, including TOP10. Retry controls follow the existing service-status action: `hhwx-control`, a small rounded border, and `px-3 py-1` padding. Extend the hit area to at least 44 px without stretching the visible button.

Changed latest scores briefly show a blue backdrop using `--theme-color-event-score-update-background`, fading over 800 ms without moving the text. TOP10 tracks changes by player identity. Initial values, unchanged refreshes, and switching ranking targets do not flash. Reduced motion uses a static 500 ms highlight. A subsequent score change restarts the feedback, and unmounting cancels it.

Chart readouts use tabular numerals. Cutoff-chart tooltips retain their established blue/red readouts; comparison names and scores use their series color alongside the matching dot. Keep original timestamps and compact spacing between groups. Empty chart content centers within the plot, excluding the right score axis and bottom time/control area. TOP10 tooltips keep scores complete and names on one line, truncating only when space is limited; full names remain in the player list. Compact row spacing preserves the existing text sizes. Colored dots retain series identity while names and scores use the default foreground for readable light/dark contrast. Ranking headers align with the player and score columns; narrow layouts reduce grid gaps without shrinking avatars or type.

Opening or closing the desktop event planner smoothly transitions the grid columns over 240 ms, alongside the sidebar's entrance/exit motion. The chart SVG scales its axes independently so a delayed resize measurement cannot shrink the score axis or letterbox the plot during a width change. Reduced motion skips the layout transition. Mobile sheet gestures and chart interaction stay unchanged.

Activity, song and monthly cutoff charts zoom horizontally from 1× to 32×; the Y axis keeps its score scale. All tracker charts, including TOP10, place the fixed score axis and its labels on the right, aligned with the plot edge on every device. TOP10 retains its full-timeline view. All devices show compact minus/multiplier/plus controls at the bottom right, below the time labels. This readout updates throughout gestures; there is no duplicate floating multiplier. Time labels use the same compact vertical placement on desktop and touch devices, fitting the controls within the existing chart height.

The score axis starts at zero. Take the highest actual, projected or comparison score as the maximum. When a plan is visible, use the greater of the existing axis ceiling and the planner scores. Estimate the step by dividing the maximum (at least 100 for this estimate) by six, then choose a step of 1, 2 or 5 times a power of ten. Extend the axis to the first step above the maximum. Draw a label and a horizontal grid line at every score tick. For example, a one-million-point step has lines at both 2M and 4M. An empty chart retains its background grid and labels only zero.

The 1× overview and zoomed views share the same time ticks on all devices. Measure the localized text in its rendered font and choose one regular label interval for the visible time range. Leave at least 8 px between labels and reserve half the text width plus 2 px at each edge. Short date labels mark server midnight; shorter time ranges include hours and minutes. Minor time grids remain independent of text width, with at least 32 px between lines. Buttons use adjacent 1/2/4/8/16/32× levels. There is no separate reset control; 1× shows the full timeline.

One finger inside the plot selects points immediately without scrolling the page. The hit area includes the 6 px beyond the right plot edge occupied by endpoint markers, using the same range on mouse and touch devices; time selection clamps to the plot boundary. A double tap zooms in one level at that time; repeated double taps stop at 32× and never toggle back. Holding the second tap and dragging up zooms in continuously; dragging down zooms out. Releasing a drag does not also trigger a zoom step. Two fingers pan horizontally and pinch around their midpoint; after one finger lifts, selection waits until all contacts end. Gestures beginning in the fixed Y-axis label area scroll the page, including when they cross into the plot. Only the plot and its endpoint hit area capture chart gestures; browser page zoom remains available outside them.

Mouse dragging pans a zoomed chart. Hovering the plot allows wheel zoom around the pointer's time without a prior click; wheel up zooms in, wheel down zooms out continuously. Outside the plot and its endpoint hit area, scrolling remains native. The Y-axis label area, horizontal-only scrolling, modified browser zoom shortcuts, and charts without zoomable data remain outside wheel capture. Limits never hand a wheel sequence inside the plot back to page scrolling unexpectedly.

Button zoom anchors to an explicitly selected time, otherwise to the latest actual main-series point at approximately 76% of the viewport, with edge clamping. New data and tracker/info tab switches preserve the viewport; changing server, event, ranking mode, month, tier or song resets it. Pinch and drag updates follow the input directly; button, double-tap and wheel transitions are brief, interruptible, and respect reduced motion. Repeated wheel input accumulates the target scale, while reversing direction starts from the visible view immediately. Pointer contacts, animation frames and listeners are cleaned up with their owner.

## Catalog filters and Meta parameters

The song list is a single Tab stop. The arrow keys browse songs, Home and End move to the ends of the list, and Enter or Space selects a song. Browsing keeps the current chart. Song titles wrap to the available width and IDs stay on the right.

When the song picker uses one column, its search toolbar has two rows. Song count, Clear and the filter toggle share the second row and fill its width according to their contents. Both rows use the same horizontal gap (6px below `sm`, 8px from `sm` up). Keep the count, clear, filter and chevron icons visible in both toggle states. In two columns, the toggle aligns with the right edge of the song summary.

Catalog filter options, including All, keep an individual 1px capsule frame in every state. An unselected option has a neutral frame. Selection changes the frame to the selection color and adds the event type badge’s information tint. For controls that can be toggled again, use `hhwx-toggle`. Hover changes only the fill, with a stronger tint on a selected or expanded control. Moving the pointer away restores the resting fill for that state. Single-choice segments share one outer frame and slide the selection marker. Each server filter shows a single icon and carries its server name as a tooltip and accessible label.

Bandori and OurNotes card/song catalogs share the compact mobile layout through [FilterControls](../src/components/FilterControls.tsx), [SongFilterControls](../src/components/SongFilterControls.tsx), and their card filter consumers. The same primitives also serve card pickers and OurNotes detail skill levels. OurNotes Meta adds its parameter layout in [OurNotesSongMeta](../src/components/ournotes/OurNotesSongMeta.tsx). Keep these dimensions in the owning components; do not shrink every `hhwx-control` globally or apply them to navigation, playback controls, artwork, or unrelated forms.

Use the existing `sm` breakpoint: below `40rem` (640 CSS px with the default root size), use the mobile column below; at and above it, preserve the wider layout. Colors, capsule shapes, selected/disabled states and focus feedback keep their shared roles in both color schemes.

| Element | Below `sm` | At and above `sm` |
| --- | --- | --- |
| OurNotes catalog tab button | 44px high, 14px text | 56px high, 16px text |
| Catalog filter option, including All | 32px high | 32px high |
| Detail and Meta skill-level button | 32px high, minimum width 32px | 36px high, minimum width 36px |
| Search, select and number field | 32px high | 32px high |
| Search and search-help button | 32 × 32px | 32 × 32px |
| Result-count badge and Clear | 32px high, 12px text | 32px high, 14px text |
| Filter / Meta parameter panel padding | 12px | 16px |
| Filter label | 13px text, 20px line height, no top padding | 14px text, 8px top padding |
| Inline row label-to-control gap | 12px | 8px |
| Stacked label-to-options / option gap | 6px | 8px |
| Filter-group gap | 12px | 12px |
| Server, band, attribute, rarity and character icons in capsules | 24px | 24px |
| Icon-only filter option (including server flags) | 6px padding per side, 38 × 32px | 8px padding per side, 42 × 32px |

Catalog options use the compact choice text style (13px, weight 600) in both states. Event type, status and bonus badges display field values at 14px, weight 600. Both use the segmented control's outer height (`--spacing-control`, 32px) on desktop and mobile. Vertically center icons within that height. Input text and detail skill-level numbers stay at 14px.

Multi-select groups put their label above full-width wrapping options on mobile; wider layouts retain the 5.5rem label column. Short rows such as live mode, level bounds and sort use `FilterRow`'s `inlineOnMobile` layout. Sort selects can shrink beside the direction button instead of enforcing a 256px mobile minimum. Song-level inputs are 56px wide on mobile and 80px at `sm`; Meta number inputs are 80px and 96px respectively. Search stays above the count/Clear row on mobile.

For Meta skills, place the label and five level buttons on the first mobile row, with the full-width select below. Wider layouts retain label, select and levels in one row. Perfect rate and Live interval use two mobile columns when both fit; each column needs 9rem and the gap is 12px, otherwise they stack. At `sm`, these return to independent labeled rows. Keep the parameter section's accessible name, without adding a visible Parameters subtitle or explanatory condition note.

OurNotes catalog tabs touch their filter panel with zero gap; Meta filters likewise touch the parameter panel. Each join has exactly one 1px subtle border: the tab list omits its bottom border, and the parameter panel omits its top border. The selected tab indicator remains 2px. Results retain the existing separate spacing (16px below `lg`, 32px at `lg`), rather than joining the controls into the table or card list.

When changing these shared components, check complete loaded filters in both games, the OurNotes tabs and detail skill controls, and the card picker/profile consumers when accessible. Cover narrow phones, both sides of `sm`, desktop, both locales and color schemes, wrapping, focus and touch activation. A compact screenshot alone does not prove touch usability or accessibility compliance. Record login-gated or real-device checks that were not performed in the page's verification notes.

## Bandori team builder

Quick picks and song-list rows use the shared selection button. On phones, live types and event songs begin at the original form value column. If the complete live selector or the widest song needs more room, shift the corresponding control or song column toward the label just enough to fit. All song rows share the resulting starting edge. When the caption and value cannot share a line, place the caption above the choices. Long titles can wrap within the full content width. Show server abbreviations once in 12px supporting text. The difficulty strip and Perfect rate field also share a row when both fit. Each list row is clickable across its width. In-progress scores reuse the final result metrics, and the evaluated-candidates heading uses the shared subsection style.

The team builder shares the event switcher and search dialog with the event tracker. Event type, bonus badges and cards share their presentation with event information. Mode, target, result count and skill level each form a single-choice group with one outer border and a thin outline around the selected option. The selected segment fills the space inside the track’s 1px border. The public profile and team builder both render [SectionTabs](../src/components/SectionTabs.tsx). While the account or the calculator's initial data is loading, the entire calculator area shows one loading state. Once the initial data is ready, show the five subsections together with the active panel. Both pages follow the original profile tabs. Labels use the site body typeface at 14px, medium (500) by default and semibold (600) only when selected. Tab positions stay fixed on selection. The calculator keeps its original 16px icons. On desktop, the icon and text sit 8px apart, each button has 12px of horizontal padding, and adjacent buttons are 4px apart. The group starts at the content inset and leaves the rest of the strip inactive. On phones the five items span the bar with equal outer insets and even space between buttons. At the narrowest English width the icons sit above their labels so all five remain visible. A click or tap moves one continuous underline to the selected label using the shared tab timing. The panel switches immediately. With reduced motion the underline also switches immediately. On hover, the original muted text darkens and a quiet solid line appears beneath the hovered icon and label. Keyboard navigation moves the same selected indicator. Clicking and tapping never add a rectangular focus frame or dotted text underline. The page name remains available to screen readers. Each label has 12px of vertical padding on mobile and 16px from `sm`. Ordinary single-line fields, including the event planner, use `hhwx-field` and share the 2rem `--spacing-control` height with adjacent ordinary buttons. The prominent event switcher and ranking buttons retain their own dimensions and selection states. The editable area ends at the visible field border. Co-op settings share one panel for average power, skill 6 and the four leaders. Its Event bonus panel lists type, attribute, characters, match, applicable parameter bonuses, master rank, cards and scoring formula in that order. Values start beside their labels and wrap in one column. The five step buttons stay compact and directly accessible. The calculation panel lists the event, song and game profile in a compact summary. Applicable search limits and thresholds stay visible beside their inputs. In medleys, each of the three song rows shows its position, title and difficulty above the shared song editor. The star-rank label aligns with the vertical centre of the first bonus chip when the values wrap.

The available panel width determines the working layout. On desktop, the song settings sit beside the searchable list, and the calculation summary sits beside the parameter form. On phones these sections follow one another in reading order. Content boxes use wider horizontal than vertical padding. In a single-line summary, activity, song and profile values share their captions’ text baseline and an even row rhythm. Compact parameter choices use the standard 32px control. In the calculator and card editor, the selection outline slides to the new option over 180ms using the tab easing curve. It follows the option’s width and redirects from its visible position on another selection. Values update immediately. On initial display, across wrapped rows and with reduced motion, the outline appears directly on the selected option. The song editor shares the event information strip’s five fixed difficulty slots. Each available badge is its own hit area. Missing charts keep their noninteractive cross. Profile choices wrap into columns. Start the card count beneath the profile name and show the sync date on the same line when it fits. A locally stored profile carries a local label after the date.

On phones the five tabs share the profile’s 52px bar height and have 16px of space at either end. The live, song, card and calculation panels have 20px of vertical padding, with 16px between the panel and the next-step action. Touch form rows have a minimum height of 44px and single-line fields stay 32px high. The event, song and profile summary uses the same 3.5rem label column and .5rem gap as its desktop layout. Center the two columns as a group, with a 16rem reading width where space allows. Longer names can use the rest of the panel. The parameter form has its own wider column for longer labels. Short choices share the available width up to an 11rem group. On desktop and mobile alike, under each profile name reserve 4rem for the card count and .75rem for the gap so all sync dates start in the same column. The collection shares its compact tiles and responsive grid with game profile inventory. Columns follow the available width. On narrow phones the exclusion filter sits next to the heading, with the two equal bulk actions below, aligned to the card row. The filter keeps its regular button padding. Standalone headings, descriptions, fields and result options such as Live Boost start at the same 20px panel inset as Event bonus. On phones, framed settings use the same 16px horizontal padding as the event selector and public profile panels. A 12px outer gutter separates the frame from the page edge. In card preferences, separate the three subsections with the shared subtle divider. Temporary and excluded card totals follow their titles in parentheses, as on the public profile. On desktop the filter toggle follows Keep and Exclude. Filters expand beneath the entire toolbar, keeping all three controls in place. A checkbox aligns with the first line of its setting. Place the rarity selector inside that sentence and align wrapped text with its start. Center the five cards together in each result. The optional formation help button sits in the result header so the cards have the full row.

Ordinary events and first-song medley score control use the same summary width and parameter layout. In two columns, the left column contains mode, current Pt and target Pt in that order. The right column starts with the remaining AUTO count where available, followed by the applicable Boost switches. In one column, the two Pt fields follow the mode and precede the AUTO count and switches. Any settlement note appears last in both layouts. Full-medley maximization shows three songs and keeps each of its four parameters on its own row.

Give the rank or step number its own column. Align the result title and the event and live context below it to the same starting edge, including wrapped lines. On desktop, reserve space for five cards and their help control, then start the metrics after the standard column gap, at or before the midpoint of the result. Lineups use the shared BandoriCardTile compact preset. Result summary numbers use 14px semibold. Supporting values such as score ranges and skill order use regular 14px text. Both use a 24px line height, with 6px between detail rows. Every ranked team uses the same layout. Put the five cards and their area-item configuration together directly under the rank and target value. Place score metrics and analysis beside that group when space permits, and below it on narrow cards. A medley shows the shared area items once above the three song lineups. Show the songs side by side when each team fits, and in play order vertically otherwise. Keep score-control steps in play order. Ranked scores, event Pt totals, and manual and AUTO step titles use the shared subsection heading. When a step reuses the previous setup, center the note across the five card positions in a row at least 44px tall. Keep the metric columns aligned with steps that change teams. [Team builder](../src/app/%5Blocale%5D/bandori/teambuilder/page.tsx)

## Binary switches

The Multi Live panel has two groups. Average power and Skill 6 share one label column. The four leaders use a separate column sized to their own labels. Leave 20px between the groups. Each skill selector fills the space between its leader label and the level choices. In a narrow panel, place the levels below their skill.

Co-op settings and calculation parameters share their row sizing. With a mouse, a single-line row is 32px tall, with 8px between rows in narrow layouts and 12px in wide layouts. Text and controls are vertically centered, and wrapped descriptions can expand their row. A captain’s skill condition occupies a separate row with the same spacing as its neighbors. On phones the caption and switch end at the right edge of the skill levels. On desktop the caption starts at the skill selector’s left edge. Hiding the condition removes its row. On touch devices, co-op settings and score-control options use rows at least 44px tall with no additional gap between consecutive single-line rows.

Settings lists such as the public profile center the track in a 44px button. The team builder uses compact switches for skill conditions and score-control options. With a mouse, the button fits the track and the form sets the row spacing. Score-control switches align with the center of an adjacent 32px field. On touch devices the button retains its 44px height. Captions and gaps between rows are outside the toggle target.

The shared [Switch](../src/components/Switch.tsx) uses a 36 × 20px track and 16px thumb below `sm`, and a 40 × 22px track and 18px thumb at and above `sm`. Uniform 2px track padding keeps the thumb equally inset at either endpoint; avoid asymmetric inset highlights or thumb shadows. An On/Off state inside the button uses 13px text on mobile and 14px from `sm`. Form switch captions use the shared field name style at every width. The button retains a minimum 44px touch height, visible keyboard focus, switch semantics and reduced-motion support. Event-song Fever controls reuse this geometry without visible On/Off text.

The off track uses `--theme-color-switch-off-background`, separate from disabled controls, to keep the white thumb and track visible in both color schemes. Keep the accessible name stable when toggling; `aria-checked` conveys the state.

## Account forms

Login, registration, password recovery, password changes, and email changes share `AccountFormPage`: one panel, a `max-w-lg` container, and a lightweight back link naming the actual destination. Panel padding is 16 px on mobile and 40 px on desktop. Account overview and game-profile pages retain their wider layouts.

Account forms use a 24 px semibold heading in the default text color, without a step counter or eyebrow. This is a functional-form exception to the site's colored page-heading treatment. Put known email addresses in a readable summary instead of a disabled input. Each form has one full-width primary action, using the shared blue fill and inverse white ink in both themes. Resend and navigation actions use the secondary text treatment. Button spinners inherit their text color, while standalone loading indicators retain their own orange role.

Use concise, conventional labels: Username, Email, Password, and Verification code. The username remains a nonunique display name; the label does not change account identity or login rules. Completion states share `AccountFormResult`: centered status icon, neutral heading and one centered action capped at 192 px. Successful registration, password changes and email changes use the success icon; an already-registered email uses an information icon. Omit conversational instructions and prose that merely repeats the next action. Show the new email after an email change so the result can be checked.

Omit instructions that repeat the heading or obvious controls. Associate password hints and errors with their fields; use a numeric, pasteable, autofill-compatible OTP input labeled "Verification code". Keep code length and expiry rules in validation, without displaying them as instructions. Place one resend control directly below the input, changing its label from the disabled cooldown countdown to resend when ready. Do not add a collapsible help section or an edit-address button to code-entry steps. Explain expired verification only when it requires action; an already-issued code remains usable after the current-email authorization window expires. A completed step has a clear result and one next action. Announce errors/status and move focus when advancing to a new step.

Password fields provide a keyboard-accessible show/hide button without a confirmation field. Inputs share `AccountField`: labels cover only their text, field errors are associated with the input and clear on editing, and network/service failures remain form-level. Login tab order reaches email and password before the visibility/help controls. Turnstile follows the site locale and system color scheme; mobile layouts allow a 300px widget where possible and use compact mode only below that width.

## Loading and interaction feedback

Ordinary inputs and selects use `hhwx-field` for the frame, spacing and value typography, and `hhwx-control` for hover, focus, invalid and disabled states. Search icons can reserve space inside the field. Hover, focus, selection, validation and disabled colors update on the first paint in both motion modes. Enabled buttons, tabs, switches and choices show a pointer over their entire hit area. Emoji and stamp artwork uses the default arrow in messages, pickers, and reactions. The picker launcher and favorite star use the pointer. Disabled controls use the unavailable cursor. Hovering or holding a switch adds no outline. Selected states and visible keyboard focus keep their own indicators. Listbox highlights follow the pointer immediately. Tab and segmented selection indicators and switch thumbs can travel to their new positions while the destination text or track color already shows the new state. On an outlined action, `data-tone` supplies the success, warning or danger colors while keeping the shared interaction states.

Reuse the loading components below. Block loading follows the event information panel: an orange spinner above muted text. Keep dimensions appropriate to the containing page, panel or dialog rather than making every loader full-screen.

Group required dependencies behind one initial panel loader; do not give each column or field its own spinner. Individual images retain their dimensions with a placeholder. Missing or failed images use an existing icon placeholder, or the shared `common.states.imageUnavailable` message ("Image unavailable") when text is necessary, without per-image retry buttons or media-specific wording.

Default to no additional copy. Blocking read failures use the shared `common.states.loadFailed` and `common.actions.retry` labels. Do not add resource-specific or initial-load/refresh variants, technical fallback explanations, or repeated messages. A blocking read failure replaces the affected module's contents in its existing slot with one `LoadingError`; it does not append an alert, expand the layout, or leave unusable fields beneath it. Optional artwork, audio and other auxiliary requests fail silently.

Action outcomes are separate from content availability. Posting, saving, deleting, reacting, copying, and manual refresh use `ActionFeedback`, extracted from the existing comment refresh feedback: a compact outlined pill with a success/check or danger/cross icon, placed beside the relevant action without changing layout height. It appears only after completion and clears after 2 seconds for success or 4 seconds for failure; clear it when retrying, editing the affected input, or changing target. Keep failed-operation content and input and retry through the original action, without replacing the module with `LoadingError`. Use concise action-matched copy, never raw exceptions or HTTP details; recognized actionable validation or permission errors may use their localized reason. Content reads, including pagination, tab changes, and load retries, restore content on success without a success badge. Their being triggered by a click does not turn them into write operations.

| Component | Purpose |
| --- | --- |
| `LoadingIndicator` | Initial page or panel loading; `compact` places a small spinner beside the label for inline sections |
| `LoadingError` | One blocking failure in the affected module's existing content slot, with a retry action when available |
| `RetryButton` | Shared compact read-retry control, including content pagination and route errors; preserve its styling and expanded hit area |
| `ActionFeedback` | Success or failure of an explicit operation, using the compact comment-refresh appearance beside its action |
| `LoadingSpinner` | Decorative progress inside an action; keep an accessible button label and use `text-current` when it should inherit the button ink |
| `LoadingPlaceholder` | Reserve known layout dimensions for pending metadata, with a localized accessible label. |
| `LoadingImage` | Reserve the artwork slot through URL resolution and download. Pass `src={null}` while resolving the URL. The parent sets the dimensions and unavailable state. |

Wait for the data required to render a meaningful initial view. Do not present initial defaults such as zero results, unknown service states, a fallback card identity or an incomplete filter list as loaded content. Show an empty state only after a successful response. An initial failure replaces loading with one failure state and retries missing dependencies; it must not also show a false empty state. Keep usable data during a background refresh of the same resource and handle refresh failure silently. A different account, item or data key must not inherit the previous result.

Reserve the favorite button's space until the viewer and their saved items are known. The first visible star shows the confirmed state. Keep it visible during a save. If the initial read fails, show a retry action in the same slot.

The event heading uses the same title and date rows for loading, retry and content. Size the title row for its favorite button and reserve two lines on phones. Longer titles expand the row as needed. The event selector’s start and end labels, dates and times all use 14px text at weight 500 on desktop and phones.

Event pages fetch `/api/bandori/master/events` in the browser and derive the selected event, title, dates, and progress locally. The overview is the only game-data dependency of the heading; the banner uses the optional public asset index. Once an event is resolved, tracking reads its ranking API, while opening or swiping toward information requests `/api/bandori/master/events/{eventId}` and the required metadata APIs through the shared client cache. Server pages validate route syntax and supply generic metadata without preloading game data. A valid numeric ID missing from a successfully loaded overview shows the not-found view; a failed overview request remains retryable. Event-specific document titles update after the overview loads.

Manual comment refresh keeps the current list and page until the replacement succeeds. Reuse the existing feedback beside the refresh control for success or failure, without changing layout height. Its outcome follows the main list request; updating already-expanded replies is an auxiliary read and retains old replies silently on failure. If no list is available, show only the module failure instead of duplicating it beside the control. Posting and saving feedback use their corresponding action verbs. A successful POST immediately reports success and clears the submitted draft; the subsequent list read runs independently, preserves the previous list/page on failure, and never turns a confirmed post into a publishing failure. Replies returned by a successful POST can be inserted directly.

For explicit reply expansion or participant pagination, retain loaded entries and retry only the failed page through `RetryButton` in the existing action/loading slot. Participant lists reserve one fixed-height footer for loading and retry; a failure must not append a second row or restart automatic pagination. A first failure without usable entries replaces the list slot with `LoadingError`. Chat resend and player play/retry icons retain their operation-specific controls; they are not ordinary content-read retry buttons.

For covers, banners, avatars and catalog artwork, reserve the final dimensions from the first render. Keep the same image slot while resolving the URL and requesting the file. Change the image when its URL changes. Retain it across a server or tab change that returns the same URL.

Fast and already available images appear immediately. After 200ms of waiting, a neutral cover appears and gently pulses over 1.8s. Its tint mixes `image-loading-accent` over `control-background-muted` so the pulse remains visible on a matching background in both themes. As the artwork becomes available, the visible cover fades away over 160ms. Frames, badges, captions and controls stay still. The event header banner can paint before hydration. Reduced motion uses a static cover and an immediate reveal. Failure ends the busy state and shows the slot’s existing fallback.

Fixed icons, flags and game-art overlays keep their native rendering. A zoomable viewer can keep its keyed image and centered `LoadingSpinner` with a localized accessible name. Fixed dark viewer overlays may retain white feedback text.

Use hover styling only for hover-capable input (`@media (hover: hover)` for handwritten CSS). Pointer-driven previews open for mouse input; keyboard previews use `:focus-visible`. Touch activation performs the action on the first tap without a leftover hover selection. An intentional long-press preview can remain available independently. Escape closes the current preview before its containing dialog and restores focus to the trigger if focus was inside the preview. Button focus styling uses `focus-visible`; text inputs may retain a visible editing focus treatment. Filtering a picker must not reset its scroll container merely because results became empty and returned.

Shared indicators and placeholders expose an accessible loading label/status and use `motion-safe` animation, leaving static feedback when reduced motion is requested. Specialized layout skeletons, such as the calendar grid, may keep their geometry and theme colors; they follow the same state and accessibility rules instead of introducing another loading style.

Use the default interactions of native controls and shared components on new pages. Verify delayed responses, failure and retry, successful empty results, cached data, changed and unchanged image URLs, light/dark mode, reduced motion, and touch behavior where applicable.

## How to change and verify a color

1. Find the semantic role and all consumers before changing it. For a panel adjustment, edit the panel role in the relevant Smile Patrol media block; for an action, inspect its background, foreground, hover and disabled states together.
2. Change shared recipes only when the relationship should apply to every theme. Put Smile Patrol values and scheme differences in its theme file. Keep the two modes on the same component markup.
3. Verify computed colors in light and dark mode after transitions settle. Exercise default, selected, hover, keyboard focus, disabled and applicable success/error states, including compact mobile layouts. Check glyphs as well as text; a text-only audit misses icon buttons.
4. Check for undefined roles, unused aliases and competing local classes. Use the applicable existing tests, lint and production build from [CONTRIBUTING](../CONTRIBUTING.md). Compare the rendered production CSS because bundling can affect cascade order; use `http://localhost:3000` when CDN-backed local browser data is required.

For normal text target at least [4.5:1 contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html); large text and meaningful control graphics generally require [3:1](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html). Measure the actual pair and any composited opacity. Record accepted domain-specific exceptions and untested states rather than claiming whole-site compliance from a few palette samples.
