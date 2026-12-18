import { Drawer, Grid } from 'antd';
import { useState } from 'react';
import { Outlet } from 'react-router-dom';

import { Header } from './Header';
import { Sidebar } from './Sidebar';
import './layout.css';

export function AdminLayout() {
  const desktop = Grid.useBreakpoint().md;
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="admin-shell">
      {desktop && !collapsed && <Sidebar />}
      {!desktop && (
        <Drawer
          title="Menu quản trị"
          placement="left"
          size={240}
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          styles={{ body: { padding: 0 } }}
        >
          <Sidebar onNavigate={() => setDrawerOpen(false)} />
        </Drawer>
      )}
      <div className="admin-workspace">
        <Header
          expanded={desktop ? !collapsed : drawerOpen}
          onToggle={() => desktop ? setCollapsed(!collapsed) : setDrawerOpen(!drawerOpen)}
        />
        <main className="admin-content"><Outlet /></main>
      </div>
    </div>
  );
}
