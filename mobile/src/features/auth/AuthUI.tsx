import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ComponentProps, type PropsWithChildren } from 'react';
import {
  AccessibilityInfo, Animated, Easing, ImageBackground, KeyboardAvoidingView,
  Platform, ScrollView, StyleSheet, TextInput, View,
} from 'react-native';
import { Button, Icon, IconButton, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

const forest = '#103E30';
const lime = '#D9EF86';
const paper = '#FAFBF7';
const green = '#176B50';

function Entrance({ children }: PropsWithChildren) {
  const [progress] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let active = true;
    function motion(reduced: boolean) {
      if (!active) return;
      progress.stopAnimation();
      if (reduced) {
        progress.setValue(1);
        return;
      }
      progress.setValue(0);
      Animated.timing(progress, {
        toValue: 1, duration: 230, easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }).start();
    }
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', motion);
    AccessibilityInfo.isReduceMotionEnabled().then(motion).catch(() => {});
    return () => { active = false; sub.remove(); progress.stopAnimation(); };
  }, [progress]);
  return <Animated.View style={{
    opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }),
    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
  }}>{children}</Animated.View>;
}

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
  return <ScrollView style={s.page} contentContainerStyle={s.welcomeScroll} bounces={false}>
    <Stack.Screen options={{ headerShown: false }} />
    <StatusBar style="light" />
    <ImageBackground source={require('../../../assets/onboarding-hero.jpg')} style={s.photo}>
      <SafeAreaView edges={['top', 'left', 'right']} style={s.photoShade}>
        <View style={s.width}><Brand /></View>
      </SafeAreaView>
    </ImageBackground>
    <SafeAreaView edges={['bottom', 'left', 'right']} style={s.welcomePanel}>
      <View style={s.width}>
        <Entrance>
          <View style={s.accent} />
          <Text accessibilityRole="header" style={s.heroTitle}>Chơi cầu lông,{'\n'}không chờ đợi.</Text>
          <Text style={s.intro}>Xem sân và quản lý lịch chơi trong một ứng dụng.</Text>
          <View style={s.actions}>
            <PrimaryButton onPress={onLogin}>Đăng nhập</PrimaryButton>
            <Button mode="outlined" style={s.button} contentStyle={s.touch} onPress={onRegister}>Tạo tài khoản</Button>
            <Button onPress={onGuest}>Tiếp tục với tư cách khách</Button>
          </View>
        </Entrance>
      </View>
    </SafeAreaView>
  </ScrollView>;
}

type PageProps = PropsWithChildren<{
  title: string; subtitle: string; onBack: () => void; backLabel?: string; progress?: [number, number];
}>;

export function AuthPage({ title, subtitle, onBack, backLabel, progress, children }: PageProps) {
  return <SafeAreaView style={s.page} edges={['bottom', 'left', 'right']}>
    <Stack.Screen options={{ headerShown: false }} />
    <StatusBar style="light" />
    <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.flexGrow}>
        <SafeAreaView edges={['top']} style={s.header}>
          <View style={s.width}>
            <View style={s.bar}>
              <IconButton icon="arrow-left" iconColor="#FFFFFF" style={s.back} onPress={onBack}
                accessibilityLabel={backLabel ?? 'Quay lại đăng nhập'} />
              <Brand />
            </View>
            <View style={s.accent} />
            <Text accessibilityRole="header" style={s.title}>{title}</Text>
            <Text style={s.subtitle}>{subtitle}</Text>
          </View>
        </SafeAreaView>
        <View style={s.form}>
          <View style={s.width}>
            <Entrance>
              {progress && <View style={s.progress}>
                <Text style={s.step}>Bước {progress[0]} / {progress[1]}</Text>
                {Array.from({ length: progress[1] }, (_, i) =>
                  <View key={i} style={[s.segment, i < progress[0] && s.done]} />)}
              </View>}
              <View style={s.fields}>{children}</View>
            </Entrance>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

type FieldProps = {
  label: string; value: string; onChangeText: (value: string) => void;
  email?: boolean; secure?: boolean; code?: boolean;
};

export function Field({ label, value, onChangeText, email, secure, code }: FieldProps) {
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  return <View style={s.field}>
    <Text style={s.label}>{label}</Text>
    <View style={[s.frame, focused && s.focus]}>
      <Icon source={email ? 'email-outline' : code ? 'shield-check-outline' : 'lock-outline'}
        size={20} color={focused ? green : '#60766A'} />
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText}
        secureTextEntry={secure && !visible} selectionColor={green}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        keyboardType={email ? 'email-address' : code ? 'number-pad' : 'default'}
        autoCapitalize="none" autoCorrect={false}
        autoComplete={email ? 'email' : code ? 'one-time-code' : 'password'}
        textContentType={email ? 'emailAddress' : code ? 'oneTimeCode' : 'password'}
        style={[s.input, code && s.digits]} />
      {secure && <IconButton icon={visible ? 'eye-off-outline' : 'eye-outline'}
        accessibilityLabel={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} size={20}
        onPress={() => setVisible(!visible)} />}
    </View>
  </View>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: paper },
  flex: { flex: 1 }, flexGrow: { flexGrow: 1 },
  width: { width: '100%', maxWidth: 472, alignSelf: 'center' },
  header: { backgroundColor: forest, paddingHorizontal: 24, paddingBottom: 44 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: 8, marginBottom: 22 },
  back: { margin: 0, backgroundColor: '#275343' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wordmark: { color: 'white', fontWeight: '800', letterSpacing: 3, fontSize: 15 },
  accent: { width: 32, height: 4, backgroundColor: lime, borderRadius: 2, marginBottom: 12 },
  title: { fontSize: 32, lineHeight: 41, fontWeight: '700', color: 'white' },
  subtitle: { marginTop: 4, fontSize: 15, lineHeight: 22, color: '#D5E8DC' },
  form: { flexGrow: 1, marginTop: -18, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 24, paddingVertical: 28, backgroundColor: paper },
  fields: { gap: 16 }, field: { gap: 7 },
  label: { fontSize: 14, fontWeight: '600', color: forest },
  frame: { minHeight: 54, paddingLeft: 15, paddingRight: 4, flexDirection: 'row',
    alignItems: 'center', gap: 9, backgroundColor: 'white', borderWidth: 1,
    borderColor: '#BACBC0', borderRadius: 13 },
  focus: { borderColor: green, backgroundColor: '#F2F9F4' },
  input: { flex: 1, minHeight: 52, color: '#142E20', fontSize: 16 },
  digits: { fontSize: 22, letterSpacing: 5, fontVariant: ['tabular-nums'] },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 20 },
  step: { fontSize: 12, fontWeight: '600', color: green, marginRight: 4 },
  segment: { width: 22, height: 4, borderRadius: 2, backgroundColor: '#DAE4DB' },
  done: { backgroundColor: green },
  button: { borderRadius: 14 }, touch: { minHeight: 50 },
  welcomeScroll: { flexGrow: 1, backgroundColor: forest },
  photo: { minHeight: 240, flexGrow: 1, justifyContent: 'flex-start' },
  photoShade: { paddingHorizontal: 24, paddingVertical: 16, backgroundColor: '#103E30D9' },
  welcomePanel: { marginTop: -22, paddingHorizontal: 26, paddingVertical: 25,
    borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: paper },
  heroTitle: { fontSize: 38, lineHeight: 46, color: forest, fontWeight: '800', letterSpacing: -1 },
  intro: { fontSize: 15, lineHeight: 22, color: '#526159', marginTop: 8 },
  actions: { marginTop: 23, gap: 9 },
});
