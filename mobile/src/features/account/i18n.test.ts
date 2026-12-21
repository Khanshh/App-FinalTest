import { LANGUAGE_OPTIONS, translate } from './i18n';

describe('Account i18n', () => {
  it('supports Vietnamese and English', () => {
    expect(LANGUAGE_OPTIONS.map((item) => item.code)).toEqual(['vi', 'en']);
    expect(translate('vi', 'account.title')).toBe('Tài khoản');
    expect(translate('en', 'account.title')).toBe('Account');
  });

  it('falls back to key when missing', () => {
    expect(translate('vi', 'nonexistent.key')).toBe('nonexistent.key');
  });
});
