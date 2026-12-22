import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { toast } from 'sonner-native';

import { useTheme } from '../../src/utils/theme';
import { fontFamilyNames } from '../../src/utils/typography';
import { Haptics } from '../../src/utils/haptics';
import { SegmentedControl } from '../../src/components/SegmentedControl';
import { CloseIcon, CheckIcon, AlertTriangleIcon } from '../../src/components/icons';
import { useAttendanceStore } from '../../src/store/useAttendanceStore';

type FeedbackType = 'bug' | 'feature' | 'general';

const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
const WEB3FORMS_ACCESS_KEY = '0ee781a2-457d-4a75-9904-8d51f66ba3f8';
const SUPPORT_EMAIL = 'algomancerx@gmail.com';

const BUG_AREAS = ['Home', 'Planner', 'Stats', 'Widget', 'Reminders', 'Other'] as const;
type BugArea = (typeof BUG_AREAS)[number];

export default function FeedbackModal() {
  const router = useRouter();
  const { colors, isDark } = useTheme();

  const isPro = useAttendanceStore((s) => s.isPro);
  const themePreference = useAttendanceStore((s) => s.settings.theme);

  const [feedbackType, setFeedbackType] = useState<FeedbackType>('bug');
  const [bugArea, setBugArea] = useState<BugArea>('Home');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [replyContact, setReplyContact] = useState('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const diagnosticSummary = useMemo(() => {
    const version = Constants.expoConfig?.version ?? '1.0.0';
    const build =
      Platform.OS === 'android'
        ? Constants.expoConfig?.android?.versionCode ?? 1
        : Constants.expoConfig?.ios?.buildNumber ?? '1';
    const planLabel = isPro ? 'Pro' : 'Free';
    return `Bound v${version} (${build}) · ${Platform.OS} ${Platform.Version} · ${themePreference} · ${planLabel}`;
  }, [isPro, themePreference]);

  const canSubmit = useMemo(() => {
    if (isSubmitting) return false;
    if (feedbackType === 'feature') {
      return title.trim().length > 0;
    }
    return message.trim().length > 0;
  }, [feedbackType, isSubmitting, message, title]);

  const buildSubjectAndBody = () => {
    const typeLabel =
      feedbackType === 'bug'
        ? 'Bug Report'
        : feedbackType === 'feature'
          ? 'Feature Request'
          : 'General Feedback';

    const rawHeadline =
      feedbackType === 'feature' ? title.trim() : message.trim().split('\n')[0];
    const shortHeadline =
      rawHeadline.length > 60 ? `${rawHeadline.slice(0, 57)}...` : rawHeadline;

    const subject = `[Bound ${typeLabel}] ${shortHeadline || 'New submission'}`;

    const lines: string[] = [`Type: ${typeLabel}`];
    if (feedbackType === 'bug') {
      lines.push(`Area: ${bugArea}`);
      lines.push('');
      lines.push(message.trim());
    } else if (feedbackType === 'feature') {
      lines.push(`Idea: ${title.trim()}`);
      if (message.trim()) {
        lines.push('');
        lines.push(`Why it helps:\n${message.trim()}`);
      }
    } else {
      lines.push('');
      lines.push(message.trim());
    }

    if (replyContact.trim()) {
      lines.push('');
      lines.push(`Reply contact: ${replyContact.trim()}`);
    }

    if (includeDiagnostics) {
      lines.push('');
      lines.push(`Diagnostics: ${diagnosticSummary}`);
    }

    return { subject, body: lines.join('\n') };
  };

  const handleFallbackEmail = async () => {
    const { subject, body } = buildSubjectAndBody();
    const mailtoUrl = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    try {
      await Linking.openURL(mailtoUrl);
    } catch {
      toast.error(`Could not open mail app. Email ${SUPPORT_EMAIL}`);
    }
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitError(null);
    setIsSubmitting(true);

    const { subject, body } = buildSubjectAndBody();

    try {
      const response = await fetch(WEB3FORMS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          access_key: WEB3FORMS_ACCESS_KEY,
          subject,
          from_name: 'Bound App Feedback',
          ...(replyContact.trim() ? { replyto: replyContact.trim() } : {}),
          feedback_type: feedbackType,
          ...(feedbackType === 'bug' ? { area: bugArea } : {}),
          message: body,
        }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        throw new Error(data?.message || 'Submission failed');
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success('Feedback sent — thank you!');
      router.back();
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setSubmitError(
        'Could not send right now. Check your connection or send via your email app.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputStyle = {
    backgroundColor: colors.card,
    borderColor: colors.divider,
    color: colors.text,
    fontFamily: fontFamilyNames.regular,
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View
          style={{
            borderBottomColor: colors.divider,
            borderBottomWidth: StyleSheet.hairlineWidth,
          }}
          className="flex-row items-center justify-between px-5 py-3.5"
        >
          <View className="flex-1 pr-3">
            <Text
              style={{ fontFamily: fontFamilyNames.bold, color: colors.text }}
              className="text-lg"
            >
              Send Feedback
            </Text>
            <Text
              style={{ fontFamily: fontFamilyNames.regular, color: colors.textMuted }}
              className="text-xs mt-0.5"
            >
              Goes straight to the developer
            </Text>
          </View>
          <TouchableOpacity
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Close feedback"
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}
            style={{
              backgroundColor: colors.glassBg,
              borderRadius: 18,
              borderCurve: 'continuous',
            }}
            className="w-9 h-9 items-center justify-center"
          >
            <CloseIcon size={16} color={colors.textSecondary} strokeWidth={2.4} />
          </TouchableOpacity>
        </View>

        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 32 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Mode Switcher */}
          <SegmentedControl
            options={[
              { label: 'Bug', value: 'bug' },
              { label: 'Feature', value: 'feature' },
              { label: 'General', value: 'general' },
            ]}
            selectedValue={feedbackType}
            onSelect={(val: FeedbackType) => {
              setFeedbackType(val);
              setSubmitError(null);
            }}
            containerClass="relative flex-row p-1 mb-5"
          />

          {/* Bug Area Chips */}
          {feedbackType === 'bug' && (
            <View className="mb-4">
              <Text
                style={{ fontFamily: fontFamilyNames.semiBold, color: colors.text }}
                className="text-xs uppercase tracking-wider mb-2"
              >
                Area affected
              </Text>
              <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                {BUG_AREAS.map((area) => {
                  const selected = bugArea === area;
                  return (
                    <TouchableOpacity
                      key={area}
                      activeOpacity={0.75}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setBugArea(area);
                      }}
                      style={{
                        borderRadius: 999,
                        borderCurve: 'continuous',
                        paddingHorizontal: 14,
                        paddingVertical: 7,
                        backgroundColor: selected
                          ? isDark
                            ? 'rgba(61, 220, 132, 0.16)'
                            : 'rgba(13, 138, 51, 0.12)'
                          : colors.card,
                        borderWidth: 1,
                        borderColor: selected
                          ? isDark
                            ? 'rgba(61, 220, 132, 0.45)'
                            : 'rgba(13, 138, 51, 0.35)'
                          : colors.divider,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: selected
                            ? fontFamilyNames.semiBold
                            : fontFamilyNames.medium,
                          color: selected
                            ? isDark
                              ? '#3DDC84'
                              : '#0D8A33'
                            : colors.textSecondary,
                        }}
                        className="text-xs"
                      >
                        {area}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* Feature 1-line idea */}
          {feedbackType === 'feature' && (
            <View className="mb-4">
              <Text
                style={{ fontFamily: fontFamilyNames.semiBold, color: colors.text }}
                className="text-xs uppercase tracking-wider mb-2"
              >
                Feature idea *
              </Text>
              <TextInput
                value={title}
                onChangeText={(text) => {
                  setTitle(text);
                  if (submitError) setSubmitError(null);
                }}
                placeholder="e.g., Export semester report as PDF"
                placeholderTextColor={colors.textMuted}
                maxLength={140}
                returnKeyType="next"
                style={[inputStyle, styles.singleLineInput]}
              />
            </View>
          )}

          {/* Main Description / Message */}
          <View className="mb-4">
            <Text
              style={{ fontFamily: fontFamilyNames.semiBold, color: colors.text }}
              className="text-xs uppercase tracking-wider mb-2"
            >
              {feedbackType === 'bug'
                ? 'What happened? *'
                : feedbackType === 'feature'
                  ? 'Why does this help? (optional)'
                  : 'Message *'}
            </Text>
            <TextInput
              value={message}
              onChangeText={(text) => {
                setMessage(text);
                if (submitError) setSubmitError(null);
              }}
              placeholder={
                feedbackType === 'bug'
                  ? 'Describe what went wrong and how to reproduce it...'
                  : feedbackType === 'feature'
                    ? 'Tell us how you would use this...'
                    : 'Questions, praise, or anything else on your mind...'
              }
              placeholderTextColor={colors.textMuted}
              multiline
              textAlignVertical="top"
              maxLength={2000}
              style={[inputStyle, styles.multiLineInput]}
            />
          </View>

          {/* Optional Reply Contact */}
          <View className="mb-5">
            <Text
              style={{ fontFamily: fontFamilyNames.semiBold, color: colors.text }}
              className="text-xs uppercase tracking-wider mb-2"
            >
              Reply email or handle (optional)
            </Text>
            <TextInput
              value={replyContact}
              onChangeText={setReplyContact}
              placeholder="Only needed if you'd like a reply"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              maxLength={120}
              style={[inputStyle, styles.singleLineInput]}
            />
          </View>

          {/* Transparent Diagnostics Toggle */}
          <View
            style={{
              backgroundColor: colors.card,
              borderColor: colors.divider,
              borderWidth: 1,
              borderRadius: 16,
              borderCurve: 'continuous',
            }}
            className="p-4 mb-5"
          >
            <View className="flex-row items-center justify-between">
              <View className="flex-1 pr-3">
                <Text
                  style={{ fontFamily: fontFamilyNames.semiBold, color: colors.text }}
                  className="text-sm"
                >
                  Include app &amp; device info
                </Text>
                <Text
                  style={{ fontFamily: fontFamilyNames.regular, color: colors.textMuted }}
                  className="text-xs mt-0.5"
                >
                  No subjects, timetables, or attendance logs are included.
                </Text>
              </View>
              <Switch
                value={includeDiagnostics}
                onValueChange={(val) => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setIncludeDiagnostics(val);
                }}
                trackColor={{
                  false: colors.divider,
                  true: isDark ? '#3DDC84' : '#0D8A33',
                }}
                thumbColor="#FFFFFF"
              />
            </View>

            {includeDiagnostics && (
              <View
                style={{
                  backgroundColor: colors.canvas,
                  borderRadius: 10,
                  borderCurve: 'continuous',
                }}
                className="px-3 py-2 mt-3"
              >
                <Text
                  style={{ fontFamily: fontFamilyNames.regular, color: colors.textSecondary }}
                  className="text-[11px]"
                >
                  {diagnosticSummary}
                </Text>
              </View>
            )}
          </View>

          {/* Error + Mailto Fallback */}
          {submitError && (
            <View
              style={{
                backgroundColor: isDark
                  ? 'rgba(255, 107, 107, 0.12)'
                  : 'rgba(220, 38, 38, 0.08)',
                borderColor: isDark
                  ? 'rgba(255, 107, 107, 0.35)'
                  : 'rgba(220, 38, 38, 0.25)',
                borderWidth: 1,
                borderRadius: 14,
                borderCurve: 'continuous',
              }}
              className="p-3.5 mb-4"
            >
              <View className="flex-row items-start" style={{ gap: 8 }}>
                <AlertTriangleIcon
                  size={16}
                  color={isDark ? '#FF6B6B' : '#DC2626'}
                />
                <Text
                  style={{
                    fontFamily: fontFamilyNames.medium,
                    color: isDark ? '#FCA5A5' : '#991B1B',
                    flex: 1,
                  }}
                  className="text-xs leading-4"
                >
                  {submitError}
                </Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={handleFallbackEmail}
                style={{
                  borderRadius: 10,
                  borderCurve: 'continuous',
                  backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                }}
                className="mt-3 py-2 px-3 items-center"
              >
                <Text
                  style={{ fontFamily: fontFamilyNames.semiBold, color: colors.text }}
                  className="text-xs"
                >
                  Send via Email App Instead
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Submit Button */}
          <TouchableOpacity
            activeOpacity={0.82}
            disabled={!canSubmit}
            onPress={handleSubmit}
            style={{
              borderRadius: 16,
              borderCurve: 'continuous',
              backgroundColor: canSubmit
                ? isDark
                  ? '#3DDC84'
                  : '#0D8A33'
                : colors.divider,
              opacity: canSubmit ? 1 : 0.6,
            }}
            className="py-3.5 px-5 flex-row items-center justify-center"
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color={isDark ? '#0B0F0D' : '#FFFFFF'} />
            ) : (
              <>
                <CheckIcon
                  size={16}
                  color={isDark ? '#0B0F0D' : '#FFFFFF'}
                  strokeWidth={2.5}
                />
                <Text
                  style={{
                    fontFamily: fontFamilyNames.bold,
                    color: isDark ? '#0B0F0D' : '#FFFFFF',
                  }}
                  className="text-sm ml-2"
                >
                  Send Feedback
                </Text>
              </>
            )}
          </TouchableOpacity>

          <Text
            style={{
              fontFamily: fontFamilyNames.regular,
              color: colors.textMuted,
              textAlign: 'center',
            }}
            className="text-[11px] mt-2.5 leading-4"
          >
            Submissions are sent via Web3Forms to the developer only.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  singleLineInput: {
    borderWidth: 1,
    borderRadius: 14,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  multiLineInput: {
    borderWidth: 1,
    borderRadius: 14,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    minHeight: 130,
  },
});
