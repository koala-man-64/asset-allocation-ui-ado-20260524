import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithProviders } from '@/test/utils';
import { DataService } from '@/services/DataService';
import {
  emitConsoleLogStream,
  REALTIME_SUBSCRIBE_EVENT,
  REALTIME_UNSUBSCRIBE_EVENT
} from '@/services/realtimeBus';
import { JobDetailSheetLogsPanel } from '@/features/system-status/components/JobDetailSheetLogsPanel';

vi.mock('@/services/DataService', () => ({
  DataService: {
    getJobLogs: vi.fn()
  }
}));

const { toastSuccessSpy, toastErrorSpy, toastWarningSpy } = vi.hoisted(() => ({
  toastSuccessSpy: vi.fn(),
  toastErrorSpy: vi.fn(),
  toastWarningSpy: vi.fn()
}));

vi.mock('sonner', () => ({
  toast: {
    success: toastSuccessSpy,
    error: toastErrorSpy,
    warning: toastWarningSpy
  }
}));

const JOB_NAME = 'aca-job-backtest-runner';

const SNAPSHOT_RESPONSE = {
  jobName: JOB_NAME,
  runsRequested: 3,
  runsReturned: 1,
  tailLines: 10,
  runs: [
    {
      executionName: 'exec-001',
      startTime: '2026-05-15T14:31:00Z',
      tail: ['snapshot tail line'],
      consoleLogs: [
        {
          timestamp: '2026-05-15T14:31:01Z',
          stream_s: 'stdout',
          executionName: 'exec-001',
          message: 'snapshot console line'
        }
      ]
    }
  ]
};

function captureSubscribeEvents() {
  const subscribed: string[][] = [];
  const unsubscribed: string[][] = [];
  const onSubscribe = (event: Event) => {
    subscribed.push(
      ((event as CustomEvent<{ topics: string[] }>).detail?.topics || []).slice()
    );
  };
  const onUnsubscribe = (event: Event) => {
    unsubscribed.push(
      ((event as CustomEvent<{ topics: string[] }>).detail?.topics || []).slice()
    );
  };
  window.addEventListener(REALTIME_SUBSCRIBE_EVENT, onSubscribe);
  window.addEventListener(REALTIME_UNSUBSCRIBE_EVENT, onUnsubscribe);
  return {
    subscribed,
    unsubscribed,
    dispose: () => {
      window.removeEventListener(REALTIME_SUBSCRIBE_EVENT, onSubscribe);
      window.removeEventListener(REALTIME_UNSUBSCRIBE_EVENT, onUnsubscribe);
    }
  };
}

