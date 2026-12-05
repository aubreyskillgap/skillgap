"use client";

import { Banner } from "./banner";
import { LeaderBoard } from "./leaderboard";
import { Disputes } from "./disputes";
import { RegionalUsers } from "./regional-users";
import { SectionCards } from "./section-cards";
import { EstimatedEarnings } from "./estimated-earnings";
import { useState } from 'react';

export function DashboardContent() {
    const [period, setPeriod] = useState<'weekly' | 'monthly' | 'yearly'>('weekly');

    return (
        <section className="flex flex-col gap-8 w-full">
            <Banner />
            <SectionCards 
                period={period}
            />

            <div className="flex flex-col gap-6 w-full">
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 md:gap-6">
                    <RegionalUsers 
                        period={period}
                        onPeriodChange={setPeriod}
                    />
                    <LeaderBoard />
                </div>
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 md:gap-6 pb-20">
                    <Disputes />
                    <EstimatedEarnings />
                </div>
            </div>
        </section>
    );
}
