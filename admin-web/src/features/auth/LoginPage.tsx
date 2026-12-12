import { Alert, Button, Form, Input, Space, Typography } from 'antd';

import court from './assets/onboarding-court.png';
import { useSession } from './SessionProvider';
import './login.css';

interface Credentials {
  email: string;
  password: string;
}

const gmailPattern = /^[a-z0-9]+(\.[a-z0-9]+)*(\+[a-z0-9._-]+)?@gmail\.com$/i;

export function LoginPage() {
  const { status, error, signIn, signOut, retryVerification } = useSession();
  const busy = status === 'signingIn' || status === 'verifying';
  const submitLabel = status === 'verifying' ? 'Đang xác minh quyền quản trị' :
    status === 'signingIn' ? 'Đang đăng nhập' : 'Đăng nhập';

  return (
    <main className="login-page">
      <aside className="login-hero" aria-label="SHUTTLE">
        <div className="login-brand">
          <span aria-hidden="true" className="login-icon">{'\u{F0851}'}</span> SHUTTLE
        </div>
        <img className="login-art" src={court} alt="" />
      </aside>
      <section className="login-sheet" aria-labelledby="login-title">
        <div className="login-panel">
          <Typography.Title id="login-title" level={1}>Đăng nhập quản trị</Typography.Title>
          <p className="login-subtitle">Nhập Gmail và mật khẩu của bạn.</p>
          {error && <Alert className="login-alert" type="error" title={error} showIcon role="alert" />}
          {status === 'authenticated' ? (
            <Space vertical>
              <Typography.Text role="status">Đã xác minh quyền quản trị.</Typography.Text>
              <Button onClick={() => void signOut()}>Đăng xuất</Button>
            </Space>
          ) : status === 'error' ? (
            <Space wrap>
              <Button type="primary" onClick={retryVerification}>Thử xác minh lại</Button>
              <Button onClick={() => void signOut()}>Dùng tài khoản khác</Button>
            </Space>
          ) : (
            <Form<Credentials>
              name="admin-login"
              layout="vertical"
              requiredMark={false}
              disabled={busy}
              aria-busy={busy}
              onFinish={({ email, password }) => signIn(email.trim().toLowerCase(), password)}
            >
              <Form.Item name="email" label="Gmail" validateTrigger="onBlur" rules={[
                { required: true, whitespace: true, message: 'Vui lòng nhập Gmail.' },
                { transform: (value?: string) => value?.trim(), pattern: gmailPattern,
                  max: 254, message: 'Vui lòng nhập địa chỉ Gmail hợp lệ.' },
              ]}>
                <Input size="large" autoComplete="username" inputMode="email" autoCapitalize="none"
                  prefix={<span aria-hidden="true" className="login-icon">{'\u{F01F0}'}</span>} />
              </Form.Item>
              <Form.Item name="password" label="Mật khẩu" rules={[
                { required: true, message: 'Vui lòng nhập mật khẩu.' },
              ]}>
                <Input.Password size="large" autoComplete="current-password"
                  prefix={<span aria-hidden="true" className="login-icon">{'\u{F0341}'}</span>} />
              </Form.Item>
              <Button block type="primary" htmlType="submit" size="large" loading={busy}>
                {submitLabel}
              </Button>
            </Form>
          )}
        </div>
      </section>
    </main>
  );
}
