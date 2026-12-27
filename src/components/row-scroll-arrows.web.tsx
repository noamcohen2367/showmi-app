import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react';
import { Pressable, StyleSheet, type FlatList } from 'react-native';

import { Colors, Spacing } from '@/constants/theme';

/** How much of the visible width one click moves the row. */
const PAGE = 0.8;
/** Slack so a sub-pixel resting offset still counts as "at the edge". */
const EDGE = 4;
const SIZE = 40;

/**
 * Previous/next buttons over a horizontal row, for a desktop browser.
 *
 * The rows hide their scrollbar, and a mouse wheel scrolls vertically, so
 * without these a mouse user saw the first four or five cards of a row and
 * had no way to reach the rest. Shown only where the pointer can hover —
 * a phone browser scrolls the row with a finger like the app does.
 *
 * The page is `dir="rtl"`, so the row starts at the right: `scrollLeft` is
 * 0 at the start and goes negative towards the end. "Next" therefore sits
 * on the left edge and scrolls left.
 */
export function RowScrollArrows({ listRef }: { listRef: RefObject<FlatList<any> | null> }) {
  // `false` while rendering the static HTML, so the build and the first
  // client render agree; the real value arrives right after hydration.
  const hoverPointer = useSyncExternalStore(subscribeHover, readHover, () => false);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  useEffect(() => {
    if (!hoverPointer) return;
    const node = scrollNode(listRef);
    if (!node) return;

    const update = () => {
      const travelled = Math.abs(node.scrollLeft);
      setCanPrev(travelled > EDGE);
      setCanNext(travelled + node.clientWidth < node.scrollWidth - EDGE);
    };
    update();
    node.addEventListener('scroll', update, { passive: true });
    // The row's content arrives after mount and changes with filters.
    const observer = new ResizeObserver(update);
    observer.observe(node);
    if (node.firstElementChild) observer.observe(node.firstElementChild);
    return () => {
      node.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, [hoverPointer, listRef]);

  if (!hoverPointer) return null;

  const scroll = (direction: 1 | -1) => {
    const node = scrollNode(listRef);
    if (!node) return;
    // +1 is "next", which under RTL is leftwards: a negative delta.
    node.scrollBy({
      left: -direction * node.clientWidth * PAGE,
      behavior: 'smooth',
    });
  };

  return (
    <>
      {canPrev ? (
        <Pressable
          onPress={() => scroll(-1)}
          accessibilityRole="button"
          accessibilityLabel="הקודם"
          style={({ hovered }) => [styles.button, styles.right, hovered && styles.hovered]}>
          <Ionicons name="chevron-forward" size={20} color={Colors.text} />
        </Pressable>
      ) : null}
      {canNext ? (
        <Pressable
          onPress={() => scroll(1)}
          accessibilityRole="button"
          accessibilityLabel="הבא"
          style={({ hovered }) => [styles.button, styles.left, hovered && styles.hovered]}>
          <Ionicons name="chevron-back" size={20} color={Colors.text} />
        </Pressable>
      ) : null}
    </>
  );
}

const HOVER_QUERY = '(hover: hover) and (pointer: fine)';

function subscribeHover(onChange: () => void) {
  const query = window.matchMedia(HOVER_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function readHover() {
  return window.matchMedia(HOVER_QUERY).matches;
}

function scrollNode(listRef: RefObject<FlatList<any> | null>): HTMLElement | null {
  const node = listRef.current?.getScrollableNode?.();
  return node instanceof HTMLElement ? node : null;
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    top: '50%',
    marginTop: -SIZE / 2,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    zIndex: 2,
  },
  hovered: {
    backgroundColor: Colors.backgroundSelected,
  },
  right: {
    right: Spacing.two,
  },
  left: {
    left: Spacing.two,
  },
});
