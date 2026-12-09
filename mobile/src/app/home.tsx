import { Redirect } from 'expo-router';
import { Text } from 'react-native-paper';

import { MotionButton as Button } from '@/components/Motion';
import { useSession } from '@/features/auth/SessionProvider';
import { HomeScreen } from '@/features/home/screens/HomeScreen';

export default function HomeRoute() {
  const { session, signOut } = useSession();
  if (!session) return <Redirect href="/" />;
  return (
    <HomeScreen>
      <Text>{session.email}</Text>
      <Button onPress={signOut}>Đăng xuất</Button>
    </HomeScreen>
  );
}
