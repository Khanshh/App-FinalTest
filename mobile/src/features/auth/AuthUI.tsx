import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState, type ComponentProps, type PropsWithChildren } from 'react';
import {
  Image, KeyboardAvoidingView,
  Platform, ScrollView, StyleSheet, TextInput, View,
} from 'react-native';
import { Icon, IconButton, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MotionButton as Button, Reveal, SlideUpSheet } from '@/components/Motion';
import { usePageLayout } from '@/theme/usePageLayout';

const forest = '#103E30';
const lime = '#D9EF86';
const paper = '#FAFBF7';
const green = '#176B50';

function Brand() {
  return <View style={s.brand}>
    <Icon source="badminton" size={24} color={lime} />
    <Text style={s.wordmark}>SHUTTLE</Text>
  </View>;
}

export function PrimaryButton(props: ComponentProps<typeof Button>) {
  return <Button mode="contained" buttonColor={green} style={s.button} contentStyle={s.touch} {...props} />;
}

export function Welcome({ onLogin, onRegister, onGuest }: {
  onLogin: () => void; onRegister: () => void; onGuest: () => void;
}) {
  const { column, contentWidth, height, gutter } = usePageLayout();
  return <View style={s.welcome}>
    <Stack.Screen options={{ headerShown: false }} />
    <StatusBar style="light" />
    <ScrollView contentContainerStyle={s.flexGrow} bounces={false}>
      <SafeAreaView edges={{ top: 'maximum', left: 'additive', right: 'additive' }} style={s.welcomeHero}>
        <View style={column}><Brand /></View>
        <View style={s.artwork}>
          <View style={[s.artworkFrame, { maxWidth: Math.min(contentWidth, height * 0.55) }]}>
            <Image accessible={false} resizeMode="contain" style={s.illustration}
              source={require('../../../assets/onboarding-court.png')} />
          </View>
        </View>
      </SafeAreaView>
      <SlideUpSheet>
        <SafeAreaView edges={{ bottom: 'maximum', left: 'additive', right: 'additive' }} style={s.sheet}>
          <View style={column}>
            <View style={s.welcomeAccent} />
            <Text accessibilityRole="header" style={s.welcomeTitle}>Sẵn sàng ra sân?</Text>
            <Text style={s.welcomeSubtitle}>Đặt sân dễ dàng, tận hưởng từng trận cầu.</Text>
            <View style={[s.welcomeActions, { marginTop: gutter }]}>
              <Button mode="contained" buttonColor="#17674F" textColor="white" onPress={onLogin}
                style={s.welcomeButton} contentStyle={s.welcomeTouch} labelStyle={s.actionLabel}>Đăng nhập</Button>
              <Button mode="outlined" textColor="#103C30" onPress={onRegister}
                style={[s.welcomeButton, s.outline]} contentStyle={s.welcomeTouch} labelStyle={s.actionLabel}>Tạo tài khoản</Button>
              <Button mode="text" textColor="#103C30" icon="arrow-right" onPress={onGuest}
                style={s.welcomeButton} contentStyle={s.guestTouch} labelStyle={s.actionLabel}>Tiếp tục với tư cách khách</Button>
            </View>
          </View>
        </SafeAreaView>
      </SlideUpSheet>
    </ScrollView>
  </View>;
}

type PageProps = PropsWithChildren<{
  title: string; subtitle: string; onBack: () => void; backLabel?: string; progress?: [number, number];
}>;

export function AuthPage({ title, subtitle, onBack, backLabel, progress, children }: PageProps) {
  const { column, gap, gutter } = usePageLayout();
  return <SafeAreaView style={s.page} edges={['bottom', 'left', 'right']}>
    <Stack.Screen options={{ headerShown: false }} />
    <StatusBar style="light" />
    <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.flexGrow}>
        <SafeAreaView edges={['top']} style={[s.header, { paddingBottom: gutter + 18 }]}>
          <View style={column}>
            <Reveal style={s.bar}>
              <IconButton icon="arrow-left" iconColor="#FFFFFF" style={s.back} onPress={onBack}
                accessibilityLabel={backLabel ?? 'Quay lại đăng nhập'} />
              <Brand />
            </Reveal>
            <Reveal order={1}>
              <View style={s.accent} />
              <Text accessibilityRole="header" style={s.title}>{title}</Text>
              <Text style={s.subtitle}>{subtitle}</Text>
            </Reveal>
          </View>
        </SafeAreaView>
        <View style={[s.form, { paddingVertical: gutter }]}>
          <Reveal order={2} style={column}>
            {progress && <View style={s.progress}>
              <Text style={s.step}>Bước {progress[0]} / {progress[1]}</Text>
              {Array.from({ length: progress[1] }, (_, i) =>
                <View key={i} style={[s.segment, i < progress[0] && s.done]} />)}
            </View>}
            <View style={{ gap }}>{children}</View>
          </Reveal>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

