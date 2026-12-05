import React, { createContext, useContext, useState, useMemo, ReactNode } from "react";
import { IContestCategory } from "@/services/contest";
import { ContestMetaState } from "./types";

const defaultState: ContestMetaState = {
  isEditMode: false,
  contestId: null,
  selectedCategory: null,
  categoryIsTeamBased: false,
  isLoading: false,
  isSubmitting: false,
};

interface ContestMetaContextValue extends ContestMetaState {
  setSelectedCategory: (category: IContestCategory | null) => void;
  setIsEditMode: (value: boolean) => void;
  setContestId: (value: string | null) => void;
  setIsLoading: (value: boolean) => void;
  setIsSubmitting: (value: boolean) => void;
}

const ContestMetaContext = createContext<ContestMetaContextValue | null>(null);

export const useContestMeta = () => {
  const ctx = useContext(ContestMetaContext);
  if (!ctx) {
    throw new Error("useContestMeta must be used within ContestMetaProvider");
  }
  return ctx;
};

interface Props {
  children: ReactNode;
  initialEditMode?: boolean;
  initialContestId?: string | null;
}

export const ContestMetaProvider: React.FC<Props> = ({
  children,
  initialEditMode = false,
  initialContestId = null,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<IContestCategory | null>(null);
  const [isEditMode, setIsEditMode] = useState(initialEditMode);
  const [contestId, setContestId] = useState<string | null>(initialContestId);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const categoryIsTeamBased = useMemo(
    () => !!selectedCategory?.isTeamBased,
    [selectedCategory]
  );

  const value: ContestMetaContextValue = {
    isEditMode,
    contestId,
    selectedCategory,
    categoryIsTeamBased,
    isLoading,
    isSubmitting,
    setSelectedCategory,
    setIsEditMode,
    setContestId,
    setIsLoading,
    setIsSubmitting,
  };

  return (
    <ContestMetaContext.Provider value={value}>
      {children}
    </ContestMetaContext.Provider>
  );
};
