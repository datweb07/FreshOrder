import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center">
      <svg
        width="76"
        height="76"
        viewBox="0 0 76 76"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="mb-4"
      >
        <circle cx="38" cy="38" r="36" fill="#F8F9FA" stroke="#DADCE0" strokeWidth="1.5" />
        <rect x="22" y="27" width="32" height="24" rx="6" fill="#FFFFFF" stroke="#1A73E8" strokeWidth="1.8" />
        <path d="M29 27V23C29 19.6863 31.6863 17 35 17H41C44.3137 17 47 19.6863 47 23V27" stroke="#7CB342" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="33" cy="38" r="2.5" fill="#FB8C00" />
        <circle cx="43" cy="38" r="2.5" fill="#34A853" />
        <path d="M32 45H44" stroke="#DADCE0" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-ink-secondary">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
