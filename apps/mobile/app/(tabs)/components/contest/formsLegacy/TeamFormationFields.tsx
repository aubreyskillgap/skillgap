import Input from "@/components/ui/Input";
import { User, IOtherUserRecord } from "@/services/user";
import { AntDesign, Ionicons } from "@expo/vector-icons";
import React, { useState, useCallback } from "react";
import { Control, Controller, useFieldArray } from "react-hook-form";
import { ScrollView, Text, TouchableOpacity, View, StyleSheet, ActivityIndicator } from "react-native";
import { useDebounce } from "@/services/formValidation";
import { ToastBox } from "@/services/toast";

interface TeamFormationFieldsProps {
  control: Control<any>;
  theme: boolean | null;
  currentUserId?: string;
}

const TeamFormationFields: React.FC<TeamFormationFieldsProps> = ({
  control,
  theme,
  currentUserId,
}) => {
  const { fields, update } = useFieldArray({
    control,
    name: "teams",
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [searchingTeamIndex, setSearchingTeamIndex] = useState<number | null>(null);
  const [searchResult, setSearchResult] = useState<IOtherUserRecord | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const debouncedSearch = useCallback(
    useDebounce((tag: string) => {
      if (tag) {
        setIsSearching(true);
        User.getUserByTag(tag)
          .then((res) => {
            setSearchResult(res);
          })
          .finally(() => setIsSearching(false));
      } else {
        setSearchResult(null);
      }
    }, 500),
    []
  );

  const handleSearchChange = (val: string, teamIndex: number) => {
    setSearchQuery(val);
    setSearchingTeamIndex(teamIndex);
    debouncedSearch(val);
  };

  const addMember = (teamIndex: number) => {
    if (!searchResult) return;
    
    const team = fields[teamIndex] as any;
    if (team.memberIds.includes(searchResult.id)) {
      ToastBox("info", "User already in team");
      return;
    }

    // Check if user is in the other team
    const otherTeamIndex = teamIndex === 0 ? 1 : 0;
    const otherTeam = fields[otherTeamIndex] as any;
    if (otherTeam.memberIds.includes(searchResult.id)) {
      ToastBox("error", "User already in the other team");
      return;
    }

    update(teamIndex, {
      ...team,
      memberIds: [...team.memberIds, searchResult.id],
      memberUsernames: [...(team.memberUsernames || []), searchResult.username],
    });

    setSearchQuery("");
    setSearchResult(null);
    setSearchingTeamIndex(null);
  };

  const removeMember = (teamIndex: number, memberId: string) => {
    const team = fields[teamIndex] as any;
    const index = team.memberIds.indexOf(memberId);
    if (index > -1) {
      const newMemberIds = [...team.memberIds];
      const newMemberUsernames = [...(team.memberUsernames || [])];
      newMemberIds.splice(index, 1);
      newMemberUsernames.splice(index, 1);
      
      update(teamIndex, {
        ...team,
        memberIds: newMemberIds,
        memberUsernames: newMemberUsernames,
        // Reset captain if removed
        captainId: team.captainId === memberId ? undefined : team.captainId,
      });
    }
  };

  const setCaptain = (teamIndex: number, memberId: string) => {
    const team = fields[teamIndex] as any;
    update(teamIndex, {
      ...team,
      captainId: memberId,
    });
  };

  const styles = StyleSheet.create({
    card: {
      backgroundColor: theme == false ? "#ffffff" : "#1D1F20",
      borderColor: theme == false ? "#E7F4FD" : "#27292B",
      width: "90%",
      borderWidth: 1,
      borderRadius: 12,
      marginLeft: "auto",
      marginRight: "auto",
      padding: 15,
      marginTop: 20,
    },
    teamHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 10,
    },
    teamTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: theme == false ? "#000" : "#fff",
    },
    inputLabel: {
      fontSize: 14,
      fontWeight: '500',
      color: theme == false ? "#666" : "#aaa",
      marginBottom: 5,
    },
    memberRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme == false ? "#f9f9f9" : "#141414",
      padding: 10,
      borderRadius: 8,
      marginBottom: 5,
    },
    memberName: {
      fontSize: 14,
      color: theme == false ? "#000" : "#fff",
    },
    captainBadge: {
      backgroundColor: '#1D9BF0',
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 4,
      marginRight: 10,
    },
    captainText: {
      color: '#fff',
      fontSize: 10,
      fontWeight: '700',
    },
    searchResult: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme == false ? "#eef" : "#1a2a3a",
      padding: 10,
      borderRadius: 8,
      marginTop: 5,
    }
  });

  return (
    <View>
      {fields.map((field, index) => (
        <View key={field.id} style={styles.card}>
          <View style={styles.teamHeader}>
            <Controller
              control={control}
              name={`teams.${index}.name`}
              render={({ field: { onChange, value } }) => (
                <View style={{ flex: 1 }}>
                  <Input
                    placeholder={index === 0 ? "Team A Name" : "Team B Name"}
                    value={value}
                    onChangeText={onChange}
                  />
                </View>
              )}
            />
          </View>

          <Text style={styles.inputLabel}>Members ({ (field as any).memberIds?.length || 0 })</Text>
          
          {((field as any).memberIds || []).map((mId: string, mIdx: number) => (
            <View key={mId} style={styles.memberRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={styles.memberName}>
                  { (field as any).memberUsernames?.[mIdx] || 'Unknown' }
                </Text>
                { (field as any).captainId === mId && (
                  <View style={[styles.captainBadge, { marginLeft: 10 }]}>
                    <Text style={styles.captainText}>CAPTAIN</Text>
                  </View>
                ) }
              </View>
              <View style={{ flexDirection: 'row' }}>
                { (field as any).captainId !== mId && (
                   <TouchableOpacity onPress={() => setCaptain(index, mId)} style={{ marginRight: 15 }}>
                    <Ionicons name="ribbon-outline" size={20} color="#1D9BF0" />
                  </TouchableOpacity>
                ) }
                <TouchableOpacity onPress={() => removeMember(index, mId)}>
                  <Ionicons name="close-circle-outline" size={20} color="#ff4444" />
                </TouchableOpacity>
              </View>
            </View>
          ))}

          {/* Search to add member */}
          <View style={{ marginTop: 10 }}>
            <Input
              placeholder="Search member by tag..."
              value={searchingTeamIndex === index ? searchQuery : ""}
              onChangeText={(val) => handleSearchChange(val, index)}
              icon={<Ionicons name="search" size={18} color="#8F8F8F" />}
            />
            
            {searchingTeamIndex === index && isSearching && (
              <ActivityIndicator style={{ marginTop: 5 }} />
            )}

            {searchingTeamIndex === index && searchResult && (
              <TouchableOpacity style={styles.searchResult} onPress={() => addMember(index)}>
                <Text style={{ color: theme === false ? "#000" : "#fff" }}>
                  @{searchResult.username} ({searchResult.firstname})
                </Text>
                <Ionicons name="add-circle" size={24} color="#1D9BF0" />
              </TouchableOpacity>
            ) }
          </View>
        </View>
      ))}
    </View>
  );
};

export default TeamFormationFields;
