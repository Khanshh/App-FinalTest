import { Card, Tag, Typography } from 'antd';

import { useSession } from '../auth/SessionProvider';
import './dashboard.css';

const roleLabels: Record<string, string> = {
  ADMIN: 'Quản trị viên',
  OWNER: 'Chủ sân',
  CUSTOMER: 'Khách hàng',
};

export function DashboardPage() {
  const { admin } = useSession();
  if (!admin) return null;

  return (
    <section className="dashboard" aria-labelledby="dashboard-title">
      <Typography.Title id="dashboard-title" level={1}>Tổng quan</Typography.Title>
      <Typography.Paragraph>Xin chào, quản trị viên.</Typography.Paragraph>
      <Card title="Thông tin tài khoản">
        <dl className="dashboard-profile">
          <dt>Gmail</dt>
          <dd>{admin.email}</dd>
          <dt>Mã tài khoản</dt>
          <dd>{admin.userId}</dd>
          <dt>Vai trò</dt>
          <dd className="dashboard-roles">
            {admin.roles.map(role => <Tag key={role}>{roleLabels[role] ?? role}</Tag>)}
          </dd>
        </dl>
      </Card>
    </section>
  );
}
