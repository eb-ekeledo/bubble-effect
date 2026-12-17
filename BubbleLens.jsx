'use client';
/*
  <BubbleLens ref={lens} detail={<MonthWithEvents />}>
    <Month />
  </BubbleLens>
  lens.current.open(element)   // dive into it
  lens.current.close()         // back out
  lens.current.reveal(button)  // or, with hover={false}: the next screen (detail) grows out of the button

  A soap-bubble lens rides under the pointer over the children and shows `detail` inside it, magnified,
  bent at the rim. open() swells the bubble until it covers the box and lands on the element you pass;
  close() shrinks it back into that spot. Same options as the vanilla version (radius, zoom, refraction,
  dispersion, wobble, hover, fill, swell) plus onLand and onBack.

  Lay `detail` out exactly like the children (same size, same grid) with more in it. The lens sets
  --bl-zoom on it every frame, so its CSS can trade small print for a full screen as it dives in.

  Needs bubble-lens.js next to it. No other dependencies. MIT.
*/
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BubbleLens as Engine } from './bubble-lens.js';

export const BubbleLens = forwardRef(function BubbleLens(
  { detail, children, as: Tag = 'div', className = '', style, onLand, onBack,
    radius, zoom, refraction, dispersion, wobble, hover, fill, swell, ...rest },
  ref,
) {
  const box = useRef(null), engine = useRef(null), cb = useRef({});
  cb.current = { onLand, onBack };
  // the engine moves the detail layer into its lens, so React renders it through a portal into a node it doesn't own
  const [layer] = useState(() => (typeof document === 'undefined' ? null : document.createElement('div')));

  useLayoutEffect(() => {
    const options = Object.fromEntries(Object.entries({ radius, zoom, refraction, dispersion, wobble, hover, fill, swell }).filter(([, v]) => v !== undefined));
    engine.current = new Engine(box.current, layer, {
      ...options,
      onLand: (t) => cb.current.onLand && cb.current.onLand(t),
      onBack: (t) => cb.current.onBack && cb.current.onBack(t),
    });
    return () => engine.current.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // live options: change a prop and the running lens picks it up (the rim maps re-bake if dispersion changes)
  useLayoutEffect(() => {
    if (!engine.current) return;
    const options = Object.fromEntries(Object.entries({ radius, zoom, refraction, dispersion, wobble, swell }).filter(([, v]) => v !== undefined));
    engine.current.set(options);
  }, [radius, zoom, refraction, dispersion, wobble, swell]);

  useImperativeHandle(ref, () => ({
    open: (target) => engine.current.open(target),
    reveal: (from) => engine.current.reveal(from),
    reset: () => engine.current.reset(),
    set: (o) => engine.current.set(o),
    close: () => engine.current.close(),
    kick: (s) => engine.current.kick(s),
    get state() { return engine.current ? engine.current.state : 'idle'; },
    get detail() { return layer; },
  }), [layer]);

  return (
    <Tag ref={box} className={className} style={{ position: 'relative', overflow: 'hidden', ...style }} {...rest}>
      {children}
      {layer && createPortal(detail, layer)}
    </Tag>
  );
});

export default BubbleLens;
