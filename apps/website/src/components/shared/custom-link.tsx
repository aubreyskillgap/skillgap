"use client";

import Link from "next/link";
import ScrollLink from "@/components/shared/scroll-link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

type Rest =
  | {
      isExternal: boolean;
    }
  | {
      isSamePage?: boolean;
    };

type Props = {
  href: string;
  label: string;
} & Rest;

export default function CustomLink({ href, label, ...rest }: Props) {
  const pathname = usePathname();
  const isHomePage = pathname === "/";
  const isActive = pathname === href;

  if ("isExternal" in rest) return <a href={href}>{label}</a>;

  if ("isSamePage" in rest && !rest.isSamePage)
    return (
      <Link
        href={href}
        scroll={true}
        className={cn(isActive && "text-lil-dark-blue font-semibold")}
      >
        {label}
      </Link>
    );

  // If we are not on the home page, we should redirect to /#href
  if (!isHomePage && !href.startsWith("/")) {
    return (
      <Link href={`/#${href}`} scroll={true}>
        {label}
      </Link>
    );
  }

  return <ScrollLink to={href}>{label}</ScrollLink>;
}
