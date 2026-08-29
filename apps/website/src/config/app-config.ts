import packageJson from "../../package.json";

const currentYear = new Date().getFullYear();

export const APP_CONFIG = {
  name: "Skillgap",
  version: packageJson.version,
  copyright: `© ${currentYear}, Skillgap.`,
  meta: {
    title: "Skillgap - Bank on your skill",
    description:
      "Win money competing against the best in the world using your skill on your favourite console, mobile games  or sports. Bet on yourself, play online or play offline at a mutual venue",
  },
};
