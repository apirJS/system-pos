import React from 'react';

interface PosCartLayoutProps {
  isMobile: boolean;
  isMobileCartOpen: boolean;
  setIsMobileCartOpen: (open: boolean) => void;
  itemCount: number;
  children: React.ReactNode;
}

export default function PosCartLayout({ isMobile, isMobileCartOpen, setIsMobileCartOpen, itemCount, children }: PosCartLayoutProps) {
  return (
    <>
      {!isMobile ? (
        <div className="w-[320px] xl:w-[360px] 2xl:w-[420px] max-w-full shrink-0 self-start sticky top-0 max-h-[calc(100dvh-8rem)] overflow-y-auto">
          {children}
        </div>
      ) : (
        isMobileCartOpen && (
          <div className="fixed inset-0 z-50 flex flex-col justify-end bg-inverse-surface/40 backdrop-blur-xs animate-fade-in">
            <div className="absolute inset-0" onClick={() => setIsMobileCartOpen(false)} />
            <div className="relative bg-surface rounded-t-3xl shadow-overlay flex flex-col max-h-[90dvh] z-50">
              <div className="px-6 py-4 border-b border-border flex justify-between items-center shrink-0 bg-surface-hover rounded-t-3xl">
                <div>
                  <h3 className="text-sm font-bold text-on-surface uppercase tracking-wider">Keranjang Belanja</h3>
                  <span className="text-[10px] text-muted-light">Total: {itemCount} item</span>
                </div>
                <button
                  onClick={() => setIsMobileCartOpen(false)}
                  className="text-muted-light hover:text-on-surface font-bold p-1 bg-surface border border-border rounded-full w-8 h-8 flex items-center justify-center shadow-premium-sm cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div className="flex-1 min-h-0 min-w-0 overflow-y-auto p-2 sm:p-4">
                {children}
              </div>
            </div>
          </div>
        )
      )}
    </>
  );
}
