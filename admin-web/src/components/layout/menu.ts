export interface AdminMenuItem {
  path: string;
  label: string;
  end?: boolean;
}

export const adminMenu: AdminMenuItem[] = [
  { path: '/admin/applications', label: 'Duyệt hồ sơ' },
  { path: '/admin/owners', label: 'Chủ sân' },
  { path: '/admin/users', label: 'Người dùng' },
  { path: '/admin/revenue', label: 'Doanh thu' },
  { path: '/admin/support', label: 'Hỗ trợ' },
  { path: '/admin', label: 'Tài khoản', end: true },
];
