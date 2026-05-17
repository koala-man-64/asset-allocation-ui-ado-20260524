import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

const NETWORK_FAILURE_PATTERNS = [
  /^failed to fetch$/i,
  /\bload failed\b/i,
  /\bnetwork\s?(error|request failed)\b/i,
  /\bconnection refused\b/i
];

function isNetworkFailureMessage(message: string): boolean {
  return NETWORK_FAILURE_PATTERNS.some((pattern) => pattern.test(message));
}

export function formatStrategyWorkspaceError(error: unknown, fallback: string): string {
  if (error === undefined || error === null) {
    return '';
  }

  const message = formatSystemStatusText(error).trim();
  if (!message) {
    return fallback;
  }

  if (isNetworkFailureMessage(message)) {
    return `${fallback} The control-plane API could not be reached from this browser session.`;
  }

  return message;
}
