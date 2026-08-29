import PageContainer from "@/components/Containers";
import { useUserContext } from "@/hooks/useAppContext";
import { useTheme } from "@/hooks/useThemeContext";
import { useDebounce } from "@/services/formValidation";
import { Router } from "@/services/router";
import { ToastBox } from "@/services/toast";
import { IOtherUserRecord, User } from "@/services/user";
import { BlurView } from "expo-blur";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Contest, IContest, IContestCategory } from "@/services/contest";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import {
  heightPercentageToDP as hp,
  widthPercentageToDP as wp,
} from "react-native-responsive-screen";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Categories from "@/components/tabs-ui/categories";
import SuccessfullyCreatedContest from "@/components/tabs-ui/contest/successfullyCreatedContest";
import { z } from "zod";
import { SubmitHandler, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useCreateContest } from "@/hooks/api/mutations/useCreateContest";
import {
  OnlineContestFields,
  OfflineContestFields,
  CommonContestFields,
  RefereeFields,
  TeamFormationFields,
} from "./formsLegacy";

interface CreateContestFormValues {
  stake: number;
  description: string;
  categoryId: string;
  opponentId?: string;
  isGroup: boolean;
  isOpen: boolean;
  skillTag?: string;
  hashtags?: string[];
  opponentIds?: string[];
  refereeTag?: string;
  refereeEmail?: string;
  isTeamBased: boolean;
  teams: {
    name?: string;
    captainId?: string;
    memberIds: string[];
    memberUsernames?: string[];
  }[];
}

const createContestSchema = (minStake: number, maxBalance: number, hasParticipants: boolean) =>
  z
    .object({
      stake: z
        .number()
        .min(
          Math.max(1, minStake),
          `Stake must be at least ${Math.max(1, minStake)}`
        )
        .max(maxBalance, `Insufficient balance`),
      description: z.string().max(1000, "Description too long"),
      categoryId: z.string().min(1, "Please select a category"),
      opponentId: z.string().optional().or(z.literal("")),
      isGroup: z.boolean(),
      isOpen: z.boolean(),
      skillTag: z.string().optional(),
      hashtags: z.array(z.string()).default([]),
      refereeTag: z.string().optional(),
      refereeEmail: z
        .string()
        .email("Invalid email")
        .optional()
        .or(z.literal("")),
      isTeamBased: z.boolean(),
      teams: z
        .array(
          z.object({
            name: z.string().optional(),
            captainId: z.string().optional(),
            memberIds: z.array(z.string()),
            memberUsernames: z.array(z.string()).optional(),
          })
        ),
    })
    .superRefine((data, ctx) => {
      // For team-based contests
      if (data.isTeamBased) {
        if (!data.teams || data.teams.length !== 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Team contests require 2 teams",
            path: ["isTeamBased"],
          });
          return;
        }

        const teamA = data.teams[0];
        const teamB = data.teams[1];

        if (teamA.memberIds.length < 2 || teamB.memberIds.length < 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Each team must have at least 2 members",
            path: ["isTeamBased"],
          });
        }

        if (teamA.memberIds.length !== teamB.memberIds.length) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Teams must be balanced",
            path: ["isTeamBased"],
          });
        }
      }

      // For direct challenges (not open AND not group AND not teamBased), we need an opponentId
      if (!data.isOpen && !data.isGroup && !data.isTeamBased && !data.opponentId && !hasParticipants) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Please select an opponent for direct challenge",
          path: ["skillTag"],
        });
      }
    });

