import {
  getPolicyDocument,
  getPolicyReadingLayout,
  policyErrorMessage,
  type Policy,
} from '@repo/shared';
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { appThemeColors } from '~/constants/theme';
import { useAppTheme } from '~/providers/theme-provider';

export function PolicyPanel({
  title,
  policies,
  ai = false,
  loading,
  submitting,
  error,
  onRetry,
  onAccept,
  onBack,
  onHistory,
  backLabel,
  onSignOut,
}: {
  title: string;
  policies: Policy[];
  ai?: boolean;
  loading?: boolean;
  submitting?: boolean;
  error?: unknown;
  onRetry?: () => void;
  onAccept?: () => void;
  onBack: () => void;
  onHistory?: () => void;
  onSignOut?: () => void;
  backLabel?: string;
}) {
  const { resolvedTheme } = useAppTheme();
  const colors = appThemeColors[resolvedTheme];
  const dark = resolvedTheme === 'dark';
  const accent = colors.primary;
  const accentSurface = colors.surfaceElevated;
  const errorColor = dark ? '#fda4af' : '#9f1239';
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const hasContent =
    policies.length > 0 &&
    policies.every(({ type, version }) => getPolicyDocument(type, version));
  const hasSelection = policies.every(
    ({ type, version }) => selected[`${type}:${version}`],
  );

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        indicatorStyle={dark ? 'white' : 'black'}
      >
        <View style={styles.content}>
          <View style={styles.header}>
            <View
              style={[styles.headerIcon, { backgroundColor: accentSurface }]}
              accessible={false}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={23}
                color={accent}
              />
            </View>
            <Text
              accessibilityRole="header"
              style={[styles.title, { color: colors.foreground }]}
            >
              {title}
            </Text>
          </View>
          {policies.map(({ type, version }) => {
            const document = getPolicyDocument(type, version);
            const layout = document && getPolicyReadingLayout(document);
            const key = `${type}:${version}`;
            return (
              <View
                key={key}
                style={[
                  styles.document,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  accessibilityRole="header"
                  style={[
                    ai ? styles.heading : styles.documentTitle,
                    { color: colors.foreground },
                  ]}
                >
                  {document?.title ?? 'Tài liệu chính sách'} · {version}
                </Text>
                {layout ? (
                  <>
                    {layout.metadata.length > 0 && (
                      <View style={styles.metadata}>
                        {layout.metadata.map(({ label, value }) => (
                          <View
                            key={label}
                            style={[
                              styles.field,
                              { backgroundColor: colors.background },
                            ]}
                          >
                            <Text
                              style={[
                                styles.label,
                                { color: colors.foreground },
                              ]}
                            >
                              {label}
                            </Text>
                            <Text
                              style={[
                                styles.metaValue,
                                { color: colors.foreground },
                              ]}
                            >
                              {value}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}
                    <View style={styles.sections}>
                      {layout.sections.map(
                        ({ heading, text, urgent, intro }) => (
                          <View
                            key={text}
                            style={[
                              styles.section,
                              ai && heading && styles.callout,
                              ai &&
                                heading && {
                                  backgroundColor: colors.background,
                                  borderColor: colors.border,
                                },
                              urgent && {
                                backgroundColor: dark ? '#fbbf240d' : '#f59e0b0d',
                                borderColor: dark ? '#fbbf2440' : '#d9770640',
                              },
                            ]}
                          >
                            {heading && (
                              <Text
                                accessibilityRole="header"
                                style={[
                                  styles.heading,
                                  { color: colors.foreground },
                                ]}
                              >
                                {heading}
                              </Text>
                            )}
                            <Text
                              style={[
                                styles.paragraph,
                                intro && styles.heading,
                                { color: colors.foreground },
                              ]}
                            >
                              {text}
                            </Text>
                          </View>
                        ),
                      )}
                    </View>
                  </>
                ) : (
                  <Text
                    accessibilityRole="alert"
                    style={{ color: errorColor }}
                  >
                    Không tải được tài liệu phiên bản {version}.
                  </Text>
                )}
              </View>
            );
          })}
          {loading && (
            <Text
              accessibilityLiveRegion="polite"
              style={{ color: colors.foreground }}
            >
              Đang kiểm tra trạng thái xác nhận…
            </Text>
          )}
          <View
            style={[
              styles.footer,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {onAccept &&
              !ai &&
              policies.map(({ type, version }) => {
                const document = getPolicyDocument(type, version);
                if (!document) return null;
                const key = `${type}:${version}`;
                const checked = selected[key] ?? false;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="checkbox"
                    accessibilityState={{
                      checked,
                      disabled: loading || submitting,
                    }}
                    disabled={loading || submitting}
                    style={[
                      styles.checkbox,
                      {
                        backgroundColor: checked
                          ? accentSurface
                          : colors.background,
                        borderColor: checked ? accent : colors.border,
                      },
                    ]}
                    onPress={() =>
                      setSelected((previous) => ({
                        ...previous,
                        [key]: !checked,
                      }))
                    }
                  >
                    <Text
                      style={[
                        styles.checkmark,
                        { borderColor: accent, color: accent },
                      ]}
                    >
                      {checked ? '✓' : ''}
                    </Text>
                    <Text
                      style={[
                        styles.checkboxLabel,
                        { color: colors.foreground },
                      ]}
                    >
                      Tôi đồng ý với {document.title}.
                    </Text>
                  </Pressable>
                );
              })}
            {!!error && (
              <Text
                accessibilityRole="alert"
                style={{ color: errorColor }}
              >
                {policyErrorMessage(error)}
              </Text>
            )}
            {onAccept && (
              <PolicyButton
                primary
                disabled={
                  loading || submitting || !hasContent || (!ai && !hasSelection)
                }
                onPress={onAccept}
                label={
                  submitting
                    ? 'Đang xác nhận…'
                    : ai
                      ? 'Tôi đã đọc và đồng ý tiếp tục'
                      : 'Đồng ý và tiếp tục'
                }
              />
            )}
            <View style={styles.secondaryActions}>
              {!!error && onRetry && (
                <PolicyButton
                  disabled={loading || submitting}
                  onPress={onRetry}
                  label="Thử lại"
                />
              )}
              {onHistory && (
                <PolicyButton onPress={onHistory} label="Xem và xóa lịch sử" />
              )}
              {onSignOut && (
                <PolicyButton onPress={onSignOut} label="Đăng xuất" />
              )}
              <PolicyButton
                onPress={onBack}
                label={backLabel ?? (ai ? 'Quay lại' : 'Đăng xuất')}
              />
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function PolicyButton({
  label,
  onPress,
  disabled,
  primary,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  const { resolvedTheme } = useAppTheme();
  const colors = appThemeColors[resolvedTheme];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        !primary && styles.secondaryButton,
        {
          backgroundColor:
            primary && !disabled ? colors.primary : colors.surfaceElevated,
          borderColor: colors.border,
        },
      ]}
    >
      <Text
        style={[
          styles.heading,
          styles.buttonLabel,
          {
            color:
              primary && !disabled ? colors.primaryForeground : colors.foreground,
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingVertical: 20 },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: 18 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, fontSize: 24, fontWeight: '700' },
  document: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 18 },
  documentTitle: { fontSize: 20, fontWeight: '700' },
  metadata: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  field: { flexGrow: 1, flexBasis: 145, borderRadius: 12, padding: 12, gap: 4 },
  label: { fontSize: 14, fontWeight: '700' },
  metaValue: { fontSize: 14, lineHeight: 20 },
  sections: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: 15 },
  section: { gap: 5 },
  callout: { borderWidth: 1, borderRadius: 14, padding: 13 },
  heading: { fontSize: 16, fontWeight: '600' },
  paragraph: { fontSize: 15, lineHeight: 26 },
  footer: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 12 },
  secondaryActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  secondaryButton: { flexGrow: 1 },
  buttonLabel: { textAlign: 'center' },
  button: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  checkbox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    padding: 12,
    borderWidth: 1,
    borderRadius: 12,
  },
  checkboxLabel: { flex: 1, fontSize: 15 },
  checkmark: {
    width: 22,
    height: 22,
    borderWidth: 1,
    borderRadius: 4,
    textAlign: 'center',
  },
});
