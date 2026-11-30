import { useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { isSafeHttpUrl } from '../types/content';

interface MediaSlotFrameProps {
  src?: string;
  alt: string;
  slotIndex: string;
  slotLabel: string;
  aspectHint: string;
  caption?: string;
  className?: string;
  isAdmin?: boolean;
  onManageSlot?: () => void;
  onImageClick?: (url: string, alt: string) => void;
}

export function MediaSlotFrame({
  src,
  alt,
  slotIndex,
  slotLabel,
  aspectHint,
  caption,
  className = '',
  isAdmin = false,
  onManageSlot,
  onImageClick,
}: MediaSlotFrameProps) {
  const [failed, setFailed] = useState(false);
  const validSrc = src && isSafeHttpUrl(src) && !failed ? src : '';

  if (validSrc) {
    return (
      <div
        className={`relative overflow-hidden bg-[#110E19] border border-[#2A223B] hover:border-[#FF38B8]/50 rounded-2xl group transition-colors ${className}`}
      >
        <img
          src={validSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          onClick={() => onImageClick?.(validSrc, alt)}
          className={`w-full h-full object-cover transition-transform duration-500 ${
            onImageClick ? 'cursor-zoom-in group-hover:scale-[1.02]' : ''
          }`}
        />
        {caption && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#07060B]/90 via-[#07060B]/45 to-transparent px-4 py-3 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#F7F4FB] truncate">{caption}</span>
            <span className="font-mono text-[11px] text-[#FF38B8] tabular-nums shrink-0">
              {slotIndex}
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-[#110E19] border border-[#2A223B] rounded-2xl flex flex-col justify-between p-6 select-none ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{
          backgroundImage:
            'radial-gradient(circle at 80% 20%, rgba(255, 56, 184, 0.16), transparent 55%), radial-gradient(circle at 20% 85%, rgba(168, 85, 247, 0.16), transparent 55%)',
        }}
      />

      <div className="relative flex items-center justify-between text-xs text-[#807596] font-mono tabular-nums">
        <span>{slotIndex}</span>
        <span>{aspectHint}</span>
      </div>

      <div className="relative my-auto py-8 flex flex-col items-start gap-2">
        <p className="font-display text-lg font-medium text-[#F7F4FB] tracking-tight">
          {slotLabel}
        </p>
        <p className="text-sm text-[#807596] max-w-[30ch] leading-relaxed">
          {isAdmin
            ? 'Ready for your original photography. Upload directly in Admin Studio.'
            : 'Reserved for official osohigh photography.'}
        </p>
      </div>

      <div className="relative flex items-center justify-between pt-4 border-t border-[#211A30]">
        <span className="text-xs text-[#807596] font-mono">osohigh.com</span>
        {isAdmin && onManageSlot && (
          <button
            type="button"
            onClick={onManageSlot}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F7F4FB] hover:text-[#FF38B8] transition-colors min-h-[36px] px-2 -mr-2"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>Upload Photo</span>
          </button>
        )}
      </div>
    </div>
  );
}