type FieldProps = {
  label: string; value: string; onChangeText: (value: string) => void;
  email?: boolean; secure?: boolean;
};

export function Field({ label, value, onChangeText, email, secure }: FieldProps) {
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  return <View style={s.field}>
    <Text style={s.label}>{label}</Text>
    <View style={[s.frame, focused && s.focus]}>
      <Icon source={email ? 'email-outline' : 'lock-outline'}
        size={20} color={focused ? green : '#60766A'} />
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText}
        secureTextEntry={secure && !visible} selectionColor={green}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        keyboardType={email ? 'email-address' : 'default'}
        autoCapitalize="none" autoCorrect={false}
        autoComplete={email ? 'email' : 'password'}
        textContentType={email ? 'emailAddress' : 'password'}
        style={s.input} />
      {secure && <IconButton icon={visible ? 'eye-off-outline' : 'eye-outline'}
        accessibilityLabel={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} size={20}
        onPress={() => setVisible(!visible)} />}
    </View>
  </View>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: paper },
  flex: { flex: 1 }, flexGrow: { flexGrow: 1 },
  header: { backgroundColor: forest },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: 8, marginBottom: 22 },
  back: { margin: 0, backgroundColor: '#275343' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wordmark: { color: 'white', fontWeight: '800', letterSpacing: 3, fontSize: 15 },
  accent: { width: 32, height: 4, backgroundColor: lime, borderRadius: 2, marginBottom: 12 },
  title: { fontSize: 32, lineHeight: 41, fontWeight: '700', color: 'white' },
  subtitle: { marginTop: 4, fontSize: 15, lineHeight: 22, color: '#D5E8DC' },
  form: { flexGrow: 1, marginTop: -18, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    backgroundColor: paper },
  field: { gap: 7 },
  label: { fontSize: 14, fontWeight: '600', color: forest },
  frame: { minHeight: 54, paddingLeft: 15, paddingRight: 4, flexDirection: 'row',
    alignItems: 'center', gap: 9, backgroundColor: 'white', borderWidth: 1,
    borderColor: '#BACBC0', borderRadius: 13 },
  focus: { borderColor: green, backgroundColor: '#F2F9F4' },
  input: { flex: 1, minHeight: 52, color: '#142E20', fontSize: 16 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 20 },
  step: { fontSize: 12, fontWeight: '600', color: green, marginRight: 4 },
  segment: { width: 22, height: 4, borderRadius: 2, backgroundColor: '#DAE4DB' },
  done: { backgroundColor: green },
  button: { borderRadius: 14 }, touch: { minHeight: 50 },
  welcome: { flex: 1, backgroundColor: '#103C30' },
  welcomeHero: { flexGrow: 1, paddingTop: 40, paddingBottom: 16 },
  artwork: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8 },
  artworkFrame: { width: '100%', aspectRatio: 1200 / 896, borderRadius: 24, overflow: 'hidden' },
  illustration: { width: '100%', height: '100%' },
  sheet: { backgroundColor: '#F8F9F3', borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingTop: 32, paddingBottom: 24 },
  welcomeAccent: { width: 32, height: 4, borderRadius: 2, backgroundColor: '#D5F478', marginBottom: 8 },
  welcomeTitle: { fontSize: 32, lineHeight: 38, fontWeight: '700', letterSpacing: -0.3, color: '#103C30' },
  welcomeSubtitle: { marginTop: 4, fontSize: 15, lineHeight: 22, color: '#3F4945' },
  welcomeActions: { gap: 8 },
  welcomeButton: { borderRadius: 12 },
  outline: { borderColor: '#17674F' },
  welcomeTouch: { minHeight: 52 },
  guestTouch: { minHeight: 48, flexDirection: 'row-reverse' },
  actionLabel: { fontSize: 15, lineHeight: 20, fontWeight: '600', letterSpacing: 0.1 },
});
