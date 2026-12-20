import { Redirect } from 'expo-router';
import { useAccount } from '@/features/account/AccountProvider';
import { useSession } from '@/features/auth/SessionProvider';
import { HomeScreen } from '@/features/home/screens/HomeScreen';

export default function HomeRoute() {
  const { session } = useSession();
  const { profile } = useAccount();
  if (!session) return <Redirect href="/" />;
  const current = profile.userId === session.userId ? profile : undefined;
  return <HomeScreen fullName={current?.fullName.trim()} avatarUrl={current?.avatarUrl} />;
}
