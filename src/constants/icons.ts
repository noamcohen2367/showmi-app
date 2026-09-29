import type Ionicons from '@expo/vector-icons/Ionicons';
import { I18nManager } from 'react-native';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

/**
 * Chevrons named for what they *mean*, not for which way they point.
 *
 * A back arrow points the way the text came from, so under a right-to-left
 * layout it points right — which means every call site was writing
 * `name="chevron-forward"` and a comment explaining that it meant back.
 * Ten of them, each one an invitation to get it backwards, and each one
 * silently wrong if the app ever ran left-to-right.
 *
 * Unlike layout props, an icon glyph is not mirrored for you: `I18nManager`
 * flips `left`/`right` in styles, but a font glyph is just a character and
 * nothing rewrites it. So the mirroring has to be decided somewhere, and
 * once is better than ten times.
 *
 * Resolved at module load. `I18nManager.isRTL` cannot change without an app
 * restart — `index.js` explains why — so there is nothing to react to.
 */
export const BackChevron: IoniconName = I18nManager.isRTL ? 'chevron-forward' : 'chevron-back';

/** Deeper into a row, or on to the next thing. The opposite of `BackChevron`. */
export const ForwardChevron: IoniconName = I18nManager.isRTL ? 'chevron-back' : 'chevron-forward';
