import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';

import { findNavItem, NAV_SECTIONS, createDefaultNavOrderBySection } from '@/app/navigationModel';
import { LeftNavigation } from '../components/layout/LeftNavigation';
import { SidebarProvider, SidebarTrigger } from '../components/ui/sidebar';
import { useUIStore, UI_STORAGE_KEY } from '@/stores/useUIStore';

vi.mock('lucide-react', () => ({
  Activity: () => <div data-testid="icon-activity" />,
  BadgeDollarSign: () => <div data-testid="icon-badge-dollar-sign" />,
  Briefcase: () => <div data-testid="icon-briefcase" />,
  Cookie: () => <div data-testid="icon-cookie" />,
  Database: () => <div data-testid="icon-database" />,
  Layers3: () => <div data-testid="icon-layers-3" />,
  Landmark: () => <div data-testid="icon-landmark" />,
  Library: () => <div data-testid="icon-library" />,
  LogIn: () => <div data-testid="icon-login" />,
  LogOut: () => <div data-testid="icon-logout" />,
  Target: () => <div data-testid="icon-target" />,
  Folder: () => <div data-testid="icon-folder" />,
  Globe: () => <div data-testid="icon-globe" />,
  History: () => <div data-testid="icon-history" />,
  Orbit: () => <div data-testid="icon-orbit" />,
  Bug: () => <div data-testid="icon-bug" />,
  Filter: () => <div data-testid="icon-filter" />,
  Sparkles: () => <div data-testid="icon-sparkles" />,
  SlidersHorizontal: () => <div data-testid="icon-sliders" />,
  ScanSearch: () => <div data-testid="icon-scan" />,
  BarChart3: () => <div data-testid="icon-bar-chart" />,
  PanelLeftIcon: () => <span>icon-panel-left</span>,
  XIcon: () => <span>icon-x</span>,
  ChevronDown: () => <span>icon-down</span>,
  ChevronLeft: () => <span>icon-left</span>,
  ChevronRight: () => <span>icon-right</span>,
  ChevronUp: () => <span>icon-up</span>,
  Pin: () => <div data-testid="icon-pin" />,
  PinOff: () => <div data-testid="icon-pinoff" />,
  GripVertical: () => <div data-testid="icon-grip" />
}));

const mockAuth = vi.hoisted(() => ({
  authenticated: true,
  phase: 'authenticated',
  signIn: vi.fn(),
  signOut: vi.fn()
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    authenticated: mockAuth.authenticated,
    phase: mockAuth.phase,
    signIn: mockAuth.signIn,
    signOut: mockAuth.signOut
  })
}));

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0
      }
    }
  });
}

function LocationProbe() {
  const location = useLocation();

  return (
    <div data-testid="location-probe">{`${location.pathname}${location.search}${location.hash}`}</div>
  );
}

function setViewportWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width
  });
  window.dispatchEvent(new Event('resize'));
}

function navSnapshot(paths: string[]) {
  return paths.map((path) => ({
    name: findNavItem(path)?.label ?? path,
    path
  }));
}

function getRenderedLinks() {
  return screen.getAllByRole('link').map((link) => ({
    name: link.getAttribute('aria-label') ?? link.textContent?.trim() ?? '',
    path: new URL((link as HTMLAnchorElement).href).pathname
  }));
}

function renderNavigation(initialEntries: string[] = ['/system-status']) {
  const queryClient = createTestQueryClient();

  return render(
    <QueryClientProvider client={queryClient}>
      <SidebarProvider defaultOpen>
        <MemoryRouter initialEntries={initialEntries}>
          <SidebarTrigger aria-label="Open navigation" />
          <LeftNavigation />
          <LocationProbe />
        </MemoryRouter>
      </SidebarProvider>
    </QueryClientProvider>
  );
}

function resetNavigationState() {
  act(() => {
    useUIStore.setState({
      pinnedNavPaths: [],
      navOrderBySection: createDefaultNavOrderBySection()
    });
  });
}

