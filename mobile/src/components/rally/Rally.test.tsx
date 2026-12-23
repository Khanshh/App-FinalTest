import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { impactAsync, notificationAsync } from 'expo-haptics';
import { ReducedMotion } from '../Motion';
import { MatchPoint } from './CourtLines';
import { FirstServe } from './FirstServe';

afterEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
});

it('keeps the wordmark but removes the interactive serve when motion is reduced', async () => {
  const view = await render(<FirstServe width={368} height={380} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Giao cầu' }));
  expect(impactAsync).toHaveBeenCalledTimes(1);
  await view.rerender(<ReducedMotion.Provider value>
    <FirstServe width={282} height={240} />
  </ReducedMotion.Provider>);
  expect(screen.getByLabelText('SHUTTLE')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Giao cầu' })).toBeNull();
});

it('cancels pending impact feedback when motion is reduced mid-flight', async () => {
  jest.useFakeTimers();
  const result = (quiet: boolean) => <ReducedMotion.Provider value={quiet}>
    <MatchPoint celebrate />
  </ReducedMotion.Provider>;
  const view = await render(result(false));
  await view.rerender(result(true));
  await act(async () => { await jest.advanceTimersByTimeAsync(1000); });
  expect(notificationAsync).not.toHaveBeenCalled();
});

it('does not celebrate when reopening a confirmed payment', async () => {
  jest.useFakeTimers();
  await render(<MatchPoint celebrate={false} />);
  await act(async () => { await jest.advanceTimersByTimeAsync(1000); });
  expect(notificationAsync).not.toHaveBeenCalled();
});
