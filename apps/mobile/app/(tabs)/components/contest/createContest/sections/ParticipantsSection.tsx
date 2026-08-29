import React, { useState, useEffect, useCallback } from "react";
import { Controller, useFormContext, useFieldArray } from "react-hook-form";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Input from "@/components/ui/Input";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { IOtherUserRecord } from "@/services/user";
import { useDebounce } from "@/hooks/useDebounce";
import { useSearchUsers } from "@/hooks/api/queries/useSearchUsers";
import { ParticipantsSectionProps, CreateContestFormValues, IFormTeam } from "../types";

const ParticipantsSection: React.FC<ParticipantsSectionProps> = ({
  control,
  theme,
  challengeType,
  categoryIsTeamBased,
  currentUserId,
}) => {
  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [tagError, setTagError] = useState(false);
  
  const debouncedQuery = useDebounce(searchQuery, 500);

  const { data: searchResults = [], isLoading: isSearching } = useSearchUsers(debouncedQuery);
  const filteredSearchResults = searchResults?.filter(u => u.id !== currentUserId);

  // Team mode state
  const [teamSearchQuery, setTeamSearchQuery] = useState("");
  const [activeTeamIndex, setActiveTeamIndex] = useState<number | null>(null);
  
  const debouncedTeamQuery = useDebounce(teamSearchQuery, 500);
  const { data: teamSearchResults = [], isLoading: teamSearching } = useSearchUsers(debouncedTeamQuery);

  const { fields: teamFields, update: updateTeam } = useFieldArray({
    control,
    name: "teams",
  });

  const { formState: { errors }, watch, setValue, getValues } = useFormContext<CreateContestFormValues>();
  const listInArena = watch("listInArena");
  const opponentUsernames = watch("opponentUsernames") || [];
  
  const hasError = challengeType === "team" 
    ? !!errors.teams 
    : (!listInArena && (!!errors.opponentTag || !!errors.opponentId || !!errors.opponentIds || !!errors.opponentUsernames));

  const styles = StyleSheet.create({

    container: {
      backgroundColor: theme === false ? "#ffffff" : "#1D1F20",
      borderColor: hasError ? "#ff4444" : (theme === false ? "#E7F4FD" : "#27292B"),
      width: "90%",
      borderWidth: 1,
      borderRadius: 8,
      marginLeft: "auto",
      marginRight: "auto",
      padding: 15,
      marginTop: 15,
    },
    title: {
      fontSize: 16,
      fontWeight: "600",
      color: theme === false ? "#000" : "#fff",
    },
    label: {
      fontSize: 14,
      fontWeight: "500",
      color: theme === false ? "#666" : "#aaa",
      marginBottom: 8,
    },
    description: {
      fontSize: 12,
      color: "#8F8F8F",
      marginTop: 5,
      lineHeight: 18,
    },
    infoBox: {
      flexDirection: "row",
      backgroundColor: "#E7F4FD",
      padding: 12,
      borderRadius: 8,
      marginTop: 15,
      alignItems: "center",
    },
    infoText: {
      fontSize: 11,
      color: "#1D9BF0",
      marginLeft: 10,
      flex: 1,
    },
    teamCard: {
      backgroundColor: theme === false ? "#ffffff" : "#1D1F20",
      borderColor: theme === false ? "#E7F4FD" : "#27292B",
      borderWidth: 1,
      borderRadius: 12,
      padding: 15,
      marginTop: 20,
    },
    teamHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 10,
    },
    teamTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: theme === false ? "#000" : "#fff",
    },
    memberRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: theme === false ? "#f9f9f9" : "#141414",
      padding: 10,
      borderRadius: 8,
      marginBottom: 5,
    },
    memberName: {
      fontSize: 14,
      color: theme === false ? "#000" : "#fff",
    },
    captainBadge: {
      backgroundColor: "#1D9BF0",
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 4,
      marginRight: 10,
    },
    captainText: {
      color: "#fff",
      fontSize: 10,
      fontWeight: "700",
    },
    searchResult: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: theme === false ? "#eef" : "#1a2a3a",
      padding: 10,
      borderRadius: 8,
      marginTop: 5,
    },
    inputLabel: {
      fontSize: 14,
      fontWeight: "500",
      color: theme === false ? "#666" : "#aaa",
      marginBottom: 5,
    },
  });

  // Private mode: handle search results and errors
  useEffect(() => {
    if (debouncedQuery.length >= 2 && filteredSearchResults.length === 0 && !isSearching) {
      setTagError(true);
    } else {
      setTagError(false);
    }
  }, [debouncedQuery, filteredSearchResults, isSearching]);

  // Filter team search results
  const getAllTeamMemberIds = useCallback(() => {
    const currentTeams = getValues("teams") || [];
    return currentTeams.flatMap((t: any) => t.memberIds || []);
  }, [getValues]);
  
  const filteredTeamResults = teamSearchResults.filter(
    (u) => u.id !== currentUserId && !getAllTeamMemberIds().includes(u.id)
  );

  const handleTeamSearch = (query: string, teamIndex: number) => {
    setTeamSearchQuery(query);
    setActiveTeamIndex(teamIndex);
  };

  const addMemberToTeam = (teamIndex: number, user: IOtherUserRecord) => {
    const currentTeams = getValues("teams");
    if (!currentTeams) return;
    const team = currentTeams[teamIndex];
    if (!team) return;

    const memberIds = [...(team.memberIds || []), user.id];
    const memberUsernames = [...(team.memberUsernames || []), user.username];
    
    updateTeam(teamIndex, {
      ...team,
      memberIds,
      memberUsernames,
      captainId: team.captainId || (memberIds.length === 1 ? user.id : team.captainId),
    });
    
    setTeamSearchQuery("");
    setActiveTeamIndex(null);
  };

  const removeMember = (teamIndex: number, memberId: string) => {
    const currentTeams = getValues("teams");
    if (!currentTeams) return;
    const team = currentTeams[teamIndex];
    if (!team) return;

    const idx = team.memberIds.indexOf(memberId);
    if (idx === -1) return;
    
    const newMemberIds = team.memberIds.filter((id: string) => id !== memberId);
    const newUsernames = team.memberUsernames.filter((_: string, i: number) => i !== idx);
    
    updateTeam(teamIndex, {
      ...team,
      memberIds: newMemberIds,
      memberUsernames: newUsernames,
      captainId: team.captainId === memberId ? newMemberIds[0] : team.captainId,
    });
  };

  const setCaptain = (teamIndex: number, memberId: string) => {
    const currentTeams = getValues("teams");
    if (!currentTeams) return;
    const team = currentTeams[teamIndex];
    if (!team) return;

    updateTeam(teamIndex, { ...team, captainId: memberId });
  };

  // ===== 1v1 Mode =====
  if (challengeType === "1v1") {
    // If listed in Arena, no opponent input needed
    if (listInArena) {
      return (
        <View style={styles.container}>
          <Text style={styles.title}>Open Challenge</Text>
          <Text style={styles.description}>
            Your 1v1 contest will be listed in the Arena. The first player to accept becomes your opponent.
          </Text>
          <View style={styles.infoBox}>
            <Ionicons name="flash-outline" size={20} color="#1D9BF0" />
            <Text style={styles.infoText}>
              Ready for any challenger!
            </Text>
          </View>
        </View>
      );
    }

    // Invite-only 1v1: show opponent search
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Challenge Opponent</Text>
        <Text style={[styles.label, { marginTop: 10 }]}>Opponent's Skillgap Tag</Text>
        <Controller
          control={control}
          name="opponentTag"
          render={({ field: { onChange, value }, fieldState: { error } }) => {
            const { setValue: setFormValue } = useFormContext();
            return (
              <>
                <Input
                  placeholder="e.g @player123"
                  value={value}
                  onChangeText={(val) => {
                    onChange(val);
                    setSearchQuery(val);
                    setTagError(false);
                    setFormValue("opponentId", "");
                  }}
                  error={tagError ? "User not found" : error?.message}
                />
              {isSearching && <ActivityIndicator style={{ marginTop: 5 }} />}
              <Controller
                control={control}
                name="opponentId"
                render={({ field: { onChange: setOpponentId, value: currentOpponentId } }) => (
                  <View style={{ marginTop: 5 }}>
                    {searchQuery.length > 0 && filteredSearchResults.map((user) => (
                      <TouchableOpacity
                        key={user.id}
                        style={styles.searchResult}
                        onPress={() => {
                          setOpponentId(user.id);
                          onChange(`@${user.username}`);
                          setSearchQuery("");
                        }}
                      >
                        <Text style={{ color: theme === false ? "#000" : "#fff" }}>
                          @{user.username} ({user.firstname})
                        </Text>
                        {currentOpponentId === user.id && (
                          <Ionicons name="checkmark-circle" size={22} color="#1D9BF0" />
                        )}
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              />
              </>
            );
          }}
        />
      </View>
    );
  }

  // ===== Multi (Group Contest) Mode =====
  if (challengeType === "multi") {
    if (listInArena) {
      return (
        <View style={styles.container}>
          <Text style={styles.title}>Open Group Contest</Text>
          <Text style={styles.description}>
            Your contest will be listed in the Arena. Players can discover and join until the match starts.
          </Text>
          <View style={styles.infoBox}>
            <Ionicons name="people-outline" size={20} color="#1D9BF0" />
            <Text style={styles.infoText}>
              Recommended: 3-8 players for the best experience.
            </Text>
          </View>
        </View>
      );
    }

    // Invite-only multi: show invite search
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Invite Participants</Text>
        <Text style={[styles.label, { marginTop: 5 }]}>
          Invite players to your Group contest
        </Text>
        
        <Controller
          control={control}
          name="opponentIds"
          render={({ field: { value: opponentIds = [] } }) => (
            <View style={{ marginTop: 10 }}>
              <Input
                placeholder="Invite by @username"
                value={searchQuery}
                onChangeText={(val) => {
                  setSearchQuery(val);
                  setTagError(false);
                }}
                icon={<Ionicons name="search" size={18} color="#8F8F8F" />}
                error={tagError ? "User not found" : errors.opponentIds?.message}
              />
              
              {isSearching && <ActivityIndicator style={{ marginTop: 5 }} />}
              
              {searchQuery.length > 0 && filteredSearchResults.map((user) => {
                const isSelected = opponentIds.includes(user.id);
                if (isSelected) return null;
                
                return (
                  <TouchableOpacity
                    key={user.id}
                    style={styles.searchResult}
                    onPress={() => {
                      setValue("opponentIds", [...opponentIds, user.id]);
                      setValue("opponentUsernames", [...opponentUsernames, user.username]);
                      setSearchQuery("");
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center" }}>
                      <Text style={{ color: theme === false ? "#000" : "#fff", fontWeight: "600" }}>
                        @{user.username}
                      </Text>
                      <Text style={{ color: "#8F8F8F", fontSize: 12, marginLeft: 8 }}>
                        ({user.firstname})
                      </Text>
                    </View>
                    <Ionicons name="add-circle" size={24} color="#1D9BF0" />
                  </TouchableOpacity>
                );
              })}

              <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 15 }}>
                {opponentIds.length > 0 && opponentIds.map((id: string, index: number) => (
                  <View
                    key={id}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      backgroundColor: theme === false ? "#E7F4FD" : "#1a2a3a",
                      borderColor: "#1D9BF0",
                      borderWidth: 1,
                      borderRadius: 20,
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      margin: 4,
                    }}
                  >
                    <Text style={{ color: "#1D9BF0", fontSize: 12, marginRight: 5, fontWeight: "600" }}>
                      @{opponentUsernames[index] || id.slice(0, 8)}
                    </Text>
                    <TouchableOpacity 
                      onPress={() => {
                        setValue("opponentIds", opponentIds.filter((oid: string) => oid !== id));
                        setValue("opponentUsernames", opponentUsernames.filter((_: string, i: number) => i !== index));
                      }}
                    >
                      <Ionicons name="close-circle" size={18} color="#1D9BF0" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </View>
          )}
        />

      </View>
    );
  }

  // ===== Team Battle Mode =====
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Team Formation</Text>
      <Text style={styles.description}>
        Form two teams and battle it out. Each team needs a captain and at least 2 members.
      </Text>
      
      {teamFields.map((team: any, index) => (
        <View key={team.id || index} style={styles.teamCard}>
          <Text style={styles.inputLabel}>Team Name</Text>
          <View style={styles.teamHeader}>
            <Controller
              control={control}
              name={`teams.${index}.name`}
              render={({ field: { onChange, value }, fieldState: { error } }) => (
                <View style={{ flex: 1 }}>
                  <Input
                    placeholder={index === 0 ? "Team A Name" : "Team B Name"}
                    value={value}
                    onChangeText={onChange}
                    error={error?.message}
                  />
                </View>
              )}
            />
          </View>

          <Text style={styles.inputLabel}>Members ({(team.memberIds || []).length})</Text>

          {(team.memberIds || []).map((memberId: string, mIdx: number) => (
            <View key={memberId} style={styles.memberRow}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Text style={styles.memberName}>
                  {team.memberUsernames?.[mIdx] || "Unknown"}
                </Text>
                {team.captainId === memberId && (
                  <View style={[styles.captainBadge, { marginLeft: 10 }]}>
                    <Text style={styles.captainText}>CAPTAIN</Text>
                  </View>
                )}
              </View>
              <View style={{ flexDirection: "row" }}>
                {team.captainId !== memberId && (
                  <TouchableOpacity onPress={() => setCaptain(index, memberId)}>
                    <MaterialCommunityIcons name="shield-crown" size={20} color="#1D9BF0" />
                  </TouchableOpacity>
                )}
                {currentUserId !== memberId && (
                  <TouchableOpacity onPress={() => removeMember(index, memberId)} style={{ marginLeft: 15 }}>
                    <Ionicons name="close-circle-outline" size={20} color="#ff4444" />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))}

          <View style={{ marginTop: 10 }}>
            <Input
              placeholder="Search member by tag..."
              value={activeTeamIndex === index ? teamSearchQuery : ""}
              onChangeText={(val) => handleTeamSearch(val, index)}
              icon={<Ionicons name="search" size={18} color="#8F8F8F" />}
            />
            
            {activeTeamIndex === index && teamSearching && (
              <ActivityIndicator style={{ marginTop: 5 }} />
            )}

            {activeTeamIndex === index && filteredTeamResults.map((user) => (
              <TouchableOpacity
                key={user.id}
                style={styles.searchResult}
                onPress={() => addMemberToTeam(index, user)}
              >
                <Text style={{ color: theme === false ? "#000" : "#fff" }}>
                  @{user.username} ({user.firstname})
                </Text>
                <Ionicons name="add-circle" size={24} color="#1D9BF0" />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}
      
      {errors.teams && (
        <Text style={{ color: "#ff4444", fontSize: 12, marginTop: 15, fontWeight: "500" }}>
          {(errors.teams as any).message || (errors.teams as any).root?.message}
        </Text>
      )}
    </View>
  );
};

export default ParticipantsSection;
