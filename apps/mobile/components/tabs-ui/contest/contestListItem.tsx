import { useUserContext } from "@/hooks/useAppContext";
import { useTheme } from "@/hooks/useThemeContext";
import { IContest, isShareable, shareContest } from "@/services/contest";
import { formatNumber, timeAgo } from "@/services/formValidation";
import { formatNaira } from "@/utitlity/currency";
import { Media } from "@/services/media";
import { Router } from "@/services/router";
import { ShareIcon } from "react-native-heroicons/outline";
import { Text, TouchableOpacity, View } from "react-native";
import NetworkImage from "../networkImage";

interface ContestListItemProps {
  contest: IContest;
  isHostOnline?: boolean;
  isCard?: boolean;
}

export const ContestListItem: React.FC<ContestListItemProps> = ({
  contest,
  isHostOnline,
  isCard = false,
}) => {
  const { theme } = useTheme();
  const { user } = useUserContext();

  const contestState = contest.settled ? "completed" : "ongoing";

  const isWon = contest.winnerId === user?.id;
  const isReferee = contest.refereeId === user?.id;
  const isParticipant =
    contest.participants?.some((p) => p.userId === user?.id) ||
    contest.hostId === user?.id ||
    contest.opponentId === user?.id;

  const isLost =
    contest.winnerId && contest.winnerId !== user?.id && isParticipant;

  const stateText =
    contestState === "ongoing"
      ? timeAgo(contest.createdAt)
      : isReferee
      ? "Refereed"
      : isWon
      ? "Won"
      : "Lost";

  const stateColor =
    contestState === "ongoing"
      ? "#6B7280"
      : isReferee
      ? "#3B82F6" // Blue for Refereed
      : isWon
      ? "#22C55E"
      : "#EF4444";

  const stakeColor = theme === false ? "#000000" : "#FFFFFF";
  // Mockup shows blue stake for some? Or maybe just clear text. 
  // I will keep it neutral for now as per "My Contests" usually showing clear value.
  
  return (
    <TouchableOpacity
      key={contest.id}
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: theme === false ? "#FFFFFF" : "#1D1F20",
        padding: 16,
        paddingHorizontal: 16,
        justifyContent: "space-between",
        borderBottomWidth: isCard ? 0 : 1,
        borderBottomColor: theme === false ? "#F3F4F6" : "#374151",
        borderRadius: isCard ? 12 : 0,
        marginHorizontal: isCard ? 16 : 0,
        marginBottom: isCard ? 12 : 0,
      }}
      onPress={() => {
        Router.push(
          `/(tabs)/components/contest/myContestDetails?contestId=${contest.id}`
        );
      }}
    >
      {/* Left Section: Avatars + details */}
      <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
        {/* Avatars */}
        <View style={{ flexDirection: "row", marginRight: 12 }}>
          <View
            style={{
              zIndex: 2,
              borderWidth: 2,
              borderColor: theme === false ? "#FFFFFF" : "#1D1F20",
              borderRadius: 24,
            }}
          >
            <NetworkImage
              uri={Media.GetProfileImageUris(contest.host.image).small}
              loadingUri={require("../../../assets/images/profile-img.png")}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
              }}
            />
            {isHostOnline && (
              <View 
                style={{
                  position: 'absolute',
                  right: 0,
                  bottom: 0,
                  width: 12,
                  height: 12,
                  borderRadius: 6,
                  backgroundColor: '#10B981',
                  borderWidth: 2,
                  borderColor: theme === false ? "#FFFFFF" : "#1D1F20",
                }}
              />
            )}
          </View>
          <View
            style={{
              marginLeft: -16,
              zIndex: 1,
              borderWidth: 2,
              borderColor: theme === false ? "#FFFFFF" : "#1D1F20",
              borderRadius: 24,
            }}
          >
            <NetworkImage
              uri={
                contest.isTeamBased 
                ? Media.GetProfileImageUris(contest.teams?.[1]?.captain?.image || contest.teams?.[1]?.participants?.[0]?.user?.image).small
                : Media.GetProfileImageUris(contest.opponent?.image).small
              }
              loadingUri={
                 contest.isGroup || contest.isTeamBased
                  ? require("../../../assets/images/groupAvatar2.png")
                  : contest.opponent // If opponent exists
                  ? require("../../../assets/images/profile-img.png")
                  : require("../../../assets/images/unknownAvatar.png")
              }
              style={{ width: 44, height: 44, borderRadius: 22 }}
            />
          </View>
        </View>

        {/* Text Details */}
        <View style={{ flex: 1, marginRight: 8 }}>
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={{
              color: theme === false ? "#111827" : "#F9FAFB",
              fontWeight: "600",
              fontSize: 16,
              marginBottom: 2,
            }}
          >
            {contest.category?.name || "Category"}
          </Text>

          {contest.isTeamBased ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                flexShrink: 1,
                marginBottom: 4,
              }}
            >
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={{ color: "#6B7280", fontSize: 13, flexShrink: 1 }}
              >
                {contest.teams?.[0]?.teamName || "Team A"}
              </Text>
              <Text
                style={{
                  color: theme === false ? "#111827" : "#F9FAFB",
                  fontSize: 11,
                  marginHorizontal: 4,
                  fontWeight: "500",
                }}
              >
                vs
              </Text>
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={{ color: "#6B7280", fontSize: 13, flexShrink: 1 }}
              >
                {contest.teams?.[1]?.teamName || "Team B"}
              </Text>
            </View>
          ) : contest.isGroup ? (
            <Text
              style={{
                color: "#9CA3AF",
                fontSize: 13,
                fontStyle: "italic",
                marginBottom: 4,
              }}
            >
              Group contest
            </Text>
          ) : (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                flexShrink: 1,
                marginBottom: 4,
              }}
            >
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={{ color: "#6B7280", fontSize: 13, flexShrink: 1 }}
              >
                @{contest.host.username}
              </Text>
              <Text
                style={{
                  color: theme === false ? "#111827" : "#F9FAFB",
                  fontSize: 11,
                  marginHorizontal: 4,
                  fontWeight: "500",
                }}
              >
                vs
              </Text>
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={{ color: "#6B7280", fontSize: 13, flexShrink: 1 }}
              >
                {contest.opponent?.username
                  ? `@${contest.opponent.username}`
                  : "?"}
              </Text>
            </View>
          )}

          {/* Status Badges Row */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {/* Challenge Type Badge */}
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 1,
                borderRadius: 4,
                backgroundColor: contest.isTeamBased 
                  ? "#FFF7ED" 
                  : contest.isGroup 
                    ? "#F5F3FF" 
                    : "#EFF6FF",
                borderWidth: 1,
                borderColor: contest.isTeamBased 
                  ? "#F97316" 
                  : contest.isGroup 
                    ? "#8B5CF6" 
                    : "#3B82F6",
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
                {contest.isTeamBased ? "Team" : contest.isGroup ? "Group" : "1v1"}
              </Text>
            </View>

            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 1,
                borderRadius: 4,
                borderWidth: 1,
                borderColor: contest.isOnline ? "#3B82F6" : "#F97316",
              }}
            >
              <Text
                style={{
                  fontSize: 10,
                  color: contest.isOnline ? "#3B82F6" : "#F97316",
                  fontWeight: "500",
                }}
              >
                {contest.isOnline ? "Online" : "Offline"}
              </Text>
            </View>

            {/* Participant Pending Badge */}
            {contest.participants?.find((p) => p.userId === user?.id)
              ?.status === "pending" && (
              <View
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 1,
                  borderRadius: 4,
                  backgroundColor: "#FFF7ED",
                  borderWidth: 1,
                  borderColor: "#EA580C",
                }}
              >
                <Text
                  style={{ color: "#EA580C", fontSize: 10, fontWeight: "600" }}
                >
                  Pending
                </Text>
              </View>
            )}

            {/* Referee Badge */}
            {contest.refereeId === user?.id && (
              <View
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 1,
                  borderRadius: 4,
                  backgroundColor:
                    contest.refereeStatus === "accepted"
                      ? "#DCFCE7"
                      : "#FFF7ED",
                  borderWidth: 1,
                  borderColor:
                    contest.refereeStatus === "accepted"
                      ? "#166534"
                      : "#EA580C",
                }}
              >
                <Text
                  style={{
                    fontSize: 10,
                    color:
                      contest.refereeStatus === "accepted"
                        ? "#166534"
                        : "#EA580C",
                    fontWeight: "600",
                  }}
                >
                  Referee{" "}
                  {contest.refereeStatus === "accepted"
                    ? ""
                    : "(Pending)"}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>

      {/* Right Section: Status + Stake */}
      <View style={{ alignItems: "flex-end", marginLeft: 4, minWidth: 90 }}>
        {contestState === "ongoing" ? (
          <Text
            numberOfLines={1}
            style={{
              color: "#6B7280",
              fontSize: 12,
              fontWeight: "500",
              marginBottom: 4,
            }}
          >
            {timeAgo(contest.createdAt)}
          </Text>
        ) : (
          <View
            style={{
              paddingHorizontal: 10,
              paddingVertical: 2,
              borderRadius: 4,
              backgroundColor: isWon ? "#DCFCE7" : isReferee ? "#DBEAFE" : "#FEE2E2",
              marginBottom: 4,
              borderWidth: 1,
              borderColor: isWon ? "#166534" : isReferee ? "#1E40AF" : "#991B1B",
            }}
          >
            <Text
              style={{
                color: isWon ? "#166534" : isReferee ? "#1E40AF" : "#991B1B",
                fontSize: 10,
                fontWeight: "700",
              }}
            >
              {isWon ? "Won" : isReferee ? "Refereed" : "Lost"}
            </Text>
          </View>
        )}
        <Text
          numberOfLines={1}
          style={{
            color: theme === false ? "#111827" : "#F9FAFB",
            fontWeight: "700",
            fontSize: 18,
          }}
        >
          {formatNaira(contest.stake)}
        </Text>

        {/* D-04/D-05/E8: inline share glyph for non-terminal contests only.
            Own onPress isolates the row press — tapping Share opens the OS
            share sheet and never navigates to the details route. */}
        {isShareable(contest) && (
          <TouchableOpacity
            onPress={(e) => {
              e.stopPropagation();
              shareContest(contest);
            }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Share this contest"
            style={{
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
              marginTop: 4,
            }}
          >
            <ShareIcon size={22} color="#1D9BF0" />
          </TouchableOpacity>
        )}
      </View>
    </TouchableOpacity>
  );
};
