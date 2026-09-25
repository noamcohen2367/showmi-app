import { Colors } from '@/constants/theme';

/**
 * The app's colours.
 *
 * There is one palette — dark — so this no longer reads the system colour
 * scheme and no longer picks between two objects. It stays a function, and
 * stays called from render, because every screen calls it and because a
 * future theme *choice* (a user setting, not an OS one) would land here
 * without touching any of them.
 */
export function useTheme() {
  return Colors;
}