describe('JobDetailSheetLogsPanel', () => {
  beforeEach(() => {
    vi.mocked(DataService.getJobLogs).mockReset();
    toastSuccessSpy.mockReset();
    toastErrorSpy.mockReset();
    toastWarningSpy.mockReset();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) }
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the snapshot tail and subscribes to job + execution topics', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce(SNAPSHOT_RESPONSE);
    const capture = captureSubscribeEvents();

    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await waitFor(() => {
      expect(DataService.getJobLogs).toHaveBeenCalledWith(
        JOB_NAME,
        { runs: 3 },
        expect.any(AbortSignal)
      );
    });

    expect(await screen.findByText('snapshot console line')).toBeInTheDocument();
    expect(capture.subscribed.flat()).toEqual(
      expect.arrayContaining([
        `job-logs:${JOB_NAME}`,
        `job-logs:${JOB_NAME}/executions/exec-001`
      ])
    );

    capture.dispose();
  });

  it('appends incoming realtime lines while running', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce(SNAPSHOT_RESPONSE);

    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('snapshot console line');

    await act(async () => {
      emitConsoleLogStream({
        topic: `job-logs:${JOB_NAME}/executions/exec-001`,
        resourceType: 'job',
        resourceName: JOB_NAME,
        lines: [
          {
            id: 'live-1',
            message: 'live line one',
            timestamp: '2026-05-15T14:31:02Z',
            stream_s: 'stdout'
          }
        ]
      });
    });

    expect(await screen.findByText('live line one')).toBeInTheDocument();
  });

  it('drops realtime lines while paused and rejoins on resume', async () => {
    vi.mocked(DataService.getJobLogs)
      .mockResolvedValueOnce(SNAPSHOT_RESPONSE)
      .mockResolvedValueOnce({
        ...SNAPSHOT_RESPONSE,
        runs: [
          {
            ...SNAPSHOT_RESPONSE.runs[0],
            consoleLogs: [
              {
                timestamp: '2026-05-15T14:31:05Z',
                stream_s: 'stdout',
                executionName: 'exec-001',
                message: 'resume snapshot line'
              }
            ]
          }
        ]
      });

    const user = userEvent.setup();
    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('snapshot console line');

    // Pause the tail
    await user.click(screen.getByTestId('job-sheet-logs-pause'));
    expect(screen.getByTestId('job-sheet-logs-paused-banner')).toBeInTheDocument();
    expect(screen.getByTestId('job-sheet-logs-pause')).toHaveAttribute('aria-pressed', 'true');

    // Lines arriving while paused are dropped
    await act(async () => {
      emitConsoleLogStream({
        topic: `job-logs:${JOB_NAME}/executions/exec-001`,
        resourceType: 'job',
        resourceName: JOB_NAME,
        lines: [
          {
            id: 'dropped-1',
            message: 'should not appear',
            timestamp: '2026-05-15T14:31:03Z',
            stream_s: 'stdout'
          }
        ]
      });
    });

    expect(screen.queryByText('should not appear')).not.toBeInTheDocument();

    // Resume re-fetches the snapshot and rejoins live
    await user.click(screen.getByTestId('job-sheet-logs-pause'));
    expect(screen.queryByTestId('job-sheet-logs-paused-banner')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(DataService.getJobLogs).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('resume snapshot line')).toBeInTheDocument();
  });

  it('refetches when the Refresh button is pressed', async () => {
    vi.mocked(DataService.getJobLogs)
      .mockResolvedValueOnce(SNAPSHOT_RESPONSE)
      .mockResolvedValueOnce({
        ...SNAPSHOT_RESPONSE,
        runs: [
          {
            ...SNAPSHOT_RESPONSE.runs[0],
            consoleLogs: [
              {
                timestamp: '2026-05-15T14:31:10Z',
                stream_s: 'stdout',
                executionName: 'exec-001',
                message: 'after refresh'
              }
            ]
          }
        ]
      });

    const user = userEvent.setup();
    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('snapshot console line');

    await user.click(screen.getByTestId('job-sheet-logs-refresh'));

    await waitFor(() => {
      expect(DataService.getJobLogs).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('after refresh')).toBeInTheDocument();
  });

  it('renders the not-configured info envelope when the API rejects with that error', async () => {
    vi.mocked(DataService.getJobLogs).mockRejectedValueOnce(
      new Error('Azure job log retrieval is not configured for this environment.')
    );

    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} />);

    expect(
      await screen.findByText(/Live job logs are not configured for this environment/i)
    ).toBeInTheDocument();
  });

  it('refetches the snapshot when startTime changes', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValue(SNAPSHOT_RESPONSE);

    const { rerender } = renderWithProviders(
      <JobDetailSheetLogsPanel jobName={JOB_NAME} startTime="2026-05-15T14:31:00Z" />
    );

    await waitFor(() => {
      expect(DataService.getJobLogs).toHaveBeenCalledTimes(1);
    });

    rerender(
      <JobDetailSheetLogsPanel jobName={JOB_NAME} startTime="2026-05-15T15:00:00Z" />
    );

    await waitFor(() => {
      expect(DataService.getJobLogs).toHaveBeenCalledTimes(2);
    });
  });

  it('unsubscribes from topics when unmounted', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValue(SNAPSHOT_RESPONSE);
    const capture = captureSubscribeEvents();

    const { unmount } = renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} />);

    await screen.findByText('snapshot console line');

    unmount();

    expect(capture.unsubscribed.flat()).toEqual(
      expect.arrayContaining([`job-logs:${JOB_NAME}`])
    );

    capture.dispose();
  });

  it('filters visible lines to stdout when the stdout toggle is selected', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      ...SNAPSHOT_RESPONSE,
      runs: [
        {
          ...SNAPSHOT_RESPONSE.runs[0],
          consoleLogs: [
            {
              timestamp: '2026-05-15T14:31:01Z',
              stream_s: 'stdout',
              executionName: 'exec-001',
              message: 'plain stdout line'
            },
            {
              timestamp: '2026-05-15T14:31:02Z',
              stream_s: 'stderr',
              executionName: 'exec-001',
              message: 'noisy stderr line'
            }
          ]
        }
      ]
    });

    const user = userEvent.setup();
    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('plain stdout line');
    expect(screen.getByText('noisy stderr line')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Show only stdout lines' }));

    expect(screen.getByText('plain stdout line')).toBeInTheDocument();
    expect(screen.queryByText('noisy stderr line')).not.toBeInTheDocument();
  });

  it('shows the visual-only filter banner when no lines match the active stream', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      ...SNAPSHOT_RESPONSE,
      runs: [
        {
          ...SNAPSHOT_RESPONSE.runs[0],
          consoleLogs: [
            {
              timestamp: '2026-05-15T14:31:01Z',
              stream_s: 'stdout',
              executionName: 'exec-001',
              message: 'only stdout here'
            }
          ]
        }
      ]
    });

    const user = userEvent.setup();
    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('only stdout here');
    await user.click(screen.getByRole('radio', { name: 'Show only stderr lines' }));

    expect(screen.getByTestId('job-sheet-logs-stream-filter-empty')).toHaveTextContent(
      /No lines match the current filters/i
    );
    expect(screen.queryByText('only stdout here')).not.toBeInTheDocument();
  });

  it('keeps the All toggle selected when the user re-clicks it (no empty-string state)', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce(SNAPSHOT_RESPONSE);

    const user = userEvent.setup();
    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('snapshot console line');

    const allToggle = screen.getByRole('radio', { name: 'Show all streams' });
    expect(allToggle).toHaveAttribute('aria-checked', 'true');

    // Re-clicking the active toggle in a ToggleGroup fires onValueChange('');
    // the panel should ignore that and keep the selection.
    await user.click(allToggle);
    expect(allToggle).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('snapshot console line')).toBeInTheDocument();
  });

  it('filters visible lines by case-insensitive substring search', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      ...SNAPSHOT_RESPONSE,
      runs: [
        {
          ...SNAPSHOT_RESPONSE.runs[0],
          consoleLogs: [
            {
              timestamp: '2026-05-15T14:31:01Z',
              stream_s: 'stdout',
              executionName: 'exec-001',
              message: 'INFO ingest started'
            },
            {
              timestamp: '2026-05-15T14:31:02Z',
              stream_s: 'stderr',
              executionName: 'exec-001',
              message: 'ERROR ingest failed: timeout'
            },
            {
              timestamp: '2026-05-15T14:31:03Z',
              stream_s: 'stdout',
              executionName: 'exec-001',
              message: 'INFO retrying'
            }
          ]
        }
      ]
    });

    const user = userEvent.setup();
    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('INFO ingest started');
    // Use a substring matcher that doesn't span a highlight <mark> boundary.
    expect(screen.getByText(/ERROR ingest failed/)).toBeInTheDocument();

    // Type a case-insensitive substring; only matching lines should remain.
    await user.type(screen.getByTestId('job-sheet-logs-search'), 'error');

    expect(screen.queryByText('INFO ingest started')).not.toBeInTheDocument();
    expect(screen.queryByText('INFO retrying')).not.toBeInTheDocument();
    expect(screen.getByText(/ingest failed/)).toBeInTheDocument();
  });

  it('clears the search input via the inline clear button and restores full feed', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      ...SNAPSHOT_RESPONSE,
      runs: [
        {
          ...SNAPSHOT_RESPONSE.runs[0],
          consoleLogs: [
            {
              timestamp: '2026-05-15T14:31:01Z',
              stream_s: 'stdout',
              executionName: 'exec-001',
              message: 'alpha line'
            },
            {
              timestamp: '2026-05-15T14:31:02Z',
              stream_s: 'stdout',
              executionName: 'exec-001',
              message: 'beta line'
            }
          ]
        }
      ]
    });

    const user = userEvent.setup();
    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('alpha line');
    await user.type(screen.getByTestId('job-sheet-logs-search'), 'alpha');
    expect(screen.queryByText('beta line')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('job-sheet-logs-search-clear'));
    expect(screen.getByText('alpha line')).toBeInTheDocument();
    expect(screen.getByText('beta line')).toBeInTheDocument();
    expect(screen.queryByTestId('job-sheet-logs-search-clear')).not.toBeInTheDocument();
  });

  it('highlights matching substrings in the visible tail when searching', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      ...SNAPSHOT_RESPONSE,
      runs: [
        {
          ...SNAPSHOT_RESPONSE.runs[0],
          consoleLogs: [
            {
              timestamp: '2026-05-15T14:31:01Z',
              stream_s: 'stderr',
              executionName: 'exec-001',
              message: 'ERROR: timeout — retrying'
            }
          ]
        }
      ]
    });

    const user = userEvent.setup();
    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText(/ERROR: timeout/);

    await user.type(screen.getByTestId('job-sheet-logs-search'), 'timeout');

    const marks = screen.getAllByTestId('job-sheet-logs-tail-highlight');
    expect(marks).toHaveLength(1);
    expect(marks[0].textContent).toBe('timeout');
  });

  it('shows a Jump-to-bottom button after the user scrolls up and hides it on click', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      ...SNAPSHOT_RESPONSE,
      runs: [
        {
          ...SNAPSHOT_RESPONSE.runs[0],
          consoleLogs: [
            {
              timestamp: '2026-05-15T14:31:01Z',
              stream_s: 'stdout',
              executionName: 'exec-001',
              message: 'first line'
            }
          ]
        }
      ]
    });

    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('first line');
    expect(screen.queryByTestId('job-sheet-logs-jump-to-bottom')).not.toBeInTheDocument();

    // Simulate the user scrolling up: stub the viewport's scroll geometry to
    // place it well above the bottom, then fire a scroll event.
    const viewport = screen.getByTestId('job-sheet-logs-tail');
    Object.defineProperty(viewport, 'scrollHeight', { configurable: true, value: 500 });
    Object.defineProperty(viewport, 'clientHeight', { configurable: true, value: 100 });
    Object.defineProperty(viewport, 'scrollTop', { configurable: true, value: 100, writable: true });
    fireEvent.scroll(viewport);

    const jumpButton = await screen.findByTestId('job-sheet-logs-jump-to-bottom');
    expect(jumpButton).toBeInTheDocument();

    // Click jump-to-bottom; verify the button disappears and the viewport
    // gets scrolled to its full scrollHeight.
    fireEvent.click(jumpButton);
    expect(viewport.scrollTop).toBe(500);
    expect(screen.queryByTestId('job-sheet-logs-jump-to-bottom')).not.toBeInTheDocument();
  });

  it('does not render Jump-to-bottom when there are no visible lines', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      ...SNAPSHOT_RESPONSE,
      runs: [
        {
          ...SNAPSHOT_RESPONSE.runs[0],
          consoleLogs: [
            {
              timestamp: '2026-05-15T14:31:01Z',
              stream_s: 'stdout',
              executionName: 'exec-001',
              message: 'lonely line'
            }
          ]
        }
      ]
    });

    const user = userEvent.setup();
    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('lonely line');

    // Scroll up so the button would normally appear...
    const viewport = screen.getByTestId('job-sheet-logs-tail');
    Object.defineProperty(viewport, 'scrollHeight', { configurable: true, value: 500 });
    Object.defineProperty(viewport, 'clientHeight', { configurable: true, value: 100 });
    Object.defineProperty(viewport, 'scrollTop', { configurable: true, value: 50, writable: true });
    fireEvent.scroll(viewport);
    await screen.findByTestId('job-sheet-logs-jump-to-bottom');

    // ...then apply a search that filters every line; the button should hide
    // because there are no visible lines to anchor against.
    await user.type(screen.getByTestId('job-sheet-logs-search'), 'never-matches');
    expect(screen.queryByTestId('job-sheet-logs-jump-to-bottom')).not.toBeInTheDocument();
  });

  it('copies the visible tail to the clipboard and toasts on success', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      ...SNAPSHOT_RESPONSE,
      runs: [
        {
          ...SNAPSHOT_RESPONSE.runs[0],
          consoleLogs: [
            {
              timestamp: '2026-05-15T14:31:01Z',
              stream_s: 'stdout',
              executionName: 'exec-001',
              message: 'first line'
            },
            {
              timestamp: '2026-05-15T14:31:02Z',
              stream_s: 'stderr',
              executionName: 'exec-001',
              message: 'second line'
            }
          ]
        }
      ]
    });

    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('first line');
    fireEvent.click(screen.getByTestId('job-sheet-logs-copy'));

    const writeText = navigator.clipboard.writeText as ReturnType<typeof vi.fn>;
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0]).toBe(
      '2026-05-15T14:31:01Z [stdout] first line\n2026-05-15T14:31:02Z [stderr] second line'
    );
    await waitFor(() => {
      expect(toastSuccessSpy).toHaveBeenCalledWith('Copied 2 lines to clipboard');
    });
  });

  it('copies only the filtered subset when a stream filter is active', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      ...SNAPSHOT_RESPONSE,
      runs: [
        {
          ...SNAPSHOT_RESPONSE.runs[0],
          consoleLogs: [
            {
              timestamp: '2026-05-15T14:31:01Z',
              stream_s: 'stdout',
              executionName: 'exec-001',
              message: 'normal'
            },
            {
              timestamp: '2026-05-15T14:31:02Z',
              stream_s: 'stderr',
              executionName: 'exec-001',
              message: 'failure'
            }
          ]
        }
      ]
    });

    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('normal');
    // Use fireEvent rather than userEvent here: userEvent.setup() in v14 swaps
    // navigator.clipboard with its own internal mock, which would mask the
    // beforeEach vi.fn() and break the writeText assertion below.
    fireEvent.click(screen.getByRole('radio', { name: 'Show only stderr lines' }));
    fireEvent.click(screen.getByTestId('job-sheet-logs-copy'));

    const writeText = navigator.clipboard.writeText as ReturnType<typeof vi.fn>;
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0]).toBe('2026-05-15T14:31:02Z [stderr] failure');
    await waitFor(() => {
      expect(toastSuccessSpy).toHaveBeenCalledWith('Copied 1 line to clipboard');
    });
  });

  it('disables Copy when the visible tail is empty', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      ...SNAPSHOT_RESPONSE,
      runs: [{ ...SNAPSHOT_RESPONSE.runs[0], tail: [], consoleLogs: [] }]
    });

    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    // Wait for the empty-state copy so we know the snapshot landed.
    await screen.findByText(/Waiting for live console output/i);
    expect(screen.getByTestId('job-sheet-logs-copy')).toBeDisabled();
  });

  it('toasts an error when navigator.clipboard is unavailable', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce(SNAPSHOT_RESPONSE);
    // Override the beforeEach clipboard mock with an unavailable value.
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });

    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('snapshot console line');
    fireEvent.click(screen.getByTestId('job-sheet-logs-copy'));

    await waitFor(() => {
      expect(toastErrorSpy).toHaveBeenCalledWith('Clipboard is not available in this browser.');
    });
  });

  it('toasts the failure message when clipboard.writeText rejects', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce(SNAPSHOT_RESPONSE);
    // Override the beforeEach clipboard with a rejecting writeText.
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) }
    });

    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('snapshot console line');
    fireEvent.click(screen.getByTestId('job-sheet-logs-copy'));

    await waitFor(() => {
      expect(toastErrorSpy).toHaveBeenCalledWith('Failed to copy logs: denied');
    });
  });

  it('shows the no-match banner when the search excludes every buffered line', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      ...SNAPSHOT_RESPONSE,
      runs: [
        {
          ...SNAPSHOT_RESPONSE.runs[0],
          consoleLogs: [
            {
              timestamp: '2026-05-15T14:31:01Z',
              stream_s: 'stdout',
              executionName: 'exec-001',
              message: 'only-line'
            }
          ]
        }
      ]
    });

    const user = userEvent.setup();
    renderWithProviders(<JobDetailSheetLogsPanel jobName={JOB_NAME} jobStatus="running" />);

    await screen.findByText('only-line');
    await user.type(screen.getByTestId('job-sheet-logs-search'), 'never-appears');

    expect(screen.getByTestId('job-sheet-logs-stream-filter-empty')).toHaveTextContent(
      /No lines match the current filters/i
    );
    expect(screen.queryByText('only-line')).not.toBeInTheDocument();
  });
});