describe('LeftNavigation', () => {
  beforeEach(() => {
    mockAuth.authenticated = true;
    mockAuth.phase = 'authenticated';
    mockAuth.signIn.mockReset();
    mockAuth.signOut.mockReset();
    setViewportWidth(1280);
    document.cookie = 'ag_pinned_tabs=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    window.localStorage.clear();
    window.localStorage.removeItem(UI_STORAGE_KEY);
    resetNavigationState();
  });

  it('renders the default navigation model with hrefs and active state', () => {
    renderNavigation();

    expect(getRenderedLinks()).toEqual(
      navSnapshot(NAV_SECTIONS.flatMap((section) => section.items.map((item) => item.path)))
    );
    const systemStatusLink = screen.getByRole('link', { name: 'System Status' });
    expect(systemStatusLink).toHaveAttribute('aria-current', 'page');
    expect(systemStatusLink.className).not.toContain('({ isActive })');
    expect(systemStatusLink.className).toContain('pr-[5.5rem]');
    expect(
      screen.getByRole('button', { name: 'Pin System Status to top' }).parentElement
    ).toHaveClass('w-20');
    expect(screen.queryByRole('link', { name: 'Login' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Collapse navigation' })).toBeInTheDocument();
    expect(screen.getByText('UPTIME CLOCK')).toBeInTheDocument();
    expect(screen.getByText('DATA ACCESS')).toBeInTheDocument();
    expect(screen.getByText('MONITORING')).toBeInTheDocument();
    expect(screen.queryByText('DATA HYGIENE')).not.toBeInTheDocument();
    expect(screen.getByText('STRATEGY SETUP')).toBeInTheDocument();
    expect(screen.getByText('PORTFOLIO & TRADING')).toBeInTheDocument();
    expect(screen.queryByText('OPS TOOLS')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Debug Symbols' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Runtime Config' })).not.toBeInTheDocument();
  });

  it('resizes the desktop navigation from the separator handle', async () => {
    renderNavigation();

    const sidebarWrapper = document.querySelector('[data-slot="sidebar-wrapper"]') as HTMLElement;
    const resizeHandle = screen.getByRole('separator', { name: 'Resize navigation' });

    expect(sidebarWrapper.style.getPropertyValue('--sidebar-width')).toBe('256px');
    expect(resizeHandle).toHaveAttribute('aria-valuenow', '256');

    fireEvent.pointerDown(resizeHandle, { clientX: 256 });

    await waitFor(() => {
      expect(document.body.style.cursor).toBe('ew-resize');
    });

    fireEvent.pointerMove(window, { clientX: 340 });
    fireEvent.pointerUp(window);

    await waitFor(() => {
      expect(sidebarWrapper.style.getPropertyValue('--sidebar-width')).toBe('340px');
    });
    expect(window.localStorage.getItem('sidebar_width_px')).toBe('340');
  });

  it('navigates through the shell when a nav link is clicked', async () => {
    renderNavigation();

    fireEvent.click(screen.getByRole('link', { name: 'Data Explorer' }));

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/data-explorer');
    });
  });

  it('renders a customized store-backed order with pinned items first', () => {
    act(() => {
      useUIStore.setState({
        pinnedNavPaths: ['/strategies', '/system-status'],
        navOrderBySection: {
          'market-intelligence': ['/stock-detail', '/stock-explorer'],
          'live-operations': [
            '/postgres-explorer',
            '/data-explorer',
            '/regimes',
            '/system-status',
            '/intraday-monitor',
            '/debug-symbols',
            '/runtime-config',
            '/strategies',
            '/backtests',
            '/accounts',
            '/portfolios',
            '/trade-desk'
          ]
        }
      });
    });

    renderNavigation(['/strategies']);

    expect(screen.getByText('PINNED')).toBeInTheDocument();
    expect(getRenderedLinks()).toEqual(
      navSnapshot([
        '/strategies',
        '/system-status',
        '/stock-detail',
        '/stock-explorer',
        '/market-signals',
        '/quiver-gold',
        '/postgres-explorer',
        '/data-explorer',
        '/regimes',
        '/intraday-monitor',
        '/backtests',
        '/accounts',
        '/portfolios',
        '/trade-desk',
        '/strategy-configurations'
      ])
    );
    expect(screen.getByRole('link', { name: 'Configurations' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Strategy Exploration' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Universe Configurations' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ranking Configurations' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Strategies' })).toHaveAttribute(
      'aria-current',
      'page'
    );
  });

  it('moves strategies to the pinned section without duplication', async () => {
    renderNavigation();

    fireEvent.click(screen.getByRole('button', { name: 'Pin Strategies to top' }));

    await waitFor(() => {
      expect(screen.getByText('PINNED')).toBeInTheDocument();
      expect(screen.getAllByRole('link', { name: 'Strategies' })).toHaveLength(1);
    });

    expect(useUIStore.getState().pinnedNavPaths).toEqual(['/strategies']);
    expect(getRenderedLinks().slice(0, 4)).toEqual(
      navSnapshot(['/strategies', '/stock-explorer', '/market-signals', '/quiver-gold'])
    );
  });

  it('supports visible non-drag reorder buttons on desktop navigation', async () => {
    renderNavigation();

    const liveOperationsBefore = useUIStore.getState().navOrderBySection['live-operations'];
    const regimesIndex = liveOperationsBefore.indexOf('/regimes');
    const previousPath = liveOperationsBefore[regimesIndex - 1];

    expect(regimesIndex).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Move Regime Monitor up' }));

    await waitFor(() => {
      const liveOperationsAfter = useUIStore.getState().navOrderBySection['live-operations'];
      expect(liveOperationsAfter.indexOf('/regimes')).toBe(regimesIndex - 1);
      expect(liveOperationsAfter.indexOf(previousPath)).toBe(regimesIndex);
    });
  });

  it('migrates legacy pinned tabs from the cookie when no nav customization is persisted', async () => {
    window.localStorage.setItem(
      UI_STORAGE_KEY,
      JSON.stringify({
        state: {
          isDarkMode: false,
          benchmark: 'SPY',
          costModel: 'Passive bps',
          dateRange: { start: '2020-01-01', end: '2025-01-01' }
        },
        version: 0
      })
    );
    document.cookie = 'ag_pinned_tabs=["/rankings","/strategies"]; path=/';

    renderNavigation(['/rankings']);

    await waitFor(() => {
      expect(useUIStore.getState().pinnedNavPaths).toEqual(['/strategies']);
    });

    expect(getRenderedLinks().slice(0, 5)).toEqual(
      navSnapshot([
        '/strategies',
        '/stock-explorer',
        '/market-signals',
        '/quiver-gold',
        '/stock-detail'
      ])
    );
    expect(screen.getAllByRole('link', { name: 'Strategies' })).toHaveLength(1);
  });

  it('opens the navigation as a sheet on narrow viewports', async () => {
    setViewportWidth(640);

    renderNavigation();

    expect(screen.queryByRole('link', { name: 'Stock Explorer' })).not.toBeInTheDocument();
    expect(screen.queryByText('UPTIME CLOCK')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));

    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Stock Explorer' })).toHaveAttribute(
        'aria-label',
        'Stock Explorer'
      );
    });
    expect(screen.getByText('UPTIME CLOCK')).toBeInTheDocument();
  });
});
