"use client";
import { cn } from "@/lib/utils";
import { memo } from "react";
import { Link, LinkProps } from "react-scroll";

const ScrollLink = ({
  children,
  className,
  ...rest
}: Readonly<LinkProps>) => {
  return (
    <Link
      smooth
      spy
      offset={-110}
      className={cn("cursor-pointer", className)}
      activeClass="text-lil-dark-blue"
      {...(rest as any)}
    >
      {children}
    </Link>
  );
};

export default memo(ScrollLink);
