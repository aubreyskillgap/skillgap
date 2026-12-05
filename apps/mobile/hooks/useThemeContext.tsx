import {
  createContext,
  Dispatch,
  ReactElement,
  ReactNode,
  SetStateAction,
  useContext,
  useState,
  useEffect
} from "react";

type themeContextType = {
  theme: boolean | null;
  setTheme: Dispatch<SetStateAction<boolean>>;
};

const ThemeContext = createContext<themeContextType | undefined>(undefined);

function useTheme(): themeContextType {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within an ThemeProvider");
  }
  return context;
}

const ThemeContextProvider = (props: { children: ReactNode }): ReactElement => {
  const [theme, setThemeState] = useState<boolean>(false);

  useEffect(() => {
    // Load theme from storage on mount
    import('@/services/storageHelpers').then(({ getThemeFromStorage }) => {
      getThemeFromStorage().then((storedTheme) => {
        if (storedTheme !== null) {
          setThemeState(storedTheme);
        }
      });
    });
  }, []);

  const setTheme = (newTheme: SetStateAction<boolean>) => {
    setThemeState((prevTheme) => {
      const resolvedTheme = typeof newTheme === 'function' ? newTheme(prevTheme) : newTheme;
      // Persist to storage asynchronously
      import('@/services/storageHelpers').then(({ setThemeToStorage }) => {
        setThemeToStorage(resolvedTheme);
      });
      return resolvedTheme;
    });
  };

  return <ThemeContext.Provider {...props} value={{ theme, setTheme }} />;
};

export { ThemeContextProvider, useTheme };

