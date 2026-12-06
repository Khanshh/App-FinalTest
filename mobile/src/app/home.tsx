import { router } from 'expo-router';
import { Button, Text } from 'react-native-paper';
import { HomeScreen } from '@/features/home/screens/HomeScreen';
import { useSession } from '@/features/auth/SessionProvider';

export default function HomeRoute() {
  const { session, signOut } = useSession();
  return (
    <HomeScreen>
      <Text>{session?.email}</Text>
      <Button mode="contained" onPress={() => router.push('/messages')}>
        Tin nhắn khách hàng
      </Button>
      <Button mode="outlined" onPress={() => router.push('/messages/owner')}>
        Tin nhắn chủ sân
      </Button>
      <Button onPress={signOut}>Đăng xuất</Button>
    </HomeScreen>
  );
}
