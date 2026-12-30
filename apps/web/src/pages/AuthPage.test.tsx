// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import AuthPage from './AuthPage';

const call = vi.fn();
vi.mock('../auth', () => ({ useAuth: () => ({ call, login: vi.fn() }) }));

describe('registration form', () => {
  it('shows validation errors without submitting empty fields', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuthPage mode="register" />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Enter a username.')).not.toBeNull();
    expect(screen.getByText('Enter your email address.')).not.toBeNull();
    expect(screen.getByText('Enter a password.')).not.toBeNull();
    expect(call).not.toHaveBeenCalled();
  });
});
