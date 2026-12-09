import { useRouter } from 'expo-router';
import { Button, Text } from 'react-native-paper';

import { useAccount } from '@/features/account/AccountProvider';
import { useSession } from '@/features/auth/SessionProvider';
import { HomeScreen } from '@/features/home/screens/HomeScreen';

export default function HomeRoute() {
  const router = useRouter();
  const { session, signOut } = useSession();
  const { t } = useAccount();

  return (
    <HomeScreen>
      <Text>{session?.email}</Text>
      <Button mode="contained" onPress={() => router.push('/venues')}>
        Tìm sân
      </Button>
      <Button mode="contained-tonal" onPress={() => router.push('/account')}>
        {t('account.title')}
      </Button>
      <Button mode="outlined" onPress={signOut}>
        {t('account.logout')}
      </Button>
    </HomeScreen>
  );
}
