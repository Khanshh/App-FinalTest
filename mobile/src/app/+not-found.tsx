import { Link } from 'expo-router';
import { Button, Icon, Text } from 'react-native-paper';

import { Screen } from '@/components/Screen';

export default function NotFoundScreen() {
  return (
    <Screen>
      <Icon source="map-search-outline" size={44} />
      <Text accessibilityRole="header" variant="headlineSmall">Không tìm thấy màn hình</Text>
      <Text>Đường dẫn này không có trong ứng dụng.</Text>
      <Link href="/" replace asChild><Button mode="contained" contentStyle={{ minHeight: 52 }}>Về trang chủ</Button></Link>
    </Screen>
  );
}
