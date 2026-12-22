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
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18v16H3ZM9 4v16M5 8h2m-2 4h2" /></svg> Menu
      </Button>
      <span className="admin-account">
        <span aria-hidden="true" className="admin-avatar">{admin?.email.slice(0, 1).toUpperCase()}</span>
        <span title={admin?.email}>{admin?.email}</span>
      </span>
      <Button onClick={() => void signOut()}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H4v16h6m0-8h11m-5-5 5 5-5 5" /></svg>
        Đăng xuất
      </Button>
    </header>
  );
}
