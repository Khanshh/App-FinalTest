import { NavLink } from 'react-router-dom';

import { Wordmark } from '../Brand';
import { adminMenu } from './menu';

const symbols: Record<string, string> = {
  '/admin/applications': 'M14 3H5v18h14V8Zm0 0v5h5M8 14l3 3 5-6',
  '/admin/owners': 'M3 21h18M5 21V4h10v17M15 10h5v11M9 8h2m-2 4h2m-2 9v-5h2v5',
  '/admin/users': 'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M16 4a3.5 3.5 0 0 1 0 7m1 3a5 5 0 0 1 5 5v2',
  '/admin/revenue': 'M3 4v16h18M8 15v-4m5 4V5m5 10V8',
  '/admin': 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0M5 19q7-9 14 0',
};

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="admin-sidebar" aria-label="Điều hướng quản trị" id="admin-navigation">
      <Wordmark />
      <div className="admin-links">
        {adminMenu.map(({ path, label, end }) => (
          <NavLink key={path} to={path} end={end} onClick={onNavigate}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={symbols[path]} /></svg>
            {label}
          </NavLink>
        ))}
      </div>
      <svg className="sidebar-court" viewBox="0 0 240 235" fill="none" aria-hidden="true">
        <g transform="translate(-37 166) rotate(-29)" stroke="#6f9c83" strokeWidth="1.5">
          <path d="M0 0h310v152H0ZM0 10h310M0 142h310M155 0v152M94 0v152M216 0v152M20 0v152M290 0v152M0 76h94m122 0h94" />
          <path d="M155 0v152" stroke="#c8f135" strokeWidth="3" />
        </g>
        <path d="M-8 181C103 22 197 34 218 90" stroke="#c8f135" strokeWidth="2" strokeDasharray="4 6" />
        <circle cx="218" cy="90" r="6" fill="#ff804a" />
      </svg>
    </nav>
  );
}
