import { StyleSheet } from 'react-native';
import { fontFamilyNames } from '../../utils/typography';

export interface PreviewCourse {
  id: string;
  code: string;
  name: string;
  days: string;
  color: string;
  classes: string;
  pct: string;
  statusText: string;
}

export const TOTAL_ONBOARDING_STEPS = 4;

export const PREVIEW_COURSES: PreviewCourse[] = [
  {
    id: 'PHY101',
    code: 'PHY101',
    name: 'Physics',
    days: 'MON · WED · FRI',
    color: '#1E9BFF',
    classes: '+4 Classes',
    pct: '86%',
    statusText: 'SAFE',
  },
  {
    id: 'CS201',
    code: 'CS201',
    name: 'Data Structures',
    days: 'TUE · THU',
    color: '#A25CF2',
    classes: '+2 Classes',
    pct: '79%',
    statusText: 'SAFE',
  },
  {
    id: 'MAT102',
    code: 'MAT102',
    name: 'Calculus',
    days: 'MON · THU · FRI',
    color: '#FF8A1F',
    classes: '+5 Classes',
    pct: '91%',
    statusText: 'SAFE',
  },
];

export const PRESET_TIERS = [
  { pct: 70, label: 'Flexible' },
  { pct: 75, label: 'Standard' },
  { pct: 80, label: 'Strict' },
  { pct: 85, label: 'Honors' },
] as const;

export function getRequirementLabel(pct: number): string {
  if (pct < 75) return 'Flexible attendance requirement';
  if (pct < 80) return 'Standard attendance requirement';
  if (pct < 85) return 'Strict attendance requirement';
  return 'Honors attendance requirement';
}

export const onboardingStyles = StyleSheet.create({
  cardShadow: {
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  ctaShadow: {
    shadowColor: '#00BF63',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 4,
  },
  circularButton: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  presetCardShadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 1.5,
  },
  sfText: {
    fontFamily: fontFamilyNames.regular,
  },
  editorialTitle: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '900',
    letterSpacing: -0.7,
    fontFamily: fontFamilyNames.extraBold,
    textAlign: 'left',
  },
  editorialSubtitle: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '500',
    fontFamily: fontFamilyNames.medium,
    textAlign: 'left',
  },
  medium: {
    fontFamily: fontFamilyNames.medium,
  },
  semiBold: {
    fontFamily: fontFamilyNames.semiBold,
  },
  bold: {
    fontFamily: fontFamilyNames.bold,
  },
  extraBold: {
    fontFamily: fontFamilyNames.extraBold,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
