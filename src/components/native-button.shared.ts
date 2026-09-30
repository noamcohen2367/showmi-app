import type { SFSymbol } from 'sf-symbols-typescript';

/**
 * The contract both implementations answer to.
 *
 * In its own file so the iOS and fallback versions cannot drift apart: a
 * prop added to one and not the other is a type error rather than a
 * platform-specific surprise found on a device.
 */
export type NativeButtonProps = {
  /** Text on the button. Omit for an icon-only button. */
  label?: string;
  /** SF Symbol name. Used as the icon; ignored when `label` is set. */
  systemImage?: SFSymbol;
  /**
   * `icon` — a bare circular symbol, for chrome like the bell or the gear.
   * `chip` — a labelled pill that opens something.
   * `prominent` — the one filled call to action on a screen.
   */
  variant?: 'icon' | 'chip' | 'prominent';
  /** Symbol and label colour. Defaults to the theme's text colour. */
  tintColor?: string;
  /**
   * How much room the button gives its own label.
   *
   * `large` is the platform's own roomier metrics rather than a padding
   * number, for a reason worth knowing: `.padding()` on a SwiftUI button
   * pads *outside* the background its style draws, so it would push the
   * pills apart without making any of them wider. `controlSize` is what
   * changes the space inside the glass.
   */
  size?: 'regular' | 'large';
  /**
   * Label size in points. SwiftUI's own default is 17.
   *
   * Set only where the button is the one thing on a bar and should read as
   * such. Everywhere else the platform's size is the right size.
   */
  fontSize?: number;
  /**
   * A symbol drawn beside the label, for a button that opens something.
   *
   * SwiftUI's `Label` places it before the text, which under a right-to-left
   * layout is the right-hand side — the same side the app's own chips put
   * their chevron on.
   */
  labelSymbol?: SFSymbol;
  width?: number;
  height?: number;
  onPress: () => void;
  /** Defaults to `label`; required when there isn't one. */
  accessibilityLabel?: string;
  accessibilityState?: { selected?: boolean; disabled?: boolean };
};
