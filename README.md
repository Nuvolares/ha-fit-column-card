# Fit Column Card

A column of collapsible sections for Home Assistant dashboards that always fits the screen, so the page itself never has to scroll.

- **Everything fits:** all sections are open.
- **Not enough room:** sections stay open from the top down. The first one that doesn't fit gets a scroll bar inside it, and the ones below collapse to their heading.
- **Open a collapsed section** by tapping its heading. It gets priority, and the lowest open sections collapse to make room.
- **Close a section** by tapping its heading. It stays closed, and its room goes to the next one.
- It recalculates whenever a section's content changes, the window is resized, or a tablet rotates.

## Install

In Home Assistant: **Settings → Marketplace → Add from link**, enter `Nuvolares/ha-fit-column-card`, then install it.

## Cards

### `custom:fit-section-card`

A heading card with content cards under it. Tap the heading to open or close it.

```yaml
type: custom:fit-section-card
key: lights            # optional; defaults to the heading text
heading:
  type: heading
  heading: Active Lights
  icon: mdi:lightbulb-on-10
cards:
  - type: tile
    entity: light.kitchen
```

On its own it is a plain collapsible section. Inside a fit column, the column decides what is open.

### `custom:fit-column-card`

Holds any cards. Every `fit-section-card` inside them is managed, including sections that are built by other cards, such as [auto-entities](https://github.com/thomasloven/lovelace-auto-entities) templates. The column's other cards keep their size. Cards with `visibility` rules still obey them.

```yaml
type: custom:fit-column-card
bottom_margin: 16      # space to keep free at the bottom of the screen (px)
min_body_height: 120   # a section is only shown scrolling if it gets at least this much (px)
gap: 8                 # space between cards (px)
cards:
  - type: custom:fit-section-card
    heading: { type: heading, heading: Doors }
    cards: [...]
  - type: custom:fit-section-card
    heading: { type: heading, heading: Batteries }
    cards: [...]
```

On a phone, where a dashboard's columns stack, each column gets a screen of its own.

## Development

`npm test` checks the syntax and runs the layout tests (`node --test`).
