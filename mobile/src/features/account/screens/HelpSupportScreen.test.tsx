import { fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { submitSupportTicket } from '../api';
import { HelpSupportScreen } from './HelpSupportScreen';

jest.mock('../AccountProvider', () => ({ useAccount: () => ({ t: (key: string) => key }) }));
jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: { userId: 'customer', accessToken: 'token' } }),
}));
jest.mock('../api', () => ({ submitSupportTicket: jest.fn() }));

it('keeps the form and reports a server failure without claiming the ticket was received', async () => {
  jest.mocked(submitSupportTicket).mockRejectedValueOnce(new Error('Máy chủ chưa nhận được phiếu.'));
  await render(
    <SafeAreaProvider>
      <PaperProvider settings={{ icon: () => null }}><HelpSupportScreen /></PaperProvider>
    </SafeAreaProvider>,
  );

  await fireEvent.changeText(screen.getByPlaceholderText('help.subjectPlaceholder'), 'Lịch đặt sân');
  await fireEvent.changeText(screen.getByPlaceholderText('help.messagePlaceholder'), 'Tôi cần hỗ trợ.');
  await fireEvent.press(screen.getByRole('button', { name: 'help.submitTicket' }));
  expect(await screen.findByText('Máy chủ chưa nhận được phiếu.')).toBeTruthy();
  expect(screen.getByDisplayValue('Lịch đặt sân')).toBeTruthy();
  expect(screen.queryByText('help.ticketSuccess')).toBeNull();
  expect(submitSupportTicket).toHaveBeenCalledWith(
    { category: 'COURT_ISSUE', subject: 'Lịch đặt sân', message: 'Tôi cần hỗ trợ.' },
    'token',
  );
});
