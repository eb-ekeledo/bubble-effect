import type { ElementType, ForwardRefExoticComponent, HTMLAttributes, ReactNode, RefAttributes } from 'react';
import type { BubbleLensOptions, BubbleLensState, Rect } from './bubble-lens';

export interface BubbleLensProps extends Omit<BubbleLensOptions, 'follow' | 'bloom' | 'dive' | 'back' | 'rise'>, Omit<HTMLAttributes<HTMLElement>, 'children'> {
  /** What the lens shows: laid out like the children, with more in it. Its CSS can read var(--bl-zoom). */
  detail: ReactNode;
  children?: ReactNode;
  /** Element to render. Default 'div'. */
  as?: ElementType;
}

export interface BubbleLensHandle {
  open(target: Element | Rect): Promise<void>;
  /** The next screen grows out of this element (or point) in a bubble. */
  reveal(from: Element | { x: number; y: number }): Promise<void>;
  /** Drop the lens once you have swapped the next screen in. */
  reset(): void;
  /** Change options while it runs. Props do this too. */
  set(options: Partial<BubbleLensOptions>): void;
  close(): Promise<void>;
  kick(strength?: number): void;
  readonly state: BubbleLensState;
  /** The node the detail layer renders into, to find a target in it. */
  readonly detail: HTMLElement | null;
}

export declare const BubbleLens: ForwardRefExoticComponent<BubbleLensProps & RefAttributes<BubbleLensHandle>>;
export default BubbleLens;
