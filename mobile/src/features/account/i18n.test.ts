import { LANGUAGE_OPTIONS, translate } from './i18n';

describe('Account i18n', () => {
  it('supports Vietnamese, English, Japanese, and Korean', () => {
    expect(LANGUAGE_OPTIONS.map((item) => item.code)).toEqual(['vi', 'en', 'ja', 'ko']);
    expect(translate('vi', 'account.title')).toBe('Tài khoản');
    expect(translate('en', 'account.title')).toBe('Account');
    expect(translate('ja', 'account.title')).toBe('アカウント');
    expect(translate('ko', 'account.title')).toBe('계정');
  });

  it('falls back to key when missing', () => {
    expect(translate('vi', 'nonexistent.key')).toBe('nonexistent.key');
  });
});
