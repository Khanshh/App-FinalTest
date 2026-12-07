import { Text } from 'react-native-paper';
import { Redirect } from 'expo-router';
import { MotionButton as Button } from '@/components/Motion';
import { HomeScreen } from '@/features/home/screens/HomeScreen';
import { useSession } from '@/features/auth/SessionProvider';

export default function HomeRoute() {
  const { session, signOut } = useSession();
  if (!session) return <Redirect href="/" />;
  return <HomeScreen><Text>{session?.email}</Text><Button onPress={signOut}>Đăng xuất</Button></HomeScreen>;
}
