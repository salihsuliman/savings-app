import { fireEvent, render, screen } from '@testing-library/react-native';

import { RenamePanel } from '../RenamePanel';

async function show(p: Partial<React.ComponentProps<typeof RenamePanel>> = {}) {
  const props = {
    current: 'Shell',
    bankName: null as string | null,
    merchant: 'Shell' as string | null,
    pastCount: 0,
    saving: false,
    error: null,
    onSave: jest.fn(),
    onCancel: jest.fn(),
    ...p,
  };
  await render(<RenamePanel {...props} />);
  return props;
}

it('renames every one from there by default, past ones included', async () => {
  const p = await show({ pastCount: 4 });
  await fireEvent.changeText(screen.getByTestId('rename-name'), '  Petrol ');
  await fireEvent.press(screen.getByTestId('rename-save'));
  expect(p.onSave).toHaveBeenCalledWith({ name: 'Petrol', everyTime: true, includePast: true });
});

it('can rename just this one', async () => {
  const p = await show({ pastCount: 4 });
  await fireEvent.changeText(screen.getByTestId('rename-name'), 'Petrol');
  await fireEvent.press(screen.getByTestId('rename-just-this'));
  await fireEvent.press(screen.getByTestId('rename-save'));
  expect(p.onSave).toHaveBeenCalledWith({ name: 'Petrol', everyTime: false, includePast: false });
});

it('won’t save an empty or unchanged name', async () => {
  const p = await show();
  await fireEvent.press(screen.getByTestId('rename-save'));
  await fireEvent.changeText(screen.getByTestId('rename-name'), '   ');
  await fireEvent.press(screen.getByTestId('rename-save'));
  expect(p.onSave).not.toHaveBeenCalled();
});

it('can go back to the bank’s name', async () => {
  const p = await show({ current: 'Petrol', bankName: 'Shell' });
  await fireEvent.press(screen.getByTestId('rename-reset'));
  expect(p.onSave).toHaveBeenCalledWith({ name: null, everyTime: true, includePast: false });
});
