import { Redirect } from 'expo-router';

/**
 * Compatibility alias for `bound://today` deep links, redirecting to the root Today tab.
 */
export default function TodayDeepLinkRedirect() {
  return <Redirect href="/" />;
}
