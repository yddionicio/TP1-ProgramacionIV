---
name: Obsidian Cyan Cinema
colors:
  surface: '#10131a'
  surface-dim: '#10131a'
  surface-bright: '#363940'
  surface-container-lowest: '#0b0e14'
  surface-container-low: '#191c22'
  surface-container: '#1d2026'
  surface-container-high: '#272a31'
  surface-container-highest: '#32353c'
  on-surface: '#e1e2eb'
  on-surface-variant: '#bac9cc'
  inverse-surface: '#e1e2eb'
  inverse-on-surface: '#2e3037'
  outline: '#849396'
  outline-variant: '#3b494c'
  surface-tint: '#00daf3'
  primary: '#c3f5ff'
  on-primary: '#00363d'
  primary-container: '#00e5ff'
  on-primary-container: '#00626e'
  inverse-primary: '#006875'
  secondary: '#ffb2ba'
  on-secondary: '#670020'
  secondary-container: '#d4004b'
  on-secondary-container: '#ffe6e8'
  tertiary: '#ffeacb'
  on-tertiary: '#412d00'
  tertiary-container: '#ffc860'
  on-tertiary-container: '#755300'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#9cf0ff'
  primary-fixed-dim: '#00daf3'
  on-primary-fixed: '#001f24'
  on-primary-fixed-variant: '#004f58'
  secondary-fixed: '#ffd9dc'
  secondary-fixed-dim: '#ffb2ba'
  on-secondary-fixed: '#400011'
  on-secondary-fixed-variant: '#910030'
  tertiary-fixed: '#ffdea8'
  tertiary-fixed-dim: '#ffba20'
  on-tertiary-fixed: '#271900'
  on-tertiary-fixed-variant: '#5e4200'
  background: '#10131a'
  on-background: '#e1e2eb'
  surface-variant: '#32353c'
typography:
  headline-xl:
    fontFamily: Space Grotesk
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-xl-mobile:
    fontFamily: Space Grotesk
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 34px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Space Grotesk
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 30px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Space Grotesk
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 26px
  headline-sm:
    fontFamily: Space Grotesk
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 22px
  body-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  label-lg:
    fontFamily: Space Grotesk
    fontSize: 14px
    fontWeight: '700'
    lineHeight: 18px
    letterSpacing: 0.04em
  label-md:
    fontFamily: Space Grotesk
    fontSize: 11px
    fontWeight: '700'
    lineHeight: 14px
    letterSpacing: 0.06em
  label-sm:
    fontFamily: Space Grotesk
    fontSize: 9px
    fontWeight: '700'
    lineHeight: 12px
    letterSpacing: 0.08em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-mobile: 0.75rem
  margin: 1.25rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

This design system establishes an immersive, cinematic environment tailored for modern mobile entertainment booking. Built for discerning moviegoers who demand speed, tactile visual feedback, and premiere theater vibes, the experience simulates the sensory anticipation of walking into an auditorium as the auditorium lights dim.

The design movement combines **Deep Midnight Minimalism** with subtle **Frosted Glassmorphism** and precision **Laser Accents**. The visual tone rests on rich obsidian and slate depths, cut through by hyper-saturated electric cyan illumination and vivid amber-crimson sparks. Visuals are clean and atmospheric; contrast is sharp; interactions rely on subtle luminescence, micro-radiance, and perforated ticket metaphors rather than vintage skeuomorphic ornamentation.

## Colors

The palette establishes high dynamic range contrast on deep OLED displays. 

- **Primary (`#00E5FF`)**: Electric Cyan. Used for active selection states, seat reservation confirmations, active tab indicators, and primary call-to-actions.
- **Secondary (`#FF3366`)**: Neon Carmine. Reserved for urgency tags (e.g., "PREVENTA", "ESTRENO"), favorite toggles, and critical screen alerts.
- **Tertiary (`#FFB800`)**: Vivid Amber. Exclusively drives cinematic ratings (IMDb, Rotten Tomatoes syncs, star ratings) and VIP loyalty tier badges.
- **Neutral Core (`#0B0E14`)**: Obsidian Void. The canvas background, absorbing visual distraction and maximizing contrast for vibrant movie artwork.

### Functional Surfaces
- **Canvas Base**: `#0B0E14`
- **Surface Elevation 1 (Cards, Modules)**: `#151A23`
- **Surface Elevation 2 (Modals, Floating Panels)**: `#1E2532`
- **Surface Elevation 3 (Overlays, Interactive Wells)**: `#2A3344`
- **Text High-Emphasis**: `#FFFFFF`
- **Text Medium-Emphasis**: `#94A3B8`
- **Text Low-Emphasis**: `#475569`
- **Glass Overlay**: `rgba(21, 26, 35, 0.75)` with `16px` backdrop-blur.

## Typography

The type scale combines **Space Grotesk** for headlines and metadata labels with **Plus Jakarta Sans** for body copy. 

- **Space Grotesk** brings geometric precision, wide structural proportions, and a forward-looking technical edge reminiscent of modern projection and audio technology. All format pills, cinema attributes (IMAX, 4DX, ATMOS), dates, and timestamps utilize Space Grotesk in uppercase with slight positive letter spacing.
- **Plus Jakarta Sans** provides rounded legibility for synopses, cast descriptions, reviews, and transaction details, maintaining clarity at small scales on dark backgrounds without eye strain.

## Layout & Spacing

The layout is built for native mobile single-handed ergonomics.

