import React, { useMemo, useEffect, useCallback } from "react";
import { useLocalSearchParams } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ActivityIndicator,
} from "react-native";
import { useForm, FormProvider } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { useTheme } from "@/hooks/useThemeContext";
import { useUserContext } from "@/hooks/useAppContext";
import { useCreateContest } from "@/hooks/api/mutations/useCreateContest";
import { useUpdateContest } from "@/hooks/api/mutations/useUpdateContest";
import { Contest, IContestCategory, ICreateContestPayload, IContest } from "@/services/contest";
import { ToastBox } from "@/services/toast";
import { Router } from "@/services/router";
import PageContainer from "@/components/Containers";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import SuccessfullyCreatedContest from "@/components/tabs-ui/contest/successfullyCreatedContest";

import { ContestMetaProvider, useContestMeta } from "./ContestMetaContext";
import { CreateContestFormValues } from "./types";
import { createContestSchema, translateToApiFlags } from "./validation/contestSchema";
import {
  EnvironmentSelector,
  CategorySelector,
  ChallengeTypeSelector,
  DiscoveryToggle,
  ParticipantsSection,
  StakeSection,
  DetailsSection,
  RefereeSection,
} from "./sections";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

const CreateContestForm: React.FC = () => {
  const { theme } = useTheme();
  const { user, transactionInfo } = useUserContext();
  const { contestId, edit, opponentId: paramOpponentId, opponentTag: paramOpponentTag } = useLocalSearchParams<{
    contestId?: string;
    edit?: string;
    opponentId?: string;
    opponentTag?: string;
  }>();
  const insets = useSafeAreaInsets();
  const isEditMode = edit === "true" && !!contestId;
  const [createdContest, setCreatedContest] = React.useState<IContest | null>(null);

   const { mutate: createContest, isPending: isCreating } = useCreateContest();
  const { mutate: updateContest, isPending: isUpdating } = useUpdateContest();

  const minStake = transactionInfo?.minStake || 1000;
  const userBalance = user?.balance || 0;

  const {
    setSelectedCategory,
    categoryIsTeamBased,
    setIsLoading,
  } = useContestMeta();

  // Initialize form
  const schema = useMemo(
    () => createContestSchema(minStake, userBalance),
    [minStake, userBalance]
  );

  const methods = useForm<CreateContestFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      environment: "online",
      categoryId: "",
      challengeType: "1v1",
      listInArena: false,
      stake: 0,
      description: "",
      hashtags: [],
      opponentTag: "",
      opponentId: "",
      opponentIds: [],
      opponentUsernames: [],
      teams: [
        { name: "Team A", captainId: user?.id, memberIds: user ? [user.id] : [], memberUsernames: user ? [user.username] : [] },
        { name: "Team B", captainId: "", memberIds: [], memberUsernames: [] },
      ],
      refereeTag: "",
      refereeEmail: "",
    },
  });

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = methods;

  const environment = watch("environment");
  const challengeType = watch("challengeType");
  const hashtags = watch("hashtags") || [];
  const [categoriesMap, setCategoriesMap] = React.useState<IContestCategory[]>([]);

  // Auto-set team mode when category is team-based
  useEffect(() => {
    if (categoryIsTeamBased) {
      setValue("challengeType", "team");
    }
  }, [categoryIsTeamBased, setValue]);

  // Ensure 'List in Arena' is OFF for team contests (Invite only for now)
  useEffect(() => {
    if (challengeType === "team") {
      setValue("listInArena", false);
    }
  }, [challengeType, setValue]);

  // Pre-fill form if opponent data is passed in params (1v1 invite mode)
  useEffect(() => {
    if (!isEditMode && paramOpponentId && paramOpponentTag) {
      setValue("challengeType", "1v1");
      setValue("listInArena", false);
      
      // Pre-fill 1v1 fields
      setValue("opponentId", paramOpponentId);
      setValue("opponentTag", `@${paramOpponentTag}`);
      
      // Pre-fill multi-invite arrays (in case user switches to group challenge)
      setValue("opponentIds", [paramOpponentId]);
      setValue("opponentUsernames", [paramOpponentTag]);
    }
  }, [paramOpponentId, paramOpponentTag, isEditMode, setValue]);

  // Load existing contest for edit mode
  useFocusEffect(
    useCallback(() => {
      if (isEditMode && contestId) {
        setIsLoading(true);
        Contest.getContest(contestId as string)
          .then((contest) => {
            if (contest) {
              setValue("environment", contest.isOnline ? "online" : "offline");
              setValue("stake", contest.stake);
              setValue("description", contest.description || "");
              setValue("hashtags", contest.hashtags || []);
              if (contest.category?.id) {
                const leaf = contest.category as IContestCategory;
                setValue("categoryId", leaf.id);
                setSelectedCategory(leaf);
                
                // Hydrate category path (Root -> ... -> Leaf)
                if (leaf.parentId) {
                  Contest.getCategories(null).then(async (roots) => {
                    const rootParent = roots.find(r => r.id === leaf.parentId);
                    if (rootParent) {
                      setCategoriesMap([rootParent, leaf]);
                    } else {
                      // Level 3+ or sibling subcategory
                      try {
                        const subs = await Contest.getSubcategories();
                        const parent = subs.find(s => s.id === leaf.parentId);
                        if (parent) {
                          const grandparent = roots.find(r => r.id === parent.parentId);
                          if (grandparent) {
                            setCategoriesMap([grandparent, parent, leaf]);
                          } else {
                            setCategoriesMap([parent, leaf]);
                          }
                        } else {
                          setCategoriesMap([leaf]);
                        }
                      } catch (e) {
                        setCategoriesMap([leaf]);
                      }
                    }
                  }).catch(() => {
                    setCategoriesMap([leaf]);
                  });
                } else {
                  setCategoriesMap([leaf]);
                }
              }
              // Determine challenge type from legacy flags
              if (contest.isTeamBased) {
                setValue("challengeType", "team");
                if (contest.teams) {
                  setValue("teams", contest.teams.map(t => ({
                    name: t.teamName,
                    captainId: t.captainId || undefined,
                    memberIds: t.participants.map(p => p.userId),
                    memberUsernames: t.participants.map(p => p.user?.username || ''),
                  })));
                }
              } else if (contest.isGroup) {
                setValue("challengeType", "multi");
                const otherParticipants = (contest.participants || []).filter(p => p.userId !== contest.hostId);
                setValue("opponentIds", otherParticipants.map(p => p.userId));
                setValue("opponentUsernames", otherParticipants.map(p => p.user?.username || ''));
              } else {
                setValue("challengeType", "1v1");
                if (contest.opponentId) {
                  setValue("opponentId", contest.opponentId);
                  setValue("opponentTag", contest.opponent?.username || "");
                }
              }
              setValue("listInArena", contest.isOpen || false);

              // Hydrate referee
              if (!contest.isOnline) {
                setValue("refereeTag", contest.referee?.username || "");
                setValue("refereeEmail", contest.pendingRefereeEmail || "");
              }
            }
          })
          .catch(() => {
            ToastBox("error", "Failed to load contest");
          })
          .finally(() => setIsLoading(false));
      }
    }, [isEditMode, contestId, setValue, setIsLoading, setSelectedCategory])
  );

  // Handle category selection
  const handleCategorySelected = (categories: IContestCategory[]) => {
    const previousCategoryTags = categoriesMap.map((c) => `#${c.name.replace(/\s+/g, "")}`);

    if (categories.length > 0) {
      setCategoriesMap(categories);
      const category = categories[categories.length - 1];
      setValue("categoryId", category.id, { shouldValidate: true });
      setSelectedCategory(category);

      const categoryTags = categories.map((c) => `#${c.name.replace(/\s+/g, "")}`);
      const manualTags = hashtags.filter((tag) => !previousCategoryTags.includes(tag));
      const newTags = Array.from(new Set([...manualTags, ...categoryTags]));
      setValue("hashtags", newTags);
    }
  };

  const handleAddHashtag = (tag: string) => {
    if (!hashtags.includes(tag)) {
      setValue("hashtags", [...hashtags, tag]);
    }
  };

  const handleRemoveHashtag = (tag: string) => {
    setValue("hashtags", hashtags.filter((t) => t !== tag));
  };

  // Submit handler
  const onSubmit = (data: CreateContestFormValues) => {
    if (!user) return;

    const apiFlags = translateToApiFlags(data.challengeType, data.listInArena, data.environment);

    const payload: ICreateContestPayload = {
      stake: data.stake,
      categoryId: data.categoryId,
      description: data.description,
      hashtags: data.hashtags,
      ...apiFlags,
      // 1v1 mode (Invite)
      ...(data.challengeType === "1v1" && !data.listInArena && data.opponentId
        ? { opponentId: data.opponentId }
        : {}),
      // Multi mode (Invite)
      ...(data.challengeType === "multi" && data.opponentIds?.length
        ? { opponentIds: data.opponentIds }
        : {}),
      // Team mode
      ...(data.challengeType === "team" && data.teams
        ? {
            teams: data.teams.map((team) => ({
              name: team.name,
              captainId: team.captainId,
              memberIds: team.memberIds,
            })),
          }
        : {}),
      // Referee (offline)
      ...(data.environment === "offline"
        ? { 
            refereeTag: data.refereeTag || undefined,
            refereeEmail: data.refereeEmail || undefined,
          }
        : {}),
    };

    const handleSuccess = (responseData?: any) => {
      if (!isEditMode && responseData) {
        setCreatedContest(responseData as IContest);
        return;
      }

      ToastBox("success", isEditMode ? "Contest updated!" : "Contest created!");
      methods.reset();
      setCategoriesMap([]);
      setSelectedCategory(null);
      Router.push("/(tabs)/mainApp");
    };

    const handleError = (error: any) => {
      ToastBox("error", error?.message || (isEditMode ? "Failed to update contest" : "Failed to create contest"));
    };

    if (isEditMode && contestId) {
      // Stripping structural fields that backend doesn't allow for updates
      const { 
        isTeamBased, 
        teams, 
        isGroup, 
        isOpen, 
        isOnline, 
        categoryId, 
        ...updatePayload 
      } = payload as any;

      updateContest(
        { contestId: contestId as string, payload: updatePayload },
        { onSuccess: handleSuccess, onError: handleError }
      );
    } else {
      createContest(payload, {
        onSuccess: handleSuccess,
        onError: handleError,
      });
    }
  };

  const styles = StyleSheet.create({
    // ... same styles
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingTop: insets.top + 10,
      paddingBottom: 15,
      paddingHorizontal: 12,
      position: "relative",
      zIndex: 100,
      backgroundColor: theme === false ? "#fff" : "#141414",
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: theme === false ? "#020B12" : "#fff",
      marginLeft: 15,
    },
    submitButton: {
      backgroundColor: "#1D9BF0",
      borderRadius: 100,
      padding: 15,
      alignItems: "center",
      marginHorizontal: "5%",
      marginTop: 20,
      marginBottom: 10,
    },
    submitText: {
      color: theme === false ? "#fff" : "#141414",
      fontSize: 16,
      fontWeight: "600",
    },
  });

  if (createdContest) {
    return (
      <SuccessfullyCreatedContest
        contest={createdContest}
        onRoute={() => {
          setCreatedContest(null);
          methods.reset();
          setSelectedCategory(null);
          setCategoriesMap([]);
          Router.push("/(tabs)/mainApp");
        }}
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
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}
      >
        <PageContainer
          backgroundColor={theme === false ? "#fff" : "#141414"}
          disableTopPadding
        >
          <View style={styles.header}>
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
            <Text style={styles.headerTitle}>
              {isEditMode ? "Edit Contest" : "Create Contest"}
            </Text>
          </View>

          <ScrollView 
            style={{ flex: 1 }} 
            contentContainerStyle={{ flexGrow: 1 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <FormProvider {...methods}>
              <EnvironmentSelector control={control} theme={theme} />
              <CategorySelector
                control={control}
                theme={theme}
                environment={environment}
                categoriesMap={categoriesMap}
                onCategorySelected={handleCategorySelected}
                error={errors.categoryId?.message}
              />
              <ChallengeTypeSelector
                control={control}
                theme={theme}
                categoryIsTeamBased={categoryIsTeamBased}
              />
              {challengeType !== "team" && (
                <DiscoveryToggle
                  control={control}
                  theme={theme}
                />
              )}
              <ParticipantsSection
                control={control}
                theme={theme}
                challengeType={challengeType}
                categoryIsTeamBased={categoryIsTeamBased}
                currentUserId={user?.id}
              />
              <StakeSection
                control={control}
                theme={theme}
                balance={userBalance}
                minStake={minStake}
                error={errors.stake?.message}
              />
              <DetailsSection
                control={control}
                theme={theme}
                hashtags={hashtags}
                onAddHashtag={handleAddHashtag}
                onRemoveHashtag={handleRemoveHashtag}
              />
              {/* <RefereeSection
                control={control}
                theme={theme}
                isOffline={environment === "offline"}
              /> */}
            </FormProvider>

            <TouchableOpacity
              style={styles.submitButton}
              onPress={handleSubmit(onSubmit)}
              disabled={isCreating || isUpdating}
            >
              {(isCreating || isUpdating) ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitText}>
                  Done
                </Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </PageContainer>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const CreateContest = () => {
  const { contestId, edit } = useLocalSearchParams<{ contestId?: string; edit?: string }>();
  const isEditMode = edit === "true" && !!contestId;

  return (
    <ContestMetaProvider initialEditMode={isEditMode} initialContestId={contestId || null}>
      <CreateContestForm />
    </ContestMetaProvider>
  );
};

export default CreateContest;
