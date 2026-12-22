import { Linking } from 'react-native';
import { toast } from 'sonner-native';

export const LEGAL_URLS = {
  privacy: 'https://algomancerx.github.io/bound-legal/privacy.html',
  terms: 'https://algomancerx.github.io/bound-legal/terms.html',
  supportEmail: 'mailto:algomancerx@gmail.com',
} as const;

export type LegalDocKind = 'privacy' | 'terms';

/**
 * Opens the hosted legal document in the device browser with a clean offline fallback.
 */
export async function openLegalDocument(kind: LegalDocKind): Promise<void> {
  const url = kind === 'privacy' ? LEGAL_URLS.privacy : LEGAL_URLS.terms;
  const label = kind === 'privacy' ? 'Privacy Policy' : 'Terms of Service';

  try {
    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      throw new Error('Unsupported URL');
    }
    await Linking.openURL(url);
  } catch {
    toast.info(label, {
      description:
        kind === 'privacy'
          ? 'Attendance data stays local on-device. Optional feedback uses Web3Forms. Full policy: algomancerx.github.io/bound-legal/privacy.html'
          : 'Full terms: algomancerx.github.io/bound-legal/terms.html',
    });
  }
}
