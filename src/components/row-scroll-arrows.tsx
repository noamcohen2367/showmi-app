import type { RefObject } from 'react';
import type { FlatList } from 'react-native';

/**
 * Native: nothing. A finger scrolls the row; the arrows exist for a desktop
 * browser with a mouse, and live in `row-scroll-arrows.web.tsx`.
 */
export function RowScrollArrows(_props: { listRef: RefObject<FlatList<any> | null> }) {
  return null;
}
