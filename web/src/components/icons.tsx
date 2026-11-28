// Minimal line icons in the Lucide style (24px grid, 2px stroke, currentColor).
import type { SVGProps } from "react";

function make(paths: string[], extra?: (props: SVGProps<SVGSVGElement>) => React.ReactNode) {
  return function Icon(props: SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
        {paths.map((d) => <path key={d} d={d} />)}
        {extra?.(props)}
      </svg>
    );
  };
}

export const HomeIcon = make(["M3 10.5 12 3l9 7.5", "M5 9.5V21h14V9.5", "M9.5 21v-6h5v6"]);
export const ShieldIcon = make(["M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6z", "m9 12 2 2 4-4"]);
export const UserIcon = make(["M20 21a8 8 0 0 0-16 0"], () => <circle cx="12" cy="8" r="4" />);
export const SparklesIcon = make(["M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z", "M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"]);
export const BriefcaseIcon = make(["M3 8h18v12H3z", "M8 8V5h8v3", "M3 13h18"]);
export const WalletIcon = make(["M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "M3 7V6a2 2 0 0 1 2-2h11v3", "M16 13.5h2"]);
export const SearchIcon = make(["m21 21-4.3-4.3"], () => <circle cx="11" cy="11" r="7" />);
export const UploadIcon = make(["M12 16V4", "m7 9 5-5 5 5", "M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"]);
export const DownloadIcon = make(["M12 4v12", "m7 11 5 5 5-5", "M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"]);
export const CheckIcon = make(["M20 6 9 17l-5-5"]);
export const CheckCircleIcon = make(["m8.5 12 2.5 2.5 4.5-5"], () => <circle cx="12" cy="12" r="9" />);
export const CircleIcon = make([], () => <circle cx="12" cy="12" r="9" />);
export const CopyIcon = make(["M9 9h11v11H9z", "M5 15H4V4h11v1"]);
export const XIcon = make(["M18 6 6 18", "m6 6 12 12"]);
export const AlertIcon = make(["M12 9v4", "M12 17h.01", "M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"]);
export const InfoIcon = make(["M12 16v-4", "M12 8h.01"], () => <circle cx="12" cy="12" r="9" />);
export const ImageIcon = make(["M3 5h18v14H3z", "m3 16 5-5 4 4 3-3 6 6"], () => <circle cx="15.5" cy="9" r="1.5" />);
export const FileIcon = make(["M14 3H6v18h12V7z", "M14 3v4h4"]);
export const LogOutIcon = make(["M15 4h4v16h-4", "M10 17l5-5-5-5", "M15 12H3"]);
export const ExternalIcon = make(["M14 4h6v6", "M20 4 10 14", "M18 14v6H4V6h6"]);
export const ArrowLeftIcon = make(["M19 12H5", "m12 19-7-7 7-7"]);
export const ArrowRightIcon = make(["M5 12h14", "m12 5 7 7-7 7"]);
export const PlusIcon = make(["M12 5v14", "M5 12h14"]);
export const EyeIcon = make(["M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"], () => <circle cx="12" cy="12" r="3" />);
export const LockIcon = make(["M5 11h14v10H5z", "M8 11V7a4 4 0 0 1 8 0v4"]);
export const ShareIcon = make(["M8.6 13.5l6.8 4", "M15.4 6.5l-6.8 4"], () => (
  <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /></>
));
export const MapPinIcon = make(["M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"], () => <circle cx="12" cy="9" r="2.5" />);
export const StarIcon = make(["M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"]);
export const ClipboardIcon = make(["M9 4h6v3H9z", "M9 5H5v16h14V5h-4", "M8 12h8", "M8 16h5"]);
export const GradCapIcon = make(["M2 9l10-5 10 5-10 5z", "M6 11v5c3 2.5 9 2.5 12 0v-5", "M22 9v6"]);
export const BookIcon = make(["M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z", "M20 4h-5a3 3 0 0 0-2 1"], () => <path d="M20 4v14h-6" />);
export const FilterIcon = make(["M4 6h16", "M7 12h10", "M10 18h4"]);
export const ClockIcon = make(["M12 7v5l3 2"], () => <circle cx="12" cy="12" r="9" />);
export const FingerprintIcon = make([
  "M12 11v3a8 8 0 0 1-1.5 4.7", "M8 12a4 4 0 0 1 8 0v1.5", "M5 15a10 10 0 0 0 .5-3 6.5 6.5 0 0 1 13 0c0 2.2-.3 4.3-1 6.3",
  "M7.5 4.6A9 9 0 0 1 21 12", "M3 12a9 9 0 0 1 1.5-5",
]);
