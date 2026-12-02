import { Button, Text } from 'react-native-paper';
import { HomeScreen } from '@/features/home/screens/HomeScreen';
import { useSession } from '@/features/auth/SessionProvider';

export default function HomeRoute() {
  const { session, signOut } = useSession();
  return <HomeScreen><Text>{session?.email}</Text><Button onPress={signOut}>Đăng xuất</Button></HomeScreen>;
}
