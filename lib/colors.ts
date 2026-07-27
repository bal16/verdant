import { useUnstableNativeVariable } from "nativewind";

// 1. Dictionary tipe data berdasarkan variabel CSS kamu
export type ThemeVars =
  | "--background"
  | "--foreground"
  | "--card"
  | "--card-foreground"
  | "--primary"
  | "--primary-foreground"
  | "--secondary"
  | "--secondary-foreground"
  | "--muted"
  | "--muted-foreground"
  | "--accent"
  | "--accent-foreground"
  | "--destructive"
  | "--destructive-foreground"
  | "--border"
  | "--input"
  | "--ring";

/**
 * Custom Hook untuk mengambil variabel CSS NativeWind/Tailwind v4
 * dan mengubahnya langsung menjadi format warna HSL string yang valid untuk React Native.
 * * @param variableName Nama variabel CSS (contoh: '--primary')
 * @returns string format 'hsl(H, S, L)' atau warna mentah jika bukan HSL
 */
export function useThemeColor(variableName: ThemeVars): string {
  const rawValue = useUnstableNativeVariable(variableName);

  if (!rawValue) {
    return "transparent"; // Fallback jika variabel tidak ditemukan
  }

  // Jika NativeWind mengembalikan array [H, S, L] (seperti [240, "5.9%", "10%"])
  if (Array.isArray(rawValue)) {
    const [h, s, l] = rawValue as [number, string, string];
    return `hsl(${h}, ${s}, ${l})`;
  }

  // Jika NativeWind mengembalikan string berjarak spasi "240 5.9% 10%"
  if (typeof rawValue === "string" && (rawValue as string).includes(" ")) {
    const parts = (rawValue as string).trim().split(/\s+/);
    if (parts.length === 3) {
      return `hsl(${parts[0]}, ${parts[1]}, ${parts[2]})`;
    }
  }

  // Jika ternyata sudah berformat string valid (hex/rgb/hsl string)
  return rawValue as string;
}
