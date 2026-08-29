import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet, TouchableOpacity, LayoutAnimation, Platform, UIManager } from "react-native";
import { heightPercentageToDP as hp } from "react-native-responsive-screen";
import { IContestVote, IContest } from "@/services/contest";
import { Ionicons } from "@expo/vector-icons";

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface VotingStatusBannerProps {
  state: string;
  votes: IContestVote[];
  deadline: string | null;
  theme: boolean | null;
  contest: IContest;
}

export const VotingStatusBanner: React.FC<VotingStatusBannerProps> = ({
  state,
  votes,
  deadline,
  theme,
  contest,
}) => {
  const [timeLeft, setTimeLeft] = useState<string>("");
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!deadline || state !== "voting") return;

    const interval = setInterval(() => {
      const now = new Date().getTime();
      const end = new Date(deadline).getTime();
      const distance = end - now;

      if (distance < 0) {
        setTimeLeft("Expiring...");
        clearInterval(interval);
        return;
      }

      const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((distance % (1000 * 60)) / 1000);

      setTimeLeft(`${minutes}:${seconds < 10 ? "0" : ""}${seconds}`);
    }, 1000);

    return () => clearInterval(interval);
  }, [deadline, state]);

  if (state !== "voting" && state !== "disputed") return null;

  const toggleExpand = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded(!expanded);
  };

  const getVoteTally = () => {
    const tally: Record<string, { name: string; votes: number }> = {};

    if (contest.isTeamBased) {
      contest.teams?.forEach((team) => {
        tally[team.id] = { name: team.teamName, votes: 0 };
      });
      votes.forEach((vote) => {
        if (tally[vote.selectedWinnerId]) {
          tally[vote.selectedWinnerId].votes++;
        }
      });
    } else if (contest.isGroup) {
      contest.participants?.forEach((p) => {
        if (p.user) {
          tally[p.userId] = { name: `@${p.user.username}`, votes: 0 };
        }
      });
      votes.forEach((vote) => {
        if (tally[vote.selectedWinnerId]) {
          tally[vote.selectedWinnerId].votes++;
        }
      });
    } else {
      // 1v1
      tally[contest.hostId] = { name: `@${contest.host.username}`, votes: 0 };
      if (contest.opponent) {
        tally[contest.opponent.id] = { name: `@${contest.opponent.username}`, votes: 0 };
      }
      votes.forEach((vote) => {
        if (tally[vote.selectedWinnerId]) {
          tally[vote.selectedWinnerId].votes++;
        }
      });
    }

    return Object.values(tally);
  };

  const voteStats = getVoteTally();

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={toggleExpand}
      style={[
        styles.container,
        {
          backgroundColor: state === "disputed" ? "#EF4444" : "#1D9BF0",
          borderColor: theme === false ? "#E7F4FD" : "#27292B",
        },
      ]}
    >
      <View style={{ width: "100%" }}>
        <View style={styles.header}>
          <View style={styles.content}>
            <Text style={styles.title}>
              {state === "disputed" ? "Contest Disputed" : "Contest Outcome"}
            </Text>
            {state === "voting" && (
              <Text style={styles.timer}>
                Window closes in {timeLeft}
              </Text>
            )}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            {state === "voting" && (
              <View style={styles.voteSummary}>
                <Text style={styles.voteText}>{votes.length} {votes.length === 1 ? "vote" : "votes"}</Text>
              </View>
            )}
            <Ionicons 
              name={expanded ? "chevron-up" : "chevron-down"} 
              size={20} 
              color="#ffffff" 
            />
          </View>
        </View>

        {expanded && (
          <View style={styles.expandedContent}>
            <View style={styles.divider} />
            
            <Text style={styles.sectionTitle}>Vote Distribution</Text>
            {voteStats.map((stat, index) => (
              <View key={index} style={styles.statRow}>
                <Text style={styles.statName} numberOfLines={1}>{stat.name}</Text>
                <View style={styles.progressBarWrapper}>
                  <View 
                    style={[
                      styles.progressBar, 
                      { width: `${votes.length > 0 ? (stat.votes / votes.length) * 100 : 0}%` }
                    ]} 
                  />
                </View>
                <Text style={styles.statCount}>{stat.votes}</Text>
              </View>
            ))}

            <View style={styles.infoBox}>
              <Ionicons name="information-circle-outline" size={16} color="#ffffff" />
              <Text style={styles.infoText}>
                The contest will be automatically decided when time runs out based on the majority vote.
              </Text>
            </View>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    width: "90%",
    marginLeft: "auto",
    marginRight: "auto",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    marginTop: 10,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  content: {
    flex: 1,
  },
  title: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "bold",
  },
  timer: {
    color: "#ffffff",
    fontSize: 12,
    marginTop: 2,
  },
  voteSummary: {
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  voteText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "600",
  },
  expandedContent: {
    marginTop: 12,
  },
  divider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.2)",
    marginBottom: 12,
  },
  sectionTitle: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "bold",
    marginBottom: 8,
    textTransform: "uppercase",
    opacity: 0.8,
  },
  statRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    gap: 10,
  },
  statName: {
    color: "#ffffff",
    fontSize: 13,
    width: 80,
  },
  progressBarWrapper: {
    flex: 1,
    height: 6,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 3,
    overflow: "hidden",
  },
  progressBar: {
    height: "100%",
    backgroundColor: "#ffffff",
  },
  statCount: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "bold",
    width: 20,
    textAlign: "right",
  },
  infoBox: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.1)",
    padding: 10,
    borderRadius: 8,
    marginTop: 12,
    alignItems: "center",
    gap: 8,
  },
  infoText: {
    color: "#ffffff",
    fontSize: 11,
    flex: 1,
    lineHeight: 16,
  },
});
