import { Redirect } from 'expo-router';
import { useAccount } from '@/features/account/AccountProvider';
import { useSession } from '@/features/auth/SessionProvider';
import { HomeScreen, OwnerHomeScreen } from '@/features/home/screens/HomeScreen';

export default function HomeRoute() {
  const { session } = useSession();
  const { profile, roleView } = useAccount();
  if (!session) return <Redirect href="/" />;
  const current = profile.userId === session.userId ? profile : undefined;
  if (roleView === 'OWNER' && current?.isOwner) return <OwnerHomeScreen />;
  return <HomeScreen fullName={current?.fullName.trim()} avatarUrl={current?.avatarUrl} />;
}
