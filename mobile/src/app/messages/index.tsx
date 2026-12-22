import { useAccount } from '@/features/account/AccountProvider';
import { CustomerInboxScreen } from '@/features/messages/screens/CustomerInboxScreen';

export default function CustomerInboxRoute() {
  const { profile } = useAccount();
  return <CustomerInboxScreen isOwner={profile.isOwner} />;
}
