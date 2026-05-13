import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LeftNavigation } from '@/app/components/layout/LeftNavigation';
import { SidebarProvider } from '@/app/components/ui/sidebar';
import { clearAssociatedAuthCookies } from '@/services/authCookieCleanup';

const toastSuccess = vi.hoisted(() => vi.fn());
const toastWarning = vi.hoisted(() => vi.fn());
const mockSignOut = vi.hoisted(() => vi.fn());

vi.mock('sonner', () => ({
  toast: {
    success: toastSuccess,
    warning: toastWarning
  }
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    signOut: mockSignOut
  })
}));

vi.mock('@/services/authCookieCleanup', () => ({
  clearAssociatedAuthCookies: vi.fn()
}));

function renderLeftNavigation() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false
      }
    }
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <SidebarProvider defaultOpen>
          <LeftNavigation />
        </SidebarProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('LeftNavigation auth cookie utility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(clearAssociatedAuthCookies).mockReturnValue(6);
  });

  it('starts oauth2-proxy sign-out from the footer link', async () => {
    renderLeftNavigation();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => {
      expect(clearAssociatedAuthCookies).toHaveBeenCalledTimes(1);
      expect(mockSignOut).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText('Starting sign-out.')).toBeInTheDocument();
    expect(toastSuccess).toHaveBeenCalledWith('Starting sign-out.');
    expect(toastWarning).not.toHaveBeenCalled();
  });
});