const CreateContest = () => {
  const { theme } = useTheme();
  const { user, getUserBalance, transactionInfo } = useUserContext();
  const balance = getUserBalance();
  const userBalance = user?.balance ?? 0;
  const minStake = transactionInfo?.minStake ?? 0;

  const [isOffline, setIsOffline] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const [categoriesMap, setCategoriesMap] = useState<IContestCategory[]>([]);
  const [opponentRecord, setOpponentRecord] = useState<IOtherUserRecord | null>(
    null
  );
  const [tagError, setTagError] = useState(false);
  const [createdContest, setCreatedContest] = useState<IContest | null>(null);
  const [addedOpponents, setAddedOpponents] = useState<
    { id: string; username: string }[]
  >([]);
  const [refereeTagError, setRefereeTagError] = useState(false);

  const { contestId, edit } = useLocalSearchParams();
  const isEditMode = edit === "true";

  const { mutate: createContest, isPending: isCreating } = useCreateContest();
  const [isUpdating, setIsUpdating] = useState(false);
  const isLoading = isCreating || isUpdating;

  const schema = useMemo(
    () => createContestSchema(minStake, userBalance, addedOpponents.length > 0),
    [minStake, userBalance, addedOpponents.length]
  );

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<CreateContestFormValues>({
    resolver: zodResolver(schema),
    mode: "onBlur",
    defaultValues: {
      stake: 0,
      description: "",
      categoryId: "",
      opponentId: "",
      isGroup: false,
      isOpen: false,
      skillTag: "",
      hashtags: [],
      opponentIds: [],
      refereeTag: "",
      refereeEmail: "",
      isTeamBased: false,
      teams: [
        { name: "Team A", memberIds: [], memberUsernames: [] },
        { name: "Team B", memberIds: [], memberUsernames: [] },
      ],
    },
  });

  const skillTag = watch("skillTag") || "";
  const categoryId = watch("categoryId") || "";
  const hashtags = watch("hashtags") || [];
  const description = watch("description") || "";
  const isGroupContest = watch("isGroup") || false;
  const isChallengeOpen = watch("isOpen") || false;
  const refereeTag = watch("refereeTag") || "";
  const refereeEmail = watch("refereeEmail") || "";
  const isTeamBased = watch("isTeamBased") || false;
  const teams = watch("teams") || [];

  const selectedCategory = useMemo(() => {
    if (!categoryId || categoriesMap.length === 0) return null;
    return categoriesMap.find(c => c.id === categoryId);
  }, [categoryId, categoriesMap]);

  const categoryIsTeamBased = !!selectedCategory?.isTeamBased;

  useFocusEffect(
    useCallback(() => {
      if (isEditMode && contestId) {
        Contest.getContest(contestId as string).then((response) => {
          if (response) {
            reset({
              stake: response.stake,
              description: response.description || "",
              categoryId: response.category?.id || "",
              opponentId: response.opponentId || "",
              isGroup: response.isGroup,
              isOpen: response.isOpen,
              skillTag: response.opponent?.username || "",
              hashtags: response.hashtags || [],
              refereeTag: response.referee?.username || "",
               refereeEmail: response.pendingRefereeEmail || "",
               isTeamBased: response.isTeamBased || false,
               teams: response.isTeamBased && response.teams ? response.teams.map(t => ({
                 name: t.teamName,
                 captainId: t.captainId || undefined,
                 memberIds: t.participants.map(p => p.userId),
                 memberUsernames: t.participants.map(p => p.user?.username || ''),
               })) : [
                { name: "Team A", memberIds: [], memberUsernames: [] },
                { name: "Team B", memberIds: [], memberUsernames: [] },
               ],
             });
             setIsOffline(!response.isOnline);
            if (response.participants) {
              setAddedOpponents(
                response.participants
                  .filter((p) => p.userId !== response.hostId && p.user)
                  .map((p) => ({ id: p.userId, username: p.user!.username }))
              );
            }
          }
        });
      }
    }, [isEditMode, contestId, reset])
  );

  const debouncedSearch = useCallback(
    useDebounce(() => {
      if (skillTag) {
        User.getUserByTag(skillTag).then((response) => {
          setTagError(response === null);
          setOpponentRecord(response);
          if (response) {
            setValue("opponentId", response.id);
          } else {
            setValue("opponentId", "");
          }
        });
      } else {
        setTagError(false);
        setOpponentRecord(null);
        setValue("opponentId", "");
      }
    }, 500),
    [skillTag, setValue]
  );

  useEffect(() => {
    debouncedSearch();
  }, [skillTag, debouncedSearch]);

  const debouncedRefereeSearch = useCallback(
    useDebounce(() => {
      if (refereeTag) {
        User.getUserByTag(refereeTag).then((response) => {
          setRefereeTagError(response === null);
        });
      } else {
        setRefereeTagError(false);
      }
    }, 500),
    [refereeTag]
  );

  useEffect(() => {
    debouncedRefereeSearch();
  }, [refereeTag, debouncedRefereeSearch]);

  const styles = StyleSheet.create({
    container: {
      flexDirection: "row",
      backgroundColor: theme == false ? "#EDEFF1" : "#1D1F20",
      borderRadius: 100,
      padding: 5,
      alignItems: "center",
      justifyContent: "space-between",
      width: "90%",
      alignSelf: "center",
    },
    blockButton: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 100,
      alignItems: "center",
      backgroundColor: !isOffline
        ? "transparent"
        : theme == false
        ? "#FFFFFF"
        : "#141414",
    },
    viewBlockListButton: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 100,
      backgroundColor: !isOffline
        ? theme == false
          ? "#FFFFFF"
          : "#141414"
        : "transparent",
      alignItems: "center",
    },
    text: {
      color: "#8F8F8F",
      fontSize: 14,
    },
  });

  const onCategorySelected = (categories: IContestCategory[]) => {
    setShowCategories(false);
    if (categories && categories.length > 0) {
      const map = [...categories];
      setCategoriesMap(map);
      const category = categories[categories.length - 1];
      setValue("categoryId", category.id, { shouldValidate: true });

      // Automatically set and reset team mode
      setValue("isTeamBased", !!category.isTeamBased);

      const categoryTags = categories.map(
        (c) => `#${c.name.replace(/\s+/g, "")}`
      );
      const currentTags = [...hashtags];
      const newTags = Array.from(new Set([...currentTags, ...categoryTags]));
      setValue("hashtags", newTags);
    }
  };

  const handleAddHashtag = (tag: string) => {
    if (!hashtags.includes(tag)) {
      setValue("hashtags", [...hashtags, tag]);
    }
  };

  const handleRemoveHashtag = (tagToRemove: string) => {
    setValue(
      "hashtags",
      hashtags.filter((t) => t !== tagToRemove)
    );
  };

  const handleAddOpponent = () => {
    if (!opponentRecord || !skillTag) {
      ToastBox("error", "Please enter a valid Skillgap tag first");
      return;
    }

    const isAlreadyAdded = addedOpponents.some(
      (o) => o.id === opponentRecord.id
    );
    if (isAlreadyAdded) {
      ToastBox("info", "This opponent is already added");
      return;
    }

    if (opponentRecord.id === user?.id) {
      ToastBox("error", "You cannot add yourself as an opponent");
      return;
    }

    setAddedOpponents([
      ...addedOpponents,
      { id: opponentRecord.id, username: opponentRecord.username },
    ]);
    setValue("skillTag", "");
    setOpponentRecord(null);
  };

  const handleRemoveOpponent = (id: string) => {
    setAddedOpponents(addedOpponents.filter((o) => o.id !== id));
  };

  const handleToggleChange = (val: boolean) => {
    if (val) {
      setValue("skillTag", "");
      setValue("opponentId", "");
    }
  };

  useEffect(() => {
    if (isTeamBased && teams[0].memberIds.length === 0 && user?.id) {
      setValue("teams.0.memberIds", [user.id]);
      setValue("teams.0.memberUsernames", [user.username]);
      setValue("teams.0.captainId", user.id);
    }
  }, [isTeamBased, user?.id]);

  const onSubmit: SubmitHandler<CreateContestFormValues> = (data) => {
    if (!isChallengeOpen && tagError && !isGroupContest) {
      ToastBox("error", "Invalid opponent tag");
      return;
    }

    const payload = {
      stake: data.stake,
      description: data.description,
      categoryId: data.categoryId,
      opponentId: (isOffline ? isGroupContest : isChallengeOpen)
        ? undefined
        : data.opponentId || undefined,
      opponentIds: (isOffline ? isGroupContest : isChallengeOpen)
        ? addedOpponents.map((o) => o.id)
        : undefined,
      isGroup: isOffline ? data.isGroup : false,
      isOnline: !isOffline,
      isOpen: !isOffline ? data.isOpen : false,
      hashtags: data.hashtags,
      refereeTag: data.refereeTag,
      refereeEmail: data.refereeEmail,
      isTeamBased: data.isTeamBased,
      teams: data.isTeamBased ? data.teams.map(t => ({
        name: t.name,
        captainId: t.captainId,
        memberIds: t.memberIds,
      })) : undefined,
    };

    if (isEditMode && contestId) {
      setIsUpdating(true);
      Contest.updateContest(contestId as string, payload)
        .then((response) => {
          if (response) {
            setCreatedContest(response);
          } else {
            ToastBox("error", "Failed to update contest");
          }
        })
        .finally(() => setIsUpdating(false));
    } else {
      createContest(payload, {
        onSuccess: (data) => {
          setCreatedContest(data);
        },
      });
    }
  };

  const handleRouteToContest = () => {
    if (createdContest) {
      Router.push(`/(tabs)/mainApp/`);
    } else {
      Router.push("/(tabs)/mainApp/arena");
    }
    
    // Clear all form fields and local state
    setCreatedContest(null);
    reset(); // Resets to defaultValues
    setAddedOpponents([]);
    setOpponentRecord(null);
    setTagError(false);
    setRefereeTagError(false);
    setIsOffline(false);
    setCategoriesMap([]);
    
    Router.replaceHistory("/(tabs)/mainApp");
  };

