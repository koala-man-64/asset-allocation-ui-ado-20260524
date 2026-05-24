import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithProviders } from '@/test/utils';
import { DataService } from '@/services/DataService';
import {
  emitConsoleLogStream,
  REALTIME_SUBSCRIBE_EVENT,
  REALTIME_UNSUBSCRIBE_EVENT
} from '@/services/realtimeBus';
import {
  JobLogStreamPanel,
  type JobLogStreamTarget
} from '@/features/system-status/components/JobLogStreamPanel';

vi.mock('@/services/DataService', () => ({
  DataService: {
    getJobLogs: vi.fn(),
    getSystemHealth: vi.fn()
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

const JOBS: JobLogStreamTarget[] = [
  {
    name: 'alpha-job',
    label: 'Bronze / market / alpha-job',
    layerName: 'Bronze',
    domainName: 'market',
    recentStatus: 'success',
    startTime: '2026-03-10T12:00:00Z'
  },
  {
    name: 'beta-job',
    label: 'Silver / finance / beta-job',
    layerName: 'Silver',
    domainName: 'finance',
    runningState: 'Running',
    recentStatus: 'running',
    startTime: '2026-03-11T12:00:00Z'
  }
];

function ControlledJobLogStreamPanel({
  initialJobName = 'alpha-job',
  jobs = JOBS
}: {
  initialJobName?: string;
  jobs?: JobLogStreamTarget[];
}) {
  const [selectedJobName, setSelectedJobName] = useState(initialJobName);
  return (
    <JobLogStreamPanel
      jobs={jobs}
      selectedJobName={selectedJobName}
      onSelectedJobNameChange={setSelectedJobName}
    />
  );
}

describe('JobLogStreamPanel', () => {
  beforeEach(() => {
    vi.mocked(DataService.getJobLogs).mockReset();
    vi.mocked(DataService.getSystemHealth).mockReset();
    vi.mocked(DataService.getSystemHealth).mockResolvedValue({
      overall: 'healthy',
      dataLayers: [],
      recentJobs: [],
      alerts: [],
      resources: []
    });
    toastSuccessSpy.mockReset();
    toastErrorSpy.mockReset();
    toastWarningSpy.mockReset();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) }
    });
    if (!Element.prototype.hasPointerCapture) {
      Object.defineProperty(Element.prototype, 'hasPointerCapture', {
        configurable: true,
        value: () => false
      });
    }
    if (!Element.prototype.setPointerCapture) {
      Object.defineProperty(Element.prototype, 'setPointerCapture', {
        configurable: true,
        value: () => {}
      });
    }
    if (!Element.prototype.releasePointerCapture) {
      Object.defineProperty(Element.prototype, 'releasePointerCapture', {
        configurable: true,
        value: () => {}
      });
    }
    if (!Element.prototype.scrollIntoView) {
      Object.defineProperty(Element.prototype, 'scrollIntoView', {
        configurable: true,
        value: () => {}
      });
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('streams one selected job at a time and switches topics when the dropdown changes', async () => {
    const subscribeTopics: string[][] = [];
    const unsubscribeTopics: string[][] = [];
    const captureSubscribe = (event: Event) => {
      subscribeTopics.push(
        ((event as CustomEvent<{ topics: string[] }>).detail?.topics || []).slice()
      );
    };
    const captureUnsubscribe = (event: Event) => {
      unsubscribeTopics.push(
        ((event as CustomEvent<{ topics: string[] }>).detail?.topics || []).slice()
      );
    };
    window.addEventListener(REALTIME_SUBSCRIBE_EVENT, captureSubscribe);
    window.addEventListener(REALTIME_UNSUBSCRIBE_EVENT, captureUnsubscribe);

    vi.mocked(DataService.getJobLogs)
      .mockResolvedValueOnce({
        jobName: 'alpha-job',
        runsRequested: 3,
        runsReturned: 1,
        tailLines: 10,
        runs: [
          {
            executionName: 'alpha-exec-001',
            startTime: '2026-03-10T12:00:00Z',
            tail: ['alpha snapshot'],
            consoleLogs: [
              {
                timestamp: '2026-03-10T12:00:01Z',
                stream_s: 'stdout',
                executionName: 'alpha-exec-001',
                message: 'alpha snapshot'
              }
            ]
          }
        ]
      })
      .mockResolvedValueOnce({
        jobName: 'beta-job',
        runsRequested: 3,
        runsReturned: 1,
        tailLines: 10,
        runs: [
          {
            executionName: 'beta-exec-001',
            startTime: '2026-03-11T12:00:00Z',
            tail: ['beta snapshot'],
            consoleLogs: [
              {
                timestamp: '2026-03-11T12:00:01Z',
                stream_s: 'stdout',
                executionName: 'beta-exec-001',
                message: 'beta snapshot'
              }
            ]
          }
        ]
      });

    const user = userEvent.setup();
    renderWithProviders(<ControlledJobLogStreamPanel />);

    await waitFor(() => {
      expect(DataService.getJobLogs).toHaveBeenCalledWith(
        'alpha-job',
        { runs: 3 },
        expect.any(AbortSignal)
      );
    });

    expect(await screen.findByText('alpha snapshot')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'timestamp' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'stream_s' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'message' })).toBeInTheDocument();
    // Scope the stdout assertion to the tail viewport so the new stream-filter
    // toggle (which also renders the literal "stdout") doesn't ambiguate the match.
    expect(
      within(screen.getByTestId('job-log-stream-tail')).getByText('stdout')
    ).toBeInTheDocument();
    expect(subscribeTopics.flat()).toEqual(
      expect.arrayContaining(['job-logs:alpha-job', 'job-logs:alpha-job/executions/alpha-exec-001'])
    );

    await user.click(screen.getByRole('combobox', { name: /monitored job/i }));
    expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual([
      'Bronze / market / alpha-job',
      'Silver / finance / beta-job'
    ]);
    await user.click(await screen.findByRole('option', { name: 'Silver / finance / beta-job' }));

    await waitFor(() => {
      expect(DataService.getJobLogs).toHaveBeenLastCalledWith(
        'beta-job',
        { runs: 3 },
        expect.any(AbortSignal)
      );
    });

    expect(unsubscribeTopics.flat()).toEqual(
      expect.arrayContaining(['job-logs:alpha-job', 'job-logs:alpha-job/executions/alpha-exec-001'])
    );
    expect(subscribeTopics.flat()).toEqual(
      expect.arrayContaining(['job-logs:beta-job', 'job-logs:beta-job/executions/beta-exec-001'])
    );
    expect(await screen.findByText('beta snapshot')).toBeInTheDocument();

    await act(async () => {
      emitConsoleLogStream({
        topic: 'job-logs:beta-job/executions/beta-exec-001',
        resourceType: 'job',
        resourceName: 'beta-job',
        lines: [
          {
            id: 'line-1',
            message: 'beta live line',
            timestamp: '2026-03-11T12:00:02Z',
            stream_s: 'stderr'
          }
        ]
      });
    });

    await waitFor(() => {
      expect(screen.getByText('beta live line')).toBeInTheDocument();
    });
    // Scope to the tail viewport so the new stream-filter toggle doesn't ambiguate.
    expect(
      within(screen.getByTestId('job-log-stream-tail')).getByText('stderr')
    ).toBeInTheDocument();

    window.removeEventListener(REALTIME_SUBSCRIBE_EVENT, captureSubscribe);
    window.removeEventListener(REALTIME_UNSUBSCRIBE_EVENT, captureUnsubscribe);
  });

  it('ignores stale snapshot responses after the selected job changes', async () => {
    let resolveAlpha: (value: Awaited<ReturnType<typeof DataService.getJobLogs>>) => void = () =>
      undefined;
    const alphaSnapshot = new Promise<Awaited<ReturnType<typeof DataService.getJobLogs>>>(
      (resolve) => {
        resolveAlpha = resolve;
      }
    );
    vi.mocked(DataService.getJobLogs)
      .mockReturnValueOnce(alphaSnapshot)
      .mockResolvedValueOnce({
        jobName: 'beta-job',
        runsRequested: 3,
        runsReturned: 1,
        tailLines: 10,
        runs: [
          {
            executionName: 'beta-exec-001',
            tail: ['beta current snapshot']
          }
        ]
      });

    const user = userEvent.setup();
    renderWithProviders(<ControlledJobLogStreamPanel />);

    await waitFor(() => {
      expect(DataService.getJobLogs).toHaveBeenCalledWith(
        'alpha-job',
        { runs: 3 },
        expect.any(AbortSignal)
      );
    });

    await user.click(screen.getByRole('combobox', { name: /monitored job/i }));
    await user.click(await screen.findByRole('option', { name: 'Silver / finance / beta-job' }));

    expect(await screen.findByText('beta current snapshot')).toBeInTheDocument();

    await act(async () => {
      resolveAlpha({
        jobName: 'alpha-job',
        runsRequested: 3,
        runsReturned: 1,
        tailLines: 10,
        runs: [
          {
            executionName: 'alpha-exec-001',
            tail: ['stale alpha snapshot']
          }
        ]
      });
      await Promise.resolve();
    });

    expect(screen.queryByText('stale alpha snapshot')).not.toBeInTheDocument();
    expect(screen.getByText('beta current snapshot')).toBeInTheDocument();
  });

  it('defaults to a running job before idle jobs when the stream owns selection', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          executionName: 'beta-exec-001',
          startTime: '2026-03-11T12:00:00Z',
          tail: ['beta running snapshot'],
          consoleLogs: [
            {
              timestamp: '2026-03-11T12:00:01Z',
              stream_s: 'stdout',
              executionName: 'beta-exec-001',
              message: 'beta running snapshot'
            }
          ]
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={JOBS} />);

    await waitFor(() => {
      expect(DataService.getJobLogs).toHaveBeenCalledWith(
        'beta-job',
        { runs: 3 },
        expect.any(AbortSignal)
      );
    });
    expect(await screen.findByText('beta running snapshot')).toBeInTheDocument();
    expect(screen.queryByText(/No console log lines were returned/i)).not.toBeInTheDocument();
  });

  it('shows the live running resource state over a stale terminal execution status', async () => {
    const job: JobLogStreamTarget = {
      ...JOBS[1],
      recentStatus: 'failed'
    };

    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          tail: ['beta snapshot']
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[job]} />);

    expect(await screen.findByText('beta snapshot')).toBeInTheDocument();
    expect(screen.getByText('RUNNING')).toBeInTheDocument();
    expect(screen.queryByText('FAILED')).not.toBeInTheDocument();
  });

  it('anchors the console tail to an older active execution when one is still running', async () => {
    const subscribeTopics: string[][] = [];
    const captureSubscribe = (event: Event) => {
      subscribeTopics.push(
        ((event as CustomEvent<{ topics: string[] }>).detail?.topics || []).slice()
      );
    };
    window.addEventListener(REALTIME_SUBSCRIBE_EVENT, captureSubscribe);

    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 2,
      tailLines: 10,
      runs: [
        {
          executionName: 'beta-exec-002',
          status: 'Succeeded',
          startTime: '2026-03-11T12:00:00Z',
          tail: ['latest finished snapshot']
        },
        {
          executionName: 'beta-exec-001',
          status: 'Running',
          startTime: '2026-03-10T12:00:00Z',
          tail: ['older active snapshot']
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[1]]} />);

    expect(await screen.findByText('older active snapshot')).toBeInTheDocument();
    expect(screen.queryByText('latest finished snapshot')).not.toBeInTheDocument();
    expect(subscribeTopics.flat()).toEqual(
      expect.arrayContaining(['job-logs:beta-job', 'job-logs:beta-job/executions/beta-exec-001'])
    );

    window.removeEventListener(REALTIME_SUBSCRIBE_EVENT, captureSubscribe);
  });

  it('falls back to a returned execution with output when the anchored execution is empty', async () => {
    const subscribeTopics: string[][] = [];
    const captureSubscribe = (event: Event) => {
      subscribeTopics.push(
        ((event as CustomEvent<{ topics: string[] }>).detail?.topics || []).slice()
      );
    };
    window.addEventListener(REALTIME_SUBSCRIBE_EVENT, captureSubscribe);

    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 3,
      tailLines: 10,
      runs: [
        {
          executionName: 'beta-exec-003',
          status: 'Succeeded',
          startTime: '2026-03-12T12:00:00Z',
          tail: [],
          consoleLogs: []
        },
        {
          executionName: 'beta-exec-002',
          status: 'Succeeded',
          startTime: '2026-03-11T12:00:00Z',
          tail: ['older output snapshot'],
          consoleLogs: [
            {
              timestamp: '2026-03-11T12:00:01Z',
              stream_s: 'stdout',
              executionName: 'beta-exec-002',
              message: 'older output snapshot'
            }
          ]
        },
        {
          executionName: 'beta-exec-001',
          status: 'Succeeded',
          startTime: '2026-03-10T12:00:00Z',
          tail: ['oldest output snapshot']
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[1]]} />);

    await waitFor(() => {
      expect(DataService.getJobLogs).toHaveBeenCalledWith(
        'beta-job',
        { runs: 3 },
        expect.any(AbortSignal)
      );
    });
    expect(await screen.findByText('older output snapshot')).toBeInTheDocument();
    expect(screen.queryByText('oldest output snapshot')).not.toBeInTheDocument();
    expect(subscribeTopics.flat()).toEqual(
      expect.arrayContaining(['job-logs:beta-job', 'job-logs:beta-job/executions/beta-exec-002'])
    );

    await act(async () => {
      emitConsoleLogStream({
        topic: 'job-logs:beta-job/executions/beta-exec-003',
        resourceType: 'job',
        resourceName: 'beta-job',
        lines: [
          {
            id: 'ignored-latest-line',
            message: 'ignored latest live line',
            timestamp: '2026-03-12T12:00:02Z',
            stream_s: 'stdout'
          }
        ]
      });
    });
    expect(await screen.findByText('ignored latest live line')).toBeInTheDocument();

    await act(async () => {
      emitConsoleLogStream({
        topic: 'job-logs:beta-job/executions/beta-exec-002',
        resourceType: 'job',
        resourceName: 'beta-job',
        lines: [
          {
            id: 'selected-live-line',
            message: 'selected execution live line',
            timestamp: '2026-03-11T12:00:02Z',
            stream_s: 'stderr'
          }
        ]
      });
    });
    expect(await screen.findByText('selected execution live line')).toBeInTheDocument();

    window.removeEventListener(REALTIME_SUBSCRIBE_EVENT, captureSubscribe);
  });

  it('shows an execution-window empty state when returned executions have no output', async () => {
    const subscribeTopics: string[][] = [];
    const captureSubscribe = (event: Event) => {
      subscribeTopics.push(
        ((event as CustomEvent<{ topics: string[] }>).detail?.topics || []).slice()
      );
    };
    window.addEventListener(REALTIME_SUBSCRIBE_EVENT, captureSubscribe);

    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'alpha-job',
      runsRequested: 3,
      runsReturned: 3,
      tailLines: 10,
      runs: [
        {
          executionName: 'alpha-exec-003',
          status: 'Succeeded',
          startTime: '2026-03-12T12:00:00Z',
          tail: [],
          consoleLogs: []
        },
        {
          executionName: 'alpha-exec-002',
          status: 'Succeeded',
          startTime: '2026-03-11T12:00:00Z',
          tail: [''],
          consoleLogs: []
        },
        {
          executionName: 'alpha-exec-001',
          status: 'Succeeded',
          startTime: '2026-03-10T12:00:00Z',
          tail: []
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[0]]} />);

    expect(
      await screen.findByText('No console log lines were returned for the last 3 executions.')
    ).toBeInTheDocument();
    expect(subscribeTopics.flat()).toEqual(expect.arrayContaining(['job-logs:alpha-job']));

    await act(async () => {
      emitConsoleLogStream({
        topic: 'job-logs:alpha-job/executions/alpha-exec-live',
        resourceType: 'job',
        resourceName: 'alpha-job',
        lines: [
          {
            id: 'alpha-live-line',
            message: 'alpha live output',
            timestamp: '2026-03-12T12:00:02Z',
            stream_s: 'stdout'
          }
        ]
      });
    });

    expect(await screen.findByText('alpha live output')).toBeInTheDocument();

    window.removeEventListener(REALTIME_SUBSCRIBE_EVENT, captureSubscribe);
  });

  it('waits for live output when a running execution snapshot is empty', async () => {
    const subscribeTopics: string[][] = [];
    const captureSubscribe = (event: Event) => {
      subscribeTopics.push(
        ((event as CustomEvent<{ topics: string[] }>).detail?.topics || []).slice()
      );
    };
    window.addEventListener(REALTIME_SUBSCRIBE_EVENT, captureSubscribe);

    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          executionName: 'beta-exec-001',
          status: 'Running',
          startTime: '2026-03-11T12:00:00Z',
          tail: [],
          consoleLogs: []
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[1]]} />);

    expect(
      await screen.findByText('Waiting for live console output from the running execution.')
    ).toBeInTheDocument();
    expect(subscribeTopics.flat()).toEqual(
      expect.arrayContaining(['job-logs:beta-job', 'job-logs:beta-job/executions/beta-exec-001'])
    );

    await act(async () => {
      emitConsoleLogStream({
        topic: 'job-logs:beta-job/executions/beta-exec-001',
        resourceType: 'job',
        resourceName: 'beta-job',
        lines: [
          {
            id: 'late-running-line',
            message: 'late running output',
            timestamp: '2026-03-11T12:00:02Z',
            stream_s: 'stdout'
          }
        ]
      });
    });

    expect(await screen.findByText('late running output')).toBeInTheDocument();
    window.removeEventListener(REALTIME_SUBSCRIBE_EVENT, captureSubscribe);
  });

  it('subscribes to the running job topic when the execution name is unavailable', async () => {
    const subscribeTopics: string[][] = [];
    const captureSubscribe = (event: Event) => {
      subscribeTopics.push(
        ((event as CustomEvent<{ topics: string[] }>).detail?.topics || []).slice()
      );
    };
    window.addEventListener(REALTIME_SUBSCRIBE_EVENT, captureSubscribe);

    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          status: 'Running',
          startTime: '2026-03-11T12:00:00Z',
          tail: [],
          consoleLogs: []
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[1]]} />);

    expect(
      await screen.findByText('Waiting for live console output from the running execution.')
    ).toBeInTheDocument();
    expect(subscribeTopics).toEqual(expect.arrayContaining([['job-logs:beta-job']]));

    await act(async () => {
      emitConsoleLogStream({
        topic: 'job-logs:beta-job',
        resourceType: 'job',
        resourceName: 'beta-job',
        lines: [
          {
            id: 'job-topic-line',
            message: 'job topic output',
            timestamp: '2026-03-11T12:00:02Z',
            stream_s: 'stderr'
          }
        ]
      });
    });

    expect(await screen.findByText('job topic output')).toBeInTheDocument();
    window.removeEventListener(REALTIME_SUBSCRIBE_EVENT, captureSubscribe);
  });

  it('shows cpu and memory usage when resource signals are available', async () => {
    const job: JobLogStreamTarget = {
      ...JOBS[1],
      signals: [
        {
          name: 'CpuUsage',
          value: 68.4,
          unit: 'Percent',
          timestamp: '2026-03-11T12:00:00Z',
          status: 'warning',
          source: 'metrics'
        },
        {
          name: 'MemoryWorkingSetBytes',
          value: 1610612736,
          unit: 'Bytes',
          timestamp: '2026-03-11T12:00:00Z',
          status: 'healthy',
          source: 'metrics'
        }
      ]
    };

    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          tail: ['beta snapshot']
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[job]} />);

    expect(await screen.findByText('beta snapshot')).toBeInTheDocument();
    expect(screen.getByText('CPU Usage')).toBeInTheDocument();
    expect(screen.getByText('68%')).toBeInTheDocument();
    expect(screen.getByText('Memory Usage')).toBeInTheDocument();
    expect(screen.getByText(/1\.5 GiB/)).toBeInTheDocument();
  });

  it('formats Azure Monitor job usage metrics using current Azure metric names', async () => {
    const job: JobLogStreamTarget = {
      ...JOBS[1],
      signals: [
        {
          name: 'UsageNanoCores',
          value: 750000000,
          unit: 'NanoCores',
          timestamp: '2026-03-11T12:00:00Z',
          status: 'healthy',
          source: 'metrics'
        },
        {
          name: 'UsageBytes',
          value: 2147483648,
          unit: 'Bytes',
          timestamp: '2026-03-11T12:00:00Z',
          status: 'healthy',
          source: 'metrics'
        }
      ]
    };

    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          tail: ['beta snapshot']
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[job]} />);

    expect(await screen.findByText('beta snapshot')).toBeInTheDocument();
    expect(screen.getByText('CPU Usage')).toBeInTheDocument();
    expect(screen.getByText('0.75 cores')).toBeInTheDocument();
    expect(screen.getByText('Memory Usage')).toBeInTheDocument();
    expect(screen.getByText('2 GiB')).toBeInTheDocument();
  });

  it('prefers raw job usage values when both raw and percent signals exist', async () => {
    const job: JobLogStreamTarget = {
      ...JOBS[1],
      signals: [
        {
          name: 'UsageNanoCores',
          value: 750000000,
          unit: 'NanoCores',
          timestamp: '2026-03-11T12:00:00Z',
          status: 'healthy',
          source: 'metrics'
        },
        {
          name: 'UsageBytes',
          value: 2147483648,
          unit: 'Bytes',
          timestamp: '2026-03-11T12:00:00Z',
          status: 'healthy',
          source: 'metrics'
        },
        {
          name: 'CpuPercent',
          value: 37.5,
          unit: 'Percent',
          timestamp: '2026-03-11T12:00:00Z',
          status: 'unknown',
          source: 'metrics'
        },
        {
          name: 'MemoryPercent',
          value: 50.0,
          unit: 'Percent',
          timestamp: '2026-03-11T12:00:00Z',
          status: 'unknown',
          source: 'metrics'
        }
      ]
    };

    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          tail: ['beta snapshot']
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[job]} />);

    expect(await screen.findByText('beta snapshot')).toBeInTheDocument();
    expect(screen.getByText('0.75 cores')).toBeInTheDocument();
    expect(screen.getByText('2 GiB')).toBeInTheDocument();
    expect(screen.queryByText('38%')).not.toBeInTheDocument();
    expect(screen.queryByText('50%')).not.toBeInTheDocument();
  });

  it('hydrates job usage from live system health refreshes when the initial snapshot has no signals', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          tail: ['beta snapshot']
        }
      ]
    });
    vi.mocked(DataService.getSystemHealth).mockResolvedValueOnce({
      overall: 'healthy',
      dataLayers: [],
      recentJobs: [],
      alerts: [],
      resources: [
        {
          name: 'beta-job',
          resourceType: 'Microsoft.App/jobs',
          status: 'healthy',
          lastChecked: '2026-03-11T12:00:00Z',
          details: 'live metrics',
          signals: [
            {
              name: 'Usage Nano Cores',
              value: 500000000,
              unit: 'NanoCores',
              timestamp: '2026-03-11T12:00:05Z',
              status: 'healthy',
              source: 'metrics'
            },
            {
              name: 'Usage Bytes',
              value: 1073741824,
              unit: 'Bytes',
              timestamp: '2026-03-11T12:00:05Z',
              status: 'healthy',
              source: 'metrics'
            }
          ]
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[1]]} />);

    expect(await screen.findByText('beta snapshot')).toBeInTheDocument();
    await waitFor(() => {
      expect(DataService.getSystemHealth).toHaveBeenCalledWith(
        { refresh: true },
        expect.any(AbortSignal)
      );
    });
    expect(await screen.findByText('0.5 cores')).toBeInTheDocument();
    expect(screen.getByText('1 GiB')).toBeInTheDocument();
  });

  it('surfaces stale usage metrics when live usage polling fails', async () => {
    vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          tail: ['beta snapshot']
        }
      ]
    });
    vi.mocked(DataService.getSystemHealth).mockRejectedValueOnce(new Error('health unavailable'));

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[1]]} />);

    expect(await screen.findByText('beta snapshot')).toBeInTheDocument();
    expect(await screen.findByText('Showing last known metrics.')).toBeInTheDocument();
  });

  it('skips a live usage poll while the previous system health refresh is still running', async () => {
    vi.useFakeTimers();
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          tail: ['beta snapshot']
        }
      ]
    });

    let resolveHealth: (value: Awaited<ReturnType<typeof DataService.getSystemHealth>>) => void;
    const signals: AbortSignal[] = [];
    vi.mocked(DataService.getSystemHealth).mockImplementation((_params, signal) => {
      if (signal) {
        signals.push(signal);
      }

      return new Promise((resolve) => {
        resolveHealth = resolve;
      });
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[1]]} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });

    expect(DataService.getSystemHealth).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });

    expect(DataService.getSystemHealth).toHaveBeenCalledTimes(1);
    expect(signals[0]?.aborted).toBe(false);

    resolveHealth!({
      overall: 'healthy',
      dataLayers: [],
      recentJobs: [],
      alerts: [],
      resources: []
    });

    await act(async () => {
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(5_000);
    });

    expect(DataService.getSystemHealth).toHaveBeenCalledTimes(2);
  });

  it('matches Azure metric names even when they include spaces', async () => {
    const job: JobLogStreamTarget = {
      ...JOBS[1],
      signals: [
        {
          name: 'Usage Nano Cores',
          value: 250000000,
          unit: 'NanoCores',
          timestamp: '2026-03-11T12:00:00Z',
          status: 'healthy',
          source: 'metrics'
        },
        {
          name: 'Working Set Bytes',
          value: 536870912,
          unit: 'Bytes',
          timestamp: '2026-03-11T12:00:00Z',
          status: 'healthy',
          source: 'metrics'
        }
      ]
    };

    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          tail: ['beta snapshot']
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[job]} />);

    expect(await screen.findByText('beta snapshot')).toBeInTheDocument();
    expect(screen.getByText('0.25 cores')).toBeInTheDocument();
    expect(screen.getByText('512 MiB')).toBeInTheDocument();
  });

  it('keeps streaming without refetching when job metadata refreshes for the same run', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          executionName: 'beta-exec-001',
          startTime: '2026-03-11T12:00:00Z',
          tail: ['beta snapshot'],
          consoleLogs: [
            {
              timestamp: '2026-03-11T12:00:01Z',
              stream_s: 'stdout',
              executionName: 'beta-exec-001',
              message: 'beta snapshot'
            }
          ]
        }
      ]
    });

    const view = renderWithProviders(<JobLogStreamPanel jobs={[JOBS[1]]} />);

    await waitFor(() => {
      expect(DataService.getJobLogs).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText('beta snapshot')).toBeInTheDocument();

    await act(async () => {
      emitConsoleLogStream({
        topic: 'job-logs:beta-job/executions/beta-exec-001',
        resourceType: 'job',
        resourceName: 'beta-job',
        lines: [
          {
            id: 'line-live-1',
            message: 'beta live line',
            timestamp: '2026-03-11T12:00:02Z',
            stream_s: 'stdout'
          }
        ]
      });
    });

    expect(await screen.findByText('beta live line')).toBeInTheDocument();

    view.rerender(
      <JobLogStreamPanel
        jobs={[
          {
            ...JOBS[1],
            recentStatus: 'success',
            runningState: 'Succeeded',
            startTime: '2026-03-11T12:00:00Z'
          }
        ]}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('beta live line')).toBeInTheDocument();
    });
    expect(DataService.getJobLogs).toHaveBeenCalledTimes(1);
  });

  it('uses an auto-fit summary grid so panel metrics wrap inside the available width', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          tail: ['beta snapshot']
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[1]]} />);

    expect(await screen.findByText('beta snapshot')).toBeInTheDocument();

    const summaryGrid = screen.getByTestId('job-log-stream-summary-grid');
    expect(summaryGrid.className).toContain(
      '[grid-template-columns:repeat(auto-fit,minmax(10rem,1fr))]'
    );
    expect(summaryGrid.className).not.toContain('xl:grid-cols-5');
    expect(screen.getByRole('combobox', { name: /monitored job/i }).className).toContain('min-w-0');
  });

  it('auto-scrolls while at bottom and pauses when manually scrolled up', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'beta-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          executionName: 'beta-exec-001',
          startTime: '2026-03-11T12:00:00Z',
          tail: ['beta snapshot'],
          consoleLogs: [
            {
              timestamp: '2026-03-11T12:00:01Z',
              stream_s: 'stdout',
              executionName: 'beta-exec-001',
              message: 'beta snapshot'
            }
          ]
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[1]]} />);
    expect(await screen.findByText('beta snapshot')).toBeInTheDocument();

    const tail = screen.getByTestId('job-log-stream-tail');
    let simulatedScrollHeight = 200;
    Object.defineProperty(tail, 'clientHeight', { configurable: true, value: 100 });
    Object.defineProperty(tail, 'scrollHeight', {
      configurable: true,
      get: () => simulatedScrollHeight
    });

    tail.scrollTop = 100;
    fireEvent.scroll(tail);

    simulatedScrollHeight = 240;
    await act(async () => {
      emitConsoleLogStream({
        topic: 'job-logs:beta-job/executions/beta-exec-001',
        resourceType: 'job',
        resourceName: 'beta-job',
        lines: [
          {
            id: 'follow-line-1',
            message: 'line while following',
            timestamp: '2026-03-11T12:00:02Z',
            stream_s: 'stdout'
          }
        ]
      });
    });

    await waitFor(() => {
      expect(screen.getByText('line while following')).toBeInTheDocument();
      expect(tail.scrollTop).toBe(240);
    });

    tail.scrollTop = 24;
    fireEvent.scroll(tail);

    simulatedScrollHeight = 300;
    await act(async () => {
      emitConsoleLogStream({
        topic: 'job-logs:beta-job/executions/beta-exec-001',
        resourceType: 'job',
        resourceName: 'beta-job',
        lines: [
          {
            id: 'paused-line-1',
            message: 'line while paused',
            timestamp: '2026-03-11T12:00:03Z',
            stream_s: 'stderr'
          }
        ]
      });
    });

    await waitFor(() => {
      expect(screen.getByText('line while paused')).toBeInTheDocument();
      expect(tail.scrollTop).toBe(24);
    });

    tail.scrollTop = 200;
    fireEvent.scroll(tail);

    simulatedScrollHeight = 360;
    await act(async () => {
      emitConsoleLogStream({
        topic: 'job-logs:beta-job/executions/beta-exec-001',
        resourceType: 'job',
        resourceName: 'beta-job',
        lines: [
          {
            id: 'resume-line-1',
            message: 'line after resume',
            timestamp: '2026-03-11T12:00:04Z',
            stream_s: 'stdout'
          }
        ]
      });
    });

    await waitFor(() => {
      expect(screen.getByText('line after resume')).toBeInTheDocument();
      expect(tail.scrollTop).toBe(360);
    });
  });

  it('shows a neutral notice when job log streaming is not configured', async () => {
    vi.mocked(DataService.getJobLogs).mockRejectedValueOnce(
      new Error(
        'API Error: 503 Service Unavailable [requestId=req-123] - {"detail":"Log Analytics is not configured for job log retrieval."}'
      )
    );

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[0]]} />);

    expect(
      await screen.findByText('Live job logs are not configured for this environment.')
    ).toBeInTheDocument();
    expect(screen.queryByText(/Failed to load logs:/i)).not.toBeInTheDocument();
  });

  it('shows a neutral notice when the current session lacks the logs-read role', async () => {
    vi.mocked(DataService.getJobLogs).mockRejectedValueOnce(
      new Error(
        'API Error: 403 Forbidden [requestId=req-456] - {"detail":"Missing required roles: AssetAllocation.System.Logs.Read."}'
      )
    );

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[0]]} />);

    expect(
      await screen.findByText(
        'Your session is missing AssetAllocation.System.Logs.Read, so live job logs are hidden.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/Failed to load logs:/i)).not.toBeInTheDocument();
  });

  it('copies the visible tail to the clipboard via the Copy button', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'alpha-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          executionName: 'alpha-exec-001',
          tail: [],
          consoleLogs: [
            {
              timestamp: '2026-03-10T12:00:01Z',
              stream_s: 'stdout',
              executionName: 'alpha-exec-001',
              message: 'INFO ready'
            },
            {
              timestamp: '2026-03-10T12:00:02Z',
              stream_s: 'stderr',
              executionName: 'alpha-exec-001',
              message: 'ERROR boom'
            }
          ]
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[0]]} />);

    await screen.findByText('INFO ready');
    fireEvent.click(screen.getByTestId('job-log-stream-copy'));

    const writeText = navigator.clipboard.writeText as ReturnType<typeof vi.fn>;
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0]).toBe(
      '2026-03-10T12:00:01Z [stdout] INFO ready\n2026-03-10T12:00:02Z [stderr] ERROR boom'
    );
    await waitFor(() => {
      expect(toastSuccessSpy).toHaveBeenCalledWith('Copied 2 lines to clipboard');
    });
  });

  it('disables the Copy button when the snapshot returned no lines', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'alpha-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [{ executionName: 'alpha-exec-001', tail: [], consoleLogs: [] }]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[0]]} />);

    await waitFor(() => {
      expect(DataService.getJobLogs).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(screen.getByTestId('job-log-stream-copy')).toBeDisabled();
    });
  });

  it('toasts an error when navigator.clipboard is unavailable', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'alpha-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          executionName: 'alpha-exec-001',
          tail: [],
          consoleLogs: [
            {
              timestamp: '2026-03-10T12:00:01Z',
              stream_s: 'stdout',
              executionName: 'alpha-exec-001',
              message: 'lonely line'
            }
          ]
        }
      ]
    });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[0]]} />);

    await screen.findByText('lonely line');
    fireEvent.click(screen.getByTestId('job-log-stream-copy'));

    await waitFor(() => {
      expect(toastErrorSpy).toHaveBeenCalledWith('Clipboard is not available in this browser.');
    });
  });

  it('filters the tail to stdout when the stdout toggle is selected', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'alpha-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          executionName: 'alpha-exec-001',
          tail: [],
          consoleLogs: [
            {
              timestamp: '2026-03-10T12:00:01Z',
              stream_s: 'stdout',
              executionName: 'alpha-exec-001',
              message: 'plain stdout line'
            },
            {
              timestamp: '2026-03-10T12:00:02Z',
              stream_s: 'stderr',
              executionName: 'alpha-exec-001',
              message: 'noisy stderr line'
            }
          ]
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[0]]} />);

    await screen.findByText('plain stdout line');
    expect(screen.getByText('noisy stderr line')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Show only stdout lines' }));

    expect(screen.getByText('plain stdout line')).toBeInTheDocument();
    expect(screen.queryByText('noisy stderr line')).not.toBeInTheDocument();
  });

  it('filters the tail by case-insensitive substring search and highlights matches', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'alpha-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          executionName: 'alpha-exec-001',
          tail: [],
          consoleLogs: [
            {
              timestamp: '2026-03-10T12:00:01Z',
              stream_s: 'stdout',
              executionName: 'alpha-exec-001',
              message: 'INFO ingest started'
            },
            {
              timestamp: '2026-03-10T12:00:02Z',
              stream_s: 'stderr',
              executionName: 'alpha-exec-001',
              message: 'ERROR timeout retrying'
            }
          ]
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[0]]} />);

    await screen.findByText('INFO ingest started');

    fireEvent.change(screen.getByTestId('job-log-stream-search'), { target: { value: 'TIMEOUT' } });

    expect(screen.queryByText('INFO ingest started')).not.toBeInTheDocument();
    const marks = screen.getAllByTestId('job-log-stream-tail-highlight');
    expect(marks).toHaveLength(1);
    expect(marks[0].textContent).toBe('timeout');
  });

  it('shows the no-match banner when filters exclude every buffered line', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'alpha-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          executionName: 'alpha-exec-001',
          tail: [],
          consoleLogs: [
            {
              timestamp: '2026-03-10T12:00:01Z',
              stream_s: 'stdout',
              executionName: 'alpha-exec-001',
              message: 'only line'
            }
          ]
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[0]]} />);

    await screen.findByText('only line');
    fireEvent.change(screen.getByTestId('job-log-stream-search'), {
      target: { value: 'never-matches' }
    });

    expect(screen.getByTestId('job-log-stream-filter-empty')).toHaveTextContent(
      /No lines match the current filters/i
    );
    expect(screen.queryByText('only line')).not.toBeInTheDocument();
  });

  it('Copy honours the active stream filter (copies only the filtered subset)', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'alpha-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          executionName: 'alpha-exec-001',
          tail: [],
          consoleLogs: [
            {
              timestamp: '2026-03-10T12:00:01Z',
              stream_s: 'stdout',
              executionName: 'alpha-exec-001',
              message: 'normal'
            },
            {
              timestamp: '2026-03-10T12:00:02Z',
              stream_s: 'stderr',
              executionName: 'alpha-exec-001',
              message: 'failure'
            }
          ]
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[0]]} />);

    await screen.findByText('normal');
    fireEvent.click(screen.getByRole('radio', { name: 'Show only stderr lines' }));
    fireEvent.click(screen.getByTestId('job-log-stream-copy'));

    const writeText = navigator.clipboard.writeText as ReturnType<typeof vi.fn>;
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0]).toBe('2026-03-10T12:00:02Z [stderr] failure');
  });

  it('shows a Jump-to-bottom button after the user scrolls up and hides it on click', async () => {
    vi.mocked(DataService.getJobLogs).mockResolvedValueOnce({
      jobName: 'alpha-job',
      runsRequested: 3,
      runsReturned: 1,
      tailLines: 10,
      runs: [
        {
          executionName: 'alpha-exec-001',
          tail: [],
          consoleLogs: [
            {
              timestamp: '2026-03-10T12:00:01Z',
              stream_s: 'stdout',
              executionName: 'alpha-exec-001',
              message: 'first line'
            }
          ]
        }
      ]
    });

    renderWithProviders(<JobLogStreamPanel jobs={[JOBS[0]]} />);

    await screen.findByText('first line');
    expect(screen.queryByTestId('job-log-stream-jump-to-bottom')).not.toBeInTheDocument();

    const viewport = screen.getByTestId('job-log-stream-tail');
    Object.defineProperty(viewport, 'scrollHeight', { configurable: true, value: 500 });
    Object.defineProperty(viewport, 'clientHeight', { configurable: true, value: 100 });
    Object.defineProperty(viewport, 'scrollTop', { configurable: true, value: 100, writable: true });
    fireEvent.scroll(viewport);

    const jump = await screen.findByTestId('job-log-stream-jump-to-bottom');
    fireEvent.click(jump);
    expect(viewport.scrollTop).toBe(500);
    expect(screen.queryByTestId('job-log-stream-jump-to-bottom')).not.toBeInTheDocument();
  });

  it('resets filters when the selected job changes', async () => {
    vi.mocked(DataService.getJobLogs)
      .mockResolvedValueOnce({
        jobName: 'alpha-job',
        runsRequested: 3,
        runsReturned: 1,
        tailLines: 10,
        runs: [
          {
            executionName: 'alpha-exec-001',
            tail: [],
            consoleLogs: [
              {
                timestamp: '2026-03-10T12:00:01Z',
                stream_s: 'stderr',
                executionName: 'alpha-exec-001',
                message: 'alpha err'
              }
            ]
          }
        ]
      })
      .mockResolvedValueOnce({
        jobName: 'beta-job',
        runsRequested: 3,
        runsReturned: 1,
        tailLines: 10,
        runs: [
          {
            executionName: 'beta-exec-001',
            tail: [],
            consoleLogs: [
              {
                timestamp: '2026-03-11T12:00:01Z',
                stream_s: 'stdout',
                executionName: 'beta-exec-001',
                message: 'beta out'
              }
            ]
          }
        ]
      });

    const user = userEvent.setup();
    renderWithProviders(<ControlledJobLogStreamPanel />);

    await screen.findByText('alpha err');
    // Narrow to stderr and add a search term that matches alpha's line only.
    fireEvent.click(screen.getByRole('radio', { name: 'Show only stderr lines' }));
    fireEvent.change(screen.getByTestId('job-log-stream-search'), { target: { value: 'alpha' } });

    // Switch jobs — filters should reset to All / empty search.
    await user.click(screen.getByRole('combobox', { name: /monitored job/i }));
    await user.click(await screen.findByRole('option', { name: 'Silver / finance / beta-job' }));

    await screen.findByText('beta out');
    expect(screen.getByRole('radio', { name: 'Show all streams' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.getByTestId('job-log-stream-search')).toHaveValue('');
  });
});
