import { getCategoryChipStyle, getCategoryDotColor } from '../../utils/format';

interface CategoryChipProps {
  label: string;
  colorToken: string;
  active?: boolean;
  count?: number;
  onClick?: () => void;
}

export function CategoryChip({
  label,
  colorToken,
  active = false,
  count,
  onClick,
}: CategoryChipProps) {
  const styleClass = getCategoryChipStyle(colorToken, active);
  const dotClass = getCategoryDotColor(colorToken);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-[38px] items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${styleClass}`}
    >
      <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
      <span>{label}</span>
      {count !== undefined && (
        <span className="text-xs opacity-75">({count})</span>
      )}
    </button>
  );
}
