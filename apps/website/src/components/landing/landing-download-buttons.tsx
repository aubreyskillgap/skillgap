"use client";
import useAppDownloadLink from "@/hooks/use-app-download-link";
import { SGAndroid, SGIos } from "@/lib/icons";
import { cn } from "@/lib/utils";
import { memo } from "react";
import { isAppLive } from "@/lib/constants";
import AppIsComingSoon from "@/components/shared/app-is-coming-soon";

type Props = {
  center?: boolean;
};

const LandingDownloadButtons = ({ center }: Props) => {
  const { handleDownloadApp } = useAppDownloadLink();

  if (!isAppLive) return <AppIsComingSoon center={center} />;

  return (
    <div
      className={cn(
        "mt-4 flex flex-wrap gap-6 items-center [&_button]:w-[144px] [&_button]:justify-center",
        {
          "justify-center": Boolean(center),
        }
      )}
    >
      <button
        className="flex cursor-pointer items-center py-4 px-6 gap-[10px] rounded-[2rem] border border-lil-dark-blue text-lil-dark-blue -tracking-[0.16px]"
        onClick={() => handleDownloadApp("android")}
      >
        <span>
          <SGAndroid />
        </span>
        <span>Android</span>
      </button>
      <button
        className="flex cursor-pointer items-center py-4 px-6 gap-[10px] rounded-[2rem] border border-lil-dark-blue text-lil-dark-blue -tracking-[0.16px]"
        onClick={() => handleDownloadApp("ios")}
      >
        <span>
          <SGIos />
        </span>
        <span>iOS</span>
      </button>
    </div>
  );
};

export default memo(LandingDownloadButtons);
