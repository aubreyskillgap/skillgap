"use client";

import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/use-auth';
import Image from "next/image";
import DashboardBanner from "../../../../../public/images/dashboard-banner.svg";

export function Banner() {
    const { user, isLoading } = useAuth();
    const [isMounted, setIsMounted] = useState(false);

    useEffect(() => {
        setIsMounted(true);
    }, []);

    if (!isMounted) {
        return <div className="hidden xl:flex relative h-[128px] w-full bg-twitter-blue/20 animate-pulse rounded-md" />;
    }

    // If we have no user and we are still loading, show skeleton
    if (!user && isLoading) {
        return <div className="hidden xl:flex relative h-[128px] w-full bg-twitter-blue/20 animate-pulse rounded-md" />;
    }

    return (
        <div className="hidden xl:flex relative h-[128px] w-full bg-twitter-blue rounded-md justify-end">
            <Image src={DashboardBanner} alt="Dashboard Banner" />
            <div className="absolute top-0 left-0 h-full w-full flex items-center">
                <div className="p-6">
                    <h4 className="text-2xl text-white">Welcome Back,</h4>
                    <h2 className="text-3xl font-semibold text-white capitalize">{user?.firstname} {user?.lastname}</h2>
                </div>
            </div>
        </div>
    )
}
