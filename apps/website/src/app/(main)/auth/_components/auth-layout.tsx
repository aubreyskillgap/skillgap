import * as React from "react";
import Image from "next/image";

interface AuthLayoutProps {
  children: React.ReactNode;
  header?: React.ReactNode;
}

export function AuthLayout({ children, header }: AuthLayoutProps) {
  return (
    <div className="flex h-dvh bg-background overflow-hidden">
      {/* Left Column: Side Background Panel (Visible on large screens) */}
      <div className="hidden bg-primary lg:block lg:w-1/3 h-full">
        <div className="flex h-full flex-col items-center justify-center p-12 text-center">
          <div className="space-y-6 flex flex-col items-center">
            <Image src="/images/logo.svg" alt="Logo" width={100} height={100} />
            <div className="space-y-2">
              <h1 className="font-normal text-5xl text-primary-foreground italic">Skillgap</h1>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Main Content Area */}
      <div className="flex w-full items-center justify-center p-8 lg:w-2/3 h-full overflow-y-auto">
        <div className="w-full max-w-md space-y-10 py-12">
          {header && (
            <div className="space-y-4 text-center">
              {header}
            </div>
          )}
          <div className="space-y-4">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
