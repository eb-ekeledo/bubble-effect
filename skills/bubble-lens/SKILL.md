---
name: bubble-lens
description: Add the Bubble lens effects to a web UI - "bubble from the tap" (the next screen grows out of the tapped button inside a soap bubble and lands flat) or the hover lens that magnifies a detailed layer and dives into it. Use when asked for a bubble transition, a screen that grows out of a button, a soap-bubble or lens effect, or a magnifier over a card.
---

# Bubble lens

The code is one file, `bubble-lens.js` (MIT, no dependencies), plus `react.js` for the React wrapper.
Get them from https://www.ebere.design/freebies/bubble-lens/bubble-lens.js and https://www.ebere.design/freebies/bubble-lens/react.js. README: https://www.ebere.design/freebies/bubble-lens/README.md

## Pick the mode

- **Bubble from the tap** (`reveal`): a button leads to the next screen of the same card (book, confirm,
  pay, accept, upload, pause). Use `hover: false`.
- **Lens** (`open` / `close`): a dense view (calendar, map, table, gallery) where hovering should reveal
  more detail and pressing should dive into one item. Keep `hover: true`.

## Steps for Bubble from the tap

1. Download `bubble-lens.js` (and `react.js` for React) into the project. Find the card that changes screens. It must be the box: `position: relative`,
   `overflow: hidden`, its own background and border radius. If the screens swap in a parent instead,
   wrap the card.
2. Make every screen's main button sit in the same spot (12px from the bottom-right corner is the
   default look). Ask before moving buttons in an existing design; explain that this is what makes the
   button look like it never moved.
3. Make a detail layer the card's exact size, laid out like a screen of the card.
4. On tap: render the next screen into the detail layer, wait one frame, `await lens.reveal(button)`,
   then make the next screen the card's own content and call `lens.reset()`. The source can be any
   element: a photo that opens full size, a thumbnail, a row (pass the row's value so the bubble starts
   where the finger is). Guard with
   `lens.state === 'idle'` so a double tap doesn't start a second bubble.
5. Accessibility: if the button had focus before the reveal, move focus to the new screen's heading
   (`tabIndex = -1`, no visible outline on it). Don't add `aria-live` to the whole card.
6. Leave the defaults unless asked: `swell` 1.3, `rise` { stiffness: 30, damping: 10 }, `refraction` 0.3,
   `dispersion` 0.06, `wobble` 1.

Plain JS:

```js
import { BubbleLens } from './bubble-lens.js';
const lens = new BubbleLens(card, next, { hover: false });
card.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-go]');
  if (!b || lens.state !== 'idle') return;
  next.innerHTML = screens[b.dataset.go];
  await lens.reveal(b);
  base.innerHTML = next.innerHTML;
  lens.reset();
});
```

React:

```jsx
import { BubbleLens } from './react.js';
// <BubbleLens ref={lens} hover={false} className="card" detail={next && <Screen name={next} />}>
//   <Screen name={step} onNext={go} />
// </BubbleLens>
async function go(to, button) {
  setNext(to);
  await new Promise(requestAnimationFrame);
  await lens.current.reveal(button);
  setStep(to);
  lens.current.reset();
}
```

## Steps for the lens

1. Build a detail layer laid out exactly like the box, with more in it (event names where the box has
   dots). Use `var(--bl-zoom)` in its CSS to fade levels of detail in and out.
2. `new BubbleLens(box, detail, { radius: 92, zoom: 2 })`. Call `open(element)` on press and `close()`
   from a back button. Give the thing you dive into the box's own aspect ratio so it lands at 1:1.

## Check before you finish

- The next screen lands exactly where the real one is: no jump at the swap. If it jumps, the detail
  layer isn't the card's size or layout.
- The card clips the bubble (`overflow: hidden`) and keeps its radius.
- Nothing is clickable in the bubble while it grows; the real screen is clickable after.
- With `prefers-reduced-motion: reduce`, the screen changes without the bubble.
- No sound needed: the bubble carries the moment on its own.
