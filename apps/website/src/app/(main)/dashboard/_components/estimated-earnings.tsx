import { useState, useMemo } from "react";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { useDashboardEarnings } from "@/hooks/api/queries/use-dashboard";
import { Skeleton } from "@/components/ui/skeleton";

export function EstimatedEarnings() {
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number | undefined>(undefined);
  const [selectedWeek, setSelectedWeek] = useState<number | undefined>(undefined);
  
  const { data: earningsData, isLoading } = useDashboardEarnings(selectedYear, selectedMonth, selectedWeek);
  const [currency, setCurrency] = useState<"sk-coin" | "naira">("naira");

  const currentData = currency === "naira" ? earningsData?.naira : earningsData?.coins;
  const total = currentData?.total || 0;
  
  const years = earningsData?.availableYears || [new Date().getFullYear()];
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth();

  // Helper to get ISO week number
  const getWeekNumber = (d: Date) => {
    d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  };

  const currentWeek = getWeekNumber(new Date());

  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];

  const chartData = useMemo(() => {
    const daily = currentData?.daily || [];
    
    if (selectedWeek !== undefined) {
      return daily.map(item => ({
        name: new Date(item.date).toLocaleDateString('en-US', { weekday: 'short' }),
        value: item.amount,
      }));
    }

    if (selectedMonth !== undefined) {
      return daily.map(item => ({
        name: `${new Date(item.date).getDate()}`,
        value: item.amount,
      }));
    }

    const monthlyGroups: Record<number, number> = {};
    daily.forEach(item => {
      const d = new Date(item.date);
      const m = d.getMonth();
      monthlyGroups[m] = (monthlyGroups[m] || 0) + item.amount;
    });

    return months.map((monthName, i) => ({
      name: monthName,
      value: monthlyGroups[i] || 0,
    }));
  }, [currentData, selectedMonth, selectedWeek, months]);

  if (isLoading && !earningsData) {
    return (
      <Card className="flex w-full h-full flex-col p-6 xl:col-span-1 border-none shadow-none">
        <div className="flex justify-between items-end pb-6">
          <Skeleton className="h-10 w-32" />
          <Skeleton className="h-10 w-24" />
        </div>
        <Skeleton className="h-[280px] w-full rounded-lg" />
      </Card>
    );
  }

  return (
    <Card className="flex w-full h-full flex-col p-6 xl:col-span-1 border-none shadow-none">
      <div className="flex flex-col gap-6 w-full h-full">
        {/* Header Section */}
        <div className="flex justify-between items-end">
          <div className="flex flex-col">
            <span className="text-beta text-sm">
              Estimated
            </span>
            <h3 className="text-alpha text-xl">Earnings</h3>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-beta text-xs">
              {currency === "naira" ? "₦" : "SK"}
            </span>
            <span className="text-alpha text-xl">
              {total.toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {/* Filters Section */}
        <div className="flex flex-wrap items-center justify-between gap-4 mt-2">
          <Tabs defaultValue="sk-coin" value={currency} onValueChange={(val) => setCurrency(val as "sk-coin" | "naira")}>
            <TabsList className="bg-transparent border border-[#EAECF0] h-9 p-0.5 rounded-md gap-0.5">
              <TabsTrigger
                value="sk-coin"
                className="text-xs px-3 font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-alpha text-beta"
              >
                SK Coin
              </TabsTrigger>
              <TabsTrigger
                value="naira"
                className="text-xs px-3 font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-alpha text-beta"
              >
                Naira
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex items-center gap-2">
            <Select 
              value={selectedYear.toString()} 
              onValueChange={(val) => {
                setSelectedYear(parseInt(val));
                setSelectedMonth(undefined);
                setSelectedWeek(undefined);
              }}
            >
              <SelectTrigger className="h-9 w-[80px] bg-transparent text-xs text-alpha border-[#EAECF0]">
                <SelectValue placeholder="Year" />
              </SelectTrigger>
              <SelectContent>
                {years.sort((a, b) => b - a).map(year => (
                  <SelectItem key={year} value={year.toString()} className="text-xs">
                    {year}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select 
              value={selectedMonth?.toString() ?? "all"} 
              onValueChange={(val) => {
                const month = val === "all" ? undefined : parseInt(val);
                setSelectedMonth(month);
                if (month !== undefined) setSelectedWeek(undefined);
              }}
            >
              <SelectTrigger className="h-9 w-[80px] bg-transparent text-xs text-alpha border-[#EAECF0]">
                <SelectValue placeholder="Month" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs font-semibold">All Months</SelectItem>
                {months.map((month, i) => {
                  const isFuture = selectedYear === currentYear && i > currentMonth;
                  if (isFuture) return null;
                  return (
                    <SelectItem key={i} value={i.toString()} className="text-xs">
                      {month}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>

            <Select 
              value={selectedWeek?.toString() ?? "all"} 
              onValueChange={(val) => {
                const week = val === "all" ? undefined : parseInt(val);
                setSelectedWeek(week);
                if (week !== undefined) setSelectedMonth(undefined);
              }}
            >
              <SelectTrigger className="h-9 w-[85px] bg-transparent text-xs text-alpha border-[#EAECF0]">
                <SelectValue placeholder="Week" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs font-semibold">All Weeks</SelectItem>
                {Array.from({ length: selectedYear === currentYear ? currentWeek : 52 }, (_, i) => (
                  <SelectItem key={i + 1} value={(i + 1).toString()} className="text-xs">
                    Week {i + 1}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Chart Section */}
        <div className="w-full h-[280px] mt-4 ml-[-20px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#E5E7EB" />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "#6B7280", fontSize: 11 }}
                dy={10}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: "#6B7280", fontSize: 11 }}
                tickFormatter={(value) => `${value.toLocaleString()}`}
                width={65}
                dx={-10}
              />
              <Bar
                dataKey="value"
                fill="#2597F4"
                radius={[4, 4, 0, 0]}
                barSize={selectedMonth !== undefined || selectedWeek !== undefined ? 16 : 32}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </Card>
  );
}
