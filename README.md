# Bubble lens

**Every button holds the next screen.**

![Bubble lens: the next screen grows out of the button you tap](media/preview.png)

Tap a button and the next screen grows out of it inside a soap bubble. The button stays the calm middle of the bubble, the rim bends the old screen as it sweeps across, and the new screen lands flat at exactly 1:1, as real HTML. Put each screen's main button in the same spot and it looks like the button never moved.

It also works as a lens: a bubble that rides under the pointer and shows a more detailed layer inside it, then dives into whatever you press.

No canvas, no WebGL, no dependencies. One file for plain JS, one more for React. MIT.

- Try it: https://www.ebere.design/freebies/bubble-lens/
- Example: `example/index.html`, the lodge card from that page. Open it in a browser, no build step.

## Install

Copy `bubble-lens.js` into your project. For React, put `react.js` next to it. That's the whole thing: one file, no dependencies.

Or hand `PROMPT.md` to your AI coding tool, or add `skills/bubble-lens/` to your agent's skills.

## Bubble from the tap

```js
import { BubbleLens } from './bubble-lens.js';

// card: your box (position relative, overflow hidden, its own background and radius)
// base: the screen showing now. next: an empty layer the same size as the card
const lens = new BubbleLens(card, next, { hover: false });

card.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-go]');
  if (!button || lens.state !== 'idle') return;
  next.innerHTML = screens[button.dataset.go]; // the next screen, laid out like the card
  await lens.reveal(button);                   // grows out of the button and lands flat
  base.innerHTML = next.innerHTML;             // make it the card's own content...
  lens.reset();                                // ...and drop the lens. Nothing visibly changes
});
```

### React

```jsx
import { useRef, useState } from 'react';
import { BubbleLens } from './react.js';

function Checkout() {
  const lens = useRef(null);
  const [step, setStep] = useState('review');
  const [next, setNext] = useState(null);

  async function go(to, button) {
    setNext(to);                                   // render the next screen into the bubble
    await new Promise(requestAnimationFrame);      // let React paint it
    await lens.current.reveal(button);
    setStep(to);                                   // it is the real screen now
    lens.current.reset();
  }

  return (
    <BubbleLens ref={lens} hover={false} className="card" detail={next && <Screen name={next} />}>
      <Screen name={step} onNext={(to, button) => go(to, button)} />
    </BubbleLens>
  );
}
```

Put the box's size, background and radius on `BubbleLens` itself. `detail` is laid out exactly like the children.

### Make it look like the button never moved

- Give every screen's main button the same spot. The demos use 12px from the bottom-right corner.
- Lay the next screen out at the card's exact size, so when the bubble lands, it is already in place.
- Keep the next screen plain at first. The bubble does the show; the screen should just be there.

### It doesn't have to be a button

`reveal(el)` starts from any element's centre, or from a point (`reveal({ x, y })` in the box's pixels). The demos also open a photo full size from the photo itself, a thumbnail into the whole picture, and a row into its detail screen (that bubble starts at the row's value, where your finger is). A big element starts as a big bubble, so a photo looks like it swells and opens.

## The lens

```js
const lens = new BubbleLens(card, detailLayer, { radius: 92, zoom: 2 });
lens.open(detailLayer.querySelector('[data-day="17"]')); // dive into it
lens.close();                                            // and back out
```

The lens rides under the pointer and magnifies `detailLayer`. It sets `--bl-zoom` on that layer every frame, so plain CSS can trade one level of detail for the next as it dives in:

```css
.events  { opacity: clamp(0, calc((3.8 - var(--bl-zoom)) / .8), 1); }
.dayview { opacity: clamp(0, calc((var(--bl-zoom) - 3.6) / 1.4), 1); }
```

Give the thing you dive into the box's own shape and put the next screen inside it at the inverse scale. It lands at exactly 1:1. Leave `detailLayer` out and the lens magnifies a copy of the box.

## Options

| Option | Default | What it does |
| :-- | :-- | :-- |
| `swell` | `1.3` | Bubble from the tap: how magnified the next screen is while the bubble is small. |
| `rise` | `{ stiffness: 30, damping: 10 }` | Bubble from the tap: the spring it grows on. Higher stiffness is faster. |
| `refraction` | `0.3` | How hard the rim bends. 0 is flat glass. |
| `dispersion` | `0.06` | Rainbow split at the rim. 0 is none. |
| `wobble` | `1` | Soap-film wobble and the stretch when it moves. 0 is a rigid circle. |
| `radius` | `92` | Lens: radius while hovering, px. |
| `zoom` | `2` | Lens: magnification while hovering. |
| `hover` | `true` | Lens: follow the pointer. Turn off for Bubble from the tap. |
| `fill` | box background | Colour the rim samples past the box's edge. |
| `onLand`, `onBack` | | Called when a reveal or a dive lands, and when `close()` finishes. Also fired as `bubblelens:land` and `bubblelens:back` events on the box. |

Methods: `reveal(el)`, `reset()`, `open(el)`, `close()`, `set(options)` (change options while it runs), `kick()` (wobble the film), `destroy()`. `state` is `idle`, `hover`, `opening`, `open` or `closing`.

## Recreate it

- **With your AI coding tool:** [PROMPT.md](PROMPT.md) has two prompts to paste: one that adds this package to your app, and one that rebuilds the effect from scratch in any stack (the full recipe, numbers included).
- **As a skill:** copy `skills/bubble-lens/` into your project's `.claude/skills/` and ask for "a bubble transition" or "the next screen growing out of the button".

## How it works

1. The next screen sits in a layer above the card, the same size, clipped to a circle drawn with `clip-path` (120 points, so the outline can wobble like soap film).
2. The circle is centred on the button you tapped and grows on a spring until it covers the far corner.
3. Inside it, the next screen is scaled around the button, from 1.3x down to 1x as the bubble grows, so it lands exactly where it belongs.
4. An SVG displacement filter bends the rim: the offset grows with (distance from the centre)³, so the middle stays flat and the edge squeezes. Red, green and blue each get their own baked map, which makes the thin rainbow at the rim. The bend fades out over the last part of the grow, so it lands flat.
5. When the spring settles, you swap the next screen in as real content and call `reset()`. Nothing visibly changes, and the lens is gone.

## Accessibility

- While it's growing, the bubble is `aria-hidden` and `inert`: decoration only. The real screen is what screen readers and the keyboard use.
- `reveal()` works without a pointer, so wire it to the same click or Enter key. After the swap, if the button had focus, move focus to the new screen's heading (the demos do this).
- With reduced motion on, the next screen appears without the bubble and without the wobble.

## Browser notes

Built and filmed in Chromium. SVG filters on HTML also work in Safari and Firefox, but this one moves its maps every frame, so test it there before you ship. Chrome samples displacement maps without smoothing, which is why the rainbow lives in three baked maps instead of three scales: the flat middle stays pin sharp.

## Credits

Made by Ebere Ekeledo. The paintings in the demos were made for them. MIT licensed.

Inspired by Jakub Antalík's [Distortion Waves](https://libraries.dev/waves), where a tap sends a wave across the card to bring in the next state. This takes the same starting point, the thing you tapped, and carries the next screen out of it inside a bubble.
