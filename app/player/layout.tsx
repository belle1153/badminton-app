import SeasonThemeScope from "../SeasonThemeScope";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <SeasonThemeScope>{children}</SeasonThemeScope>;
}