- **Primary Layout Grid**: Fluid column layout constrained to device viewport width with a fixed maximum container width of 480px on larger viewports (tablets/foldables).
- **Edge Margin**: Strict `1rem` (16px) margin on mobile devices, expanding to `1.25rem` (20px) on wide displays.
- **Rhythm**: Spacing follows a modular 4px/8px scale. Tight spacing (`0.25rem` to `0.5rem`) is utilized for grouping metadata with poster items; relaxed vertical gaps (`1.5rem` to `2rem`) separate horizontal carousels (e.g., "Now Showing", "Coming Soon", "Cinemas Near You").
- **Viewport Safe Insets**: Dedicated `5.5rem` clearance at the canvas bottom to ensure zero overlap between scrolling content and the floating frosted bottom navigation bar.

## Elevation & Depth

Visual hierarchy is managed through **tonal progression**, **subtle luminescence**, and **frosted glass**, avoiding traditional heavy drop shadows.

- **Level 0 (Canvas)**: `#0B0E14`. Deep non-reflective background.
- **Level 1 (Card Deck & Posters)**: `#151A23` with a 1px inner hairline stroke of `rgba(255, 255, 255, 0.06)`.
- **Level 2 (Active Elements & Modals)**: `#1E2532` accompanied by a soft colored ambient glow:
  - Cyan Active: `0 8px 24px -4px rgba(0, 229, 255, 0.25)`
  - Crimson Urgency: `0 8px 24px -4px rgba(255, 51, 102, 0.25)`
- **Level 3 (Fixed Chrome & Glass Elements)**: Top navigation bar and bottom tab bar use `rgba(21, 26, 35, 0.8)` with backdrop-filter blur of `16px` and a top/bottom separator line of `rgba(255, 255, 255, 0.08)`.

## Shapes

The design system maintains a balanced **Rounded (`roundedness: 2`)** base architecture combined with intentional pill-shaped caps for dynamic badges and triggers:

- **Containers & Movie Cards**: `1rem` (`rounded-lg`) corner radius, maintaining structural integrity across poster grids.
- **Seat Map Nodes**: `0.375rem` roundedness for ergonomic identification of recliner, standard, and VIP seats.
- **Badges, Pills, and Primary Action Buttons**: Fully rounded pill shapes (`9999px`) to create clear tactile affordances against structural rectangular content cards.
- **Ticket Stubs**: Distinct geometric notch cutouts (`12px` radius inverted circular bites) along the border between ticket header and barcode areas.

## Components

### Buttons
- **Primary Action**: Pill-shaped (`9999px`), background `#00E5FF`, label color `#0B0E14` (Space Grotesk Bold, 14px uppercase). Includes subtle cyan glow on press.
- **Secondary Action**: Pill-shaped, background `rgba(255, 255, 255, 0.08)`, border `1px solid rgba(255, 255, 255, 0.12)`, label color `#FFFFFF`.
- **Destructive/Alert**: Pill-shaped, background `rgba(255, 51, 102, 0.15)`, border `1px solid #FF3366`, label color `#FF3366`.

### Badges & Chips
- **Format Indicators (IMAX, 3D, ATMOS)**: Pill badges with `rgba(0, 229, 255, 0.12)` fill, `#00E5FF` text, `1px solid rgba(0, 229, 255, 0.3)`. Space Grotesk `label-sm`.
- **Status Tags (PREVENTA, ESTRENO)**: Pill badges with `rgba(255, 51, 102, 0.15)` fill, `#FF3366` text, `1px solid rgba(255, 51, 102, 0.4)`. Space Grotesk `label-sm`.
- **Rating Badges**: Star icon with `#FFB800` fill, text `#FFFFFF`, nested inside a tight `#1E2532` pill container.

### Movie Cards
- Card canvas `#151A23`, `rounded-lg` (16px), 1px stroke of `rgba(255, 255, 255, 0.06)`. High-aspect ratio poster image with smooth vertical gradient overlay (`rgba(11, 14, 20, 0)` to `rgba(11, 14, 20, 0.95)`) anchoring title, genre list, and runtime at the card foot.

### Interactive Cinema Seat Selector
- **Available Seat**: Outlined capsule, border `1.5px solid #475569`, fill `transparent`.
- **Reserved Seat**: Filled capsule, background `#1E2532`, border `none`, non-interactive.
- **Selected Seat**: Solid `#00E5FF` fill with `0 0 12px rgba(0, 229, 255, 0.6)` glow.
- **VIP/Recliner**: Double-width rounded capsule with `#FFB800` accent stroke.
- **Curved Screen Visualizer**: Arc path at the top of the viewport rendered with `#00E5FF` gradient fading downward into the seat grid.

### Digital Ticket Component
- Two-tier container: Upper section contains movie poster thumbnail, auditorium, showtime, and seat alphanumeric IDs; lower section hosts the QR pass / Aztec code.
- Separated by an inset dashed line (`rgba(255, 255, 255, 0.15)`) flanked by two circular punch-out notches on left and right borders.

### Input Fields & Search
- Background `#151A23`, border `1px solid rgba(255, 255, 255, 0.1)`, `rounded-lg` (12px). Placeholder text in `#475569`. Active focus transitions border to `#00E5FF` with a zero-offset focus ring (`0 0 0 1px #00E5FF`).

### Sleek Bottom Navigation Bar
- Floating dock anchored `1rem` above screen bottom. Height `64px`, glassmorphic fill `rgba(21, 26, 35, 0.85)` with `20px` blur, bordered with `rgba(255, 255, 255, 0.1)`, pill radius `9999px`.
- Active items highlighted via `#00E5FF` glyph and a micro dot indicator placed underneath.