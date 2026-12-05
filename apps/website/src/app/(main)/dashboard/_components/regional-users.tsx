import { useMemo } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { ComposableMap, Geographies, Geography } from "react-simple-maps";
import { useDashboardRegionalUsers } from "@/hooks/api/queries/use-dashboard";
import { Skeleton } from "@/components/ui/skeleton";

interface RegionalUsersProps {
  period: 'weekly' | 'monthly' | 'yearly';
  onPeriodChange: (period: 'weekly' | 'monthly' | 'yearly') => void;
}

const COLORS = ["#D2BD8A", "#7699BB", "#FFDC49", "#1D9BF0", "#9DED1A", "#8B5CF6", "#F28C28", "#E34F4A", "#94A3B8"];

export function RegionalUsers({ 
  period, 
  onPeriodChange 
}: RegionalUsersProps) {
  const { data: regionalData = [], isLoading } = useDashboardRegionalUsers(period);

  const { legendItems, colorMap, totalUsers } = useMemo(() => {
    let total = 0;
    const map: Record<string, string> = {};
    const items = regionalData.map((item, index) => {
      total += item.count;
      const color = COLORS[index % COLORS.length];
      map[item.country] = color;
      return {
        color,
        percentage: `${item.percentage.toFixed(1)}%`,
        label: item.country,
      };
    });
    return { legendItems: items, colorMap: map, totalUsers: total };
  }, [regionalData]);

  if (isLoading && !regionalData.length) {
    return (
      <Card className="flex w-full flex-col gap-6 p-6 xl:col-span-2 min-h-[500px]">
        <div className="flex justify-between items-end">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-10 w-32" />
        </div>
        <Skeleton className="flex-1 w-full rounded-lg" />
        <div className="flex gap-4">
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-12 w-24" />)}
        </div>
      </Card>
    );
  }

  return (
    <Card className="flex w-full flex-col gap-6 p-6 xl:col-span-2">
      <div className="flex flex-col gap-4 md:flex-row md:items-end justify-between">
        <div className="flex flex-wrap items-baseline gap-x-12 gap-y-4">
          <div>
            <p className="text-beta text-sm">Total</p>
            <h3 className="text-alpha text-xl">Regional Users</h3>
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-beta text-sm">Active Users</span>
          <span className="text-alpha text-base font-medium">{totalUsers.toLocaleString()}</span>
        </div>

        <Select 
          value={period} 
          onValueChange={(value: any) => onPeriodChange(value)}
        >
          <SelectTrigger className="w-[120px] bg-transparent">
            <SelectValue placeholder="Select" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="weekly">Weekly</SelectItem>
            <SelectItem value="monthly">Monthly</SelectItem>
            <SelectItem value="yearly">Yearly</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex w-full flex-1 items-center justify-center py-4">
        <div className="relative w-full max-w-[700px]">
          <ComposableMap
            projection="geoMercator"
            projectionConfig={{
              scale: 100,
            }}
            width={800}
            height={400}
            style={{ width: "100%", height: "auto" }}
          >
            <Geographies geography="/data/world-110m.json">
              {({ geographies }) =>
                geographies.map((geo) => {
                  const countryName = geo.properties.name;
                  const customColor = colorMap[countryName as keyof typeof colorMap];

                  return (
                    <Geography
                      key={geo.rsmKey}
                      geography={geo}
                      fill={customColor || "#E3E8EF"} // Default color for unmapped countries
                      stroke="#FFFFFF"
                      strokeWidth={0.5}
                      style={{
                        default: { outline: "none" },
                        hover: { fill: customColor ? customColor : "#CBD5E1", outline: "none", cursor: "pointer" },
                        pressed: { outline: "none" },
                      }}
                    />
                  );
                })
              }
            </Geographies>
          </ComposableMap>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-6 md:justify-start md:gap-10 pt-2 pb-2">
        {legendItems.map((item, index) => (
          <div key={index} className="flex items-center gap-3">
            <div
              className="h-6 w-6 shrink-0 rounded-full"
              style={{ backgroundColor: item.color }}
            />
            <div className="flex flex-col">
              <span className="text-alpha text-sm font-semibold leading-tight">
                {item.percentage}
              </span>
              <span className="text-beta text-xs">
                {item.label}
              </span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
