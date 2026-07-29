import { useThemeColor } from "@/lib/colors";
import Ionicons from "@react-native-vector-icons/ionicons";
import { View, Alert } from "react-native";
import { Button } from "../ui/button";
import { Text } from "../ui/text";
import { exportDataJSON, importDataJSON, exportTransactionsCSV } from "@/services/sync.service";
import { useState } from "react";

export const SyncCard = () => {
  const textMutedColor = useThemeColor("--muted-foreground");
  const [isSyncing, setIsSyncing] = useState(false);

  const handleExportJSON = async () => {
    try {
      setIsSyncing(true);
      await exportDataJSON();
    } catch (error) {
      Alert.alert("Export Failed", "Could not export backup.");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleImportJSON = async () => {
    try {
      setIsSyncing(true);
      const success = await importDataJSON();
      if (success) {
        Alert.alert("Restore Successful", "Your data has been merged.");
      }
    } catch (error) {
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

  return (
    <View
      className="flex p-4 mx-4 mb-6 border rounded-2xl border-border bg-card"
      accessible={true}
    >
      <View className="flex-row items-center">
        <View className="flex-1 ml-3">
          <Text variant="p" className="text-2xl font-semibold ">
            Local Backup & Sync
          </Text>
          <Text variant="small" className="text-muted-foreground mt-1">
            <Ionicons name="folder-outline" color={textMutedColor} /> {"  "}
            JSON True Sync / CSV Export
          </Text>
        </View>
        <View className="items-center justify-center p-2 rounded bg-muted-foreground/10 size-10 ">
          <Ionicons
            name="sync"
            size={16}
            color={textMutedColor}
            className=" size-full"
          />
        </View>
      </View>
      
      <View className="w-full mt-4 space-y-2 gap-y-2">
        <View className="flex-row gap-x-2">
          <Button 
            className="flex-1" 
            variant="outline" 
            onPress={handleExportJSON}
            disabled={isSyncing}
          >
            Export JSON
          </Button>
          <Button 
            className="flex-1" 
            variant="outline"
            onPress={handleImportJSON}
            disabled={isSyncing}
          >
            Import JSON
          </Button>
        </View>
        <Button 
          className="w-full" 
          variant="secondary"
          onPress={handleExportCSV}
          disabled={isSyncing}
        >
          Export Transactions (CSV)
        </Button>
      </View>
    </View>
  );
};
