import { FirstServe } from '@/components/rally/FirstServe';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState, type ComponentProps, type PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Icon, IconButton, Text, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Wordmark } from '@/components/CourtPrint';
import { MotionButton as Button, MotionPressable, Reveal } from '@/components/Motion';
import { fontFamily, radius } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';

export function PrimaryButton(props: ComponentProps<typeof Button>) {
  return <Button mode="contained" style={styles.button} contentStyle={styles.touch} {...props} />;
}

export function Welcome({ onLogin, onRegister, onGuest }: {
  onLogin: () => void; onRegister: () => void; onGuest: () => void;
}) {
  const { column, contentWidth, effectiveContentWidth, height, compact } = usePageLayout({ inset: 22 });
  const { colors, dark } = useTheme();

  const titleSize = Math.min(38, Math.max(26, effectiveContentWidth / 9.5));
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={dark ? 'light' : 'dark'} />
      <ScrollView showsVerticalScrollIndicator={false}
        contentContainerStyle={[column, styles.coverContent]}>
        <FirstServe width={contentWidth} height={Math.max(220, Math.min(height * 0.47, contentWidth * 1.13))} />
        <Reveal style={styles.welcomeCopy} order={2}>
          <Text accessibilityRole="header" style={{ fontFamily: fontFamily.semibold, fontSize: titleSize,
            lineHeight: Math.ceil(titleSize * 1.22), letterSpacing: -1.25, color: colors.onBackground }}>
            Chơi cầu lông,{'\n'}<Text style={{ fontFamily: fontFamily.editorial, color: colors.primary }}>không chờ đợi.</Text>
          </Text>
          <Text style={[styles.subtitle, { color: colors.onSurfaceVariant }]}>Đặt sân dễ dàng, tận hưởng từng trận cầu.</Text>
        </Reveal>
        <Reveal order={3} style={{ gap: 6, paddingTop: height > 750 ? 12 : 4 }}>
          <View style={[styles.welcomeActions, compact && { flexDirection: 'column' }]}>
            <Button mode="contained" onPress={onLogin} style={[styles.button, !compact && styles.flex]}
              contentStyle={styles.touch}>Đăng nhập</Button>
            <Button mode="outlined" textColor={colors.onBackground} onPress={onRegister}
              style={[styles.button, !compact && styles.flex, { borderColor: colors.outline }]}
              contentStyle={styles.touch}>Tạo tài khoản</Button>
          </View>
          <MotionPressable accessibilityRole="button" onPress={onGuest} style={styles.guestTouch}>
            <Text style={[styles.guestLabel, { color: colors.onSurfaceVariant }]}>Tiếp tục với tư cách khách</Text>
            <Icon source="arrow-right" color={colors.primary} size={18} />
          </MotionPressable>
        </Reveal>
      </ScrollView>
    </SafeAreaView>
  );
}

type PageProps = PropsWithChildren<{
  title: string; subtitle: string; onBack: () => void; backLabel?: string; progress?: [number, number];
}>;

export function AuthPage({ title, subtitle, onBack, backLabel, progress, children }: PageProps) {
  const { column, gap } = usePageLayout({ inset: 24, spacing: 22 });
  const { colors, dark } = useTheme();
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={dark ? 'light' : 'dark'} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[column, styles.form, { gap }]}>
          <View style={styles.topBar}>
            <IconButton icon="arrow-left" size={23} iconColor={colors.onSurface} containerColor={colors.surfaceVariant}
              style={styles.back} onPress={onBack} accessibilityLabel={backLabel ?? 'Quay lại đăng nhập'} />
            <Wordmark width={96} />
          </View>
          <Reveal style={styles.header}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.onSurface }]}>{title}</Text>
            <Text style={[styles.subtitle, { color: colors.onSurfaceVariant }]}>{subtitle}</Text>
          </Reveal>
          <Reveal order={1} style={{ gap: Math.min(16, gap) }}>
            {progress && (
              <View style={styles.progress}>
                <Text style={[styles.step, { color: colors.primary }]}>Bước {progress[0]} / {progress[1]}</Text>
                {Array.from({ length: progress[1] }, (_, i) => (
                  <View key={i} style={[styles.segment, {
                    backgroundColor: i < progress[0] ? colors.primary : colors.outlineVariant,
                  }]} />
                ))}
              </View>
            )}
            {children}
          </Reveal>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type FieldProps = {
  label: string; value: string; onChangeText: (value: string) => void;
  email?: boolean; secure?: boolean; newPassword?: boolean;
};

export function Field({ label, value, onChangeText, email, secure, newPassword }: FieldProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.onSurface }]}>{label}</Text>
      <View style={[styles.frame, {
        backgroundColor: focused ? colors.surface : colors.surfaceVariant,
        borderColor: focused ? colors.primary : colors.outlineVariant,
      }]}>
        <Icon source={email ? 'email-outline' : 'lock-outline'}
          size={20} color={focused ? colors.primary : colors.onSurfaceVariant} />
        <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText}
          secureTextEntry={secure && !visible} selectionColor={colors.primary}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          keyboardType={email ? 'email-address' : 'default'}
          autoCapitalize="none" autoCorrect={false}
          autoComplete={email ? 'email' : newPassword ? 'new-password' : 'password'}
          textContentType={email ? 'emailAddress' : newPassword ? 'newPassword' : 'password'}
          style={[styles.input, { color: colors.onSurface }]} />
        {secure && <IconButton icon={visible ? 'eye-off-outline' : 'eye-outline'}
          accessibilityLabel={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} size={20} style={{ margin: 0, width: 48, height: 48 }}
          onPress={() => setVisible(!visible)} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { gap: 6, paddingTop: 12 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  back: { margin: 0, height: 48, width: 48 },
  title: { fontFamily: fontFamily.editorial, fontSize: 30, lineHeight: 40, letterSpacing: -1 },
  subtitle: { fontSize: 15, lineHeight: 23 },
  form: { flexGrow: 1, paddingTop: 10, paddingBottom: 26 },
  field: { gap: 8 },
  label: { fontFamily: fontFamily.semibold, fontSize: 14 },
  frame: { minHeight: 54, paddingLeft: 16, paddingRight: 4, flexDirection: 'row',
    alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: radius.control },
  input: { flex: 1, minWidth: 0, minHeight: 52, fontFamily: fontFamily.regular, fontSize: 16 },
  progress: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  step: { fontFamily: fontFamily.semibold, fontSize: 13, marginRight: 4 },
  segment: { flex: 1, height: 4, borderRadius: 2 },
  button: { borderRadius: radius.control },
  touch: { minHeight: 56 },
  coverContent: { flexGrow: 1, justifyContent: 'space-between', paddingTop: 6, paddingBottom: 8, gap: 14 },
  welcomeCopy: { gap: 10 },
  welcomeActions: { flexDirection: 'row', gap: 10 },
  guestTouch: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 8, gap: 8 },
  guestLabel: { flexShrink: 1, textAlign: 'center', fontFamily: fontFamily.semibold, fontSize: 14 },
});
