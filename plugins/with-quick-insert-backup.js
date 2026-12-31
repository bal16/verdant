const fs = require("node:fs");
const path = require("node:path");
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");

const BACKUP_RULES_PATH = "@xml/verdant_backup_rules";
const EXTRACTION_RULES_PATH = "@xml/verdant_data_extraction_rules";

const BACKUP_RULES = `<?xml version="1.0" encoding="utf-8"?>
<!-- Auto Backup configuration for Android 11 and lower.
     Keeps existing SecureStore exclusions and excludes quick-insert draft prefs. -->
<full-backup-content>
  <include domain="sharedpref" path="."/>
  <exclude domain="sharedpref" path="SecureStore"/>
  <exclude domain="sharedpref" path="verdant_quick_insert_drafts.xml"/>
  <exclude domain="sharedpref" path="verdant_quick_insert_drafts"/>
</full-backup-content>
`;

const EXTRACTION_RULES = `<?xml version="1.0" encoding="utf-8"?>
<!-- Auto Backup / device transfer configuration for Android 12 and higher.
     Keeps existing SecureStore exclusions and excludes quick-insert drafts. -->
<data-extraction-rules>
  <cloud-backup>
    <include domain="sharedpref" path="."/>
    <exclude domain="sharedpref" path="SecureStore"/>
    <exclude domain="sharedpref" path="verdant_quick_insert_drafts.xml"/>
    <exclude domain="sharedpref" path="verdant_quick_insert_drafts"/>
  </cloud-backup>
  <device-transfer>
    <include domain="sharedpref" path="."/>
    <exclude domain="sharedpref" path="SecureStore"/>
    <exclude domain="sharedpref" path="verdant_quick_insert_drafts.xml"/>
    <exclude domain="sharedpref" path="verdant_quick_insert_drafts"/>
  </device-transfer>
</data-extraction-rules>
`;

/**
 * Excludes the quick-insert draft SharedPreferences file from Android Auto Backup,
 * cloud backup, and device transfer. Runs after expo-secure-store so it can point
 * the manifest at rules that preserve SecureStore's exclusions and add drafts.
 */
function withQuickInsertBackup(config) {
  config = withAndroidManifest(config, (config) => {
    const mainApplication = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
    mainApplication.$["android:fullBackupContent"] = BACKUP_RULES_PATH;
    mainApplication.$["android:dataExtractionRules"] = EXTRACTION_RULES_PATH;
    return config;
  });

  config = withDangerousMod(config, [
    "android",
    async (config) => {
      const xmlDir = path.join(
        config.modRequest.projectRoot,
        "android",
        "app",
        "src",
        "main",
        "res",
        "xml",
      );
      await fs.promises.mkdir(xmlDir, { recursive: true });
      await fs.promises.writeFile(path.join(xmlDir, "verdant_backup_rules.xml"), BACKUP_RULES);
      await fs.promises.writeFile(
        path.join(xmlDir, "verdant_data_extraction_rules.xml"),
        EXTRACTION_RULES,
      );
      return config;
    },
  ]);

  return config;
}

module.exports = withQuickInsertBackup;
