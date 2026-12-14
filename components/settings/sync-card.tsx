import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Alert, View } from "react-native";
import {
  exportSyncDataJSON,
  exportTransactionsCSV,
  importSyncDataJSON,
} from "@/services/sync-file.adapter";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Text } from "@/components/ui/text";

export const SyncCard = () => {
  const [isSyncing, setIsSyncing] = useState(false);

  const handleExportJSON = async () => {
    try {
      setIsSyncing(true);
      await exportSyncDataJSON();
    } catch {
      Alert.alert("Export Failed", "Could not export backup.");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleImportJSON = async () => {
    try {
      setIsSyncing(true);
      const success = await importSyncDataJSON();
      if (success) {
        Alert.alert("Restore Successful", "Your data has been merged.");
      }
    } catch {
      Alert.alert("Restore Failed", "Could not restore backup.");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleExportCSV = async () => {
    try {
      await exportTransactionsCSV();
    } catch (error: any) {
      Alert.alert("Export Failed", error.message || "Could not export CSV.");
    }
  };

  const handleCloudSyncToggle = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    Alert.alert(
      "Cloud Sync Required",
      "Please Sign in with Google to enable Cloud Sync. This feature will be fully available in v1.1.",
    );
  };

  return (
    <View
      className="flex mx-4 mb-6 overflow-hidden border rounded-2xl border-white/5 bg-card"
      accessible={true}
    >
      <View className="flex-row items-center justify-between p-4 border-b border-border/40">
        <View className="flex-1">
          <Text variant="p" className="font-semibold text-lg">
            Cloud Sync
          </Text>
          <Text variant="small" className="text-muted-foreground mt-0.5">
            Sync across devices (v1.1)
          </Text>
        </View>
        <Switch value={false} onValueChange={handleCloudSyncToggle} accessibilityRole="switch" />
      </View>

      <View className="p-4">
        <Text
          variant="small"
          className="font-medium text-muted-foreground mb-4 uppercase tracking-widest"
        >
          Local Backup
        </Text>
        <View className="w-full space-y-2 gap-y-2">
          <View className="flex-row gap-x-2">
            <Button
              className="flex-1 bg-muted/30"
              variant="outline"
              onPress={handleExportJSON}
              disabled={isSyncing}
            >
              Export JSON
            </Button>
            <Button
              className="flex-1 bg-muted/30"
              variant="outline"
              onPress={handleImportJSON}
              disabled={isSyncing}
            >
              Import JSON
            </Button>
          </View>
          <Button
            className="w-full bg-muted/30"
            variant="outline"
            onPress={handleExportCSV}
            disabled={isSyncing}
          >
            Export Transactions (CSV)
          </Button>
        </View>
      </View>
    </View>
  );
};
