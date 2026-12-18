import { NavLink } from 'react-router-dom';

import { adminMenu } from './menu';

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="admin-sidebar" aria-label="Điều hướng quản trị" id="admin-navigation">
      <div className="admin-wordmark">SHUTTLE</div>
      {adminMenu.map(({ path, label, end }) => (
        <NavLink key={path} to={path} end={end} onClick={onNavigate}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
