import React from "react";
import { View, Text, Linking } from "react-native";
import { formatNumber } from "@/services/formValidation";
import { formatNaira } from "@/utitlity/currency";
import { IContest } from "@/services/contest";
import { SessionUser } from "@/services/user";

interface ContestInfoSectionsProps {
  contest: IContest;
  theme: boolean | null;
  formatContestDate: (date: string) => string;
  getContestReward: () => number;
  feePercentage?: number;
  refereePercentage?: number;
}

export const ContestInfoSections: React.FC<ContestInfoSectionsProps> = ({
  contest,
  theme,
  formatContestDate,
  getContestReward,
  feePercentage = 0,
  refereePercentage = 0,
}) => {
  return (
    <>
      {/* Description */}
      {contest.description && (
        <View
          style={{
            backgroundColor: theme === false ? "#FFFFFF" : "#1D1F20",
            width: "90%",
            borderRadius: 12,
            marginLeft: "auto",
            marginRight: "auto",
            padding: 10,
            borderWidth: 1,
            borderColor: theme === false ? "#E7F4FD" : "#27292B",
            marginTop: 10,
          }}
        >
          <Text
            style={{
              color: theme === false ? "#020B12" : "#ffffff",
              fontSize: 18,
              fontWeight: "600",
              marginBottom: 4,
            }}
          >
            Description
          </Text>
          <Text
            style={{
              color: "#8F8F8F",
              width: "100%",
              fontSize: 11,
              fontFamily: "General Sans Variable",
            }}
          >
            {contest.description}
          </Text>
        </View>
      )}

      {/* Contest Details Table */}
      <View
        style={{
          backgroundColor: theme === false ? "#FFFFFF" : "#1D1F20",
          width: "90%",
          borderRadius: 12,
          marginLeft: "auto",
          marginRight: "auto",
          padding: 10,
          borderWidth: 1,
          borderColor: theme === false ? "#E7F4FD" : "#27292B",
          marginTop: 10,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text
            style={{
              color: theme === false ? "#020B12" : "#ffffff",
              fontSize: 18,
              fontWeight: "600",
            }}
          >
            Contest Details
          </Text>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {/* Challenge Type Badge */}
            <View
              style={{
                justifyContent: "center",
                alignItems: "center",
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 6,
                backgroundColor: contest.isTeamBased 
                  ? "#FFF7ED" 
                  : contest.isGroup 
                    ? "#F5F3FF" 
                    : "#EFF6FF",
              }}
            >
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: "600",
                  color: contest.isTeamBased 
                    ? "#F97316" 
                    : contest.isGroup 
                      ? "#8B5CF6" 
                      : "#3B82F6",
                }}
              >
                {contest.isTeamBased ? "Team Battle" : contest.isGroup ? "Group Contest" : "1 v 1"}
              </Text>
            </View>

            {/* Arena Badge */}
            {contest.isOpen && (
              <View
                style={{
                  justifyContent: "center",
                  alignItems: "center",
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 6,
                  backgroundColor: "#ECFDF5",
                }}
              >
                <Text
                  style={{
                    fontSize: 10,
                    fontWeight: "600",
                    color: "#10B981",
                  }}
                >
                  Open
                </Text>
              </View>
            )}
          </View>
        </View>
        <View style={{ marginTop: 12 }}>
          {(() => {
            const participantCount = contest.participants?.length || (contest.isGroup ? 0 : 2);
            // Use API provided escrowTotal if available, else estimate based on accepted participants
            const escrowTotal = contest.escrowTotal && contest.escrowTotal > 0 
              ? contest.escrowTotal 
              : contest.stake * (contest.participants?.filter(p => p.status === 'accepted').length || (contest.isGroup ? 0 : 2));
            
            const skillGapFeeAmount = (escrowTotal * feePercentage) / 100;
            const refereeCommAmount = contest.refereeId ? (escrowTotal * refereePercentage) / 100 : 0;
            const finalPrize = escrowTotal - skillGapFeeAmount - refereeCommAmount;

            const rows = [
              { label: "Created by:", value: `@${contest.host.username}` },
              {
                label: "Date & Time:",
                value: formatContestDate(contest.createdAt ?? ""),
              },
              { label: "Contest ID:", value: `${contest.id}` },
              { 
                label: "Winner Prize:", 
                value: formatNaira(finalPrize) 
              },
            ];

            if (contest.refereeId || contest.pendingRefereeEmail) {
              rows.push({
                label: "Referee Commission:",
                value: `${formatNaira(refereeCommAmount)} (${refereePercentage.toFixed(2)}%)`,
              });
            }

            rows.push({
              label: "SkillGap Fee:",
              value: `${formatNaira(skillGapFeeAmount)} (${feePercentage.toFixed(2)}%)`,
            });

            return rows.map((item, index) => (
              <View
                key={index}
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  marginBottom: 4,
                }}
              >
                <Text
                  style={{
                    color: theme === false ? "#020B12" : "#ffffff",
                    fontSize: 14,
                  }}
                >
                  {item.label}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{
                    color:
                      item.label === "Created by:"
                        ? "#1D9BF0"
                        : "#9CA3AF",
                    fontSize: 14,
                    maxWidth: 200,
                    textAlign: "right",
                  }}
                >
                  {item.value}
                </Text>
              </View>
            ));
          })()}
        </View>
      </View>

      {/* Warning/Evidence Section */}
      <View
        style={{
          marginHorizontal: "auto",
          flexDirection: "row",
          justifyContent: "center",
          alignItems: "center",
          borderLeftWidth: 4,
          borderLeftColor: "#FB5631",
          backgroundColor: theme === false ? "#FFEEEB" : "#1D1F20",
          borderRadius: 4,
          paddingLeft: 12,
          paddingVertical: 4,
          width: "90%",
          marginBottom: 10,
          marginTop: 10,
        }}
      >
        <View
          style={{
            width: 4,
            backgroundColor: "#EA580C",
            borderRadius: 9999,
            marginRight: 4,
          }}
        />
        <Text style={{ fontSize: 10, color: "#EA580C", flexShrink: 1 }}>
          We advise you keep all records and evidence during this
          contest for dispute resolution{" "}
          <Text
            style={{
              fontWeight: "bold",
              textDecorationLine: "underline",
            }}
            onPress={() => {
              Linking.openURL("https://skillgap.co");
            }}
          >
            {" "}
            Learn More
          </Text>
        </Text>
      </View>
    </>
  );
};
