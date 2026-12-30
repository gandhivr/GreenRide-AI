/**
 * A date and time for people to read, always in India time whatever the server's clock is:
 * "Tue, 30 Dec, 8:30 am".
 */
export function formatIndiaDateTime(date: Date): string {
  return date.toLocaleString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}