const insets = useSafeAreaInsets();

  if (createdContest) {
    return (
      <SuccessfullyCreatedContest
        onRoute={handleRouteToContest}
        contest={createdContest}
      />
    );
  }

  return (
    <SafeAreaView
      edges={["bottom"]}
      style={{
        flex: 1,
        backgroundColor: theme === false ? "#fff" : "#000",
      }}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}
      >
    <PageContainer 
      backgroundColor={theme == false ? "" : "#141414"}
      disableTopPadding
    >
      {/* Fixed Header aligned to Status Bar */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          paddingTop: insets.top + 5, // Dynamic safe area + small offset
          paddingBottom: 15,
          paddingHorizontal: 12,
          position: "relative",
          zIndex: 100,
          backgroundColor: theme === false ? "#fff" : "#141414",
        }}
      >
        <View style={{ position: "absolute", left: 12, bottom: 15 }}>
          <TouchableOpacity
            onPress={() => Router.back()}
            style={{ paddingLeft: 3, borderRadius: 9999 }}
          >
            <ChevronLeftIcon
              size={24}
              color={theme === false ? "#292D32" : "#fff"}
            />
          </TouchableOpacity>
        </View>
        <Text
          style={{
            fontSize: 16,
            fontWeight: "600",
            color: theme == false ? "#020B12" : "#ffffff",
          }}
        >
          {isEditMode ? "Edit Contest" : "Create Contest"}
        </Text>
      </View>

      <ScrollView 
        style={{ flex: 1 }}
        // contentContainerStyle={{ paddingBottom: 30 }}
      >

            {/* Offline/Online Toggle */}
            <View>
              <View style={styles.container}>
                <TouchableOpacity
                  onPress={() => setIsOffline(false)}
                  style={styles.viewBlockListButton}
                >
                  <Text style={styles.text}>Online</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setIsOffline(true)}
                  style={styles.blockButton}
                >
                  <Text style={styles.text}>Offline</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Conditional Form Fields */}
            {!isOffline ? (
              <OnlineContestFields
                control={control}
                theme={theme}
                isChallengeOpen={isChallengeOpen}
                tagError={tagError}
                opponentRecord={opponentRecord}
                addedOpponents={addedOpponents}
                onAddOpponent={handleAddOpponent}
                onRemoveOpponent={handleRemoveOpponent}
                onSkillTagChange={() => debouncedSearch()}
                onOpenChallengeChange={handleToggleChange}
                skillTagError={errors.skillTag?.message}
                isTeamBased={isTeamBased}
                categoryIsTeamBased={categoryIsTeamBased}
              />
            ) : (
              <OfflineContestFields
                control={control}
                theme={theme}
                isGroupContest={isGroupContest}
                tagError={tagError}
                opponentRecord={opponentRecord}
                addedOpponents={addedOpponents}
                onAddOpponent={handleAddOpponent}
                onRemoveOpponent={handleRemoveOpponent}
                onSkillTagChange={() => debouncedSearch()}
                onGroupContestChange={handleToggleChange}
                skillTagError={errors.skillTag?.message}
                isTeamBased={isTeamBased}
                categoryIsTeamBased={categoryIsTeamBased}
              />
            )}

            {/* Common Fields */}
            <CommonContestFields
              control={control}
              theme={theme}
              categoryId={categoryId}
              categoriesMap={categoriesMap}
              hashtags={hashtags}
              description={description}
              balance={balance}
              onShowCategories={() => setShowCategories(true)}
              onAddHashtag={handleAddHashtag}
              onRemoveHashtag={handleRemoveHashtag}
              stakeError={errors.stake?.message}
              categoryError={errors.categoryId?.message}
              isOffline={isOffline}
            />

            {isTeamBased && (
              <TeamFormationFields
                control={control}
                theme={theme}
                currentUserId={user?.id}
              />
            )}

            {isOffline && (
              <RefereeFields
                control={control}
                theme={theme}
                refereeTagError={
                  refereeTagError &&
                  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(refereeEmail)
                    ? "Skillgap user with tag does not exist"
                    : errors.refereeTag?.message
                }
                onRefereeTagChange={() => debouncedRefereeSearch()}
                refereeEmailError={errors.refereeEmail?.message}
                refereeEmail={refereeEmail}
              />
            )}

            {/* Submit Button */}
            <TouchableOpacity
              onPress={handleSubmit(onSubmit)}
              style={{
                width: wp("90%"),
                height: hp("7%"),
                borderRadius: 100,
                padding: 10,
                backgroundColor: "#1D9BF0",
                justifyContent: "center",
                alignItems: "center",
                alignSelf: "center",
                marginTop: 20,
                marginBottom: 10,
              }}
            >
              {isLoading ? (
                <ActivityIndicator size={30} color={"#ffffff"} />
              ) : (
                <Text style={{ color: "#fff", fontSize: 14 }}>Done</Text>
              )}
            </TouchableOpacity>
          </ScrollView>

          <Modal
            visible={showCategories}
            transparent
            animationType="slide"
            onRequestClose={() => setShowCategories(false)}
          >
            <TouchableWithoutFeedback>
              <View style={{ height: "100%" }}>
                <BlurView
                  intensity={80}
                  tint="systemMaterialDark"
                  style={{
                    flex: 1,
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <TouchableWithoutFeedback>
                    <Categories
                      onSelected={onCategorySelected}
                      close={() => setShowCategories(false)}
                      mode={isOffline ? 'offline' : 'online'}
                    />
                  </TouchableWithoutFeedback>
                </BlurView>
              </View>
            </TouchableWithoutFeedback>
          </Modal>
        </PageContainer>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default CreateContest;
