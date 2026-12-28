import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { MotionButton } from './Motion';

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('animates a Paper button press without sending iOS shadowOffset to the native driver', async () => {
  jest.useFakeTimers();
  const errors = jest.spyOn(console, 'error');
  await render(<MotionButton mode="contained" onPress={jest.fn()}>Go</MotionButton>);
  const button = screen.getByRole('button', { name: 'Go' });
  await fireEvent(button, 'pressIn');
  await act(async () => { await jest.advanceTimersByTimeAsync(200); });
  await fireEvent(button, 'pressOut');
  await act(async () => { await jest.advanceTimersByTimeAsync(200); });
  expect(errors).not.toHaveBeenCalledWith(expect.stringContaining('shadowOffset'));
});
