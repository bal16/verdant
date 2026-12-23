import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

export interface PinCellsInputHandle {
  focus: () => void;
  blur: () => void;
}

export interface PinCellsInputProps {
  value: string;
  onChangeText: (value: string) => void;
  length?: number;
  editable?: boolean;
  hasError?: boolean;
  autoFocus?: boolean;
  onSubmitEditing?: () => void;
  accessibilityLabel?: string;
  showSoftInputOnFocus?: boolean;
}

// OTP-style cells backed by one hidden secure TextInput: the single input keeps
// paste, autofill and hardware keyboards working, and only masked dots are
// rendered so the PIN itself is never shown on screen.
export const PinCellsInput = forwardRef<PinCellsInputHandle, PinCellsInputProps>(
  (
    {
      value,
      onChangeText,
      length = 4,
      editable = true,
      hasError = false,
      autoFocus = false,
      onSubmitEditing,
      accessibilityLabel,
      showSoftInputOnFocus = true,
    },
    ref,
  ) => {
    const { t } = useTranslation();
    const inputRef = useRef<TextInput>(null);
    const [isFocused, setIsFocused] = useState(false);
    const activeIndex = Math.min(value.length, length - 1);

    useImperativeHandle(
      ref,
      () => ({
        focus: () => inputRef.current?.focus(),
        blur: () => inputRef.current?.blur(),
      }),
      [],
    );

    const handleChange = (text: string) => {
      onChangeText(text.replace(/\D/g, "").slice(0, length));
    };

    return (
      <View className="items-center">
        <Pressable
          onPress={() => {
            if (editable) inputRef.current?.focus();
          }}
          accessibilityRole="none"
          accessibilityLabel={t("pin_digits_entered", {
            filled: value.length,
            total: length,
          })}
          className="flex-row gap-3"
        >
          {Array.from({ length }, (_, index) => {
            const isFilled = index < value.length;
            const isActive = isFocused && editable && index === activeIndex;
            return (
              <View
                key={index}
                className={cn(
                  "h-14 w-12 items-center justify-center rounded-xl border bg-background",
                  hasError ? "border-destructive" : isActive ? "border-primary" : "border-border",
                )}
              >
                {isFilled ? (
                  <View
                    className={cn(
                      "h-3 w-3 rounded-full",
                      hasError ? "bg-destructive" : "bg-primary",
                    )}
                  />
                ) : null}
              </View>
            );
          })}
        </Pressable>

        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={handleChange}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onSubmitEditing={onSubmitEditing}
          returnKeyType={onSubmitEditing ? "done" : undefined}
          maxLength={length}
          keyboardType="number-pad"
          // showSoftInputOnFocus is Android-only; inputMode "none" also
          // suppresses the software keyboard on iOS while staying focusable.
          showSoftInputOnFocus={showSoftInputOnFocus}
          inputMode={showSoftInputOnFocus ? undefined : "none"}
          secureTextEntry
          caretHidden
          autoCorrect={false}
          autoComplete="off"
          textContentType="password"
          editable={editable}
          autoFocus={autoFocus}
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={t("unlock_hint_pin")}
          style={{ position: "absolute", opacity: 0, width: 1, height: 1 }}
        />
      </View>
    );
  },
);

PinCellsInput.displayName = "PinCellsInput";
