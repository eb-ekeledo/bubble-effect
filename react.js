"use client";

// BubbleLens.jsx
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BubbleLens as Engine } from "./bubble-lens.js";
import { jsxs } from "react/jsx-runtime";
var BubbleLens = forwardRef(function BubbleLens2({
  detail,
  children,
  as: Tag = "div",
  className = "",
  style,
  onLand,
  onBack,
  radius,
  zoom,
  refraction,
  dispersion,
  wobble,
  hover,
  fill,
  swell,
  ...rest
}, ref) {
  const box = useRef(null), engine = useRef(null), cb = useRef({});
  cb.current = { onLand, onBack };
  const [layer] = useState(() => typeof document === "undefined" ? null : document.createElement("div"));
  useLayoutEffect(() => {
    const options = Object.fromEntries(Object.entries({ radius, zoom, refraction, dispersion, wobble, hover, fill, swell }).filter(([, v]) => v !== void 0));
    engine.current = new Engine(box.current, layer, {
      ...options,
      onLand: (t) => cb.current.onLand && cb.current.onLand(t),
      onBack: (t) => cb.current.onBack && cb.current.onBack(t)
    });
    return () => engine.current.destroy();
  }, []);
  useLayoutEffect(() => {
    if (!engine.current) return;
    const options = Object.fromEntries(Object.entries({ radius, zoom, refraction, dispersion, wobble, swell }).filter(([, v]) => v !== void 0));
    engine.current.set(options);
  }, [radius, zoom, refraction, dispersion, wobble, swell]);
  useImperativeHandle(ref, () => ({
    open: (target) => engine.current.open(target),
    reveal: (from) => engine.current.reveal(from),
    reset: () => engine.current.reset(),
    set: (o) => engine.current.set(o),
    close: () => engine.current.close(),
    kick: (s) => engine.current.kick(s),
    get state() {
      return engine.current ? engine.current.state : "idle";
    },
    get detail() {
      return layer;
    }
  }), [layer]);
  return /* @__PURE__ */ jsxs(Tag, { ref: box, className, style: { position: "relative", overflow: "hidden", ...style }, ...rest, children: [
    children,
    layer && createPortal(detail, layer)
  ] });
});
var BubbleLens_default = BubbleLens;
export {
  BubbleLens,
  BubbleLens_default as default
};
