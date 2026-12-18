import { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
  Chip,
  HelperText,
  Icon,
  List,
  Searchbar,
  Snackbar,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';

import { Screen } from '@/components/Screen';
import { useSession } from '@/features/auth/SessionProvider';
import { spacing } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { useAccount } from '../AccountProvider';
import { submitSupportTicket } from '../api';
import type { SupportCategory, SupportTicket } from '../types';

const FAQS = [
  {
    id: 'faq-1',
    q: 'Làm sao để đặt sân và kiểm tra lịch trống?',
    a: 'Chọn cơ sở từ Trang chủ hoặc Tìm sân, chọn ngày và các khung giờ liên tiếp còn trống rồi xác nhận đặt sân.',
  },
  {
    id: 'faq-2',
    q: 'Chính sách hủy lịch đặt sân như thế nào?',
    a: 'Bạn có thể hủy lịch đặt ngay trong mục Lịch đặt cá nhân trước khi trận đấu bắt đầu.',
  },
  {
    id: 'faq-3',
    q: 'Làm sao để đăng ký trở thành chủ sân?',
    a: 'Vào Tài khoản → Đăng ký làm chủ sân, điền thông tin cơ sở ban đầu để Admin xét duyệt.',
  },
  {
    id: 'faq-4',
    q: 'Tôi có thể đổi ngôn ngữ và giao diện sáng/tối ở đâu?',
    a: 'Vào Tài khoản → Cài đặt ứng dụng để đổi ngôn ngữ (Việt, Anh, Nhật, Hàn) và chế độ Sáng/Tối.',
  },
];

export function HelpSupportScreen() {
  const { compact, contentWidth } = usePageLayout();
  const cardWidth = compact ? contentWidth : (contentWidth - spacing.sm) / 2;
  const theme = useTheme();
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
      const savedTicket = await submitSupportTicket({
        category,
        subject: subject.trim(),
        message: message.trim(),
      }, session?.accessToken);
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

  return (
    <Screen>
      <Searchbar
        placeholder={t('help.searchPlaceholder')}
        value={query}
        onChangeText={setQuery}
        style={[styles.searchbar, { backgroundColor: theme.colors.surface }]}
      />

      <View style={styles.quickGrid}>
        <Pressable
          style={[styles.quickCard, { width: cardWidth, backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
          onPress={() => setToast(t('help.quickChat'))}
        >
          <Icon source="chat-outline" size={22} color={theme.colors.primary} />
          <Text variant="titleSmall" style={styles.bold}>
            {t('help.quickChat')}
          </Text>
        </Pressable>
        <Pressable
          style={[styles.quickCard, { width: cardWidth, backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
          onPress={() => void Linking.openURL('tel:19001234')}
        >
          <Icon source="phone-outline" size={22} color={theme.colors.primary} />
          <Text variant="titleSmall" style={styles.bold}>
            {t('help.quickHotline')}
          </Text>
        </Pressable>
        <Pressable
          style={[styles.quickCard, { width: cardWidth, backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
          onPress={() => setQuery('')}
        >
          <Icon source="help-circle-outline" size={22} color={theme.colors.primary} />
          <Text variant="titleSmall" style={styles.bold}>
            {t('help.quickFaq')}
          </Text>
        </Pressable>
        <Pressable
          style={[styles.quickCard, { width: cardWidth, backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
          onPress={() => setCategory('COURT_ISSUE')}
        >
          <Icon source="flag-outline" size={22} color={theme.colors.primary} />
          <Text variant="titleSmall" style={styles.bold}>
            {t('help.quickReport')}
          </Text>
        </Pressable>
      </View>

      <View style={styles.darkBanner}>
        <View style={styles.bannerText}>
          <Text variant="titleSmall" style={styles.bannerTitle}>
            {t('help.bannerTitle')}
          </Text>
          <Text variant="bodySmall" style={styles.bannerSub}>
            {t('help.bannerSub')}
          </Text>
        </View>
        <Button
          mode="contained"
          compact
          buttonColor="#A3E635"
          textColor="#0F172A"
          onPress={() => void Linking.openURL('tel:19001234')}
        >
          {t('help.bannerCta')}
        </Button>
      </View>

      <Text variant="titleSmall" style={styles.bold}>
        {t('help.faqSection')}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        {filteredFaqs.map((item) => (
          <List.Accordion key={item.id} title={item.q} titleNumberOfLines={2}>
            <View style={styles.faqAnswer}>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {item.a}
              </Text>
            </View>
          </List.Accordion>
        ))}
      </Card>

      <Text variant="titleSmall" style={styles.bold}>
        {t('help.formTitle')}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        <Card.Content style={styles.formGap}>
          <View style={styles.categoryRow}>
            {(['COURT_ISSUE', 'BOOKING', 'PAYMENT', 'OTHER'] as SupportCategory[]).map((cat) => (
              <Chip
                key={cat}
                compact
                selected={category === cat}
                onPress={() => setCategory(cat)}
              >
                {cat}
              </Chip>
            ))}
          </View>
          <TextInput
            mode="outlined"
            placeholder={t('help.subjectPlaceholder')}
            value={subject}
            onChangeText={setSubject}
          />
          <TextInput
            mode="outlined"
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
          >
            {t('help.submitTicket')}
          </Button>
        </Card.Content>
      </Card>

      {ticket ? (
        <View style={[styles.noteBox, { backgroundColor: theme.colors.primaryContainer }]}>
          <Text variant="labelMedium" style={{ color: theme.colors.onPrimaryContainer }}>
            {ticket.subject} — {ticket.status}
          </Text>
        </View>
      ) : null}

      <Snackbar visible={Boolean(toast)} onDismiss={() => setToast('')} duration={2600}>
        {toast}
      </Snackbar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchbar: { borderRadius: 12, elevation: 0 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quickCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.sm,
  },
  bold: { fontWeight: '700' },
  darkBanner: {
    backgroundColor: '#0C1311',
    borderRadius: 16,
    padding: spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  bannerText: { flexGrow: 1, flexShrink: 1, flexBasis: 140, gap: 2 },
  bannerTitle: { color: '#FFFFFF', fontWeight: '700' },
  bannerSub: { color: '#A9B6B1' },
  card: { borderRadius: 16, overflow: 'hidden' },
  faqAnswer: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  formGap: { gap: spacing.sm },
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  noteBox: { padding: spacing.md, borderRadius: 12 },
});
