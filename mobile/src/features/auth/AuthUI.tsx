import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState, type ComponentProps, type PropsWithChildren } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Icon, IconButton, Text, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MotionButton as Button, MotionPressable, Reveal } from '@/components/Motion';
import { fontFamily, lime } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';

const coverInk = '#0C1311';

export function PrimaryButton(props: ComponentProps<typeof Button>) {
  return <Button mode="contained" style={styles.button} contentStyle={styles.touch} {...props} />;
}

export function Welcome({ onLogin, onRegister, onGuest }: {
  onLogin: () => void; onRegister: () => void; onGuest: () => void;
}) {
  const { column, compact } = usePageLayout({ inset: 32, spacing: 18 });
  return (
    <View style={styles.cover}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="light" />
      <Image accessible={false} resizeMode="cover" style={[StyleSheet.absoluteFill, styles.coverPhoto]}
        source={require('../../../assets/welcome-pen.jpg')} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.scrim]} />
      <SafeAreaView style={styles.flex}>
        <ScrollView bounces={false} contentContainerStyle={[column, styles.coverContent]}>
          <View style={styles.brand}>
            <View style={styles.mark}><Icon source="badminton" size={18} color={coverInk} /></View>
            <Text style={styles.wordmark}>SHUTTLE</Text>
          </View>
          <Reveal style={styles.welcomeCopy}>
            <Text accessibilityRole="header" style={[styles.welcomeTitle, compact && styles.compactTitle]}>
              Chơi cầu lông, không chờ đợi.
            </Text>
            <Text style={styles.welcomeSubtitle}>Đặt sân dễ dàng, tận hưởng từng trận cầu.</Text>
            <View style={styles.welcomeActions}>
              <Button mode="contained" buttonColor="#FFFFFF" textColor={coverInk} onPress={onLogin}
                style={styles.button} contentStyle={styles.touch}>Đăng nhập</Button>
              <Button mode="outlined" textColor="#FFFFFF" onPress={onRegister}
                style={[styles.button, styles.outline]} contentStyle={styles.touch}>Tạo tài khoản</Button>
              <MotionPressable accessibilityRole="button" onPress={onGuest} style={styles.guestTouch}>
                <Text style={styles.guestLabel}>Tiếp tục với tư cách khách</Text>
                <Icon source="arrow-right" color="#FFFFFF" size={16} />
              </MotionPressable>
            </View>
          </Reveal>
        </ScrollView>
      </SafeAreaView>
    </View>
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
          <IconButton icon="arrow-left" size={20} iconColor={colors.onSurface} containerColor={colors.surfaceVariant}
            style={styles.back} onPress={onBack} accessibilityLabel={backLabel ?? 'Quay lại đăng nhập'} />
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
  email?: boolean; secure?: boolean;
};

export function Field({ label, value, onChangeText, email, secure }: FieldProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.onSurfaceVariant }]}>{label}</Text>
      <View style={[styles.frame, {
        backgroundColor: colors.surfaceVariant,
        borderColor: focused ? colors.primary : colors.surfaceVariant,
      }]}>
        <Icon source={email ? 'email-outline' : 'lock-outline'}
          size={20} color={focused ? colors.primary : colors.onSurfaceVariant} />
        <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText}
          secureTextEntry={secure && !visible} selectionColor={colors.primary}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          keyboardType={email ? 'email-address' : 'default'}
          autoCapitalize="none" autoCorrect={false}
          autoComplete={email ? 'email' : 'password'}
          textContentType={email ? 'emailAddress' : 'password'}
          style={[styles.input, { color: colors.onSurface }]} />
        {secure && <IconButton icon={visible ? 'eye-off-outline' : 'eye-outline'}
          accessibilityLabel={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} size={20}
          onPress={() => setVisible(!visible)} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { gap: 8 },
  back: { margin: 0, alignSelf: 'flex-start' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  mark: { width: 34, height: 34, borderRadius: 9, backgroundColor: lime, alignItems: 'center', justifyContent: 'center' },
  wordmark: { color: '#FFFFFF', fontFamily: fontFamily.semibold, letterSpacing: 3, fontSize: 14 },
  title: { fontFamily: fontFamily.semibold, fontSize: 30, lineHeight: 38, letterSpacing: -0.8 },
  subtitle: { fontSize: 14, lineHeight: 21 },
  form: { flexGrow: 1, paddingTop: 10, paddingBottom: 26 },
  field: { gap: 8 },
  label: { fontFamily: fontFamily.medium, fontSize: 12 },
  frame: { minHeight: 54, paddingLeft: 16, paddingRight: 4, flexDirection: 'row',
    alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 14 },
  input: { flex: 1, minWidth: 0, minHeight: 52, fontFamily: fontFamily.regular, fontSize: 16 },
  progress: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  step: { fontFamily: fontFamily.semibold, fontSize: 12, marginRight: 4 },
  segment: { width: 22, height: 4, borderRadius: 2 },
  button: { borderRadius: 14 },
  touch: { minHeight: 52 },
  cover: { flex: 1, backgroundColor: coverInk },
  coverPhoto: { width: '100%', height: '100%' },
  scrim: { experimental_backgroundImage: 'linear-gradient(to bottom, #0C131122 0%, #0C131155 40%, #0C1311F2 78%)' },
  coverContent: { flexGrow: 1, justifyContent: 'space-between', paddingTop: 24, paddingBottom: 18, gap: 44 },
  welcomeCopy: { gap: 18 },
  welcomeTitle: { fontFamily: fontFamily.semibold, fontSize: 42, lineHeight: 50, letterSpacing: -1.5, color: '#FFFFFF' },
  compactTitle: { fontSize: 34, lineHeight: 41 },
  welcomeSubtitle: { fontSize: 14, lineHeight: 21, color: '#D9E3DE' },
  welcomeActions: { gap: 10, paddingTop: 8 },
  outline: { borderColor: '#A9B6B1' },
  guestTouch: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 8, gap: 8 },
  guestLabel: { flexShrink: 1, color: '#FFFFFF', textAlign: 'center', fontFamily: fontFamily.semibold, fontSize: 14 },
});
