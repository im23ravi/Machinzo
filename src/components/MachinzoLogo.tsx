interface MachinzoLogoProps {
  variant?: 'dark' | 'light';
  className?: string;
}

const LOGO_SRC = '/assets/machinzo-logo.jpg';

/**
 * Exact attached MACHINZO logo rendered without modifying its shape, font, or colors.
 */
export function MachinzoLogo({ variant = 'light', className = '' }: MachinzoLogoProps) {
  if (variant === 'dark') {
    return (
      <span className={`inline-flex items-center rounded-lg bg-white px-2.5 py-1.5 shadow-sm ${className}`}>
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
      className={`h-10 sm:h-12 lg:h-[50px] w-auto object-contain object-left select-none mix-blend-multiply ${className}`}
    />
  );
}
