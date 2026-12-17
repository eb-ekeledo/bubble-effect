export interface BubbleLensOptions {
  /** Lens radius while hovering, px. Default 92. */
  radius?: number;
  /** Magnification while hovering. Default 2. */
  zoom?: number;
  /** How hard the rim bends; 0 is flat glass. Default 0.3. */
  refraction?: number;
  /** Rainbow split at the rim; 0 is none. Default 0.06. */
  dispersion?: number;
  /** Soap-film wobble; 0 is a rigid circle. Default 1. */
  wobble?: number;
  /** Follow the pointer while it is over the box. Default true. */
  hover?: boolean;
  /** Colour the rim samples past the box's edge. Defaults to the box's background. */
  fill?: string;
  /** Springs, if you want a different feel. */
  follow?: { stiffness: number; damping: number };
  bloom?: { stiffness: number; damping: number };
  dive?: { stiffness: number; damping: number };
  back?: { stiffness: number; damping: number };
  /** reveal(): the spring the bubble grows on. */
  rise?: { stiffness: number; damping: number };
  /** reveal(): how magnified the next screen is while the bubble is small. Default 1.3. */
  swell?: number;
  /** Called when a dive or a reveal lands, with the target. */
  onLand?: (target: Element | Rect) => void;
  /** Called when close() has shrunk the bubble away. */
  onBack?: (target: Element | Rect) => void;
}

export interface Rect { x: number; y: number; w: number; h: number }

export type BubbleLensState = 'idle' | 'hover' | 'opening' | 'open' | 'closing';

export declare class BubbleLens {
  /**
   * @param root   the box: position relative, overflow hidden, with its own background and radius
   * @param detail the layer shown inside the lens, laid out like the box (same size) with more in it.
   *               Leave it out to magnify a copy of the box.
   */
  constructor(root: HTMLElement, detail?: HTMLElement | null, options?: BubbleLensOptions);
  readonly state: BubbleLensState;
  readonly layer: HTMLElement;
  /** Swell from where the lens is and dive into a target (an element in the detail layer or the box, or a rect in box px). */
  open(target: Element | Rect): Promise<void>;
  /** Blow a bubble out of an element (its centre) or a point in box px, with the detail layer inside it, until it
   *  covers the box. Lands flat at 1:1. Use with hover: false; the detail layer is the next screen. */
  reveal(from: Element | { x: number; y: number }): Promise<void>;
  /** After a reveal lands and you have made the next screen the box's own content, drop the lens without a visible change. */
  reset(): void;
  /** Shrink back into the spot the dive (or the reveal) came from. */
  close(): Promise<void>;
  /** Change options while it runs, e.g. from sliders. */
  set(options: Partial<BubbleLensOptions>): this;
  /** Make the soap film wobble. */
  kick(strength?: number): void;
  destroy(): void;
}

export default BubbleLens;
