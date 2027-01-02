import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { usePolicySession } from '@repo/shared';
import { expect, it, vi } from 'vitest';
import { PolicyProvider } from '../policy-provider';

const navigation = vi.hoisted(() => ({ pathname: '/admin' }));

vi.mock('next/navigation', () => ({
  usePathname: () => navigation.pathname,
}));

vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({
    isLoaded: true,
    sessionId: 'staff-session',
    userId: 'staff-user',
    signOut: vi.fn(),
  }),
}));

vi.mock('@repo/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@repo/shared')>()),
  usePolicySession: vi.fn(() => ({
    appPending: [
      { type: 'terms_of_service', version: '1.0', acceptedAt: null },
    ],
  })),
}));

it.each(['/admin', '/admin/dashboard', '/admin/moderations'])(
  'skips policy for %s and checks it when the same session opens social group administration',
  (pathname) => {
    const queryClient = new QueryClient();
    navigation.pathname = pathname;
    vi.mocked(usePolicySession).mockClear();
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <PolicyProvider>
          <p>Protected page</p>
        </PolicyProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Protected page')).toBeTruthy();
    expect(usePolicySession).toHaveBeenCalledWith('staff-session', false);

    navigation.pathname = '/groups/example/admin';
    rerender(
      <QueryClientProvider client={queryClient}>
        <PolicyProvider>
          <p>Protected page</p>
        </PolicyProvider>
      </QueryClientProvider>,
    );

    expect(usePolicySession).toHaveBeenCalledWith('staff-session', true);
    expect(
      screen.getByRole('heading', { name: 'Điều khoản và quyền riêng tư' }),
    ).toBeTruthy();
    expect(screen.queryByText('Protected page')).toBeNull();
  },
);
