export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function statusTextClass(status: string): string {
  switch (status) {
    case 'Resolved':
      return 'text-[#16A34A]';
    case 'In Progress':
      return 'text-[#1D4ED8]';
    case 'Waiting':
      return 'text-[#D97706]';
    default:
      return 'text-[#0F172A]';
  }
}

export function priorityTextClass(priority: string): string {
  switch (priority) {
    case 'Urgent':
      return 'text-[#DC2626]';
    case 'Priority':
      return 'text-[#D97706]';
    default:
      return 'text-[#475569]';
  }
}
