import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

// Glowing CTA with a sweeping shimmer, in the style of 21st.dev "Shimmer Button".
export function ShimmerButton({ to, children, className, ...props }) {
  return (
    <Link
      to={to}
      className={cn(
        'group relative inline-flex h-12 items-center justify-center gap-2 overflow-hidden rounded-full px-7',
        'bg-white text-[15px] font-semibold text-black no-underline',
        'shadow-[0_0_0_1px_rgba(255,255,255,0.15),0_8px_40px_-8px_rgba(0,117,222,0.7)]',
        'transition-all duration-300 hover:scale-[1.03] hover:shadow-[0_0_0_1px_rgba(255,255,255,0.25),0_10px_50px_-6px_rgba(0,117,222,0.9)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b9bff] focus-visible:ring-offset-2 focus-visible:ring-offset-black',
        className
      )}
      {...props}
    >
      <span className="landing-shimmer pointer-events-none absolute inset-0" aria-hidden="true" />
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </Link>
  );
}

export default ShimmerButton;
