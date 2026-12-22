import { Redirect } from 'expo-router';
import { useAccount } from '@/features/account/AccountProvider';
import { OwnerInboxScreen } from '@/features/messages/screens/OwnerInboxScreen';

export default function OwnerInboxRoute() {
  const { profile } = useAccount();
  return profile.isOwner ? <OwnerInboxScreen /> : <Redirect href="/messages" />;
}
