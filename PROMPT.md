# Prompts for your AI coding tool

Two prompts. Paste one into Claude, Cursor, v0 or whatever you build with, and fill in the part in brackets.

## 1. Add it to my app

```text
Add a "bubble from the tap" screen transition to [the component or flow, e.g. the checkout card in src/Checkout.tsx].

Use bubble-lens.js (one file, no dependencies) from https://www.ebere.design/freebies/bubble-lens/bubble-lens.js,
and react.js next to it for React (https://www.ebere.design/freebies/bubble-lens/react.js). README:
https://www.ebere.design/freebies/bubble-lens/README.md. How it should work:
- When the user taps the main button, the next screen grows out of that button inside a soap bubble,
  then lands flat as the real screen. Anything that opens a screen can do the same: a photo opening
  full size grows out of the photo, a row grows its detail screen out of the row's value.
- The card is the box: position relative, overflow hidden, its own background and border radius.
  Pass hover={false} (or { hover: false }), because this is the tap version, not the lens.
- Render the next screen into the lens's detail layer at the card's exact size and layout.
- On tap: render the next screen into the detail layer, wait one frame, await reveal(button), then make
  the next screen the card's own content and call reset(). Nothing should visibly change at the swap.
- Put every screen's main button in the same spot (12px from the bottom-right corner works), so the
  button looks like it never moved.
- Accessibility: if the button had focus, move focus to the new screen's heading after the swap
  (tabIndex -1, no visible outline on the heading). Don't start a second reveal while one is running
  (check state === 'idle'). Reduced motion is handled by the package.
- Keep my existing styles and components. Don't add other animation libraries for this.
```

## 2. Build it from scratch (any stack)

```text
Build a "bubble from the tap" screen transition in [my stack, e.g. plain TypeScript, Svelte, SwiftUI].
Tap a button and the next screen grows out of it inside a soap bubble, then lands flat as the real
screen. Follow this recipe exactly:

Layers
- The card shows the current screen. Above it sits a lens layer the same size as the card, holding the
  next screen laid out exactly like a screen of the card. The lens is hidden until a tap.

Shape
- Clip the lens to a circle drawn as a 120-point polygon, so the outline can wobble.
- Centre: the tapped button's centre. It never moves.
- Radius: from (button height / 2 - 6) up to 1.06 x the distance from the button to the card's farthest
  corner, driven by a spring q from 0 to 1 (stiffness 30, damping 10, mass 1, start at rest).
  Lerp the radius with q.
- Wobble: add three damped modes to the radius at each angle: r(θ) = R x (1 + Σ a_k cos(k(θ - φ_k))) for
  k = 2, 3, 4, natural frequencies 17, 24, 31 rad/s, damping ratio 0.16, phases 0.4, 1.9, 2.7. Kick them at the
  start of the reveal (velocity about 0.9 for k=2, 0.55 for the others, times 1.4).

Inside the bubble
- Scale the next screen around the button's centre: scale = exp(lerp(ln 1.3, 0, q)), translated so the
  button's point stays fixed. At q = 1 the transform is exactly identity.

Rim (the part that makes it a bubble)
- Bend the lens with a radial displacement: a pixel at distance r from the centre moves outward by
  (S / 2) x (r / (1.22 R))^3, so the middle stays flat and the edge squeezes. Cap the bend so a huge bubble
  only bends its rim: S = 2 x 0.3 x c x min(R, 165).
- Rainbow: red bends slightly more and blue slightly less, only near the rim
  (add ±0.06 x (r / 1.22R)^6 to the curve per channel). Use one map per channel at the same scale.
- Strength c fades from 1 to 0 over the last part of the grow (smoothstep from q = 0.62 to 1), so it
  lands flat. Draw a hairline rim and a faint sheen whose opacity is c squared.
- On the web: an SVG filter with three feImage maps, three feDisplacementMap passes split by
  feColorMatrix and added back together, plus a flood fill of the card colour under the source so edge
  samples aren't transparent. Make the filter region cover every point the rim samples from, but no
  more than the card plus the bend. In native stacks, use the platform's distortion shader.

Landing
- When |q - 1| < 0.003 and the spring's velocity < 0.05, the bubble has landed. Make the next screen the
  card's real content, then hide the lens and drop its filter in the same frame. Nothing should change
  visibly.

Feel and rules
- Put every screen's main button in the same spot, so the button looks like it never moved.
- Accessibility: the lens is aria-hidden and inert while it grows; after landing, move focus to the new
  screen's heading if the button had focus. With reduced motion, skip straight to q = 1 with no wobble.
```
