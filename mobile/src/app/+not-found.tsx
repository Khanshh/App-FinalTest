import { Link } from 'expo-router';
import { View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { CourtMark } from '@/components/CourtDetails';
import { court, fontFamily } from '@/theme/theme';
import { Screen } from '@/components/Screen';

export default function NotFoundScreen() {
  return (
    <Screen>
      <View style={{ overflow: 'hidden', borderRadius: 16, padding: 24, backgroundColor: court.deep }}>
        <CourtMark />
        <Text accessible={false} style={{ fontFamily: fontFamily.brand, fontSize: 64, color: court.mint }}>404</Text>
      </View>
      <Text accessibilityRole="header" variant="headlineSmall">Không tìm thấy màn hình</Text>
      <Text>Đường dẫn này không có trong ứng dụng.</Text>
      <Link href="/" replace asChild><Button mode="contained" icon="arrow-left" style={{ borderRadius: 14 }} contentStyle={{ minHeight: 52 }}>Về trang chủ</Button></Link>
    </Screen>
  );
}
