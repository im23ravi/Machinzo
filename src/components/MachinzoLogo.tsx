interface MachinzoLogoProps {
  variant?: 'dark' | 'light';
  className?: string;
}

const LOGO_SRC = '/assets/aistudio/Screenshot_20261217_230320_Gallery_af0a765e.jpg';

/**
 * Exact attached MACHINZO logo rendered without modifying its shape, font, or colors.
 */
export function MachinzoLogo({ variant = 'light', className = '' }: MachinzoLogoProps) {
  if (variant === 'dark') {
    return (
      <span className={`inline-flex items-center rounded-lg bg-white px-3 py-1.5 shadow-sm ${className}`}>
        <img
          src={LOGO_SRC}
          alt="MACHINZO"
          className="h-9 sm:h-10 w-auto object-contain select-none"
        />
      </span>
    );
  }

  return (
    <img
      src={LOGO_SRC}
      alt="MACHINZO"
      className={`h-10 sm:h-12 w-auto object-contain select-none mix-blend-multiply ${className}`}
    />
  );
}
