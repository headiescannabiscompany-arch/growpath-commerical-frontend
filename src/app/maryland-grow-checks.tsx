import React from "react";
import { ScrollView } from "react-native";
import { Redirect } from "expo-router";
import MarylandGrowChecks, { onMarylandStage } from "@/features/facility/MarylandGrowChecks";
import { useAppTheme } from "@/theme/appTheme";

export default function MarylandGrowCheckScreen() {
  const { palette } = useAppTheme();
  if (!onMarylandStage()) return <Redirect href="/" />;
  return (
    <ScrollView style={{ backgroundColor: palette.page }}
      contentContainerStyle={{ width: "100%", maxWidth: 660, padding: 16, alignSelf: "center" }}>
      <MarylandGrowChecks />
    </ScrollView>
  );
}
