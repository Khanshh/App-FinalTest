import { Button } from 'antd';

import { useSession } from '../../features/auth/SessionProvider';

export function Header({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const { admin, signOut } = useSession();
  return (
    <header className="admin-header">
      <Button
        type="text"
        aria-label={expanded ? 'Thu gọn menu' : 'Mở menu'}
        aria-expanded={expanded}
        aria-controls={expanded ? 'admin-navigation' : undefined}
        onClick={onToggle}
      >
        <span aria-hidden="true">☰</span> Menu
      </Button>
      <span className="admin-account" title={admin?.email}>{admin?.email}</span>
      <Button onClick={() => void signOut()}>Đăng xuất</Button>
    </header>
  );
}
