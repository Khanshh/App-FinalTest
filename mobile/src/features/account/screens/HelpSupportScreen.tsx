import { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  Button,
  Card,
  HelperText,
  Icon,
  List,
  Searchbar,
  Snackbar,
  Text,
  TextInput,
} from 'react-native-paper';

import { Screen } from '@/components/Screen';
import { useSession } from '@/features/auth/SessionProvider';
import { messagesApi } from '@/features/messages/api';
import { fontFamily, spacing, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { useAccount } from '../AccountProvider';
import { submitSupportTicket } from '../api';
import type { SupportCategory, SupportTicket } from '../types';

const CATEGORY_OPTIONS: { value: SupportCategory; labelKey: string }[] = [
  { value: 'COURT_ISSUE', labelKey: 'help.catCourt' },
  { value: 'BOOKING', labelKey: 'help.catBooking' },
  { value: 'PAYMENT', labelKey: 'help.catPayment' },
  { value: 'OTHER', labelKey: 'help.catOther' },
];

const FAQS = [
  {
    id: 'faq-1',
    q: 'Làm sao để đặt sân và kiểm tra lịch trống?',
    a: 'Chọn cơ sở từ Trang chủ hoặc Tìm sân, chọn ngày và các khung giờ liên tiếp còn trống rồi xác nhận đặt sân.',
  },
  {
    id: 'faq-2',
    q: 'Chính sách hủy lịch đặt sân như thế nào?',
    a: 'Mở chi tiết trong Lịch đặt và chọn Hủy lịch nếu đơn đủ điều kiện. Đơn đã thanh toán qua ứng dụng chưa hỗ trợ hủy trực tiếp.',
  },
  {
    id: 'faq-payment',
    q: 'Đã chuyển tiền nhưng lịch chưa được xác nhận thì làm gì?',
    a: 'Mở lại đơn để cập nhật trạng thái. Đừng chuyển tiền lần nữa. Nếu đơn hết hạn, gửi yêu cầu hỗ trợ thanh toán kèm mã đơn và mã giao dịch ngân hàng.',
  },
  {
    id: 'faq-3',
    q: 'Làm sao để đăng ký trở thành chủ sân?',
    a: 'Vào Tài khoản → Đăng ký làm chủ sân, điền thông tin cơ sở ban đầu để Admin xét duyệt.',
  },
  {
    id: 'faq-4',
    q: 'Tôi có thể đổi ngôn ngữ và giao diện sáng/tối ở đâu?',
    a: 'Vào Tài khoản → Cài đặt ứng dụng để đổi ngôn ngữ (Tiếng Việt, English) và chế độ Sáng/Tối.',
  },
];

export function HelpSupportScreen() {
  const { compact, contentWidth } = usePageLayout();
  const cardWidth = compact ? contentWidth : (contentWidth - spacing.sm) / 2;
  const colors = useDesignColors();
  const { t } = useAccount();
  const { session } = useSession();
  const userId = session?.userId;
  const [receipt, setReceipt] = useState<{ userId?: string; ticket: SupportTicket }>();
  const ticket = receipt?.userId === userId ? receipt?.ticket : undefined;

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SupportCategory>('COURT_ISSUE');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState('');
  const [openingChat, setOpeningChat] = useState(false);

  const filteredFaqs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FAQS;
    return FAQS.filter(
      (item) => item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q),
    );
  }, [query]);

  async function handleSubmitTicket() {
    if (!subject.trim() || !message.trim()) {
      setError(t('help.ticketError'));
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const savedTicket = await submitSupportTicket(
        {
          category,
          subject: subject.trim(),
          message: message.trim(),
        },
        session?.accessToken,
      );
      setReceipt({ userId, ticket: savedTicket });
      setSubject('');
      setMessage('');
      setToast(t('help.ticketSuccess'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSubmitting(false);
    }
  }

  async function openChat() {
    if (!session?.accessToken) {
      setToast('Vui lòng đăng nhập để trò chuyện với hỗ trợ.');
      return;
    }
    setOpeningChat(true);
    try {
      const conversation = await messagesApi.openSupport(session.accessToken);
      router.push(`/messages/${conversation.id}`);
    } catch {
      setToast(t('common.error'));
    } finally {
      setOpeningChat(false);
    }
  }

  async function callHotline() {
    try {
      await Linking.openURL('tel:19006868');
    } catch {
      setToast('Hotline hỗ trợ: 1900 6868');
    }
  }

  return (
    <Screen>
      <Searchbar
        placeholder={t('help.searchPlaceholder')}
        value={query}
        onChangeText={setQuery}
        style={[styles.searchbar, { backgroundColor: colors.surface }]}
      />

      <View style={styles.quickGrid}>
        <Pressable
          style={[
            styles.quickCard,
            { width: cardWidth, backgroundColor: colors.raised, borderColor: colors.line },
          ]}
          onPress={openChat}
          disabled={openingChat}
        >
          <View style={[styles.quickIcon, { backgroundColor: colors.accentSoft }]}>
            <Icon source="chat-outline" size={20} color={colors.accent} />
          </View>
          <Text style={[styles.quickTitle, { color: colors.ink }]}>{t('help.quickChat')}</Text>
          <Text style={[styles.quickSub, { color: colors.muted }]}>{t('help.replyEta')}</Text>
        </Pressable>

        <Pressable
          style={[
            styles.quickCard,
            { width: cardWidth, backgroundColor: colors.raised, borderColor: colors.line },
          ]}
          onPress={callHotline}
        >
          <View style={[styles.quickIcon, { backgroundColor: colors.accentSoft }]}>
            <Icon source="phone-outline" size={20} color={colors.accent} />
          </View>
          <Text style={[styles.quickTitle, { color: colors.ink }]}>{t('help.quickHotline')}</Text>
          <Text style={[styles.quickSub, { color: colors.muted }]}>1900 6868</Text>
        </Pressable>

        <Pressable
          style={[
            styles.quickCard,
            { width: cardWidth, backgroundColor: colors.raised, borderColor: colors.line },
          ]}
          onPress={() => setQuery('')}
        >
          <View style={[styles.quickIcon, { backgroundColor: colors.accentSoft }]}>
            <Icon source="help-circle-outline" size={20} color={colors.accent} />
          </View>
          <Text style={[styles.quickTitle, { color: colors.ink }]}>{t('help.quickFaq')}</Text>
          <Text style={[styles.quickSub, { color: colors.muted }]}>{FAQS.length} {t('help.topicsUnit')}</Text>
        </Pressable>

        <Pressable
          style={[
            styles.quickCard,
            { width: cardWidth, backgroundColor: colors.raised, borderColor: colors.line },
          ]}
          onPress={() => setCategory('COURT_ISSUE')}
        >
          <View style={[styles.quickIcon, { backgroundColor: colors.accentSoft }]}>
            <Icon source="flag-outline" size={20} color={colors.accent} />
          </View>
          <Text style={[styles.quickTitle, { color: colors.ink }]}>{t('help.quickReport')}</Text>
          <Text style={[styles.quickSub, { color: colors.muted }]}>{t('help.sendFeedback')}</Text>
        </Pressable>
      </View>

      <Text style={[styles.sectionTitle, { color: colors.ink }]}>{t('help.faqSection')}</Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
      >
        {filteredFaqs.map((item) => (
          <List.Accordion key={item.id} title={item.q} titleNumberOfLines={2}>
            <View style={styles.faqAnswer}>
              <Text style={[styles.faqAnswerText, { color: colors.muted }]}>{item.a}</Text>
            </View>
          </List.Accordion>
        ))}
      </Card>

      <Text style={[styles.sectionTitle, { color: colors.ink }]}>{t('help.formTitle')}</Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
      >
        <Card.Content style={styles.formGap}>
          <View style={styles.categoryRow}>
            {CATEGORY_OPTIONS.map((cat) => {
              const active = category === cat.value;
              return (
                <Pressable
                  key={cat.value}
                  accessibilityRole="button"
                  onPress={() => setCategory(cat.value)}
                  style={[
                    styles.catPill,
                    {
                      backgroundColor: active ? colors.accentSoft : colors.surface,
                      borderColor: active ? colors.accent : colors.line,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.catPillText,
                      { color: active ? colors.accent : colors.muted },
                    ]}
                  >
                    {t(cat.labelKey)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            mode="flat"
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={[styles.softInput, { backgroundColor: colors.surface }]}
            placeholder={t('help.subjectPlaceholder')}
            value={subject}
            onChangeText={setSubject}
          />
          <TextInput
            mode="flat"
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={[styles.softInput, { backgroundColor: colors.surface }]}
            placeholder={t('help.messagePlaceholder')}
            value={message}
            onChangeText={setMessage}
            multiline
            numberOfLines={3}
          />
          {error ? <HelperText type="error">{error}</HelperText> : null}
          <Button
            mode="contained"
            loading={submitting}
            disabled={submitting}
            onPress={handleSubmitTicket}
            style={[styles.submitBtn, { backgroundColor: colors.accent }]}
            textColor={colors.onAccent}
          >
            {t('help.submitTicket')}
          </Button>
        </Card.Content>
      </Card>

      {ticket ? (
        <View style={[styles.noteBox, { backgroundColor: colors.accentSoft }]}>
          <Icon source="check-circle-outline" size={18} color={colors.accent} />
          <Text style={[styles.noteText, { color: colors.ink }]}>
            {ticket.subject} — {ticket.status}
          </Text>
        </View>
      ) : null}

      <View style={[styles.hotlineBanner, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <View style={styles.hotlineTextWrap}>
          <Text style={[styles.hotlineTitle, { color: colors.ink }]}>{t('help.needHelpNow')}</Text>
          <Text style={[styles.hotlineSub, { color: colors.muted }]}>Hotline 1900 6868 · 8:00 – 22:00</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={callHotline}
          style={[styles.hotlineBtn, { backgroundColor: colors.accent }]}
        >
          <Text style={[styles.hotlineBtnText, { color: colors.onAccent }]}>{t('help.callBtn')}</Text>
        </Pressable>
      </View>

      <Snackbar visible={Boolean(toast)} onDismiss={() => setToast('')} duration={2600}>
        {toast}
      </Snackbar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchbar: { borderRadius: 14, elevation: 0 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quickCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  quickIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  quickTitle: { fontFamily: fontFamily.semibold, fontSize: 13.5 },
  quickSub: { fontFamily: fontFamily.regular, fontSize: 11.5 },
  sectionTitle: { fontFamily: fontFamily.semibold, fontSize: 15, marginTop: spacing.xs },
  card: { borderRadius: 18, overflow: 'hidden' },
  faqAnswer: { paddingHorizontal: 16, paddingBottom: 14 },
  faqAnswerText: { fontFamily: fontFamily.regular, fontSize: 12.5, lineHeight: 19 },
  formGap: { gap: spacing.sm },
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  catPillText: { fontFamily: fontFamily.semibold, fontSize: 12 },
  softInput: { borderRadius: 12, borderTopLeftRadius: 12, borderTopRightRadius: 12, overflow: 'hidden' },
  submitBtn: { borderRadius: 14, paddingVertical: 3 },
  noteBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14 },
  noteText: { flex: 1, fontFamily: fontFamily.semibold, fontSize: 13 },
  hotlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  hotlineTextWrap: { flex: 1, gap: 2 },
  hotlineTitle: { fontFamily: fontFamily.semibold, fontSize: 14 },
  hotlineSub: { fontFamily: fontFamily.regular, fontSize: 12 },
  hotlineBtn: { paddingHorizontal: 18, paddingVertical: 9, borderRadius: 999 },
  hotlineBtnText: { fontFamily: fontFamily.semibold, fontSize: 13 },
});
