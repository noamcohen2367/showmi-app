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
