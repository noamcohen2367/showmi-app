import { SaveButton } from './save-button';

/**
 * Android and web fallback for `native-save-button.ios.tsx`.
 *
 * There is no SwiftUI here, and `@expo/ui`'s Jetpack Compose side has no
 * equivalent worth the bridge for one icon — so this is the ordinary
 * `SaveButton` the rest of the app already uses, in its on-artwork variant.
 */
export function NativeSaveButton({ showId, showName }: { showId: string; showName: string }) {
  return <SaveButton showId={showId} showName={showName} onImage size={20} />;
}
